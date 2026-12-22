// Intake and ticket logic: turns a logger file into a tab entry and keeps the ticket in step.
import { randomUUID } from 'node:crypto';
import { assess, checkQuality, classifyExcursions, cleanLogger, EngineError, fmtMinutes, judgeAlone, meanKineticTemperature, normalizeReadings, parseLoggerCsv, parseTime, sha256, SHAPES, splitByLegs, stressTest, stressText, totalMs, traceRules, unionIntervals } from '../engine/index.js';
import { hideClosedTickets } from './permission.js';
import { answerCustomer, batchForRequest, decisionAnswer, firstAnswer, unreadableAnswer } from './portal.js';
import { claimPackHtml, ensureReport, recalculate } from './report.js';
import { hasUnassessedFiles, isLoggerFile, needsReview, releaseReview, reviewStatus, revisionOf } from './release-review.js';
import { findingsFor, usesLogger } from './replay.js';
import { checkRouteSafely, correctiveFor, routeName, tabOf } from './routes.js';
import { clearSavedConfirmation, confirmSaved, noteReject, noteRelease } from './savings.js';
import { similarIncidents } from './similar.js';
import { entriesOf, evidenceOf, keys, listValues, NOTICE, packReadings, requireId, unpackReadings, UserError } from './store.js';

export { NOTICE, tabOf };

export async function requireTicketEdit(io, issue) {
  if (!(await io.jira.canEdit(issue.key))) throw new UserError('You must have permission to edit this ticket.');
  return issue;
}

export const MAX_FILE_BYTES = 1024 * 1024;
// ponytail: one stored value per logger file (240 KiB limit). Split by day when real files exceed this.
export const MAX_READINGS = 5000;
const MAX_LEGS = 20;
const CHART_POINTS = 300;
const MIN_REASON = 10;
const MAX_UNIT_REASON = 300;
const UNIT_UNCONFIRMED = 'unit-unconfirmed';

const legsToMs = (legs = []) =>
  legs.map((l) => ({ name: l.name, custodian: l.custodian, start: parseTime(l.start), end: parseTime(l.end) }));

const newTicket = (issue) => ({ issueId: issue.id, issueKey: issue.key, batchId: null, shipmentId: null, seen: {}, errors: [], signoff: null, approver: null, log: [] });

export const getTicket = async (io, issue) => (await io.kv.get(keys.ticket(issue.id))) ?? newTicket(issue);
export const saveTicket = (io, ticket) => io.kv.set(keys.ticket(ticket.issueId), { ...ticket, updatedAt: io.now() });

const stateOf = (ticket, latest, status) => {
  if (!latest) return 'quarantined';
  if (needsReview(status)) return 'review-required';
  return ticket.signoff ? ticket.signoff.decision : 'under-assessment';
};

/** The single-incident comparison and the data-quality checks. Both qualify the verdict and never change it. */
export const insightOf = (assessment, readings, { profile, appliedAt, rawCount, legCount }) => ({
  alone: judgeAlone({ profile, excursions: assessment.excursions, tabOutcome: assessment.verdict.outcome, tabRule: assessment.verdict.rule }),
  quality: checkQuality({ readings, rawCount, appliedAt, gaps: assessment.gaps, excursions: assessment.excursions, custody: assessment.custody, legCount }),
});

/** The decision stress test for a stored entry, against the tab as it was before that file. */
export const stressOf = (entry, readings, batch, before) => stressTest({
  readings, fileHash: entry.fileHash, profile: entry.profile, observed: entry.observed,
  batch: { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes }, entries: before,
});

const checkCount = (count) => {
  if (count > MAX_READINGS) throw new EngineError('too-long', `The file has ${count} readings; the limit is ${MAX_READINGS}. Split it into shorter files.`);
};

function parseFile(bytes, unitConfirmed) {
  try {
    return parseLoggerCsv(bytes, { confirmedUnit: unitConfirmed?.unit });
  } catch (error) {
    checkCount(error.preview?.count); // do not ask a person about a file that would be refused anyway
    throw error;
  }
}

/**
 * Assesses one file for a linked ticket and stores the entry. Safe to call twice for the same file:
 * an entry is keyed by batch and file fingerprint, so a repeat changes nothing.
 * A per-batch lock keeps intake in order. The readings, entry and evidence index commit together.
 */
export async function assessFile(io, { issue, ticket, source, filename, attachmentId = null, bytes, readings, fileHash, observed, logger = null, unitConfirmed = null }) {
  const parsed = bytes ? parseFile(bytes, unitConfirmed) : { fileHash, readings: normalizeReadings(readings) };
  checkCount(parsed.readings.length);
  const lock = keys.evidenceLock(ticket.batchId);
  if (!(await io.kv.tryLock(lock))) throw new UserError('Another file is being assessed for this batch. Try again shortly.');
  try {
    return await commitFile(io, { issue, ticket, source, filename, attachmentId, parsed, rawCount: parsed.rawCount ?? readings?.length ?? null, observed, logger: parsed.logger ?? cleanLogger(logger), unitConfirmed });
  } finally {
    await io.kv.delete(lock);
  }
}

async function commitFile(io, { issue, ticket, source, filename, attachmentId, parsed, rawCount, observed, logger, unitConfirmed }) {
  const batch = await io.kv.get(keys.batch(ticket.batchId));
  const profile = batch && (await io.kv.get(keys.profile(batch.productProfileId)));
  if (!batch || !profile) throw new UserError(`Batch ${ticket.batchId} or its product profile no longer exists.`);
  if (batch.splitAt) throw new EngineError('split', `Batch ${batch.id} was split into ${batch.children.join(', ')}. Link this ticket to the sub-lot the file belongs to.`);

  const entryKey = keys.entry(batch.id, parsed.fileHash);
  const existing = await io.kv.get(entryKey);
  if (existing) return { duplicate: true, entry: existing };

  const shipment = ticket.shipmentId ? await io.kv.get(keys.shipment(ticket.shipmentId)) : null;
  const { index: known, entries } = await evidenceOf(io.kv, batch.id);
  const result = assess({
    readings: parsed.readings, fileHash: parsed.fileHash, profile,
    batch: { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes },
    entries, legs: legsToMs(shipment?.legs), observed,
  });
  if (result.duplicate) return { duplicate: true, entry: await io.kv.get(entryKey) };

  const { duplicate, ...assessment } = result;
  const appliedAt = io.now();
  const entry = {
    ...assessment,
    // A suggestion for a person to confirm. Kept beside the engine result; it never changes the tab or the verdict.
    shapes: classifyExcursions(parsed.readings, assessment.excursions, profile.highC),
    ...insightOf(assessment, parsed.readings, { profile, appliedAt, rawCount, legCount: shipment?.legs?.length ?? 0 }),
    batchId: batch.id, issueId: issue.id, ticketKey: issue.key, shipmentId: ticket.shipmentId,
    source, filename, attachmentId, appliedAt, profile, observed: observed ?? null, logger,
    ...(unitConfirmed && { unitConfirmed }),
  };
  entry.stress = stressOf(entry, parsed.readings, batch, entries);
  const index = { ...known, revision: randomUUID(), files: [...entries.map((e) => e.fileHash), entry.fileHash] };
  await io.kv.commit([
    [keys.readings(batch.id, entry.fileHash), packReadings(parsed.readings)],
    [entryKey, entry],
    [keys.evidence(batch.id), index],
  ]);
  return { duplicate: false, entry, revision: index.revision, findings: index.findings ?? [], unitByPerson: [...entries, entry].some((e) => e.issueId === issue.id && e.unitConfirmed) };
}

export const latestFor = (entries, issueId) => entries.filter((e) => e.issueId === issueId).at(-1) ?? null;

/**
 * The batch tab file by file, with the file that first took it below the review threshold and the one that first
 * overdrew it (the last straw). Overlapping files spend each minute once.
 */
export function tabTimeline(batch, entries) {
  if (!entries.length) return [];
  const below = (balance, profile) => balance < (profile?.holdBelowFraction ?? 0.25) * batch.budgetMinutes;
  const marked = new Set();
  const mark = (balance, profile) => {
    const milestone = balance < 0 ? 'overdrawn' : below(balance, profile) ? 'review-threshold' : null;
    if (!milestone || marked.has(milestone)) return null;
    marked.add(milestone);
    if (milestone === 'overdrawn') marked.add('review-threshold');
    return milestone;
  };
  const prior = batch.priorMinutes ?? 0;
  const rows = prior > 0
    ? [{ ticketKey: null, filename: null, prior: true, addedMinutes: prior, balanceMinutes: batch.budgetMinutes - prior, milestone: mark(batch.budgetMinutes - prior, entries[0].profile) }]
    : [];
  let merged = [];
  let used = prior;
  for (const e of entries) {
    merged = unionIntervals([...merged, ...e.warmIntervals]);
    const nextUsed = prior + Math.round(totalMs(merged) / 60000);
    const balanceMinutes = batch.budgetMinutes - nextUsed;
    rows.push({ ticketKey: e.ticketKey, filename: e.filename, addedMinutes: nextUsed - used, balanceMinutes, milestone: mark(balanceMinutes, e.profile) });
    used = nextUsed;
  }
  return rows;
}

/** Walks the rules again from the stored numbers of the latest file; true when the same rule decides. */
export function reproduces(batch, entries, latest, packed) {
  const before = entries.slice(0, entries.indexOf(latest));
  const earlierWarm = before.some((e) => e.warmIntervals.length > 0) || (batch?.priorMinutes ?? 0) > 0;
  const mktC = latest.mktForRulesC ?? (packed && meanKineticTemperature(packed.c, latest.profile.activationEnergy));
  const rows = traceRules({
    profile: latest.profile, maxC: latest.stats.maxC, minC: latest.stats.minC, tab: latest.tab,
    gaps: latest.gaps, excursions: latest.excursions, mktC: mktC ?? latest.mktC, earlierWarm,
  });
  const decided = rows.find((r) => r.decided);
  const precisionUnknown = mktC == null && latest.mktC === latest.profile.highC && ['mkt-high', 'in-budget'].includes(decided?.rule);
  return { rows, decided, same: precisionUnknown ? null : decided?.rule === latest.verdict.rule };
}

/** What the evidence behind a decision looks like. Missing evidence is unknown, never ok. It never blocks or changes a verdict. */
export function reviewChecklist({ latest, ticket, reproduced, status, findings = [] }) {
  const row = (code, status, message) => ({ code, status, message });
  const quality = latest?.quality;
  const stress = latest?.stress;
  const custody = latest?.custody;
  const signoff = ticket?.signoff;
  return [
    !quality ? row('data-quality', 'unknown', 'No data-quality check is stored for this file.')
      : quality.status === 'clean' ? row('data-quality', 'ok', 'The logger file passed every data-quality check.')
        : row('data-quality', 'attention', `Data quality is ${quality.status}: read the checks before deciding.`),
    !custody ? row('custody', 'unknown', 'No custody split is stored for this file.')
      : custody.notAttributedMinutes > 0 ? row('custody', 'attention', `${fmtMinutes(custody.notAttributedMinutes)} of warm time is not attributed to any custodian.`)
        : row('custody', 'ok', 'All warm time is attributed to a custodian, or there was none.'),
    reproduced == null || !latest ? row('rule-reproduced', 'unknown', 'The rules have not been walked again for this file.')
      : reproduced ? row('rule-reproduced', 'ok', 'Walking the rules again from the stored numbers gives the stored verdict.')
        : row('rule-reproduced', 'attention', 'Walking the rules again does not give the stored verdict. Tell a person.'),
    !stress ? row('stress-test', 'unknown', 'The decision has not been stress-tested.')
      : stress.status === 'firm' ? row('stress-test', 'ok', `The recommendation stands across the ±${stress.toleranceC} °C a logger may be off.`)
        : row('stress-test', 'attention', `An error inside the logger's ±${stress.toleranceC} °C tolerance changes the recommendation.`),
    findings.length ? row('calibration', 'attention', `A logger used on this batch failed a calibration check: ${findings.map((f) => f.logger).join(', ')}.`)
      : latest?.logger ? row('calibration', 'ok', `No calibration finding is recorded for this batch. The file came from logger ${latest.logger}.`)
        : row('calibration', 'unknown', 'No logger serial is recorded for this file, so a failed calibration cannot be traced to it.'),
    needsReview(status) ? row('signed-decision', 'attention', 'Review the current batch evidence before relying on the earlier decision.')
      : signoff && !signoff.auto ? row('signed-decision', 'ok', `A person signed off: ${signoff.decision}.`)
      : signoff ? row('signed-decision', 'attention', 'Closed by rule; no person signed the decision.')
        : row('signed-decision', 'attention', 'No decision is signed yet. A qualified person signs off.'),
  ];
}

const LABELS = ['coldtab-release', 'coldtab-hold', 'coldtab-reject', 'coldtab-data-quality', 'coldtab-override', 'coldtab-used', 'coldtab-scrapped'];

/** The Jira labels a ticket should carry, so filters and boards work without the app. */
export function labelsFor(ticket, latest) {
  const want = [];
  if (latest) want.push(`coldtab-${latest.verdict.outcome}`);
  if (latest?.quality && latest.quality.status !== 'clean') want.push('coldtab-data-quality');
  if (ticket.signoff?.override) want.push('coldtab-override');
  if (ticket.outcome) want.push(`coldtab-${ticket.outcome.outcome}`);
  return { add: want, remove: LABELS.filter((l) => !want.includes(l)) };
}

const ADVISED = { release: 'success', hold: 'moved', reject: 'removed' };
const DECIDED = { released: ['Released', 'success'], held: ['Held', 'moved'], rejected: ['Rejected', 'removed'] };

/** The label and colour of the issue-context lozenge, from stored results only. */
export async function contextLozenge(io, issue) {
  if (!issue?.id) return { label: 'Cold Tab', type: 'default' };
  const ticket = await getTicket(io, { id: String(issue.id), key: issue.key });
  if (!ticket.batchId) return { label: 'Not linked', type: 'default' };
  const [batch, index] = await Promise.all([io.kv.get(keys.batch(ticket.batchId)), io.kv.get(keys.evidence(ticket.batchId))]);
  if (needsReview(reviewStatus(batch, ticket, index))) return { label: 'Review required', type: 'moved' };
  if (ticket.signoff) {
    const [label, type] = DECIDED[ticket.signoff.decision] ?? ['Decided', 'default'];
    return { label, type };
  }
  const latest = latestFor(await entriesOf(io.kv, ticket.batchId), String(issue.id));
  if (!latest) return { label: 'No file yet', type: 'new' };
  const { outcome } = latest.verdict;
  if (outcome === 'release' && latest.stress?.status === 'sensitive') return { label: 'Release, sensitive', type: 'moved' };
  return { label: `${outcome[0].toUpperCase()}${outcome.slice(1)} advised`, type: ADVISED[outcome] };
}

/** Minutes from the file's assessment to the person's decision; null until a person signs off. */
export const decisionMinutes = (ticket, latest) =>
  ticket.signoff && !ticket.signoff.auto && latest ? Math.max(0, Math.round((ticket.signoff.at - latest.appliedAt) / 60000)) : null;

export async function publish(io, ticket, latest) {
  const batch = ticket.batchId ? await io.kv.get(keys.batch(ticket.batchId)) : null;
  const status = reviewStatus(batch, ticket, batch && await io.kv.get(keys.evidence(batch.id)));
  const property = {
    batch: ticket.batchId, state: stateOf(ticket, latest, status), decision: needsReview(status) ? null : ticket.signoff?.decision ?? null, approver: ticket.signoff?.by ?? null,
    override: ticket.signoff?.override ? 'yes' : 'no', outcome: ticket.outcome?.outcome ?? null, parent: batch?.parentId ?? null,
  };
  if (latest) {
    Object.assign(property, {
      verdict: latest.verdict.outcome, rule: latest.verdict.rule,
      balanceMinutes: latest.tab.balanceMinutes, usedMinutes: latest.tab.usedMinutes, budgetMinutes: latest.tab.budgetMinutes,
      quality: latest.quality?.status ?? null, passedAlone: latest.alone?.allPassedAlone ?? null, decisionMinutes: decisionMinutes(ticket, latest),
    });
  }
  await io.jira.setProperty(ticket.issueKey, property);
  await io.jira.setLabels(ticket.issueKey, labelsFor(ticket, latest)).catch((error) => console.warn(`Cold Tab: labels not set on ${ticket.issueKey}: ${error.message}`));
}

const verdictComment = (entry) =>
  `Cold Tab assessed ${entry.filename}: ${entry.verdict.outcome.toUpperCase()} (${entry.verdict.ruleName}). ${entry.verdict.reason} ` +
  `This file added ${fmtMinutes(entry.tab.addedMinutes)} of warm time to batch ${entry.batchId}, which ${entry.tab.balanceMinutes < 0 ? `is now ${fmtMinutes(-entry.tab.balanceMinutes)} over its ${fmtMinutes(entry.tab.budgetMinutes)} budget` : `now has ${fmtMinutes(entry.tab.balanceMinutes)} left of ${fmtMinutes(entry.tab.budgetMinutes)}`}. ` +
  `${entry.unitConfirmed ? `The file states no unit; a person confirmed that its readings are in °C: "${entry.unitConfirmed.reason}". ` : ''}` +
  `${entry.alone?.tabStricter ? `${entry.alone.summary} ` : ''}` +
  `${entry.stress?.status === 'sensitive' ? `${stressText(entry.stress).headline}. ${stressText(entry.stress).lines.join(' ')} ` : ''}` +
  `${entry.quality && entry.quality.status !== 'clean' ? `Data quality: ${entry.quality.checks.filter((c) => c.severity !== 'info').map((c) => c.message).join(' ')} ` : ''}` +
  `${entry.profile?.source?.kind === 'real' ? '' : 'The product limits are sample data, not real product limits. '}${NOTICE}`;

/**
 * Tells the other signed tickets of the batch that their signature no longer covers it: updates the indexed Jira
 * property and leaves one comment for each signature. The comment does not name the file or its ticket, which the
 * reader may not be allowed to open. The evidence is already stored, so a failure here is only logged.
 */
async function tellSignedTickets(io, entry) {
  const [batch, { index, entries }] = await Promise.all([io.kv.get(keys.batch(entry.batchId)), evidenceOf(io.kv, entry.batchId)]);
  for (const issueId of new Set(entries.map((e) => String(e.issueId)))) {
    if (issueId === String(entry.issueId)) continue;
    try {
      const ticket = await io.kv.get(keys.ticket(issueId));
      if (!ticket?.signoff || reviewStatus(batch, ticket, index) !== 'changed') continue;
      await publish(io, ticket, latestFor(entries, issueId));
      const told = keys.told(`signature-${ticket.signoff.at}`, issueId);
      if (ticket.signoff.auto || await io.kv.get(told)) continue;
      const { balanceMinutes } = tabOf(batch, entries);
      await io.jira.comment(ticket.issueKey, `Cold Tab: new evidence arrived on another ticket, so the signed ${ticket.signoff.decision === 'released' ? 'release' : 'rejection'} no longer covers batch ${batch.id}. ` +
        `The batch is now ${balanceMinutes < 0 ? `${fmtMinutes(-balanceMinutes)} over its budget` : `at ${fmtMinutes(balanceMinutes)} left`}. Open the Cold Tab panel, review the new evidence and sign again. The earlier signature is kept as history. ${NOTICE}`);
      await io.kv.set(told, io.now());
    } catch (error) {
      console.warn(`Cold Tab: ticket ${issueId} was not told about new evidence: ${error.message}`);
    }
  }
}

/** Records a new entry on its ticket: clears any earlier sign-off, auto-closes trivial releases, tells Jira. */
async function record(io, ticket, entry, { revision, findings, unitByPerson }) {
  if (ticket.signoff && !ticket.signoff.auto) ticket.previousSignoff = ticket.signoff;
  // Keep a previously made human decision visible as historical evidence, including when a new file auto-closes.
  // A release the logger's own error could overturn, or on a batch with a calibration finding, is never closed by rule.
  // Nor is a ticket with a file whose unit rests on a person's word.
  ticket.signoff = !ticket.previousSignoff && entry.verdict.autoClose && entry.stress?.status !== 'sensitive' && !findings.length && !unitByPerson
    ? { decision: 'released', auto: true, by: null, at: io.now(), override: false, fileHash: entry.fileHash,
        evidence: { revision }, reason: `Released by rule: ${entry.verdict.reason}` }
    : null;
  ticket.outcome = null;
  await clearSavedConfirmation(io, ticket.batchId, ticket.issueKey);
  ticket.log.push({ at: io.now(), type: 'assessed', fileHash: entry.fileHash, outcome: entry.verdict.outcome, rule: entry.verdict.rule });
  await saveTicket(io, ticket);
  await publish(io, ticket, entry);
  await io.jira.comment(ticket.issueKey, verdictComment(entry));
  await answerCustomer(io, ticket.issueKey, firstAnswer(entry, Boolean(ticket.signoff?.auto)));
  await ensureReport(io, ticket, entry); // only a release closed by rule has a decision to report here
  if (ticket.signoff?.decision === 'released') await noteRelease(io, ticket, entry);
  await checkRouteSafely(io, entry.shipmentId);
  await tellSignedTickets(io, entry).catch((error) => console.warn(`Cold Tab: signed tickets of ${entry.batchId} were not told about new evidence: ${error.message}`));
}

/** Assesses data that did not arrive as an attachment (a feed or sample data) and records it on the ticket. */
export async function assessData(io, issue, file) {
  const ticket = await getTicket(io, issue);
  const { duplicate, entry, ...evidence } = await assessFile(io, { issue, ticket, ...file });
  if (!duplicate) await record(io, ticket, entry, evidence);
  return { duplicate, entry };
}

const CLAIMED = 'pending';

/** Assesses one attachment and brings its ticket up to date. Returns false when the file was already counted. */
async function assessAttachment(io, { issue, ticket, attachment, bytes, unitConfirmed }) {
  const { duplicate, entry, ...evidence } = await assessFile(io, { issue, ticket, source: 'attachment', filename: attachment.filename, attachmentId: attachment.id, bytes, unitConfirmed });
  // Another run may just have recorded this file, so a repeat must not save an older copy of the ticket.
  const current = duplicate ? await getTicket(io, issue) : ticket;
  current.seen[attachment.id] = entry.fileHash;
  current.errors = current.errors.filter((e) => e.attachmentId !== attachment.id);
  if (!duplicate) {
    await record(io, current, entry, evidence);
    return true;
  }
  await saveTicket(io, current);
  if (entry.ticketKey !== issue.key) {
    await io.jira.comment(issue.key, `Cold Tab: ${attachment.filename} was already counted for batch ${entry.batchId} on ${entry.ticketKey}. It was not counted again.`);
  }
  return false;
}

/**
 * Assesses every logger file on a linked ticket that has not been seen yet.
 * Jira sends one event per attached file, so two runs can overlap. Each run reads the ticket again and claims a
 * file before working on it, and the other run then skips it. `retryClaimed` (the "Check attachments now"
 * button) takes over a claim left behind by a run that died.
 * ponytail: a claim is a read then a write, not an atomic step; two runs inside those few milliseconds can
 * still both handle one file. The tab is safe either way (an entry is stored once per file); only a comment
 * could repeat.
 */
export async function processIssue(io, issueKey, { retryClaimed = false } = {}) {
  const issue = await io.jira.getIssue(issueKey);
  let ticket = await getTicket(io, issue);
  if (!ticket.batchId) return { linked: false, assessed: 0 };
  const unseen = (t, a) => !t.seen[a.id] || (retryClaimed && t.seen[a.id] === CLAIMED);
  let assessed = 0;
  for (const attachment of issue.attachments.filter((a) => isLoggerFile(a) && unseen(ticket, a))) {
    ticket = await getTicket(io, issue);
    if (!unseen(ticket, attachment)) continue;
    ticket.seen[attachment.id] = CLAIMED;
    await saveTicket(io, ticket);
    try {
      if (attachment.size > MAX_FILE_BYTES) {
        throw new EngineError('too-big', `The file is larger than ${MAX_FILE_BYTES / 1024} KB. Split it into shorter files.`);
      }
      const bytes = await io.jira.download(attachment.id);
      if (await assessAttachment(io, { issue, ticket, attachment, bytes })) assessed += 1;
    } catch (error) {
      if (!(error instanceof EngineError)) {
        // Not a fault in the file: give the claim back so the next event or the button tries again.
        delete ticket.seen[attachment.id];
        await saveTicket(io, ticket);
        throw error;
      }
      ticket.seen[attachment.id] = 'error';
      ticket.errors.push({
        at: io.now(), filename: attachment.filename, code: error.code, message: error.message,
        ...(error.code === UNIT_UNCONFIRMED && { attachmentId: attachment.id, fileHash: error.fileHash, preview: error.preview }),
      });
      await saveTicket(io, ticket);
      await io.jira.comment(issue.key, `Cold Tab could not read ${attachment.filename}. ${error.message}`);
      await answerCustomer(io, issue.key, unreadableAnswer(attachment.filename));
    }
  }
  return { linked: true, assessed };
}

/**
 * A person states that one attached file with no header row is in °C, and says how they know. The file is then assessed
 * like any other. Only the exact file the person was shown is accepted.
 */
export async function confirmUnit(io, issue, accountId, { attachmentId, fileHash, reason }) {
  if (!accountId) throw new UserError('You must be signed in to confirm the unit.');
  await requireTicketEdit(io, issue);
  const text = String(reason ?? '').trim();
  if (text.length < MIN_REASON || text.length > MAX_UNIT_REASON) throw new UserError(`Say how you know the readings are in °C, in ${MIN_REASON} to ${MAX_UNIT_REASON} characters. It is kept with the file.`);
  const changed = () => new UserError('The file on this ticket changed. Reload the panel and try again.');
  const asked = (t) => t.errors.some((e) => e.code === UNIT_UNCONFIRMED && e.attachmentId === attachmentId && e.fileHash === fileHash);
  const before = await getTicket(io, issue);
  if (!asked(before)) {
    if (fileHash && before.seen[attachmentId] === fileHash) return; // confirmed already
    throw changed();
  }
  const attachment = (await io.jira.getIssue(issue.key)).attachments.find((a) => a.id === attachmentId);
  if (!attachment) throw new UserError('This file is no longer attached to the ticket. Attach it again.');
  const bytes = await io.jira.download(attachment.id);
  if (sha256(bytes) !== fileHash) throw changed();
  const ticket = await getTicket(io, issue);
  if (ticket.batchId !== before.batchId) throw changed();
  await assessAttachment(io, { issue, ticket, attachment, bytes, unitConfirmed: { unit: 'C', by: accountId, at: io.now(), reason: text } });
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
  if (batch.splitAt) throw new UserError(`Batch ${batch.id} was split into ${batch.children.join(', ')}. Choose one of the sub-lots.`);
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
  // A shipment that just got its route may complete a repeat pattern on that route.
  if (affected.length) await checkRouteSafely(io, id);
  return shipment;
}

/** Origin and destination typed by a person. Both or neither. */
export function cleanRoute({ origin, destination } = {}) {
  const o = String(origin ?? '').trim().slice(0, 80);
  const d = String(destination ?? '').trim().slice(0, 80);
  if (Boolean(o) !== Boolean(d)) throw new UserError('Give both the origin and the destination, or neither.');
  return o ? { origin: o, destination: d } : {};
}

export async function saveTicketLegs(io, issue, legs, route = {}) {
  const ticket = await getTicket(io, issue);
  if (!ticket.batchId) throw new UserError('Choose a batch for this ticket first.');
  if (!ticket.shipmentId) {
    ticket.shipmentId = `SHP-${issue.key}`;
    await saveTicket(io, ticket);
    for (const entry of (await entriesOf(io.kv, ticket.batchId)).filter((e) => e.issueId === issue.id)) {
      await io.kv.set(keys.entry(entry.batchId, entry.fileHash), { ...entry, shipmentId: ticket.shipmentId });
    }
  }
  await saveShipmentLegs(io, ticket.shipmentId, legs, { ...cleanRoute(route), source: 'manual' });
}

const TRANSITION = { released: /releas/i, rejected: /reject/i };

/** A named person records the decision with a reason. Nothing is released by a hold without this. */
export async function signOff(io, issue, accountId, { decision, reason, evidenceRevision }) {
  if (!accountId) throw new UserError('You must be signed in to sign off.');
  await requireTicketEdit(io, issue);
  if (!TRANSITION[decision]) throw new UserError('Choose a decision: release or reject.');
  const text = String(reason ?? '').trim();
  if (text.length < MIN_REASON) throw new UserError(`Give a reason of at least ${MIN_REASON} characters. It is kept with the decision.`);
  const ticket = await getTicket(io, issue);
  const batch = ticket.batchId && await io.kv.get(keys.batch(ticket.batchId));
  if (batch?.splitAt) throw new UserError('This batch was split. Review and sign off on the relevant sub-lot.');
  const { index, entries } = batch ? await evidenceOf(io.kv, batch.id) : { index: null, entries: [] };
  const latest = latestFor(entries, issue.id);
  if (!latest) throw new UserError('There is no assessed logger file on this ticket yet, so there is nothing to sign off.');
  if (hasUnassessedFiles(await io.jira.getIssue(issue.key), ticket)) throw new UserError('Check the logger attachments before signing off. Every attached logger file needs a result.');
  const { approver } = ticket;
  if (approver?.accountId) {
    const { defaultApprover } = (await io.kv.get(keys.settings)) ?? {};
    if (accountId !== approver.accountId && accountId !== defaultApprover?.accountId) {
      throw new UserError(`Only the approver for this ticket${approver.name ? `, ${approver.name},` : ''} or the default approver can sign off.`);
    }
  }
  const revision = revisionOf(index);
  if ((evidenceRevision != null && evidenceRevision !== revision) || revisionOf(await io.kv.get(keys.evidence(batch.id))) !== revision) {
    throw new UserError('The batch evidence changed while you were reviewing it. Reload the panel and review the new files before signing.');
  }
  const tab = tabOf(batch, entries);
  const override = decision === 'released'
    ? tab.balanceMinutes < 0 || entries.some((entry) => entry.verdict.outcome === 'reject')
    : latest.verdict.outcome === 'release';
  if (ticket.signoff && !ticket.signoff.auto) ticket.previousSignoff = ticket.signoff;
  ticket.signoff = { decision, reason: text.slice(0, 2000), by: accountId, at: io.now(), auto: false, override, verdict: latest.verdict.outcome, fileHash: latest.fileHash,
    evidence: { revision, fileCount: entries.length, balanceMinutes: tab.balanceMinutes },
    approverSource: approver?.accountId ? (accountId === approver.accountId ? approver.source : 'default') : 'none' };
  ticket.outcome = null;
  await clearSavedConfirmation(io, ticket.batchId, ticket.issueKey);
  ticket.log.push({ type: 'signed', ...ticket.signoff });
  await saveTicket(io, ticket);
  await publish(io, ticket, latest);
  await io.jira.comment(issue.key, `Cold Tab sign-off: ${decision.toUpperCase()}${override ? ' (overrides a recommendation on the batch evidence)' : ''}. Reviewed ${entries.length} logger file(s). Reason: ${ticket.signoff.reason}`);
  await answerCustomer(io, issue.key, decisionAnswer(ticket.batchId, decision));
  await io.jira.transitionTo(issue.key, TRANSITION[decision]);
  await ensureReport(io, ticket, latest);
  if (decision === 'released') await noteRelease(io, ticket, latest);
  else await noteReject(io, ticket.batchId);
}

const OUTCOMES = { used: 'Used', scrapped: 'Scrapped' };

/**
 * What happened to the goods after the decision. A released batch that was scrapped anyway is taken off the
 * saved-loss figure; one that was used confirms it.
 */
export async function recordOutcome(io, issue, accountId, { outcome, note }) {
  if (!accountId) throw new UserError('You must be signed in to record what happened to the batch.');
  await requireTicketEdit(io, issue);
  if (!OUTCOMES[outcome]) throw new UserError('Choose what happened: used or scrapped.');
  const { ticket, latest } = await latestOf(io, issue);
  if (!ticket.signoff) throw new UserError('Sign off the decision first, then record what happened to the batch.');
  const [batch, index] = await Promise.all([io.kv.get(keys.batch(ticket.batchId)), io.kv.get(keys.evidence(ticket.batchId))]);
  if (needsReview(reviewStatus(batch, ticket, index))) throw new UserError('The batch evidence needs fresh sign-off before recording an outcome.');
  if (outcome === 'used' && ticket.signoff.decision !== 'released') throw new UserError('A rejected batch cannot be recorded as used.');
  const text = String(note ?? '').trim().slice(0, 500);
  ticket.outcome = { outcome, note: text, by: accountId, at: io.now(), fileHash: latest.fileHash };
  ticket.log.push({ type: 'outcome', ...ticket.outcome });
  await saveTicket(io, ticket);
  await publish(io, ticket, latest);
  if (ticket.signoff.decision === 'released') {
    if (outcome === 'scrapped') await noteReject(io, ticket.batchId);
    else await confirmSaved(io, ticket.batchId, issue.key);
  }
  await io.jira.comment(issue.key, `Cold Tab: batch ${ticket.batchId} was ${outcome} after the ${ticket.signoff.decision === 'released' ? 'release' : 'rejection'}.${text ? ` Note: ${text}` : ''}`);
  return ticket.outcome;
}

/**
 * The logger that made this ticket's file, so a failed calibration can be traced to it. Changes no number. On a batch
 * with a finding for that logger it does change what the evidence means, so earlier signatures need a fresh look.
 */
export async function setLogger(io, issue, accountId, { serial, fileHash }) {
  const logger = cleanLogger(serial);
  if (!logger) throw new UserError('A logger serial has 2 to 40 letters, digits, dots, dashes, slashes or underscores.');
  const { batchId } = await getTicket(io, issue);
  const lock = batchId && keys.evidenceLock(batchId);
  if (!lock || !(await io.kv.tryLock(lock))) throw new UserError(lock ? 'Another file is being assessed for this batch. Try again shortly.' : 'Choose a batch for this ticket first.');
  try {
    const entryKey = keys.entry(batchId, String(fileHash));
    const entry = await io.kv.get(entryKey);
    if (entry?.issueId !== issue.id) throw new UserError('The file on this ticket changed. Reload the panel and try again.');
    const from = entry.logger ?? null;
    if (from === logger) return;
    const next = { ...entry, logger, loggerLog: [...(entry.loggerLog ?? []), { at: io.now(), by: accountId, from, to: logger }] };
    const writes = [[entryKey, next]];
    // Sub-lots inherit warm time from this file, so a finding on them is affected too.
    for (let ids = [batchId]; ids.length;) {
      const found = await Promise.all(ids.map(async (id) => ({ batch: await io.kv.get(keys.batch(id)), index: await io.kv.get(keys.evidence(id)) })));
      for (const [i, { index }] of found.entries()) {
        if (index?.findings?.some((f) => usesLogger(entry, f) || usesLogger(next, f))) writes.push([keys.evidence(ids[i]), { ...index, revision: randomUUID() }]);
      }
      ids = found.flatMap(({ batch }) => batch?.children ?? []);
    }
    await io.kv.commit(writes);
  } finally {
    await io.kv.delete(lock);
  }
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

/**
 * Saves a claim pack in Confluence: the chart, the handover times and the verdict, aimed at the custodian who
 * had the goods for most of the warm time. A person decides whether to send it.
 */
export async function createClaimPack(io, issue) {
  const { ticket, latest } = await latestOf(io, issue);
  const [target] = [...latest.custody.perLeg].sort((a, b) => b.minutes - a.minutes);
  if (!target || target.minutes <= 0) {
    throw new UserError('No warm time is attributed to a custodian, so there is nothing to claim. Enter the handover times first.');
  }
  const settings = (await io.kv.get(keys.settings)) ?? {};
  if (!settings.reportSpaceId) throw new UserError('No Confluence space is chosen for reports. A Jira admin can choose one in Cold Tab settings.');
  const shipment = ticket.shipmentId ? await io.kv.get(keys.shipment(ticket.shipmentId)) : null;
  const packed = await io.kv.get(keys.readings(latest.batchId, latest.fileHash));
  const jiraUrl = await io.jira.baseUrl().catch(() => null);
  const title = `Cold Tab claim pack: ${issue.key}, ${target.custodian} (${new Date(io.now()).toISOString().slice(0, 16).replace('T', ' ')} UTC)`;
  const body = claimPackHtml({ ticket, entry: latest, shipment, readings: packed ? unpackReadings(packed) : [], target, jiraUrl });
  let page;
  try {
    page = await io.confluence.createPage({ spaceId: settings.reportSpaceId, title, body });
  } catch (error) {
    console.warn(`Cold Tab: claim pack for ${issue.key} was not saved: ${error.message}`);
    throw new UserError('The claim pack could not be saved in Confluence. Check that Cold Tab is connected to Confluence on this site.');
  }
  ticket.claimPack = { title, url: page.url, custodian: target.custodian, minutes: target.minutes, fileHash: latest.fileHash, at: io.now() };
  await saveTicket(io, ticket);
  await io.jira.link(issue.key, page.url, title).catch((error) => console.warn(`Cold Tab: could not link the claim pack to ${issue.key}: ${error.message}`));
  await io.jira.comment(issue.key, `Cold Tab saved a claim pack for ${target.custodian} (${fmtMinutes(target.minutes)} of warm time while they had the goods):`, { text: title, href: page.url });
  return ticket.claimPack;
}

function chartOf(readings, profile) {
  // ponytail: plain stride sampling for long files; the highest and lowest readings are always kept.
  const stride = Math.max(1, Math.ceil(readings.length / CHART_POINTS));
  const temps = readings.map((r) => r.c);
  const keep = new Set([readings.length - 1, temps.indexOf(Math.max(...temps)), temps.indexOf(Math.min(...temps))]);
  const span = readings.at(-1).t - readings[0].t;
  const multiDay = span > 24 * 3600000;
  // At exactly 24 h the first and last reading share a clock time, and the chart would join them.
  const nextDay = (r) => (span === 24 * 3600000 && r === readings.at(-1) ? ' +1d' : '');
  return readings
    .filter((_, i) => i % stride === 0 || keep.has(i))
    .flatMap((r) => {
      const label = new Date(r.t).toISOString().slice(multiDay ? 5 : 11, 16).replace('T', ' ') + nextDay(r);
      return [[label, r.c, 'Temperature'], [label, profile.highC, 'High limit'], [label, profile.lowC, 'Low limit']];
    });
}

/** Everything the ticket panel shows. */
export async function panelView(io, issue) {
  const ticket = await getTicket(io, issue);
  if (!ticket.batchId) {
    const batches = (await listValues(io.kv, 'batch:')).filter((b) => !b.splitAt).map((b) => ({ id: b.id, productProfileId: b.productProfileId }));
    return { linked: false, batches, shipments: (await listValues(io.kv, 'shipment:')).map((s) => s.id), notice: NOTICE };
  }
  const batch = await io.kv.get(keys.batch(ticket.batchId));
  const evidence = await evidenceOf(io.kv, ticket.batchId);
  const { entries } = evidence;
  const latest = latestFor(entries, issue.id);
  const tab = tabOf(batch, entries);
  const review = releaseReview(batch, ticket, evidence, tab);
  review.newFiles = (await Promise.all(review.newFiles.map(async (file) =>
    file.ticketKey === issue.key || await io.jira.visibleToUser(file.ticketKey) ? file : null))).filter(Boolean);
  const findings = (await findingsFor(io, batch, evidence.index, latest?.fileHash)).map(({ id, ...f }) => f);
  const shipment = ticket.shipmentId ? await io.kv.get(keys.shipment(ticket.shipmentId)) : null;
  const packed = latest && (await io.kv.get(keys.readings(latest.batchId, latest.fileHash)));
  const profile = latest?.profile ?? (await io.kv.get(keys.profile(batch.productProfileId)));
  const reportAt = (ticket.signoff ?? ticket.previousSignoff)?.at;
  const report = reportAt == null ? null : await io.kv.get(keys.report(ticket.issueId, reportAt)) ?? (ticket.report?.decisionAt === reportAt ? ticket.report : null);
  // A file assessed before shapes, the single-incident comparison or the quality checks existed gets them the first time its ticket is opened.
  if (latest && packed && (!latest.shapes || !latest.alone || !latest.quality || !latest.stress)) {
    const readings = unpackReadings(packed);
    latest.stress ??= stressOf(latest, readings, batch, entries.slice(0, entries.indexOf(latest)));
    latest.shapes ??= classifyExcursions(readings, latest.excursions, latest.profile.highC);
    if (!latest.alone || !latest.quality) {
      Object.assign(latest, insightOf(latest, readings, { profile: latest.profile, appliedAt: latest.appliedAt, rawCount: null, legCount: shipment?.legs?.length ?? 0 }));
    }
    await io.kv.set(keys.entry(latest.batchId, latest.fileHash), latest);
  }
  const corrective = await correctiveFor(io, shipment);
  // A question about a unit stays until it is answered or its file is removed from the ticket.
  const attached = ticket.errors.some((e) => e.code === UNIT_UNCONFIRMED) ? (await io.jira.getIssue(issue.key)).attachments.map((a) => a.id) : [];
  const errors = ticket.errors.filter((e, i, all) => (e.code === UNIT_UNCONFIRMED ? attached.includes(e.attachmentId) : i >= all.length - 5));
  const similar = latest ? similarIncidents(latest, await listValues(io.kv, 'entry:'), await listValues(io.kv, 'shipment:')) : null;
  return hideClosedTickets(io, {
    linked: true, notice: NOTICE, state: stateOf(ticket, latest, review.status), review,
    ticket: { issueKey: ticket.issueKey, batchId: ticket.batchId, shipmentId: ticket.shipmentId, signoff: ticket.signoff, errors, approver: ticket.approver ?? null,
      outcome: ticket.outcome ?? null, decisionMinutes: decisionMinutes(ticket, latest) },
    report,
    recalc: latest && ticket.recalc?.fileHash === latest.fileHash ? ticket.recalc : null,
    batch: { id: batch.id, priorMinutes: batch.priorMinutes ?? 0, priorNote: batch.priorNote ?? '', parentId: batch.parentId ?? null, children: batch.children ?? [] },
    profile: { name: profile.name, lowC: profile.lowC, highC: profile.highC, version: profile.version, source: profile.source, allowance: profile.allowance ?? 'cumulative', notes: profile.notes ?? '' },
    tab, findings,
    timeline: tabTimeline(batch, entries),
    checklist: reviewChecklist({ latest, ticket, status: review.status, findings, reproduced: latest ? reproduces(batch, entries, latest, packed).same : undefined }),
    history: entries.map((e) => ({
      fileHash: e.fileHash, ticketKey: e.ticketKey, filename: e.filename, appliedAt: e.appliedAt, addedMinutes: e.tab.addedMinutes,
      balanceMinutes: e.tab.balanceMinutes, outcome: e.verdict.outcome, mine: e.issueId === issue.id,
    })),
    latest: latest && {
      filename: latest.filename, logger: latest.logger ?? null, unitConfirmed: latest.unitConfirmed ?? null, fileHash: latest.fileHash, source: latest.source, appliedAt: latest.appliedAt, verdict: latest.verdict,
      tab: latest.tab, stats: latest.stats, mktC: latest.mktC, gaps: latest.gaps, custody: latest.custody,
      excursions: latest.excursions.map(({ direction, start, end, minutes, peakC, openStart, openEnd }, i) => {
        const shape = latest.shapes?.[i] ?? null;
        return { direction, start, end, minutes, peakC, open: openStart || openEnd, shape, shapeLabel: shape && SHAPES[shape].label, cause: shape && SHAPES[shape].cause };
      }),
      engineVersion: latest.engineVersion, profileVersion: latest.profileVersion,
      alone: latest.alone, quality: latest.quality, stress: latest.stress ? { ...latest.stress, ...stressText(latest.stress) } : null,
    },
    legs: shipment?.legs ?? [],
    route: shipment?.origin && shipment?.destination ? { origin: shipment.origin, destination: shipment.destination, name: routeName(shipment) } : null,
    corrective: corrective && { issueKey: corrective.issueKey, route: corrective.route, team: corrective.team },
    similar,
    claimPack: latest && ticket.claimPack?.fileHash === latest.fileHash ? ticket.claimPack : null,
    chart: packed ? chartOf(unpackReadings(packed), profile) : [],
  });
}
