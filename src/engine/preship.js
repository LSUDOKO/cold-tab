// The pre-ship check: will a batch's tab survive what a route usually costs? Fixed arithmetic, no forecast model.
import { fmtMinutes } from './verdict.js';

export const MIN_TRIPS = 5;

/** The 75th percentile by the nearest-rank method: always one of the recorded values, never interpolated. */
export function percentile75(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.max(0, Math.ceil(0.75 * sorted.length) - 1)];
}

/**
 * @param {object} input
 * @param {number} input.balanceMinutes what is left on the batch tab now
 * @param {number} input.budgetMinutes the batch's whole budget
 * @param {number} [input.holdBelowFraction] the profile's hold fraction (default one quarter)
 * @param {number[]} input.tripMinutes warm minutes of each recent trip on the route, incidents or not
 * @param {boolean} [input.oneTimeUsed] the product allows one excursion only, and this batch has had it
 * @returns {{ outcome: 'safe'|'risky'|'do-not-ship'|'not-enough-history', reason: string, trips: number, usualMinutes?: number, afterMinutes?: number, holdBelowMinutes?: number }}
 */
export function preShipVerdict({ balanceMinutes, budgetMinutes, holdBelowFraction = 0.25, tripMinutes, oneTimeUsed = false }) {
  const trips = tripMinutes.length;
  if (trips < MIN_TRIPS) {
    return { outcome: 'not-enough-history', trips, reason: `The route has ${trips} recorded trip${trips === 1 ? '' : 's'}; at least ${MIN_TRIPS} are needed before Cold Tab says what it usually costs.` };
  }
  const usualMinutes = percentile75(tripMinutes);
  const afterMinutes = balanceMinutes - usualMinutes;
  const holdBelow = holdBelowFraction * budgetMinutes;
  const base = { trips, usualMinutes, afterMinutes, holdBelowMinutes: Math.round(holdBelow) };
  const usual = `This route usually costs ${fmtMinutes(usualMinutes)} of warm time (75th percentile of ${trips} trips)`;
  if (afterMinutes < 0) {
    return { ...base, outcome: 'do-not-ship', reason: `${usual}. The batch has ${fmtMinutes(balanceMinutes)} left, so a usual trip would overdraw it by ${fmtMinutes(-afterMinutes)}.` };
  }
  if (oneTimeUsed && usualMinutes > 0) {
    return { ...base, outcome: 'do-not-ship', reason: `${usual}. This product allows a single excursion, and the batch has already had one.` };
  }
  if (afterMinutes < holdBelow) {
    return { ...base, outcome: 'risky', reason: `${usual}. After a usual trip ${fmtMinutes(afterMinutes)} would be left, less than the ${fmtMinutes(Math.round(holdBelow))} needed for release without review.` };
  }
  return { ...base, outcome: 'safe', reason: `${usual}. After a usual trip ${fmtMinutes(afterMinutes)} would still be left.` };
}
