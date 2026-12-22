// Impact figures for the overview page: what the tab caught, how fast people decided and what was kept.
import { judgeAlone, decidedByTab } from '../engine/index.js';
import { decisionMinutes, latestFor } from './intake.js';
import { needsReview, reviewStatus } from './release-review.js';
import { savedLoss } from './savings.js';
import { listValues } from './store.js';

const median = (xs) => {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
};

/** Every figure is counted from stored entries and tickets; nothing is estimated. */
export async function impactView(io) {
  const [entries, tickets, batches, indexes] = await Promise.all([
    listValues(io.kv, 'entry:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'batch:'), io.kv.list('evidence:'),
  ]);
  const byBatch = new Map(batches.map((batch) => [batch.id, batch]));
  const evidence = new Map(indexes.map(({ key, value }) => [key.slice('evidence:'.length), value]));
  const reviewTickets = tickets.filter((ticket) => {
    const decision = ticket.signoff ?? ticket.previousSignoff;
    return decision?.decision === 'released' && !decision.auto && needsReview(reviewStatus(byBatch.get(ticket.batchId), ticket, evidence.get(ticket.batchId)));
  });
  const reviewQueue = (await Promise.all(reviewTickets.sort((a, b) => b.updatedAt - a.updatedAt).map(async (ticket) =>
    await io.jira.visibleToUser(ticket.issueKey) ? { issueKey: ticket.issueKey, batchId: ticket.batchId } : null))).filter(Boolean);
  const byOutcome = { release: 0, hold: 0, reject: 0 };
  let caughtByTab = 0;
  let qualityFlagged = 0;
  const caught = [];
  for (const e of entries) {
    byOutcome[e.verdict.outcome] += 1;
    const alone = e.alone ?? judgeAlone({ profile: e.profile, excursions: e.excursions, tabOutcome: e.verdict.outcome, tabRule: e.verdict.rule });
    // Checked again here because entries stored by older versions counted every non-release.
    if (alone.tabStricter && decidedByTab(e.verdict.rule)) {
      caughtByTab += 1;
      caught.push({ ticketKey: e.ticketKey, batchId: e.batchId, outcome: e.verdict.outcome, rule: e.verdict.ruleName, incidents: alone.each.length });
    }
    if (e.quality && e.quality.status !== 'clean') qualityFlagged += 1;
  }
  const sortedEntries = [...entries].sort((a, b) => a.appliedAt - b.appliedAt);
  const times = [];
  let overrides = 0;
  let autoClosed = 0;
  let signed = 0;
  const outcomes = { used: 0, scrapped: 0 };
  for (const t of tickets) {
    if (!t.signoff) continue;
    if (t.signoff.auto) autoClosed += 1;
    else signed += 1;
    if (t.signoff.override) overrides += 1;
    if (t.outcome) outcomes[t.outcome.outcome] += 1;
    const minutes = decisionMinutes(t, latestFor(sortedEntries.filter((e) => e.batchId === t.batchId), t.issueId));
    if (minutes != null) times.push(minutes);
  }
  const open = tickets.filter((t) => t.batchId && !t.signoff && entries.some((e) => e.issueId === t.issueId)).length;
  return {
    files: entries.length,
    byOutcome,
    caughtByTab,
    caught: caught.slice(-10),
    qualityFlagged,
    signed,
    autoClosed,
    overrides,
    open,
    releaseReviewsOpen: reviewQueue.length,
    releaseReviewQueue: reviewQueue.slice(0, 10),
    outcomes,
    medianDecisionMinutes: median(times),
    decisions: times.length,
    saved: await savedLoss(io),
  };
}
