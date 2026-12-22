// The logger recheck: a logger fails its calibration, so which past decisions relied on it and would now be different?
// The same rules re-run on corrected readings. Stored readings, tabs and verdicts are never rewritten.
import { randomUUID } from 'node:crypto';
import { assess, cleanLogger, fmtMinutes, shiftReadings } from '../engine/index.js';
import { latestFor, publish } from './intake.js';
import { needsReview, reviewStatus } from './release-review.js';
import { evidenceOf, keys, listValues, NOTICE, unpackReadings, UserError } from './store.js';

const MAX_ERROR_C = 5;
const RANK = { release: 0, hold: 1, reject: 2 };

/** Checks what a person or an agent typed. `errorC` is the logger minus the reference: -0.3 means it reads 0.3 °C low. */
export function cleanFinding({ logger, errorC, since }) {
  const serial = cleanLogger(logger);
  if (!serial) throw new UserError('Give the serial number of the logger, 2 to 40 letters, digits, dots, dashes, slashes or underscores.');
  const error = Math.round(Number(errorC) * 1000) / 1000;
  if (errorC === '' || errorC == null || !Number.isFinite(error) || error === 0 || Math.abs(error) > MAX_ERROR_C) {
    throw new UserError(`Give the error found at calibration in °C, up to ${MAX_ERROR_C} °C either way and not zero.`);
  }
  const text = String(since ?? '').trim();
  const from = text ? Date.parse(`${text}T00:00:00Z`) : null;
  if (text && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(from))) throw new UserError('Give the last good calibration as YYYY-MM-DD, or leave it empty to check every file.');
  return { logger: serial, errorC: error, since: from };
}

export const errorText = ({ logger, errorC }) => `Logger ${logger} was found to read ${Math.abs(errorC)} °C ${errorC < 0 ? 'low' : 'high'}`;
const sameFinding = (a, b) => a.logger === b.logger && a.errorC === b.errorC && (a.since ?? null) === (b.since ?? null);

/** Replays one batch in order with the logger's files corrected. A later file is judged against the corrected tab too. */
async function replay(io, batch, entries, finding) {
  const uses = (e) => e.logger === finding.logger && (finding.since == null || e.stats.lastAt >= finding.since);
  const first = entries.findIndex(uses);
  const before = entries.slice(0, first);
  const files = [];
  for (const e of entries.slice(first)) {
    const packed = await io.kv.get(keys.readings(batch.id, e.fileHash));
    if (!packed) return { files, missing: e.filename };
    const corrected = uses(e) ? shiftReadings(unpackReadings(packed), e.observed, -finding.errorC) : { readings: unpackReadings(packed), observed: e.observed ?? {} };
    const now = assess({ ...corrected, fileHash: e.fileHash, profile: e.profile, batch: { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes }, entries: before });
    before.push(now);
    files.push({
      fileHash: e.fileHash, issueId: e.issueId, filename: e.filename, corrected: uses(e),
      was: e.verdict.outcome, now: now.verdict.outcome, nowRule: now.verdict.ruleName, leftWas: e.tab.balanceMinutes, leftNow: now.tab.balanceMinutes,
    });
  }
  return { files, missing: null };
}

/** What the corrected numbers mean for one ticket on the batch. */
function resultFor({ batch, ticket, entries, files, index, finding }) {
  if (batch.splitAt) return 'split';
  const signoff = ticket.signoff ?? ticket.previousSignoff;
  const own = files.filter((f) => f.issueId === ticket.issueId);
  if (!signoff) return own.some((f) => f.now !== f.was) ? 'open-changes' : 'stands';
  if (needsReview(reviewStatus(batch, ticket, index))) return 'in-review';
  if ((index?.findings ?? []).some((f) => sameFinding(f, finding) && f.at <= signoff.at)) return 'reviewed';
  // A release covers every file that was on the batch when it was signed. A rejection is judged on its own ticket.
  if (signoff.decision === 'released') {
    const covered = new Set(entries.slice(0, signoff.evidence?.fileCount ?? entries.length).map((e) => e.fileHash));
    return files.some((f) => covered.has(f.fileHash) && RANK[f.now] > RANK[f.was]) ? 'release-at-risk' : 'stands';
  }
  return own.some((f) => RANK[f.now] < RANK[f.was]) ? 'reject-in-doubt' : 'stands';
}

const ORDER = ['release-at-risk', 'reject-in-doubt', 'split', 'open-changes', 'in-review', 'reviewed', 'stands'];

/** Every batch the logger touched, replayed. Internal: nothing is filtered by what the viewer may see. */
async function recheckAll(io, finding) {
  const [batches, tickets, all] = await Promise.all([listValues(io.kv, 'batch:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'entry:')]);
  const touched = new Set(all.filter((e) => e.logger === finding.logger && (finding.since == null || e.stats.lastAt >= finding.since)).map((e) => e.batchId));
  return Promise.all(batches.filter((b) => touched.has(b.id)).map(async (batch) => {
    const { index, entries } = await evidenceOf(io.kv, batch.id);
    const { files, missing } = await replay(io, batch, entries, finding);
    const rows = tickets.filter((t) => t.batchId === batch.id).flatMap((ticket) => {
      const own = files.filter((f) => f.issueId === ticket.issueId).at(-1);
      const latest = latestFor(entries, ticket.issueId);
      if (!latest) return [];
      // A ticket whose own files came before the first corrected one can still hold a release that covers it.
      const shown = own ?? files.at(-1);
      const result = resultFor({ batch, ticket, entries, files, index, finding });
      if (!own && result === 'stands') return [];
      const signoff = ticket.signoff ?? ticket.previousSignoff;
      return [{ issueKey: ticket.issueKey, batchId: batch.id, children: batch.children ?? [], decision: signoff?.decision ?? null, auto: Boolean(signoff?.auto), result, ...shown }];
    });
    return { batch, entries, index, files, missing, rows };
  }));
}

/** The answer a person or an agent sees. Tickets the viewer may not open are counted and not described. */
export async function recheckLogger(io, input) {
  const finding = cleanFinding(input);
  const checked = await recheckAll(io, finding);
  const all = checked.flatMap((c) => c.rows).sort((a, b) => ORDER.indexOf(a.result) - ORDER.indexOf(b.result) || a.issueKey.localeCompare(b.issueKey, 'en', { numeric: true }));
  const seen = await Promise.all(all.map((r) => io.jira.visibleToUser(r.issueKey)));
  const rows = all.filter((_, i) => seen[i]).map(({ fileHash, issueId, ...row }) => row);
  return {
    finding: { ...finding, text: errorText(finding) },
    filesCorrected: checked.reduce((n, c) => n + c.files.filter((f) => f.corrected).length, 0),
    batches: checked.length,
    atRisk: rows.filter((r) => r.result === 'release-at-risk').length,
    inDoubt: rows.filter((r) => r.result === 'reject-in-doubt').length,
    hidden: all.length - rows.length,
    unreadable: checked.filter((c) => c.missing).length,
    rows, notice: NOTICE,
  };
}

/** The serials on record, for the picker. */
export const loggersOf = (entries) => [...entries.reduce((map, e) => (e.logger ? map.set(e.logger, (map.get(e.logger) ?? 0) + 1) : map), new Map())]
  .map(([serial, files]) => ({ serial, files })).sort((a, b) => a.serial.localeCompare(b.serial));

/**
 * Records the finding on every batch where it puts a release or a rejection in doubt. The batch evidence gets a new
 * revision, so the signatures on it go stale by the same rule as for a late file, and the Jira validator refuses the
 * release until a person signs again. The caller must be able to edit a doubtful ticket on the batch.
 */
export async function openReviews(io, accountId, input) {
  if (!accountId) throw new UserError('You must be signed in to open a review.');
  const finding = cleanFinding(input);
  const doubtful = (r) => r.result === 'release-at-risk' || r.result === 'reject-in-doubt';
  const opened = [];
  let skipped = 0;
  for (const { batch, rows } of await recheckAll(io, finding)) {
    const mine = rows.filter(doubtful);
    if (!mine.length) continue;
    if (!(await Promise.all(mine.map((r) => io.jira.canEdit(r.issueKey)))).some(Boolean)) { skipped += mine.length; continue; }
    const lock = keys.evidenceLock(batch.id);
    if (!(await io.kv.tryLock(lock))) { skipped += mine.length; continue; }
    try {
      // Read again under the lock: a file may have arrived since the check.
      const { index, entries } = await evidenceOf(io.kv, batch.id);
      const { files } = await replay(io, batch, entries, finding);
      const record = { ...finding, at: io.now(), by: accountId, files: files.map(({ issueId, ...f }) => f) };
      await io.kv.set(keys.evidence(batch.id), { ...index, revision: randomUUID(), files: entries.map((e) => e.fileHash), findings: [...(index?.findings ?? []), record] });
    } finally {
      await io.kv.delete(lock);
    }
    for (const row of mine) {
      const issue = await io.jira.getIssue(row.issueKey);
      const ticket = await io.kv.get(keys.ticket(issue.id));
      await publish(io, ticket, latestFor((await evidenceOf(io.kv, batch.id)).entries, issue.id));
      await io.jira.comment(row.issueKey, `Cold Tab: ${errorText(finding)}. With corrected readings the recommendation for ${row.filename} is ${row.now.toUpperCase()} (it was ${row.was.toUpperCase()}), and the batch would have ${leftText(row.leftNow)}. The earlier decision needs a fresh review. The stored readings are unchanged. ${NOTICE}`);
      opened.push(row.issueKey);
    }
  }
  if (!opened.length) throw new UserError(skipped ? 'You need permission to edit the affected tickets, and no file may be in progress on their batches. Nothing was changed.' : 'No signed decision is in doubt, so there is no review to open.');
  return { opened, skipped };
}

export const leftText = (minutes) => (minutes < 0 ? `${fmtMinutes(-minutes)} over budget` : `${fmtMinutes(minutes)} left`);
