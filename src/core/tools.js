// What a Rovo agent or an MCP client can ask. Every answer is read from stored results: nothing here is
// calculated by a language model, and nothing here changes a verdict, a tab or a sign-off.
import { fmtMinutes, LOGGER_TOLERANCE, STRESS_METHOD, stressText } from '../engine/index.js';
import { recheckLogger } from './calibration.js';
import { dispatchPlan } from './dispatch.js';
import { latestFor, panelView, reproduces, tabOf, tabTimeline } from './intake.js';
import { hideClosedTickets } from './permission.js';
import { preShipCheck, routeStats } from './routes.js';
import { entriesOf, keys, listValues, NOTICE, UserError } from './store.js';

const ISSUE_KEY = /^[A-Z][A-Z0-9_]{1,9}-[1-9]\d{0,8}$/;
const MAX_ROWS = 20;
const iso = (ms) => new Date(ms).toISOString();
/** A duration as a number and as words. Long ones also carry plain minutes, so a quote matches the panel either way. */
const span = (minutes) => {
  const size = Math.abs(minutes);
  return { minutes, text: size >= 60 ? `${fmtMinutes(size)} (${size} minutes)` : fmtMinutes(size) };
};
const sourceOf = (source) => (source?.kind === 'real' ? { kind: 'real', title: source.title, url: source.url, quote: source.quote ?? null } : { kind: 'sample', note: 'Sample data, not real product limits.' });
const allowanceOf = (profile) => (profile.allowance === 'one-time'
  ? { kind: 'one-time', meaning: 'A single excursion is allowed, just before use. A second one holds the batch.', notes: profile.notes || null }
  : { kind: 'cumulative', meaning: 'Every excursion is taken from one running budget.', notes: profile.notes || null });
const missing = (message) => ({ found: false, message, notice: NOTICE });

/** The stored assessment of one deviation ticket. The caller must be allowed to see the ticket. */
export async function assessExcursion(io, { issueKey }) {
  const key = String(issueKey ?? '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return missing('Give the key of a deviation ticket, for example COLD-2.');
  // One answer for "does not exist" and "not allowed", so the tool cannot be used to probe for tickets.
  if (!(await io.jira.visibleToUser(key))) return missing(`Ticket ${key} does not exist or you are not allowed to see it.`);
  const view = await panelView(io, await io.jira.getIssue(key));
  if (!view.linked) return missing(`Ticket ${key} is not linked to a batch yet. Choose the batch in the Cold Tab panel on the ticket.`);
  const { latest, ticket, tab } = view;
  const base = {
    found: true, issueKey: key, batchId: ticket.batchId, shipmentId: ticket.shipmentId, state: view.state,
    product: { name: view.profile.name, safeRangeC: { low: view.profile.lowC, high: view.profile.highC }, limitsSource: sourceOf(view.profile.source), allowance: allowanceOf(view.profile) },
    batchTabNow: { budget: span(tab.budgetMinutes), used: span(tab.usedMinutes), left: span(tab.balanceMinutes), overdrawn: tab.balanceMinutes < 0 },
    releaseReview: {
      status: view.review.status, filesNow: view.review.fileCount,
      lastSigned: view.review.signed && { files: view.review.signed.fileCount, left: span(view.review.signed.balanceMinutes) },
      newFileCount: view.review.newFileCount, visibleNewFiles: view.review.newFiles,
      holdRecommendations: view.review.holdCount, rejectRecommendations: view.review.rejectCount,
      historicalDecision: view.review.previous?.decision ?? null,
    },
    notice: NOTICE,
  };
  if (!latest) {
    return { ...base, assessed: false, message: 'No logger file has been assessed on this ticket yet. Attach the logger CSV file to the ticket.', fileErrors: ticket.errors.map((e) => `${e.filename}: ${e.message}`) };
  }
  return {
    ...base, assessed: true,
    recommendation: { outcome: latest.verdict.outcome, rule: latest.verdict.rule, ruleName: latest.verdict.ruleName, reason: latest.verdict.reason },
    file: { name: latest.filename, assessedAt: iso(latest.appliedAt), readings: latest.stats.count, firstReadingAt: iso(latest.stats.firstAt), lastReadingAt: iso(latest.stats.lastAt), gapsInData: latest.gaps.length,
      ...(latest.unitConfirmed && { unitConfirmed: { unit: latest.unitConfirmed.unit, byAccountId: latest.unitConfirmed.by, at: iso(latest.unitConfirmed.at), reason: latest.unitConfirmed.reason } }) },
    warmTime: { addedByThisFile: span(latest.tab.addedMinutes), usedAfterThisFile: span(latest.tab.usedMinutes), leftAfterThisFile: span(latest.tab.balanceMinutes), budget: span(latest.tab.budgetMinutes), overdrawn: latest.tab.balanceMinutes < 0 },
    temperatures: { lowestC: latest.stats.minC, highestC: latest.stats.maxC, meanKineticC: latest.mktC },
    excursions: latest.excursions.map((x) => ({ direction: x.direction === 'warm' ? 'above range' : 'below range', from: iso(x.start), to: iso(x.end), ...span(x.minutes), peakC: x.peakC })),
    custody: {
      perLeg: latest.custody.perLeg.map((l) => ({ leg: l.name, custodian: l.custodian, warm: span(l.minutes) })),
      notAttributed: span(latest.custody.notAttributedMinutes),
    },
    decision: view.review.status === 'current' || view.review.status === 'automatic'
      ? { decision: ticket.signoff.decision, closedByRule: Boolean(ticket.signoff.auto), byAccountId: ticket.signoff.by, at: iso(ticket.signoff.at), reason: ticket.signoff.reason, overridesRecommendation: Boolean(ticket.signoff.override) }
      : null,
    approver: ticket.approver
      ? {
        accountId: ticket.approver.accountId, name: ticket.approver.name,
        chosenBy: { 'page-owner': 'owner of the product procedure page, from the Teamwork Graph', default: 'default approver in Cold Tab settings', none: 'nobody: anyone who can edit the ticket may sign off' }[ticket.approver.source],
        procedurePage: ticket.approver.page ? { title: ticket.approver.page.title, url: ticket.approver.page.url } : null,
        note: ticket.approver.note,
      }
      : null,
    decisionNeeded: view.review.status === 'current' ? null : view.review.status === 'split'
      ? 'Review the relevant sub-lot.' : 'A qualified person must sign off on the current batch evidence in the Cold Tab panel before a protected release transition.',
    report: view.report?.published ? { title: view.report.title, url: view.report.url } : null,
    judgedAlone: aloneOf(latest.alone),
    dataQuality: qualityOf(latest.quality),
    outcomeAfterDecision: ticket.outcome ? { outcome: ticket.outcome.outcome, at: iso(ticket.outcome.at), note: ticket.outcome.note || null } : null,
    repeatable: { engineVersion: latest.engineVersion, profileVersion: latest.profileVersion, fileFingerprint: latest.fileHash },
  };
}

const aloneOf = (alone) => (alone
  ? {
    summary: alone.summary, everyIncidentPassedAlone: alone.allPassedAlone, tabIsStricter: alone.tabStricter,
    incidents: alone.each.map((x) => ({ from: iso(x.start), ...span(x.minutes), peakC: x.peakC, aloneWouldBe: x.outcome, why: x.why })),
  }
  : null);
const qualityOf = (quality) => (quality
  ? { status: quality.status, checks: quality.checks.map((c) => ({ check: c.code, severity: c.severity, message: c.message })) }
  : null);

const stressView = (s) => (s
  ? {
    status: s.status, headline: stressText(s).headline, findings: stressText(s).lines, whatWouldSettleIt: stressText(s).settle, toleranceC: s.toleranceC, toleranceSource: LOGGER_TOLERANCE.url,
    changesIfWarmerByC: s.warmer?.offsetC ?? null, changesIfColderByC: s.colder ? -s.colder.offsetC : null,
    ifMissingTimeWasWarm: s.gapsWarm ? { missing: span(s.gapsWarm.missingMinutes), left: span(s.gapsWarm.balanceMinutes), overdrawn: s.gapsWarm.overdrawn } : null,
    method: STRESS_METHOD,
  }
  : null);

/**
 * Walks the nine verdict rules in order for the ticket's latest file, from stored numbers, and shows which
 * matched first. The walk is checked against the stored verdict, so a mismatch is reported, never hidden.
 */
export async function explainVerdict(io, { issueKey }) {
  const key = String(issueKey ?? '').trim().toUpperCase();
  if (!ISSUE_KEY.test(key)) return missing('Give the key of a deviation ticket, for example COLD-2.');
  if (!(await io.jira.visibleToUser(key))) return missing(`Ticket ${key} does not exist or you are not allowed to see it.`);
  const issue = await io.jira.getIssue(key);
  const view = await panelView(io, issue);
  if (!view.linked) return missing(`Ticket ${key} is not linked to a batch yet. Choose the batch in the Cold Tab panel on the ticket.`);
  const entries = await entriesOf(io.kv, view.ticket.batchId);
  const latest = latestFor(entries, issue.id);
  if (!latest) return missing(`No logger file has been assessed on ${key} yet, so there is no verdict to explain.`);
  const [batch, packed] = await Promise.all([io.kv.get(keys.batch(latest.batchId)), io.kv.get(keys.readings(latest.batchId, latest.fileHash))]);
  const { rows, decided, same } = reproduces(batch, entries, latest, packed);
  return {
    found: true, issueKey: key, batchId: latest.batchId, file: latest.filename,
    recommendation: { outcome: latest.verdict.outcome, rule: latest.verdict.rule, ruleName: latest.verdict.ruleName, reason: latest.verdict.reason },
    howRulesWork: 'Nine rules are checked in a fixed order. The first one that matches gives the recommendation; the rules after it are not reached.',
    rules: rows.map((r, i) => ({
      step: i + 1, rule: r.rule, ruleName: r.ruleName, wouldGive: r.outcome,
      result: !r.reached ? 'not reached' : r.decided ? 'matched: this rule decided' : !r.applies ? 'does not apply to this product' : 'checked, did not match',
      checked: r.checked,
    })),
    reproduced: same,
    reproducedNote: same == null ? 'The stored rounded value is on the threshold. The raw readings are needed to verify the rule.' : same
      ? 'Walking the rules again from the stored numbers gives the same rule as the stored verdict.'
      : `Walking the rules again gives ${decided?.rule}, not the stored ${latest.verdict.rule}. Quote the stored verdict and tell a person.`,
    judgedAlone: aloneOf(latest.alone),
    dataQuality: qualityOf(latest.quality),
    stressTest: stressView(view.latest.stress),
    checklist: view.checklist,
    releaseReview: { status: view.review.status, newFileCount: view.review.newFileCount, batchBalanceMinutes: view.review.balanceMinutes },
    repeatable: { engineVersion: latest.engineVersion, profileVersion: latest.profileVersion, fileFingerprint: latest.fileHash },
    notice: NOTICE,
  };
}

/**
 * A draft pre-ship clearance note: the pre-ship check and the batch tab side by side, written for a person
 * to read and sign. It records nothing; a draft is not a clearance.
 */
export async function preShipClearance(io, { batchId, origin, destination }) {
  const check = await preShip(io, { batchId, origin, destination });
  if (!check.found) return check;
  const budget = await getLotBudget(io, { batchId: check.batchId });
  const lines = [
    `DRAFT pre-ship clearance for batch ${check.batchId} on ${check.route}. Not a clearance until a person signs it.`,
    `Product: ${budget.product.name}, safe range ${budget.product.safeRangeC.low} to ${budget.product.safeRangeC.high} °C (${budget.product.limitsSource.kind === 'real' ? budget.product.limitsSource.title : 'sample limits'}).`,
    check.leftOnTabNow.minutes < 0
      ? `The warm-time tab is already overdrawn by ${check.leftOnTabNow.text}; budget ${budget.budget.text}, from ${budget.filesCounted} logger file(s).`
      : `Warm time left on the tab now: ${check.leftOnTabNow.text} of ${budget.budget.text}, from ${budget.filesCounted} logger file(s).`,
    check.usualRouteCost ? `The route usually costs ${check.usualRouteCost.text} over ${check.tripsOnRecord} recorded trip(s); after a usual trip ${check.leftAfterUsualTrip.minutes < 0 ? `the tab would be overdrawn by ${check.leftAfterUsualTrip.text}` : `${check.leftAfterUsualTrip.text} would be left`}.` : `The route has ${check.tripsOnRecord} recorded trip(s), not enough to say what it usually costs.`,
    check.basis,
    `Cold Tab check: ${check.recommendation}. ${check.reason}`,
    check.historyIsSample, check.limitsAreSample,
    'Cleared by: ____________  Date: ________',
  ].filter(Boolean);
  return {
    found: true, draft: true, batchId: check.batchId, route: check.route, recommendation: check.recommendation,
    leftOnTabNow: check.leftOnTabNow, usualRouteCost: check.usualRouteCost, leftAfterUsualTrip: check.leftAfterUsualTrip, tripsOnRecord: check.tripsOnRecord,
    draftNote: lines.join('\n'),
    basis: check.basis,
    notice: NOTICE,
  };
}

/** The warm-time tab of one batch and every file counted on it. */
export async function getLotBudget(io, { batchId }) {
  const wanted = String(batchId ?? '').trim();
  if (!wanted) return missing('Give a batch id, for example SAMPLE-LOT-B.');
  const batch = (await io.kv.get(keys.batch(wanted))) ?? (await listValues(io.kv, 'batch:')).find((b) => b.id.toLowerCase() === wanted.toLowerCase());
  if (!batch) return missing(`Batch ${wanted} is not known to Cold Tab. Batches are created on the Cold Tab page in Jira.`);
  const entries = await entriesOf(io.kv, batch.id);
  const tab = tabOf(batch, entries);
  const profile = entries.at(-1)?.profile ?? (await io.kv.get(keys.profile(batch.productProfileId)));
  return {
    found: true, batchId: batch.id,
    product: { name: profile.name, safeRangeC: { low: profile.lowC, high: profile.highC }, limitsSource: sourceOf(profile.source), allowance: allowanceOf(profile) },
    budget: span(tab.budgetMinutes), used: span(tab.usedMinutes), left: span(tab.balanceMinutes), overdrawn: tab.balanceMinutes < 0,
    warmTimeBeforeTracking: batch.priorMinutes ? { ...span(batch.priorMinutes), note: batch.priorNote } : null,
    filesCounted: entries.length,
    timeline: await hideClosedTickets(io, tabTimeline(batch, entries).slice(-MAX_ROWS)),
    history: (await hideClosedTickets(io, entries.slice(-MAX_ROWS))).map((e) => ({ ticket: e.ticketKey, file: e.filename, ...(e.hidden && { note: 'On a ticket you cannot open.' }), assessedAt: iso(e.appliedAt), added: span(e.tab.addedMinutes), leftAfter: span(e.tab.balanceMinutes), recommendation: e.verdict.outcome })),
    notice: NOTICE,
  };
}

/** Can this batch go on this route? Compares what is left on its tab with what the route usually costs. */
export async function preShip(io, { batchId, origin, destination }) {
  const wanted = String(batchId ?? '').trim();
  if (!wanted) return missing('Give a batch id, for example SAMPLE-LOT-B.');
  if (!String(destination ?? '').trim() && !String(origin ?? '').trim()) return missing('Give the destination of the planned shipment, and the origin if more than one route goes there.');
  const batch = (await io.kv.get(keys.batch(wanted))) ?? (await listValues(io.kv, 'batch:')).find((b) => b.id.toLowerCase() === wanted.toLowerCase());
  if (!batch) return missing(`Batch ${wanted} is not known to Cold Tab. Batches are created on the Cold Tab page in Jira.`);
  let check;
  try {
    check = await preShipCheck(io, { batchId: batch.id, origin, destination });
  } catch (error) {
    if (error instanceof UserError) return missing(`${error.message} Call lane-risk with no filters to list every route.`);
    throw error;
  }
  return {
    found: true, batchId: check.batchId, route: check.route,
    recommendation: { 'not-enough-history': 'not enough history', safe: 'safe', risky: 'risky', 'do-not-ship': 'do not ship this way' }[check.outcome],
    reason: check.reason,
    leftOnTabNow: span(check.balanceMinutes),
    usualRouteCost: check.usualMinutes == null ? null : span(check.usualMinutes),
    leftAfterUsualTrip: check.afterMinutes == null ? null : span(check.afterMinutes),
    tripsOnRecord: check.trips,
    basis: 'The usual cost is the 75th percentile of warm time over the route\'s recent recorded trips, incidents or not. A record of what happened, not a forecast.',
    historyIsSample: check.sampleHistory ? 'Part of this route\'s history is sample data.' : null,
    limitsAreSample: check.limitsAreSample ? 'The batch\'s product limits are sample data, not real product limits.' : null,
    notice: NOTICE,
  };
}

/** Which past decisions would change if this logger's readings are corrected? Read-only: it opens no review. */
export async function loggerRecheck(io, { logger, errorC, since }) {
  let r;
  try {
    r = await recheckLogger(io, { logger, errorC, since });
  } catch (error) {
    if (error instanceof UserError) return missing(error.message);
    throw error;
  }
  if (!r.batches) return missing(`No assessed file from logger ${r.finding.logger}${r.finding.since ? ' in that period' : ''} is recorded in Cold Tab.`);
  const meaning = {
    'release-at-risk': 'signed or closed as released, and the corrected readings give a stricter recommendation', 'reject-in-doubt': 'rejected, and the corrected readings give a milder recommendation',
    split: 'the batch was split: its sub-lots are checked on their own', unknown: 'stored readings are missing, so it could not be replayed: check it by hand', 'open-changes': 'not decided yet, and the recommendation would change', 'in-review': 'already waiting for a fresh review',
    reviewed: 'a person already decided with this finding on record', stands: 'the recommendation does not get stricter or the decision is unaffected',
  };
  return {
    found: true, finding: r.finding.text, filesCorrected: r.filesCorrected, batchesReplayed: r.batches, releasesAtRisk: r.atRisk, rejectionsInDoubt: r.inDoubt,
    ticketsYouCannotOpen: r.hidden, batchesThatCouldNotBeReplayed: r.unreadable,
    tickets: r.rows.slice(0, MAX_ROWS).map((x) => ({ ticket: x.issueKey, batchId: x.batchId, file: x.filename ?? 'a file on a ticket you cannot open, or one that could not be replayed', decision: x.decision ?? 'none yet', result: x.result, meaning: meaning[x.result], recommendationWas: x.was, recommendationCorrected: x.now, leftWas: x.leftWas == null ? null : span(x.leftWas), leftCorrected: x.leftNow == null ? null : span(x.leftNow) })),
    ticketsNotShown: Math.max(0, r.rows.length - MAX_ROWS),
    method: 'Every reading from this logger is corrected by the error found, and the same fixed rules replay the whole batch. Stored readings and verdicts are not changed.',
    nextStep: r.toOpen ? 'A person can open the fresh reviews from Apps, Cold Tab, Logger recheck.' : null,
    notice: NOTICE,
  };
}

/** Every plannable batch against every route, with a suggested load per route. Suggests only; reserves nothing. */
export async function dispatchPlanTool(io, { destination } = {}) {
  const part = String(destination ?? '').trim();
  const plan = await dispatchPlan(io, { destination: part });
  const { routes } = plan;
  if (!routes.length) return missing(part ? 'No route to that destination has shipments in Cold Tab. Call dispatch-plan with no destination to list every route.' : 'No shipment in Cold Tab has an origin and a destination yet.');
  const label = { 'not-enough-history': 'not enough history', safe: 'safe', risky: 'risky', 'do-not-ship': 'do not ship this way' };
  return {
    found: true,
    method: 'The hardest route gets the batch with the least warm time that still arrives above its review line, so batches with plenty left stay free. Each batch is suggested once.',
    suggestions: plan.suggestions.map((s) => ({ batchId: s.batchId, product: s.product, route: s.route, leftNow: span(s.balanceMinutes), usualRouteCost: span(s.usualMinutes), leftAfterUsualTrip: span(s.afterMinutes) })),
    routes: routes.map((r) => ({ route: r.route, tripsOnRecord: r.trips, usualCost: r.usualMinutes == null ? null : span(r.usualMinutes), historyIsSample: r.sampleHistory })),
    batches: plan.rows.slice(0, MAX_ROWS).map((r) => ({
      batchId: r.batchId, product: r.product, limitsAreSample: r.limitsAreSample, leftNow: span(r.balanceMinutes), overdrawn: r.balanceMinutes < 0, notPlannable: r.blocked,
      byRoute: routes.map((x) => ({ route: x.route, result: label[r.cells[x.key].outcome], reason: r.cells[x.key].reason })),
    })),
    batchesNotShown: Math.max(0, plan.rows.length - MAX_ROWS),
    basis: 'The usual cost is the 75th percentile of warm time over the route\'s recent recorded trips. A record of what happened, not a forecast.',
    notice: NOTICE,
  };
}

/** Incidents per route, from stored assessments. Both filters are optional and match part of a name. */
export async function laneRisk(io, { origin, destination } = {}) {
  const has = (value, part) => !part || value.toLowerCase().includes(String(part).trim().toLowerCase());
  const routes = (await routeStats(io)).filter((r) => has(r.origin, origin) && has(r.destination, destination));
  if (!routes.length) {
    return missing(origin || destination
      ? 'No route with that origin and destination has shipments in Cold Tab. Call lane-risk with no filters to list every route.'
      : 'No shipment in Cold Tab has an origin and a destination yet. They arrive with the transport feed.');
  }
  return {
    found: true,
    basis: 'Counts of files assessed by Cold Tab. An incident is a file with at least one excursion. This is a record of what happened, not a forecast.',
    routes: await Promise.all(routes.slice(0, MAX_ROWS).map(async (r) => ({
      route: r.route, origin: r.origin, destination: r.destination, shipments: r.shipments, tripsRecorded: r.trips.length, filesAssessed: r.filesAssessed,
      incidents: r.incidents.length, warmTimeInIncidents: span(r.warmMinutes), recommendations: r.outcomes,
      warmTimeByCustodian: Object.entries(r.custodians).sort((a, b) => b[1] - a[1]).map(([custodian, minutes]) => ({ custodian, ...span(minutes) })),
      lastIncidents: (await hideClosedTickets(io, r.incidents.slice(-5))).map((i) => ({ ticket: i.ticketKey, ...(i.hidden && { note: 'On a ticket you cannot open.' }), batchId: i.batchId, at: iso(i.at), added: span(i.addedMinutes), recommendation: i.outcome })),
    }))),
    notice: NOTICE,
  };
}
