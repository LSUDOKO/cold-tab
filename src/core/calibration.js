// The logger recheck: a logger fails its calibration, so which past decisions relied on it and would now be different?
// The same rules re-run on corrected readings. Stored readings, tabs and verdicts are never rewritten.
import { randomUUID } from 'node:crypto';
import { cleanLogger, fmtMinutes } from '../engine/index.js';
import { latestFor, publish } from './intake.js';
import { needsReview, reviewStatus } from './release-review.js';
import { replayBatch, usesLogger } from './replay.js';
import { keys, listValues, NOTICE, UserError } from './store.js';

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
  if (text && (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(from) || new Date(from).toISOString().slice(0, 10) !== text)) throw new UserError('Give the last good calibration as YYYY-MM-DD, or leave it empty to check every file.');
  return { logger: serial, errorC: error, since: from };
}

export const errorText = ({ logger, errorC }) => `Logger ${logger} was found to read ${Math.abs(errorC)} °C ${errorC < 0 ? 'low' : 'high'}`;
const sameFinding = (a, b) => a.logger === b.logger && a.errorC === b.errorC && (a.since ?? null) === (b.since ?? null);

/** Results a person has to act on. */
const ACT = ['release-at-risk', 'reject-in-doubt', 'open-changes'];
const ORDER = [...ACT, 'unknown', 'split', 'in-review', 'reviewed', 'stands'];

/** What the corrected numbers do to one ticket's decision, and the file that shows it. */
function effectOn(ticket, { entries, files, lost }) {
  const signoff = ticket.signoff ?? ticket.previousSignoff;
  // A release covers every file on the batch when it was signed. A rejection rests on the file it was signed for.
  const signedFile = entries.findIndex((e) => e.fileHash === signoff?.fileHash);
  const [effect, scope, changed] = signoff?.decision === 'released'
    ? ['release-at-risk', entries.slice(0, signoff.evidence?.fileCount ?? (signedFile + 1 || entries.length)), (f) => RANK[f.now] > RANK[f.was]]
    : signoff ? ['reject-in-doubt', entries.filter((_, i) => i === signedFile), (f) => RANK[f.now] < RANK[f.was]]
      : ['open-changes', entries.filter((e) => e.issueId === ticket.issueId), (f) => f.now !== f.was];
  const covered = new Set(scope.map((e) => e.fileHash));
  const file = files.findLast((f) => covered.has(f.fileHash) && changed(f));
  if (file) return { effect, file };
  if (scope.some((e) => lost.has(e.fileHash))) return { effect: 'unknown', file: null };
  const latest = latestFor(entries, ticket.issueId);
  return { effect: 'stands', file: files.find((f) => f.fileHash === latest?.fileHash) ?? null };
}

/** One batch replayed, with a row for each ticket the finding matters to. Internal: not filtered by what the viewer may see. */
async function checkBatch(io, batch, tickets, finding) {
  const replayed = await replayBatch(io, batch, finding);
  const record = replayed.index?.findings?.find((f) => sameFinding(f, finding));
  const rows = await Promise.all(tickets.filter((t) => t.batchId === batch.id && latestFor(replayed.entries, t.issueId)).map(async (ticket) => {
    const { effect, file } = effectOn(ticket, replayed);
    const signoff = ticket.signoff ?? ticket.previousSignoff;
    const stale = Boolean(signoff) && needsReview(reviewStatus(batch, ticket, replayed.index));
    const result = batch.splitAt ? 'split'
      : record && effect !== 'unknown' ? (ticket.signoff && !stale && record.at <= signoff.at ? 'reviewed' : 'in-review')
        : stale && effect === 'stands' ? 'in-review' : effect;
    // Something is left to do: the finding is not on the batch yet, or this ticket was never told about it.
    const open = ACT.includes(effect) && !['split', 'reviewed'].includes(result) && !(record && (await io.kv.get(keys.told(record.id, ticket.issueId))));
    return { issueKey: ticket.issueKey, issueId: ticket.issueId, batchId: batch.id, children: batch.children ?? [], decision: signoff?.decision ?? null, auto: Boolean(signoff?.auto), effect, result, open, file };
  }));
  return { ...replayed, batch, record, rows: rows.filter((r) => r.file || r.result !== 'stands') };
}

/** Every batch the logger touched, and every sub-lot that inherited warm time from one. */
async function checkAll(io, finding) {
  const [batches, tickets, entries] = await Promise.all([listValues(io.kv, 'batch:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'entry:')]);
  const used = new Set(entries.filter((e) => usesLogger(e, finding)).map((e) => e.batchId));
  const byId = new Map(batches.map((b) => [b.id, b]));
  const affected = (b) => Boolean(b) && (used.has(b.id) || affected(byId.get(b.parentId)));
  return Promise.all(batches.filter(affected).map((b) => checkBatch(io, b, tickets, finding)));
}

const NO_FILE = { filename: null, was: null, now: null, nowRule: null, leftWas: null, leftNow: null };

/** The answer a person or an agent sees. Tickets the viewer may not open are counted and not described. */
export async function recheckLogger(io, input) {
  const finding = cleanFinding(input);
  const checked = await checkAll(io, finding);
  const all = checked.flatMap((c) => c.rows).sort((a, b) => ORDER.indexOf(a.result) - ORDER.indexOf(b.result) || a.issueKey.localeCompare(b.issueKey, 'en', { numeric: true }));
  const names = [...new Set(all.flatMap((r) => [r.issueKey, r.file?.ticketKey ?? r.issueKey]))];
  const visible = new Set((await Promise.all(names.map(async (key) => ((await io.jira.visibleToUser(key)) ? key : null)))).filter(Boolean));
  const rows = all.filter((r) => visible.has(r.issueKey)).map(({ file, issueId, effect, ...row }) => {
    if (!file || !visible.has(file.ticketKey)) return { ...row, ...NO_FILE };
    const { fileHash, ticketKey, ...shown } = file;
    return { ...row, ...shown };
  });
  return {
    finding: { ...finding, text: errorText(finding) },
    filesCorrected: checked.reduce((n, c) => n + c.files.filter((f) => f.corrected).length, 0),
    batches: checked.length,
    atRisk: rows.filter((r) => r.result === 'release-at-risk').length,
    inDoubt: rows.filter((r) => r.result === 'reject-in-doubt').length,
    toOpen: rows.filter((r) => r.open).length,
    hidden: all.length - rows.length,
    unreadable: checked.filter((c) => c.lost.size).length,
    rows, notice: NOTICE,
  };
}

/** The serials on record, for the picker. Only from files on tickets the viewer can open. */
export async function loggersFor(io, entries) {
  const known = entries.filter((e) => e.logger);
  const tickets = [...new Set(known.map((e) => e.ticketKey))];
  const seen = await Promise.all(tickets.map((key) => io.jira.visibleToUser(key)));
  const visible = new Set(tickets.filter((_, i) => seen[i]));
  const count = new Map();
  for (const e of known) if (visible.has(e.ticketKey)) count.set(e.logger, (count.get(e.logger) ?? 0) + 1);
  return [...count].map(([serial, files]) => ({ serial, files })).sort((a, b) => a.serial.localeCompare(b.serial));
}

/** Everyone who can open the ticket reads this, so a file from another ticket is not described. */
const reviewComment = ({ effect, file, issueKey }, finding) => `Cold Tab: ${errorText(finding)}. ` +
  (file.ticketKey === issueKey
    ? `With corrected readings the recommendation for ${file.filename} is ${file.now.toUpperCase()} (it was ${file.was.toUpperCase()}), and the batch would have ${leftText(file.leftNow)}. `
    : 'With corrected readings another logger file on this batch gets a stricter recommendation. ') +
  `${effect === 'open-changes' ? 'Read both results before signing.' : 'The earlier decision needs a fresh review.'} The stored readings are unchanged. ${NOTICE}`;

/**
 * Records the finding on every batch where it changes a result. The batch evidence gets a new revision, so the
 * signatures on it go stale by the same rule as for a late file, and the Jira validator refuses the release until a
 * person signs again. Only tickets the caller can edit are written to and named. Each ticket is told once: when Jira
 * fails half way, running it again finishes the rest without a second revision.
 */
export async function openReviews(io, accountId, input) {
  if (!accountId) throw new UserError('You must be signed in to open a review.');
  const finding = cleanFinding(input);
  const done = { opened: [], skipped: 0, notEditable: 0, failed: 0 };
  for (const { batch, rows } of await checkAll(io, finding)) {
    const todo = rows.filter((r) => r.open);
    const may = await Promise.all(todo.map((r) => io.jira.canEdit(r.issueKey)));
    const editable = new Set(todo.filter((_, i) => may[i]).map((r) => r.issueKey));
    const lock = keys.evidenceLock(batch.id);
    if (!editable.size || !(await io.kv.tryLock(lock))) { done.skipped += todo.length; continue; }
    let now;
    let record;
    try {
      // Checked again under the lock: a file, a signature or the same finding may have arrived since.
      const tickets = (await Promise.all(todo.map((r) => io.kv.get(keys.ticket(r.issueId))))).filter(Boolean);
      now = await checkBatch(io, (await io.kv.get(keys.batch(batch.id))) ?? batch, tickets, finding);
      record = now.record;
      if (!record && now.rows.some((r) => r.open && editable.has(r.issueKey))) {
        record = { id: randomUUID(), ...finding, at: io.now(), by: accountId };
        await io.kv.set(keys.evidence(batch.id), { ...now.index, revision: randomUUID(), files: now.entries.map((e) => e.fileHash), findings: [...(now.index?.findings ?? []), record] });
      }
    } finally {
      await io.kv.delete(lock);
    }
    if (!record) continue;
    for (const row of now.rows.filter((r) => r.open)) {
      if (!editable.has(row.issueKey)) { done.notEditable += 1; continue; }
      try {
        await publish(io, await io.kv.get(keys.ticket(row.issueId)), latestFor(now.entries, row.issueId));
        await io.jira.comment(row.issueKey, reviewComment(row, finding));
        await io.kv.set(keys.told(record.id, row.issueId), io.now());
        done.opened.push(row.issueKey);
      } catch (error) {
        console.warn(`Cold Tab: ${row.issueKey} was not told about the calibration finding: ${error.message}`);
        done.failed += 1;
      }
    }
  }
  if (done.failed && !done.opened.length) throw new UserError('The finding is on the batch record, but Jira did not take the update on the tickets. Open the review again to finish.');
  if (!done.opened.length) throw new UserError(done.skipped ? 'You need permission to edit the affected tickets, and no file may be in progress on their batches. Nothing was changed.' : 'No decision is in doubt, so there is no review to open.');
  return done;
}

export const leftText = (minutes) => (minutes < 0 ? `${fmtMinutes(-minutes)} over budget` : `${fmtMinutes(minutes)} left`);
