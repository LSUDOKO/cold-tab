// Phase 7 engine parts: the pre-ship verdict and the incident fingerprint. Pure functions, no storage.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyExcursions, findExcursions, parseLoggerCsv, percentile75, preShipVerdict } from '../src/engine/index.js';
import { SAMPLE_CASES } from '../src/core/sample.js';

const H = 60;
const T0 = Date.UTC(2026, 11, 5);
/** A curve at one reading every 10 minutes from (minute, °C) keyframes, joined by straight lines. */
function curve(keyframes, minutes = 1440) {
  const out = [];
  for (let m = 0; m <= minutes; m += 10) {
    const next = keyframes.findIndex(([k]) => k >= m);
    const [m1, c1] = keyframes[next === -1 ? keyframes.length - 1 : next];
    const [m0, c0] = next > 0 ? keyframes[next - 1] : [m1, c1];
    out.push({ t: T0 + m * 60000, c: m1 === m0 ? c1 : c0 + ((c1 - c0) * (m - m0)) / (m1 - m0) });
  }
  return out;
}
const shapes = (readings) => classifyExcursions(readings, findExcursions(readings, { lowC: 2, highC: 8 }), 8);

test('pre-ship: 75th percentile by nearest rank', () => {
  assert.equal(percentile75([10, 20, 30, 40]), 30);
  assert.equal(percentile75([0, 0, 0, 30, 45, 90, 182]), 90);
  assert.equal(percentile75([5]), 5);
});

test('pre-ship: 3 h left on a route that usually costs 4 h says do not ship this way', () => {
  const result = preShipVerdict({ balanceMinutes: 3 * H, budgetMinutes: 12 * H, tripMinutes: [4 * H, 4 * H, 4 * H, 2 * H, 4 * H] });
  assert.deepEqual([result.outcome, result.usualMinutes, result.afterMinutes], ['do-not-ship', 240, -60]);
  assert.match(result.reason, /overdraw it by 1 h/);
});

test('pre-ship: safe, risky, the hold line itself, and too little history', () => {
  const trips = [60, 60, 60, 60, 60];
  const at = (balanceMinutes) => preShipVerdict({ balanceMinutes, budgetMinutes: 720, tripMinutes: trips }).outcome;
  assert.equal(at(600), 'safe');
  assert.equal(at(240), 'safe', 'exactly a quarter left after the trip is not "less than"');
  assert.equal(at(239), 'risky');
  assert.equal(at(60), 'risky', 'nothing left but not overdrawn');
  assert.equal(at(59), 'do-not-ship');
  const thin = preShipVerdict({ balanceMinutes: 600, budgetMinutes: 720, tripMinutes: [0, 0, 0, 10] });
  assert.deepEqual([thin.outcome, thin.trips], ['not-enough-history', 4]);
  assert.match(thin.reason, /4 recorded trips; at least 5/);
});

test('fingerprint: spike, step, drift and sawtooth curves are each labelled', () => {
  // Spike: the door is open for 20 minutes.
  assert.deepEqual(shapes(curve([[0, 5], [600, 5], [610, 11], [620, 11], [630, 5], [1440, 5]])), ['spike']);
  // Step: the unit fails, the box jumps to 12 °C and stays there for four hours.
  assert.deepEqual(shapes(curve([[0, 5], [600, 5], [620, 12], [860, 12], [880, 5], [1440, 5]])), ['step']);
  // Drift: the cooling pack runs out and the box warms slowly for five hours, then is repacked.
  assert.deepEqual(shapes(curve([[0, 5], [400, 5], [700, 13], [720, 5], [1440, 5]])), ['drift']);
  // Sawtooth: a short warm peak every six hours.
  const saw = curve([[0, 5], [100, 5], [110, 10], [120, 5], [460, 5], [470, 10], [480, 5], [820, 5], [830, 10], [840, 5], [1180, 5], [1190, 10], [1200, 5], [1440, 5]]);
  assert.deepEqual(shapes(saw), ['sawtooth', 'sawtooth', 'sawtooth', 'sawtooth']);
  // Three short peaks at irregular times are three spikes, not a sawtooth.
  const irregular = curve([[0, 5], [100, 5], [110, 10], [120, 5], [200, 5], [210, 10], [220, 5], [1000, 5], [1010, 10], [1020, 5], [1440, 5]]);
  assert.deepEqual(shapes(irregular), ['spike', 'spike', 'spike']);
});

test('fingerprint: the sample cases are a spike, a drift then a spike, and a step; cold excursions get no label', () => {
  const labels = SAMPLE_CASES.map((c) => shapes(parseLoggerCsv(Buffer.from(c.csv)).readings));
  assert.deepEqual(labels, [['spike'], ['drift', 'spike'], ['step'], []]);
  const cold = curve([[0, 5], [600, 5], [620, 0], [700, 0], [720, 5], [1440, 5]]);
  assert.deepEqual(shapes(cold), [null]);
});
