// The engine: fixed arithmetic, no AI, no I/O. The same inputs always give the same outputs.
import { splitByLegs } from './custody.js';
import { findExcursions, findGaps, medianIntervalMs } from './excursions.js';
import { meanKineticTemperature } from './mkt.js';
import { applyToTab } from './tab.js';
import { decide } from './verdict.js';

export { cleanLogger, EngineError, normalizeReadings, parseLoggerCsv, parseTime, sha256 } from './parse.js';
export { findExcursions, findGaps } from './excursions.js';
export { meanKineticTemperature } from './mkt.js';
export { applyToTab, totalMs, unionIntervals } from './tab.js';
export { splitByLegs } from './custody.js';
export { decide, fmtMinutes, RULE_NAMES, traceRules, validateProfile } from './verdict.js';
export { decidedByTab, judgeAlone } from './alone.js';
export { checkQuality, QUALITY_LIMITS } from './quality.js';
export { MIN_TRIPS, percentile75, preShipVerdict } from './preship.js';
export { LOGGER_TOLERANCE, shiftReadings, STRESS_METHOD, stressTest, stressText } from './stress.js';
export { classifyExcursions, SHAPE_RULES, SHAPES } from './fingerprint.js';

// 1.1.0 added the one-time allowance rule. Profiles without `allowance: 'one-time'` give the same results as 1.0.0.
// 1.2.0 lets a profile leave out the mean kinetic temperature. Profiles without `useMkt: false` give the same results as 1.1.0.
export const ENGINE_VERSION = '1.2.0';

const round2 = (x) => Math.round(x * 100) / 100;

/**
 * Assesses one logger file against a product profile and a batch tab.
 * @param {object} input
 * @param {{t: number, c: number}[]} input.readings sorted readings (from parseLoggerCsv or normalizeReadings)
 * @param {string} input.fileHash fingerprint of the source
 * @param {object} input.profile product profile
 * @param {{budgetMinutes: number, priorMinutes?: number}} input.batch
 * @param {{fileHash: string, warmIntervals: [number, number][]}[]} [input.entries] entries already on the tab
 * @param {object[]} [input.legs] legs of the trip, times in epoch ms
 * @param {{minC?: number, maxC?: number}} [input.observed] extremes known from the source beyond the readings
 */
export function assess({ readings, fileHash, profile, batch, entries = [], legs = [], observed = {} }) {
  if (entries.some((e) => e.fileHash === fileHash)) return { duplicate: true, fileHash };

  const gaps = findGaps(readings);
  const excursions = findExcursions(readings, profile, gaps);
  const warmIntervals = excursions.filter((e) => e.direction === 'warm').map((e) => [e.start, e.end]);
  const temps = readings.map((r) => r.c);
  const maxC = Math.max(...temps, observed.maxC ?? -Infinity);
  const minC = Math.min(...temps, observed.minC ?? Infinity);
  const mktC = meanKineticTemperature(temps, profile.activationEnergy);
  const tab = applyToTab({
    budgetMinutes: batch.budgetMinutes,
    priorMinutes: batch.priorMinutes ?? 0,
    earlier: entries.flatMap((e) => e.warmIntervals),
    incoming: warmIntervals,
  });
  // Warm time before this file: earlier files on the tab, or warm time recorded before tracking began.
  const earlierWarm = entries.some((e) => e.warmIntervals.length > 0) || (batch.priorMinutes ?? 0) > 0;
  const verdict = decide({ profile, maxC, minC, tab, gaps, excursions, mktC, earlierWarm });

  return {
    duplicate: false,
    fileHash,
    engineVersion: ENGINE_VERSION,
    profileVersion: profile.version ?? 1,
    stats: {
      count: readings.length,
      firstAt: readings[0].t,
      lastAt: readings[readings.length - 1].t,
      minC,
      maxC,
      medianIntervalMinutes: round2(medianIntervalMs(readings) / 60000),
    },
    mktC: round2(mktC),
    mktForRulesC: mktC,
    gaps,
    excursions,
    warmIntervals,
    custody: splitByLegs(warmIntervals, legs),
    tab,
    verdict,
  };
}
