// The overview's first question: which tickets need a person now, and in what order.
import { latestFor } from './intake.js';
import { needsReview, reviewStatus } from './release-review.js';
import { listValues } from './store.js';

const ORDER = { recheck: 0, reject: 1, hold: 2, release: 3 };
const MAX_ROWS = 10;

/** Open decisions, most urgent first: a signed release overtaken by new evidence comes before everything else. */
export async function worklist(io) {
  const [entries, tickets, batches, indexes] = await Promise.all([
    listValues(io.kv, 'entry:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'batch:'), io.kv.list('evidence:'),
  ]);
  const byBatch = new Map(batches.map((b) => [b.id, b]));
  const evidence = new Map(indexes.map(({ key, value }) => [key.slice('evidence:'.length), value]));
  const sorted = [...entries].sort((a, b) => a.appliedAt - b.appliedAt);
  const open = tickets.flatMap((t) => {
    const batch = byBatch.get(t.batchId);
    const latest = latestFor(sorted.filter((e) => e.batchId === t.batchId), t.issueId);
    if (!batch || batch.splitAt || !latest) return [];
    const status = reviewStatus(batch, t, evidence.get(batch.id));
    const signedAt = (t.signoff ?? t.previousSignoff)?.at;
    const finding = (evidence.get(batch.id)?.findings ?? []).find((f) => f.at > signedAt);
    const recheck = (t.signoff ?? t.previousSignoff)?.decision === 'released' && needsReview(status);
    if (!recheck && t.signoff && !needsReview(status)) return [];
    return [{
      issueKey: t.issueKey, batchId: batch.id, kind: recheck ? 'recheck' : latest.verdict.outcome, outcome: latest.verdict.outcome, sensitive: latest.stress?.status === 'sensitive',
      why: recheck ? (status === 'unverified' ? 'The signed release has no record of the evidence it covered.' : finding ? `Logger ${finding.logger} failed its calibration after the release was signed.` : 'New evidence arrived after the release was signed.') : latest.stress?.status === 'sensitive' ? 'The logger\'s own error could change this recommendation.' : latest.verdict.reason, since: latest.appliedAt,
    }];
  }).sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.since - b.since);
  const visible = [];
  // One page of rows at a time: quick, and Jira is not asked about every open ticket at once.
  for (let i = 0; i < open.length && visible.length < MAX_ROWS; i += MAX_ROWS) {
    const page = open.slice(i, i + MAX_ROWS);
    const seen = await Promise.all(page.map((item) => io.jira.visibleToUser(item.issueKey)));
    visible.push(...page.filter((_, n) => seen[n]));
  }
  return visible.slice(0, MAX_ROWS);
}
