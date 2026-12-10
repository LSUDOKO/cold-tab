// Data gaps and excursions. Between two readings the temperature is assumed to move in a straight line.

const MINUTE = 60000;

export function medianIntervalMs(readings) {
  const steps = [];
  for (let i = 1; i < readings.length; i++) steps.push(readings[i].t - readings[i - 1].t);
  steps.sort((a, b) => a - b);
  const mid = steps.length >> 1;
  return steps.length % 2 ? steps[mid] : (steps[mid - 1] + steps[mid]) / 2;
}

/** A gap is a step more than three times the usual (median) step. Gaps are reported, never counted. */
export function findGaps(readings) {
  const limit = 3 * medianIntervalMs(readings);
  const gaps = [];
  for (let i = 1; i < readings.length; i++) {
    const step = readings[i].t - readings[i - 1].t;
    if (step > limit) {
      gaps.push({ start: readings[i - 1].t, end: readings[i].t, minutes: Math.round(step / MINUTE) });
    }
  }
  return gaps;
}

const crossing = (a, b, limit) => a.t + ((limit - a.c) / (b.c - a.c)) * (b.t - a.t);

function scan(run, isOut, limit, direction) {
  const found = [];
  let open = null;
  run.forEach((r, i) => {
    const out = isOut(r.c);
    if (out && !open) {
      open = { start: i === 0 ? r.t : crossing(run[i - 1], r, limit), peakC: r.c, openStart: i === 0 };
    }
    if (out) open.peakC = direction === 'warm' ? Math.max(open.peakC, r.c) : Math.min(open.peakC, r.c);
    if (!out && open) {
      found.push({ ...open, end: crossing(run[i - 1], r, limit), openEnd: false });
      open = null;
    }
  });
  if (open) found.push({ ...open, end: run[run.length - 1].t, openEnd: true });
  return found.map((e) => ({ direction, ...e, minutes: Math.round((e.end - e.start) / MINUTE) }));
}

/**
 * Finds every period above `highC` (warm) or below `lowC` (cold).
 * A reading exactly on a limit is in range. An excursion never runs across a data gap: it is cut at the
 * last reading before the gap and flagged open-ended, so missing data is never counted as warm or cold.
 */
export function findExcursions(readings, { lowC, highC }, gaps = findGaps(readings)) {
  const gapStarts = new Set(gaps.map((g) => g.start));
  const runs = [[]];
  for (const r of readings) {
    runs[runs.length - 1].push(r);
    if (gapStarts.has(r.t)) runs.push([]);
  }
  return runs
    .flatMap((run) => [
      ...scan(run, (c) => c > highC, highC, 'warm'),
      ...scan(run, (c) => c < lowC, lowC, 'cold'),
    ])
    .sort((a, b) => a.start - b.start);
}
