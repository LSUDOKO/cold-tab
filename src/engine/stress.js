// The decision stress test: would this recommendation survive the logger's own error, or the readings it missed?
// It re-runs the same fixed rules on shifted readings. It never changes a verdict, a tab or a sign-off.
import { assess } from './index.js';
import { applyToTab } from './tab.js';

/** WHO's accuracy requirement for programmable loggers in the vaccine cold chain. */
export const LOGGER_TOLERANCE = {
  c: 0.5,
  title: 'WHO/PQS/E06/TR05.1, 4.2.2: accuracy ±0.5 °C or better from -20 °C to +20 °C',
  url: 'https://extranet.who.int/prequal/sites/default/files/document_files/PQS_E006_TR05.1.pdf',
};
const TESTED_TO_C = 2;
// Offsets in °C, nearest first: every 0.01 inside the tolerance, because an outcome can change and change back between
// coarse steps, then every 0.1. Loggers record to 0.01 °C at best.
const OFFSETS = [
  ...Array.from({ length: LOGGER_TOLERANCE.c * 100 }, (_, i) => (i + 1) / 100),
  ...Array.from({ length: (TESTED_TO_C - LOGGER_TOLERANCE.c) * 10 }, (_, i) => (LOGGER_TOLERANCE.c * 10 + i + 1) / 10),
];
export const STRESS_METHOD = `The same rules re-run with every reading moved by a constant offset: in steps of 0.01 °C up to ±${LOGGER_TOLERANCE.c} °C, then 0.1 °C up to ±${TESTED_TO_C} °C.`;

const shift = (c, offset) => Math.round((c + offset) * 1000) / 1000;

/** The readings, and any extremes the source reported beyond them, moved by one constant offset. */
export const shiftReadings = (readings, observed, offset) => ({
  readings: offset ? readings.map((r) => ({ t: r.t, c: shift(r.c, offset) })) : readings,
  observed: observed ? Object.fromEntries(Object.entries(observed).map(([k, c]) => [k, c == null ? c : shift(c, offset)])) : {},
});

/**
 * @param {object} input the same inputs `assess` had, with the entries that were on the tab before this file
 * @returns {{ outcome: string, status: 'firm'|'sensitive', toleranceC: number, testedToC: number,
 *   warmer: object|null, colder: object|null, gapsWarm: object|null, minutesToReview: number, minutesToOverdrawn: number }}
 * `warmer` is the smallest offset at which goods warmer than the log would get another recommendation.
 */
export function stressTest({ readings, fileHash, profile, batch, entries = [], observed }) {
  const run = (offset) => assess({
    ...shiftReadings(readings, observed, offset), fileHash, profile, batch, entries,
  });
  const base = run(0);
  const flip = (sign) => {
    for (const size of OFFSETS) {
      const offsetC = sign * size;
      const { verdict, tab } = run(offsetC);
      if (verdict.outcome !== base.verdict.outcome) {
        return { offsetC, outcome: verdict.outcome, rule: verdict.rule, ruleName: verdict.ruleName, balanceMinutes: tab.balanceMinutes, withinTolerance: size <= LOGGER_TOLERANCE.c };
      }
    }
    return null;
  };
  const warmer = flip(1);
  const colder = flip(-1);
  let gapsWarm = null;
  if (base.gaps.length) {
    const tab = applyToTab({
      budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes ?? 0, earlier: entries.flatMap((e) => e.warmIntervals),
      incoming: [...base.warmIntervals, ...base.gaps.map((g) => [g.start, g.end])],
    });
    gapsWarm = { missingMinutes: base.gaps.reduce((sum, g) => sum + g.minutes, 0), balanceMinutes: tab.balanceMinutes, overdrawn: tab.balanceMinutes < 0 };
  }
  const holdBelow = (profile.holdBelowFraction ?? 0.25) * batch.budgetMinutes;
  return {
    outcome: base.verdict.outcome,
    status: warmer?.withinTolerance || colder?.withinTolerance ? 'sensitive' : 'firm',
    toleranceC: LOGGER_TOLERANCE.c, testedToC: TESTED_TO_C,
    warmer, colder, gapsWarm,
    minutesToReview: Math.max(0, Math.floor(base.tab.balanceMinutes - holdBelow)),
    minutesToOverdrawn: Math.max(0, base.tab.balanceMinutes),
  };
}

const NAMES = { release: 'Release', hold: 'Hold', reject: 'Reject' };

/** The result in plain sentences, the same in the panel, the report and the agent's answer. */
export function stressText(s) {
  const side = (f, word) => (f
    ? `If the goods were really ${Math.abs(f.offsetC)} °C ${word} than logged, the recommendation becomes ${NAMES[f.outcome]} (${f.ruleName.toLowerCase()}).`
    : `Up to ${s.testedToC} °C ${word} than logged, the recommendation stays ${NAMES[s.outcome]}.`);
  // Inside the tolerance every 0.01 °C was tried, so the outcome stands for any smaller error than the nearest flip.
  const flips = [s.warmer, s.colder].filter((f) => f?.withinTolerance).map((f) => Math.abs(f.offsetC));
  const within = flips.length ? Math.round((Math.min(...flips) - 0.01) * 100) / 100 : 0;
  return {
    settle: within > 0 ? `A calibration certificate showing this logger reads within ±${within} °C would settle it.` : null,
    headline: s.status === 'firm'
      ? `Firm: ${NAMES[s.outcome]} stands across the ±${s.toleranceC} °C a WHO-specified logger may be off`
      : `Sensitive: an error inside the ±${s.toleranceC} °C a WHO-specified logger may be off changes ${NAMES[s.outcome]}`,
    lines: [side(s.warmer, 'warmer'), side(s.colder, 'colder')],
  };
}
