// Who had the goods while they were warm: intersects warm intervals with the legs of the trip.
import { apportionMinutes, totalMs, unionIntervals } from './tab.js';

const overlap = ([s, e], from, to) => Math.max(0, Math.min(e, to) - Math.max(s, from));

/**
 * @param {[number, number][]} warmIntervals epoch ms
 * @param {{name: string, custodian: string, start: number, end: number}[]} legs
 * Minutes outside every leg are reported as not attributed. They are never assigned by guesswork.
 * If two legs overlap, the overlap goes to the earlier leg, so no minute is attributed twice.
 */
export function splitByLegs(warmIntervals, legs = []) {
  const warm = unionIntervals(warmIntervals);
  const total = totalMs(warm);
  let cursor = -Infinity;
  const perLegMs = [...legs]
    .sort((a, b) => a.start - b.start)
    .map((leg) => {
      const from = Math.max(leg.start, cursor);
      cursor = Math.max(cursor, leg.end);
      const ms = leg.end > from ? warm.reduce((sum, w) => sum + overlap(w, from, leg.end), 0) : 0;
      return { name: leg.name, custodian: leg.custodian, ms };
    });
  const attributed = perLegMs.reduce((sum, l) => sum + l.ms, 0);
  const totalMinutes = Math.round(total / 60000);
  const minutes = apportionMinutes(totalMinutes, [...perLegMs.map((l) => l.ms), Math.max(0, total - attributed)]);
  return {
    totalMinutes,
    perLeg: perLegMs.map(({ name, custodian }, i) => ({ name, custodian, minutes: minutes[i] })),
    notAttributedMinutes: minutes[minutes.length - 1],
  };
}
