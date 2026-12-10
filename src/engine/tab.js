// The batch tab: warm time is subtracted from the budget, and every minute is counted once.

const MINUTE = 60000;

/** Merges overlapping [start, end] intervals (epoch ms). */
export function unionIntervals(intervals) {
  const sorted = intervals.filter(([s, e]) => e > s).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [s, e] of sorted) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

export const totalMs = (intervals) => intervals.reduce((sum, [s, e]) => sum + (e - s), 0);

/** Splits a whole number of minutes over parts so the parts always add up to the total (largest remainder). */
export function apportionMinutes(totalMinutes, partsMs) {
  const sum = partsMs.reduce((a, b) => a + b, 0);
  if (sum <= 0) return partsMs.map(() => 0);
  const exact = partsMs.map((ms) => (ms / sum) * totalMinutes);
  const out = exact.map(Math.floor);
  let left = totalMinutes - out.reduce((a, b) => a + b, 0);
  const order = exact.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
  for (const [, i] of order) {
    if (left-- <= 0) break;
    out[i] += 1;
  }
  return out;
}

/**
 * Applies a file's warm intervals to a batch tab.
 * `earlier` holds the warm intervals of every entry already on the tab, so a period covered by two files
 * is counted once. `priorMinutes` is warm time recorded before the batch was tracked here.
 */
export function applyToTab({ budgetMinutes, priorMinutes = 0, earlier = [], incoming = [] }) {
  const before = totalMs(unionIntervals(earlier));
  const after = totalMs(unionIntervals([...earlier, ...incoming]));
  const usedBefore = priorMinutes + Math.round(before / MINUTE);
  const usedMinutes = priorMinutes + Math.round(after / MINUTE);
  return {
    budgetMinutes,
    addedMinutes: usedMinutes - usedBefore,
    usedMinutes,
    balanceMinutes: budgetMinutes - usedMinutes,
  };
}
