// What judging each warm incident on its own would say, as most sites do today. Shown beside the tab
// verdict; it never changes the verdict.
import { fmtMinutes } from './verdict.js';

const OUTCOME_RANK = { pass: 0, hold: 1, reject: 2 };

/**
 * Judges every warm excursion as if it were the batch's only one: against the absolute maximum, the
 * single-excursion limit and the whole budget. No earlier warm time is counted.
 */
export function judgeAlone({ profile, excursions, tabOutcome }) {
  const each = excursions
    .filter((e) => e.direction === 'warm')
    .map((e) => {
      let outcome = 'pass';
      let why = `${fmtMinutes(e.minutes)} is inside the ${fmtMinutes(profile.budgetMinutes)} budget on its own`;
      if (profile.absoluteMaxC != null && e.peakC > profile.absoluteMaxC) {
        outcome = 'reject';
        why = `peak ${e.peakC} °C is above the absolute maximum`;
      } else if (e.minutes > profile.budgetMinutes) {
        outcome = 'reject';
        why = `${fmtMinutes(e.minutes)} is more than the whole budget`;
      } else if (profile.singleExcursionMaxMinutes != null && e.minutes > profile.singleExcursionMaxMinutes) {
        outcome = 'hold';
        why = `${fmtMinutes(e.minutes)} is longer than the ${fmtMinutes(profile.singleExcursionMaxMinutes)} single-excursion limit`;
      }
      return { start: e.start, minutes: e.minutes, peakC: e.peakC, outcome, why };
    });
  const worst = each.reduce((w, x) => (OUTCOME_RANK[x.outcome] > OUTCOME_RANK[w] ? x.outcome : w), 'pass');
  const allPassedAlone = each.length > 0 && worst === 'pass';
  const tabStricter = allPassedAlone && tabOutcome != null && tabOutcome !== 'release';
  let summary;
  if (each.length === 0) summary = 'No warm incident in this file.';
  else if (tabStricter) {
    summary = `Judged one at a time, ${each.length === 1 ? 'the incident passes' : `all ${each.length} incidents pass`}. On the batch's tab the recommendation is ${tabOutcome}: the tab counts warm time from earlier files too.`;
  } else if (allPassedAlone) summary = `Judged one at a time, ${each.length === 1 ? 'the incident passes' : `all ${each.length} incidents pass`}, and the tab agrees.`;
  else summary = `Judged one at a time, the worst incident alone would be a ${worst}.`;
  return { each, worst, allPassedAlone, tabStricter, summary };
}
