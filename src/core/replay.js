// Replays a batch as if one logger had read correctly. The same rules, corrected readings, nothing stored.
import { assess, shiftReadings } from '../engine/index.js';
import { everWarm, tabOf } from './routes.js';
import { evidenceOf, keys, unpackReadings } from './store.js';

/** Did this file come from the failed logger, in the period in question? */
export const usesLogger = (entry, finding) => entry.logger === finding.logger && (finding.since == null || entry.stats.lastAt >= finding.since);

/**
 * `files` are the replayed files in order, from the first one the correction can reach. `lost` holds the files that
 * could not be replayed because stored readings are missing. A sub-lot starts with its parent's warm time, so the
 * parent is replayed first and a later file is judged against the corrected tab too.
 */
export async function replayBatch(io, batch, finding) {
  const { index, entries } = await evidenceOf(io.kv, batch.id);
  const all = () => new Set(entries.map((e) => e.fileHash));
  let priorMinutes = batch.priorMinutes ?? 0;
  const parent = batch.parentId && (await io.kv.get(keys.batch(batch.parentId)));
  if (parent) {
    const above = await replayBatch(io, parent, finding);
    if (above.inherited === null) return { index, entries, files: [], lost: all(), touched: true, inherited: null };
    if (above.touched) priorMinutes = above.inherited;
  }
  const corrected = { ...batch, priorMinutes };
  const moved = priorMinutes !== (batch.priorMinutes ?? 0);
  const first = moved ? 0 : entries.findIndex((e) => usesLogger(e, finding));
  const before = first < 0 ? [...entries] : entries.slice(0, first);
  const files = [];
  for (const e of first < 0 ? [] : entries.slice(first)) {
    const packed = await io.kv.get(keys.readings(batch.id, e.fileHash));
    if (!packed) return { index, entries, files, lost: new Set(entries.slice(before.length).map((x) => x.fileHash)), touched: true, inherited: null };
    const own = usesLogger(e, finding);
    const readings = unpackReadings(packed);
    const input = own ? shiftReadings(readings, e.observed, -finding.errorC) : { readings, observed: e.observed ?? {} };
    // Readings from before the last good calibration keep their value.
    if (own && finding.since != null) input.readings = input.readings.map((r, i) => (r.t < finding.since ? readings[i] : r));
    const now = assess({ ...input, fileHash: e.fileHash, profile: e.profile, batch: { budgetMinutes: batch.budgetMinutes, priorMinutes }, entries: before });
    before.push(now);
    files.push({
      fileHash: e.fileHash, ticketKey: e.ticketKey, filename: e.filename, corrected: own,
      was: e.verdict.outcome, now: now.verdict.outcome, nowRule: now.verdict.ruleName, leftWas: e.tab.balanceMinutes, leftNow: now.tab.balanceMinutes,
    });
  }
  // The same sum as splitBatch: a sub-lot of a batch that was ever warm starts with at least a minute.
  const inherited = everWarm(corrected, before) ? Math.max(1, tabOf(corrected, before).usedMinutes) : 0;
  return { index, entries, files, lost: new Set(), touched: moved || first >= 0, inherited };
}

/** The findings on a batch with what each one does to one file. Worked out when asked, so a file added later is covered too. */
export const findingsFor = (io, batch, index, fileHash) => Promise.all((index?.findings ?? []).map(async (finding) => {
  const { files, lost } = await replayBatch(io, batch, finding);
  return { ...finding, own: files.find((f) => f.fileHash === fileHash) ?? null, unreadable: lost.has(fileHash) };
}));
