// Intake and ticket logic: turns a logger file into a tab entry and keeps the ticket in step.
import { assess, EngineError, fmtMinutes, normalizeReadings, parseLoggerCsv, parseTime, splitByLegs, unionIntervals } from '../engine/index.js';
import { answerCustomer, batchForRequest, decisionAnswer, firstAnswer, unreadableAnswer } from './portal.js';
import { ensureReport, recalculate } from './report.js';
import { entriesOf, keys, listValues, NOTICE, packReadings, requireId, unpackReadings, UserError } from './store.js';

export { NOTICE };

export const MAX_FILE_BYTES = 1024 * 1024;
// ponytail: one stored value per logger file (240 KiB limit). Split by day when real files exceed this.
export const MAX_READINGS = 5000;
const MAX_LEGS = 20;
const CHART_POINTS = 300;
const MIN_REASON = 10;

const legsToMs = (legs = []) =>
  legs.map((l) => ({ name: l.name, custodian: l.custodian, start: parseTime(l.start), end: parseTime(l.end) }));

const newTicket = (issue) => ({ issueId: issue.id, issueKey: issue.key, batchId: null, shipmentId: null, seen: {}, errors: [], signoff: null, log: [] });

export const getTicket = async (io, issue) => (await io.kv.get(keys.ticket(issue.id))) ?? newTicket(issue);
const saveTicket = (io, ticket) => io.kv.set(keys.ticket(ticket.issueId), { ...ticket, updatedAt: io.now() });

const stateOf = (ticket, latest) => {
  if (!latest) return 'quarantined';
  return ticket.signoff ? ticket.signoff.decision : 'under-assessment';
};

/** Current tab of a batch, computed from its entries so that it can never drift from them. */
export function tabOf(batch, entries) {
  const warmMs = unionIntervals(entries.flatMap((e) => e.warmIntervals)).reduce((sum, [s, e]) => sum + (e - s), 0);
  const usedMinutes = (batch.priorMinutes ?? 0) + Math.round(warmMs / 60000);
  return { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes ?? 0, usedMinutes, balanceMinutes: batch.budgetMinutes - usedMinutes };
}

/**
 * Assesses one file for a linked ticket and stores the entry. Safe to call twice for the same file:
 * an entry is keyed by batch and file fingerprint, so a repeat changes nothing.
 * ponytail: two different files for one batch assessed in the same instant can each miss the other's
 * entry (Forge KVS has no conditional writes). The tab total stays right because it is recomputed from
 * entries; a verdict could be one step too lenient. Move assessment to a per-batch queue if that matters.
 */
export async function assessFile(io, { issue, ticket, source, filename, attachmentId = null, bytes, readings, fileHash, observed }) {
  const batch = await io.kv.get(keys.batch(ticket.batchId));
  const profile = batch && (await io.kv.get(keys.profile(batch.productProfileId)));
  if (!batch || !profile) throw new UserError(`Batch ${ticket.batchId} or its product profile no longer exists.`);

  const parsed = bytes ? parseLoggerCsv(bytes) : { fileHash, readings: normalizeReadings(readings) };
  if (parsed.readings.length > MAX_READINGS) {
    throw new EngineError('too-long', `The file has ${parsed.readings.length} readings; the limit is ${MAX_READINGS}. Split it into shorter files.`);
  }
  const entryKey = keys.entry(batch.id, parsed.fileHash);
  const existing = await io.kv.get(entryKey);
  if (existing) return { duplicate: true, entry: existing };

  const shipment = ticket.shipmentId ? await io.kv.get(keys.shipment(ticket.shipmentId)) : null;
  const result = assess({
    readings: parsed.readings, fileHash: parsed.fileHash, profile,
    batch: { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes },
    entries: await entriesOf(io.kv, batch.id), legs: legsToMs(shipment?.legs), observed,
  });
  if (result.duplicate) return { duplicate: true, entry: await io.kv.get(entryKey) };

  const { duplicate, ...assessment } = result;
  const entry = {
    ...assessment, batchId: batch.id, issueId: issue.id, ticketKey: issue.key, shipmentId: ticket.shipmentId,
    source, filename, attachmentId, appliedAt: io.now(), profile, observed: observed ?? null,
  };
  await io.kv.set(keys.readings(batch.id, entry.fileHash), packReadings(parsed.readings));
  await io.kv.set(entryKey, entry);
  return { duplicate: false, entry };
}

export const latestFor = (entries, issueId) => entries.filter((e) => e.issueId === issueId).at(-1) ?? null;

async function publish(io, ticket, latest) {
  const property = { batch: ticket.batchId, state: stateOf(ticket, latest), decision: ticket.signoff?.decision ?? null, approver: ticket.signoff?.by ?? null };
  if (latest) {
    Object.assign(property, {
      verdict: latest.verdict.outcome, rule: latest.verdict.rule,
      balanceMinutes: latest.tab.balanceMinutes, usedMinutes: latest.tab.usedMinutes, budgetMinutes: latest.tab.budgetMinutes,
    });
  }
  await io.jira.setProperty(ticket.issueKey, property);
}

const verdictComment = (entry) =>
  `Cold Tab assessed ${entry.filename}: ${entry.verdict.outcome.toUpperCase()} (${entry.verdict.ruleName}). ${entry.verdict.reason} ` +
  `This file added ${fmtMinutes(entry.tab.addedMinutes)} of warm time to batch ${entry.batchId}, which now has ${fmtMinutes(entry.tab.balanceMinutes)} left of ${fmtMinutes(entry.tab.budgetMinutes)}. ${NOTICE}`;

/** Records a new entry on its ticket: clears any earlier sign-off, auto-closes trivial releases, tells Jira. */
async function record(io, ticket, entry) {
  ticket.signoff = entry.verdict.autoClose
    ? { decision: 'released', auto: true, by: null, at: io.now(), override: false, reason: `Released by rule: ${entry.verdict.reason}` }
    : null;
  ticket.log.push({ at: io.now(), type: 'assessed', fileHash: entry.fileHash, outcome: entry.verdict.outcome, rule: entry.verdict.rule });
  await saveTicket(io, ticket);
  await publish(io, ticket, entry);
  await io.jira.comment(ticket.issueKey, verdictComment(entry));
  await answerCustomer(io, ticket.issueKey, firstAnswer(entry));
  await ensureReport(io, ticket, entry); // only a release closed by rule has a decision to report here
}

/** Assesses data that did not arrive as an attachment (a feed or sample data) and records it on the ticket. */
export async function assessData(io, issue, file) {
  const ticket = await getTicket(io, issue);
  const { duplicate, entry } = await assessFile(io, { issue, ticket, ...file });
  if (!duplicate) await record(io, ticket, entry);
  return { duplicate, entry };
}

const isLoggerFile = (attachment) => /\.(csv|txt)$/i.test(attachment.filename);

/** Assesses every logger file on a linked ticket that has not been seen yet. */
export async function processIssue(io, issueKey) {
  const issue = await io.jira.getIssue(issueKey);
  const ticket = await getTicket(io, issue);
  if (!ticket.batchId) return { linked: false, assessed: 0 };
  let assessed = 0;
  for (const attachment of issue.attachments.filter((a) => isLoggerFile(a) && !ticket.seen[a.id])) {
    try {
      if (attachment.size > MAX_FILE_BYTES) {
        throw new EngineError('too-big', `The file is larger than ${MAX_FILE_BYTES / 1024} KB. Split it into shorter files.`);
      }
      const bytes = await io.jira.download(attachment.id);
      const { duplicate, entry } = await assessFile(io, { issue, ticket, source: 'attachment', filename: attachment.filename, attachmentId: attachment.id, bytes });
      ticket.seen[attachment.id] = entry.fileHash;
      if (duplicate) {
        await saveTicket(io, ticket);
        if (entry.ticketKey !== issue.key) {
          await io.jira.comment(issue.key, `Cold Tab: ${attachment.filename} was already counted for batch ${entry.batchId} on ${entry.ticketKey}. It was not counted again.`);
        }
      } else {
        await record(io, ticket, entry);
        assessed += 1;
      }
    } catch (error) {
      if (!(error instanceof EngineError)) throw error;
      ticket.seen[attachment.id] = 'error';
      ticket.errors.push({ at: io.now(), filename: attachment.filename, code: error.code, message: error.message });
      await saveTicket(io, ticket);
      await io.jira.comment(issue.key, `Cold Tab could not read ${attachment.filename}. ${error.message}`);
      await answerCustomer(io, issue.key, unreadableAnswer(attachment.filename));
    }
  }
  return { linked: true, assessed };
}

/**
 * Runs for every new work item. Only a request in the customer-request project leads to any work:
 * it is linked to the one batch it names, and its files are assessed.
 */
export async function processCreated(io, issueKey) {
  const { portalProjectKey } = (await io.kv.get(keys.settings)) ?? {};
  if (!portalProjectKey || !issueKey.startsWith(`${portalProjectKey}-`)) return { portal: false };
  const issue = await io.jira.getIssue(issueKey);
  if ((await getTicket(io, issue)).batchId) return { portal: true, ...(await processIssue(io, issueKey)) };
  const batchId = await batchForRequest(io, issue);
  return { portal: true, ...(batchId ? await linkTicket(io, issue, { batchId }) : { linked: false, assessed: 0 }) };
}

export async function linkTicket(io, issue, { batchId, shipmentId }) {
  const ticket = await getTicket(io, issue);
  const batch = await io.kv.get(keys.batch(requireId(batchId, 'The batch id')));
  if (!batch) throw new UserError(`Batch ${batchId} does not exist. Create it on the Cold Tab page first.`);
  if (ticket.batchId && ticket.batchId !== batch.id && Object.keys(ticket.seen).length > 0) {
    throw new UserError(`This ticket already has files assessed for batch ${ticket.batchId}. Open a new ticket for another batch.`);
  }
  ticket.batchId = batch.id;
  if (shipmentId) {
    ticket.shipmentId = requireId(shipmentId, 'The shipment id');
    if (!(await io.kv.get(keys.shipment(ticket.shipmentId)))) {
      await io.kv.set(keys.shipment(ticket.shipmentId), { id: ticket.shipmentId, legs: [], source: 'manual', updatedAt: io.now() });
    }
  }
  await saveTicket(io, ticket);
  await publish(io, ticket, latestFor(await entriesOf(io.kv, batch.id), issue.id));
  return processIssue(io, issue.key);
}

/** Checks legs entered by hand or sent by a feed. Returns them sorted, with ISO times. */
export function validateLegs(legs) {
  if (!Array.isArray(legs) || legs.length > MAX_LEGS) throw new UserError(`A shipment can have up to ${MAX_LEGS} legs.`);
  const clean = legs.map((leg, i) => {
    const name = String(leg?.name ?? '').trim();
    const custodian = String(leg?.custodian ?? '').trim();
    const start = parseTime(leg?.start ?? '');
    const end = parseTime(leg?.end ?? '');
    if (!name || !custodian) throw new UserError(`Leg ${i + 1} needs a name and a custodian.`);
    if (start === null || end === null) throw new UserError(`Leg "${name}": times must be in the form YYYY-MM-DD HH:MM (UTC unless a zone is given).`);
    if (end <= start) throw new UserError(`Leg "${name}" must end after it starts.`);
    return { name: name.slice(0, 80), custodian: custodian.slice(0, 80), start, end };
  }).sort((a, b) => a.start - b.start);
  clean.forEach((leg, i) => {
    if (i > 0 && leg.start < clean[i - 1].end) throw new UserError(`Legs "${clean[i - 1].name}" and "${leg.name}" overlap. Each moment can have one custodian.`);
  });
  return clean.map((l) => ({ ...l, start: new Date(l.start).toISOString(), end: new Date(l.end).toISOString() }));
}

/** Saves a shipment's legs and re-splits custody on every entry of that shipment. The tab is not affected. */
export async function saveShipmentLegs(io, shipmentId, legs, extra = {}) {
  const id = requireId(shipmentId, 'The shipment id');
  const shipment = { ...(await io.kv.get(keys.shipment(id))), ...extra, id, legs: validateLegs(legs), updatedAt: io.now() };
  await io.kv.set(keys.shipment(id), shipment);
  const affected = (await listValues(io.kv, 'entry:')).filter((e) => e.shipmentId === id);
  for (const entry of affected) {
    await io.kv.set(keys.entry(entry.batchId, entry.fileHash), { ...entry, custody: splitByLegs(entry.warmIntervals, legsToMs(shipment.legs)), custodyUpdatedAt: io.now() });
  }
  return shipment;
}

export async function saveTicketLegs(io, issue, legs) {
  const ticket = await getTicket(io, issue);
  if (!ticket.batchId) throw new UserError('Choose a batch for this ticket first.');
  if (!ticket.shipmentId) {
    ticket.shipmentId = `SHP-${issue.key}`;
    await saveTicket(io, ticket);
    for (const entry of (await entriesOf(io.kv, ticket.batchId)).filter((e) => e.issueId === issue.id)) {
      await io.kv.set(keys.entry(entry.batchId, entry.fileHash), { ...entry, shipmentId: ticket.shipmentId });
    }
  }
  await saveShipmentLegs(io, ticket.shipmentId, legs, { source: 'manual' });
}

const TRANSITION = { released: /releas/i, rejected: /reject/i };

/** A named person records the decision with a reason. Nothing is released by a hold without this. */
export async function signOff(io, issue, accountId, { decision, reason }) {
  if (!accountId) throw new UserError('You must be signed in to sign off.');
  if (!TRANSITION[decision]) throw new UserError('Choose a decision: release or reject.');
  const text = String(reason ?? '').trim();
  if (text.length < MIN_REASON) throw new UserError(`Give a reason of at least ${MIN_REASON} characters. It is kept with the decision.`);
  const ticket = await getTicket(io, issue);
  const latest = ticket.batchId ? latestFor(await entriesOf(io.kv, ticket.batchId), issue.id) : null;
  if (!latest) throw new UserError('There is no assessed logger file on this ticket yet, so there is nothing to sign off.');
  const override = (decision === 'released' && latest.verdict.outcome === 'reject') || (decision === 'rejected' && latest.verdict.outcome === 'release');
  ticket.signoff = { decision, reason: text.slice(0, 2000), by: accountId, at: io.now(), auto: false, override, verdict: latest.verdict.outcome, fileHash: latest.fileHash };
  ticket.log.push({ type: 'signed', ...ticket.signoff });
  await saveTicket(io, ticket);
  await publish(io, ticket, latest);
  await io.jira.comment(issue.key, `Cold Tab sign-off: ${decision.toUpperCase()}${override ? ` (overrides the ${latest.verdict.outcome} recommendation)` : ''}. Reason: ${ticket.signoff.reason}`);
  await answerCustomer(io, issue.key, decisionAnswer(ticket.batchId, decision));
  await io.jira.transitionTo(issue.key, TRANSITION[decision]);
  await ensureReport(io, ticket, latest);
}

const latestOf = async (io, issue) => {
  const ticket = await getTicket(io, issue);
  const latest = ticket.batchId ? latestFor(await entriesOf(io.kv, ticket.batchId), issue.id) : null;
  if (!latest) throw new UserError('There is no assessed logger file on this ticket yet.');
  return { ticket, latest };
};

/** Re-runs the stored inputs and keeps the result on the ticket. Changes no number. */
export async function recalculateTicket(io, issue) {
  const { ticket, latest } = await latestOf(io, issue);
  ticket.recalc = { ...(await recalculate(io, latest)), fileHash: latest.fileHash };
  await saveTicket(io, ticket);
  return ticket.recalc;
}

/** Writes the report again, for when Confluence was not ready at sign-off. */
export async function publishReport(io, issue) {
  const { ticket, latest } = await latestOf(io, issue);
  if (!ticket.signoff) throw new UserError('Sign off the decision first; the report records it.');
  return ensureReport(io, ticket, latest, { force: true });
}

function chartOf(readings, profile) {
  // ponytail: plain stride sampling for long files; the highest and lowest readings are always kept.
  const stride = Math.max(1, Math.ceil(readings.length / CHART_POINTS));
  const temps = readings.map((r) => r.c);
  const keep = new Set([readings.length - 1, temps.indexOf(Math.max(...temps)), temps.indexOf(Math.min(...temps))]);
  const multiDay = readings.at(-1).t - readings[0].t > 24 * 3600000;
  return readings
    .filter((_, i) => i % stride === 0 || keep.has(i))
    .flatMap((r) => {
      const label = new Date(r.t).toISOString().slice(multiDay ? 5 : 11, 16).replace('T', ' ');
      return [[label, r.c, 'Temperature'], [label, profile.highC, 'High limit'], [label, profile.lowC, 'Low limit']];
    });
}

/** Everything the ticket panel shows. */
export async function panelView(io, issue) {
  const ticket = await getTicket(io, issue);
  if (!ticket.batchId) {
    const batches = (await listValues(io.kv, 'batch:')).map((b) => ({ id: b.id, productProfileId: b.productProfileId }));
    return { linked: false, batches, shipments: (await listValues(io.kv, 'shipment:')).map((s) => s.id), notice: NOTICE };
  }
  const batch = await io.kv.get(keys.batch(ticket.batchId));
  const entries = await entriesOf(io.kv, ticket.batchId);
  const latest = latestFor(entries, issue.id);
  const shipment = ticket.shipmentId ? await io.kv.get(keys.shipment(ticket.shipmentId)) : null;
  const packed = latest && (await io.kv.get(keys.readings(latest.batchId, latest.fileHash)));
  const profile = latest?.profile ?? (await io.kv.get(keys.profile(batch.productProfileId)));
  return {
    linked: true, notice: NOTICE, state: stateOf(ticket, latest),
    ticket: { issueKey: ticket.issueKey, batchId: ticket.batchId, shipmentId: ticket.shipmentId, signoff: ticket.signoff, errors: ticket.errors.slice(-5) },
    report: ticket.signoff && ticket.report?.decisionAt === ticket.signoff.at ? ticket.report : null,
    recalc: latest && ticket.recalc?.fileHash === latest.fileHash ? ticket.recalc : null,
    batch: { id: batch.id, priorMinutes: batch.priorMinutes ?? 0, priorNote: batch.priorNote ?? '' },
    profile: { name: profile.name, lowC: profile.lowC, highC: profile.highC, version: profile.version, source: profile.source },
    tab: tabOf(batch, entries),
    history: entries.map((e) => ({
      fileHash: e.fileHash, ticketKey: e.ticketKey, filename: e.filename, appliedAt: e.appliedAt, addedMinutes: e.tab.addedMinutes,
      balanceMinutes: e.tab.balanceMinutes, outcome: e.verdict.outcome, mine: e.issueId === issue.id,
    })),
    latest: latest && {
      filename: latest.filename, fileHash: latest.fileHash, source: latest.source, appliedAt: latest.appliedAt, verdict: latest.verdict,
      tab: latest.tab, stats: latest.stats, mktC: latest.mktC, gaps: latest.gaps, custody: latest.custody,
      excursions: latest.excursions.map(({ direction, start, end, minutes, peakC, openStart, openEnd }) => ({ direction, start, end, minutes, peakC, open: openStart || openEnd })),
      engineVersion: latest.engineVersion, profileVersion: latest.profileVersion,
    },
    legs: shipment?.legs ?? [],
    chart: packed ? chartOf(unpackReadings(packed), profile) : [],
  };
}
