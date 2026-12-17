// Data-quality checks on a logger file. They qualify a verdict for the person signing off; they never change
// the verdict, the tab or the engine version.
import { medianIntervalMs } from './excursions.js';
import { fmtMinutes } from './verdict.js';

const MINUTE = 60000;
export const QUALITY_LIMITS = {
  clockAheadMinutes: 10,
  earliestYear: 2000,
  impossibleBelowC: -90,
  impossibleAboveC: 80,
  flatlineMinutes: 360,
  flatlineReadings: 20,
  irregularShare: 0.25,
};

const SEVERITY_RANK = { info: 0, warn: 1, error: 2 };

function longestFlatRun(readings) {
  let best = { length: 0, minutes: 0, start: null };
  let from = 0;
  for (let i = 1; i <= readings.length; i++) {
    if (i < readings.length && readings[i].c === readings[from].c) continue;
    const length = i - from;
    const minutes = Math.round((readings[i - 1].t - readings[from].t) / MINUTE);
    if (minutes > best.minutes) best = { length, minutes, start: readings[from].t, c: readings[from].c };
    from = i;
  }
  return best;
}

/**
 * @param {object} input
 * @param {{t:number,c:number}[]} input.readings normalised readings
 * @param {number} [input.rawCount] rows in the file before exact duplicates were dropped
 * @param {number} input.appliedAt when the file was assessed (epoch ms)
 * @param {object[]} input.gaps from findGaps
 * @param {object[]} input.excursions from findExcursions
 * @param {{notAttributedMinutes:number, perLeg:object[]}} input.custody
 * @param {number} input.legCount handover legs known for the shipment
 * @returns {{ status: 'clean'|'review'|'suspect', checks: {code:string, severity:string, message:string}[] }}
 */
export function checkQuality({ readings, rawCount, appliedAt, gaps = [], excursions = [], custody, legCount = 0 }) {
  const L = QUALITY_LIMITS;
  const checks = [];
  const add = (code, severity, message) => checks.push({ code, severity, message });

  const last = readings.at(-1).t;
  if (appliedAt != null && last > appliedAt + L.clockAheadMinutes * MINUTE) {
    add('clock-ahead', 'warn', `The last reading is dated ${new Date(last).toISOString().slice(0, 16).replace('T', ' ')} UTC, after the file was assessed. The logger's clock may be wrong or set to the wrong zone.`);
  }
  if (readings[0].t < Date.UTC(L.earliestYear, 0, 1)) {
    add('clock-unset', 'warn', `The first reading is dated before ${L.earliestYear}. The logger's clock was probably never set.`);
  }

  const median = medianIntervalMs(readings);
  const steps = readings.slice(1).map((r, i) => r.t - readings[i].t);
  const odd = steps.filter((s) => Math.abs(s - median) > median / 2).length;
  if (steps.length >= 4 && odd / steps.length > L.irregularShare) {
    add('irregular', 'info', `${odd} of ${steps.length} intervals differ from the usual ${fmtMinutes(Math.round(median / MINUTE))} by more than half. The logger may have been reconfigured during the trip.`);
  }

  const dropped = (rawCount ?? readings.length) - readings.length;
  if (dropped > 0) add('duplicates', 'info', `${dropped} repeated row${dropped > 1 ? 's' : ''} (same time, same temperature) ${dropped > 1 ? 'were' : 'was'} counted once.`);

  const impossible = readings.filter((r) => r.c < L.impossibleBelowC || r.c > L.impossibleAboveC);
  if (impossible.length) {
    add('impossible', 'error', `${impossible.length} reading${impossible.length > 1 ? 's are' : ' is'} outside ${L.impossibleBelowC} to ${L.impossibleAboveC} °C (for example ${impossible[0].c} °C). That points to a sensor fault, not the goods.`);
  }

  const flat = longestFlatRun(readings);
  if (flat.minutes >= L.flatlineMinutes && flat.length >= L.flatlineReadings) {
    add('flatline', 'warn', `The temperature stayed at exactly ${flat.c} °C for ${fmtMinutes(flat.minutes)} (${flat.length} readings). A stuck sensor can look like this.`);
  }

  if (gaps.length) {
    add('gaps', 'warn', `${gaps.length} gap${gaps.length > 1 ? 's' : ''} in the record, ${fmtMinutes(gaps.reduce((s, g) => s + g.minutes, 0))} in total. Missing time is not counted.`);
  }

  const warm = excursions.some((e) => e.direction === 'warm');
  if (warm && legCount === 0) {
    add('no-handovers', 'info', 'No handover times are recorded, so the warm time cannot be tied to a custodian.');
  } else if (warm && custody?.notAttributedMinutes > 0) {
    add('handover-gap', 'warn', `${fmtMinutes(custody.notAttributedMinutes)} of warm time falls outside every recorded handover.`);
  }

  const worst = checks.reduce((w, c) => Math.max(w, SEVERITY_RANK[c.severity]), -1);
  const status = worst >= 2 ? 'suspect' : worst === 1 ? 'review' : 'clean';
  return { status, checks };
}
