// Every test value and edge case in plan/04-engine-spec.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  assess, EngineError, findExcursions, findGaps, meanKineticTemperature, parseLoggerCsv, parseTime,
  splitByLegs, validateProfile,
} from '../src/engine/index.js';
import { apportionMinutes } from '../src/engine/tab.js';

const MIN = 60000;
const HOUR = 60 * MIN;
const DAY0 = Date.UTC(2026, 11, 1);

const profile = {
  name: 'Test vaccine', lowC: 2, highC: 8, budgetMinutes: 720, holdBelowFraction: 0.25,
  singleExcursionMaxMinutes: 600, absoluteMaxC: 25, freezeLimitC: 0, freezeSensitive: true,
  autoCloseMaxMinutes: 30, version: 3, source: { kind: 'sample' },
};
const batch = { budgetMinutes: 720, priorMinutes: 0 };

/** A 10-minute series at 5 °C that is exactly `warmMinutes` above 8 °C, starting at `warmFrom` minutes. */
function series(start, totalMinutes, warmFrom, warmMinutes, warmC = 10) {
  const out = [];
  for (let m = 0; m <= totalMinutes; m += 10) {
    let c = 5;
    if (warmMinutes > 0 && (m === warmFrom || m === warmFrom + warmMinutes)) c = 8;
    else if (m > warmFrom && m < warmFrom + warmMinutes) c = warmC;
    out.push({ t: start + m * MIN, c });
  }
  return out;
}

test('tab and verdict: 12 h budget, incidents of 5, 4, 2 and 2 hours', () => {
  const incidents = [300, 240, 120, 120];
  const expected = [[420, 'release'], [180, 'release'], [60, 'hold'], [-60, 'reject']];
  const entries = [];
  incidents.forEach((minutes, i) => {
    const r = assess({
      readings: series(DAY0 + i * 24 * HOUR, 600, 60, minutes), fileHash: `file-${i}`, profile, batch, entries,
    });
    assert.equal(r.tab.addedMinutes, minutes);
    assert.deepEqual([r.tab.balanceMinutes, r.verdict.outcome], expected[i]);
    entries.push({ fileHash: r.fileHash, warmIntervals: r.warmIntervals });
  });
});

test('exactly one quarter left is a release; the rules are named', () => {
  const r = assess({ readings: series(DAY0, 900, 60, 540, 8.5), fileHash: 'a', profile, batch });
  assert.equal(r.tab.balanceMinutes, 180);
  assert.deepEqual([r.verdict.outcome, r.verdict.rule], ['release', 'in-budget']);
  const low = assess({ readings: series(DAY0, 900, 60, 550), fileHash: 'b', profile, batch });
  assert.deepEqual([low.verdict.outcome, low.verdict.rule], ['hold', 'low-balance']);
  const over = assess({ readings: series(DAY0, 900, 60, 730), fileHash: 'c', profile, batch });
  assert.deepEqual([over.verdict.outcome, over.verdict.rule], ['reject', 'overdrawn']);
});

const TRIP = [[0, 5], [3, 4.6], [6, 5.2], [8, 5.5], [8.33, 8], [9, 12], [9.6, 13], [10.2, 11], [10.67, 8],
  [11.5, 5.5], [14, 5], [17.5, 5.4], [17.8, 8], [18.15, 10], [18.5, 8], [19, 5.5], [24, 5]]
  .map(([h, c]) => ({ t: DAY0 + Math.round(h * HOUR), c }));
const LEGS = [
  { name: 'Leg 1', custodian: 'Carrier A', start: DAY0, end: DAY0 + 8 * HOUR },
  { name: 'Airport handover', custodian: 'Airport handler', start: DAY0 + 8 * HOUR, end: DAY0 + 12 * HOUR },
  { name: 'Leg 2', custodian: 'Carrier B', start: DAY0 + 12 * HOUR, end: DAY0 + 24 * HOUR },
];

test('excursions and custody: the sample trip gives 0, 140 and 42 minutes', () => {
  const warm = findExcursions(TRIP, profile).filter((e) => e.direction === 'warm');
  assert.deepEqual(warm.map((e) => [e.minutes, e.peakC]), [[140, 13], [42, 10]]);
  const custody = splitByLegs(warm.map((e) => [e.start, e.end]), LEGS);
  assert.deepEqual(custody.perLeg.map((l) => l.minutes), [0, 140, 42]);
  assert.equal(custody.totalMinutes, 182);
  assert.equal(custody.notAttributedMinutes, 0);
});

test('custody: no legs means nothing is attributed; uncovered time is shown, not guessed', () => {
  const warm = [[DAY0 + 500 * MIN, DAY0 + 640 * MIN]];
  assert.deepEqual(splitByLegs(warm, []), { totalMinutes: 140, perLeg: [], notAttributedMinutes: 140 });
  const partial = splitByLegs(warm, [{ name: 'L', custodian: 'C', start: DAY0, end: DAY0 + 540 * MIN }]);
  assert.deepEqual([partial.perLeg[0].minutes, partial.notAttributedMinutes], [40, 100]);
});

test('custody: overlapping legs never attribute a minute twice, and parts add up to the total', () => {
  const warm = [[DAY0, DAY0 + 100 * MIN]];
  const c = splitByLegs(warm, [
    { name: 'A', custodian: 'A', start: DAY0, end: DAY0 + 70 * MIN },
    { name: 'B', custodian: 'B', start: DAY0 + 40 * MIN, end: DAY0 + 100 * MIN },
  ]);
  assert.deepEqual(c.perLeg.map((l) => l.minutes), [70, 30]);
  assert.deepEqual(apportionMinutes(10, [1, 1, 1]), [4, 3, 3]);
  assert.deepEqual(apportionMinutes(0, [0, 0]), [0, 0]);
});

test('mean kinetic temperature', () => {
  const fixed = (temps) => meanKineticTemperature(temps).toFixed(2);
  assert.equal(fixed(Array(144).fill(5)), '5.00');
  assert.equal(fixed([...Array(120).fill(5), ...Array(24).fill(25)]), '12.88');
  assert.equal(fixed([...Array(130).fill(5), ...Array(14).fill(13)]), '6.21');
});

test('the same file applied twice changes the tab once', () => {
  const first = assess({ readings: series(DAY0, 600, 60, 120), fileHash: 'same', profile, batch });
  const again = assess({
    readings: series(DAY0, 600, 60, 120), fileHash: 'same', profile, batch,
    entries: [{ fileHash: 'same', warmIntervals: first.warmIntervals }],
  });
  assert.deepEqual(again, { duplicate: true, fileHash: 'same' });
});

test('two files that overlap by one hour count that hour once', () => {
  const a = assess({ readings: series(DAY0, 600, 60, 120), fileHash: 'a', profile, batch });
  const b = assess({
    readings: series(DAY0 + 120 * MIN, 600, 0, 120), fileHash: 'b', profile, batch,
    entries: [{ fileHash: 'a', warmIntervals: a.warmIntervals }],
  });
  assert.equal(a.tab.addedMinutes, 120);
  assert.equal(b.tab.addedMinutes, 60);
  assert.equal(b.tab.usedMinutes, 180);
});

test('a 2-hour hole in 10-minute data is a hold, and the hole is never counted as warm', () => {
  const warmAcrossHole = series(DAY0, 600, 60, 300).filter((r) => {
    const m = (r.t - DAY0) / MIN;
    return m <= 120 || m >= 240;
  });
  const gaps = findGaps(warmAcrossHole);
  assert.deepEqual(gaps.map((g) => g.minutes), [120]);
  const r = assess({ readings: warmAcrossHole, fileHash: 'gap', profile, batch });
  assert.deepEqual([r.verdict.outcome, r.verdict.rule], ['hold', 'data-gap']);
  const warm = r.excursions.filter((e) => e.direction === 'warm');
  assert.deepEqual(warm.map((e) => [e.minutes, e.openStart, e.openEnd]), [[60, false, true], [120, true, false]]);
  assert.equal(r.tab.addedMinutes, 180);
});

test('a freeze-sensitive product with one reading at -1 °C is rejected, even with a full budget', () => {
  const readings = series(DAY0, 600, 0, 0);
  readings[10].c = -1;
  const r = assess({ readings, fileHash: 'frozen', profile, batch });
  assert.equal(r.tab.balanceMinutes, 720);
  assert.deepEqual([r.verdict.outcome, r.verdict.rule], ['reject', 'freeze']);
  const hardy = assess({ readings, fileHash: 'frozen', profile: { ...profile, freezeSensitive: false }, batch });
  assert.equal(hardy.verdict.outcome, 'release');
  assert.equal(hardy.verdict.autoClose, false, 'a cold excursion is never closed automatically');
});

test('hard limits, single-excursion limit, MKT rule and auto-close', () => {
  const hot = series(DAY0, 600, 60, 30, 26);
  assert.equal(assess({ readings: hot, fileHash: 'h', profile, batch }).verdict.rule, 'absolute-max');
  const long = assess({
    readings: series(DAY0, 600, 60, 200), fileHash: 'l', profile: { ...profile, singleExcursionMaxMinutes: 120 }, batch,
  });
  assert.deepEqual([long.verdict.outcome, long.verdict.rule], ['hold', 'single-excursion']);
  const mkt = assess({
    readings: series(DAY0, 600, 60, 500, 24), fileHash: 'm', profile: { ...profile, budgetMinutes: 6000 },
    batch: { budgetMinutes: 6000 },
  });
  assert.deepEqual([mkt.verdict.outcome, mkt.verdict.rule], ['hold', 'mkt-high']);
  const small = assess({ readings: series(DAY0, 600, 60, 20), fileHash: 's', profile, batch });
  assert.deepEqual([small.verdict.outcome, small.verdict.autoClose], ['release', true]);
  const medium = assess({ readings: series(DAY0, 600, 60, 40), fileHash: 'n', profile, batch });
  assert.deepEqual([medium.verdict.outcome, medium.verdict.autoClose], ['release', false]);
});

test('prior warm time and observed extremes are taken into account', () => {
  const r = assess({ readings: series(DAY0, 600, 60, 120), fileHash: 'p', profile, batch: { budgetMinutes: 720, priorMinutes: 660 } });
  assert.deepEqual([r.tab.usedMinutes, r.tab.balanceMinutes, r.verdict.rule], [780, -60, 'overdrawn']);
  const seen = assess({ readings: series(DAY0, 600, 0, 0), fileHash: 'o', profile, batch, observed: { minC: -2 } });
  assert.equal(seen.verdict.rule, 'freeze');
});

test('an excursion that starts before the first reading or ends after the last is flagged open-ended', () => {
  const readings = [9, 9, 5, 5, 9].map((c, i) => ({ t: DAY0 + i * 10 * MIN, c }));
  const warm = findExcursions(readings, profile);
  assert.deepEqual(warm.map((e) => [e.openStart, e.openEnd]), [[true, false], [false, true]]);
  assert.deepEqual(warm.map((e) => e.minutes), [13, 3]);
});

test('parser: plain CSV, hash, order and exact duplicates', () => {
  const csv = 'timestamp,temperature\n2026-12-01T00:10:00Z,5.5\n2026-12-01T00:00:00Z,5\n2026-12-01T00:10:00Z,5.5\n';
  const parsed = parseLoggerCsv(csv);
  assert.deepEqual(parsed.readings, [{ t: DAY0, c: 5 }, { t: DAY0 + 10 * MIN, c: 5.5 }]);
  assert.match(parsed.fileHash, /^[0-9a-f]{64}$/);
  assert.equal(parseLoggerCsv(Buffer.from(csv)).fileHash, parsed.fileHash);
  assert.notEqual(parseLoggerCsv(csv + '\n').fileHash, parsed.fileHash);
});

test('parser: preamble, BOM, semicolons with decimal commas, separate date and time columns, zones', () => {
  const a = parseLoggerCsv('﻿Device: TL-200\nSerial;1234\n\nDate Time;Temp (°C)\n2026-12-01 00:00;5,2\n2026-12-01 00:10:00;5,4\n');
  assert.deepEqual(a.readings.map((r) => r.c), [5.2, 5.4]);
  const b = parseLoggerCsv('Date,Time,"Temperature"\n2026-12-01,00:00:00,5\n2026-12-01,00:10:00,6\n');
  assert.deepEqual(b.readings.map((r) => r.t), [DAY0, DAY0 + 10 * MIN]);
  assert.equal(parseTime('2026-12-01T05:30:00+05:30'), DAY0);
  assert.equal(parseTime('1796083200'), 1796083200000);
  assert.equal(parseTime('01/12/2026 00:00'), null);
  assert.equal(parseTime('2026-02-30 00:00'), null);
});

test('parser: bad files are rejected with a message the user can act on', () => {
  const code = (text) => {
    try { parseLoggerCsv(text); } catch (e) { assert.ok(e instanceof EngineError); return e.code; }
    return 'accepted';
  };
  assert.equal(code('time,Temp (°F)\n2026-12-01 00:00,41\n2026-12-01 00:10,42\n'), 'unit');
  assert.equal(code('time,temperature (Fahrenheit)\n2026-12-01 00:00,41\n'), 'unit');
  assert.equal(code('hello\nworld\n'), 'no-header');
  assert.equal(code('time,temp\n2026-12-01 00:00,5\n'), 'too-few');
  assert.equal(code('time,temp\n2026-12-01 00:00,5\n2026-12-01 00:10,abc\n'), 'bad-temperature');
  assert.equal(code('time,temp\n2026-12-01 00:00,5\n2026-12-01 00:10,\n'), 'bad-temperature');
  assert.equal(code('time,temp\n2026-12-01 00:00,5\n01/12/2026 00:10,5\n'), 'bad-time');
  assert.equal(code('time,temp\n2026-12-01 00:00,5\n2026-12-01 00:00,6\n2026-12-01 00:10,6\n'), 'conflict');
  assert.throws(() => parseLoggerCsv('time,temp\n2026-12-01 00:00,5\n2026-12-01 00:10,x\n'), /Line 3/);
});

test('profile validation', () => {
  assert.deepEqual(validateProfile(profile), []);
  assert.equal(validateProfile({ ...profile, lowC: 9 }).length, 1);
  assert.equal(validateProfile({ ...profile, budgetMinutes: 0 }).length, 1);
  assert.equal(validateProfile({ ...profile, freezeLimitC: null }).length, 1);
  assert.equal(validateProfile({ ...profile, source: { kind: 'real', title: 'Label', url: 'http://x' } }).length, 1);
  assert.deepEqual(validateProfile({ ...profile, source: { kind: 'real', title: 'Package insert', url: 'https://example.org/insert.pdf' } }), []);
});
