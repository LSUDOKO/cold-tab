// Phase 8: sourced profiles with a one-time allowance (WHO controlled temperature chain), and the rule that
// holds a batch when a second excursion arrives on such an allowance.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBatch, hubView, loadSamples, saveProfile } from '../src/core/admin.js';
import { linkTicket, panelView } from '../src/core/intake.js';
import { REFERENCE_PROFILES } from '../src/core/profiles.js';
import { assess, ENGINE_VERSION, validateProfile } from '../src/engine/index.js';
import { fakeIo, warmCsv } from './support.mjs';

const H = 3600000;
const T0 = Date.UTC(2026, 11, 5);
/** Hourly readings at 5 °C, with 30 °C for each [fromHour, toHour) span given. */
const hourly = (hours, ...warm) => Array.from({ length: hours + 1 }, (_, h) => ({ t: T0 + h * H, c: warm.some(([a, b]) => h >= a && h < b) ? 30 : 5 }));
const gardasil = { ...REFERENCE_PROFILES[0], version: 1 };

test('the sourced profiles are valid, real, quoted and one-time', () => {
  assert.equal(ENGINE_VERSION, '1.1.0');
  for (const p of REFERENCE_PROFILES) {
    assert.deepEqual(validateProfile(p), [], p.id);
    assert.equal(p.source.kind, 'real');
    assert.match(p.source.url, /^https:\/\/extranet\.who\.int\/prequal\//);
    assert.ok(p.source.quote.length > 40);
    assert.equal(p.allowance, 'one-time');
    assert.equal(p.absoluteMaxC, 40);
    assert.equal(p.autoCloseMaxMinutes, 0, 'every excursion on an allowance goes to a person');
  }
  assert.deepEqual(REFERENCE_PROFILES.map((p) => p.budgetMinutes), [96 * 60, 15 * 24 * 60]);
  assert.deepEqual(validateProfile({ ...gardasil, allowance: 'twice' }), ['The allowance must be cumulative or one-time.']);
});

test('one-time allowance: the first excursion is judged on the budget, a second one holds', () => {
  const batch = { budgetMinutes: gardasil.budgetMinutes };
  // A 10-hour excursion at 30 °C: well inside 96 hours, so a release, but never closed by rule.
  const first = assess({ readings: hourly(48, [10, 20]), fileHash: 'a', profile: gardasil, batch });
  assert.deepEqual([first.verdict.outcome, first.verdict.rule, first.verdict.autoClose], ['release', 'in-budget', false]);

  // The same batch warm again in a later file: hold, though plenty of budget is left.
  const second = assess({ readings: hourly(48, [30, 32]), fileHash: 'b', profile: gardasil, batch, entries: [first] });
  assert.deepEqual([second.verdict.outcome, second.verdict.rule], ['hold', 'one-time-repeat']);
  assert.match(second.verdict.reason, /already warm before this file/);

  // Two excursions in one file.
  const twice = assess({ readings: hourly(48, [5, 8], [20, 22]), fileHash: 'c', profile: gardasil, batch });
  assert.deepEqual([twice.verdict.rule], ['one-time-repeat']);
  assert.match(twice.verdict.reason, /this file has 2 excursions above range/);

  // Warm time recorded before tracking counts as an earlier excursion.
  const prior = assess({ readings: hourly(48, [5, 8]), fileHash: 'd', profile: gardasil, batch: { ...batch, priorMinutes: 60 } });
  assert.equal(prior.verdict.rule, 'one-time-repeat');

  // A reject still comes first: above 40 °C, or overdrawn.
  const hot = assess({ readings: hourly(48, [5, 8]).map((r) => (r.c === 30 ? { ...r, c: 41 } : r)), fileHash: 'e', profile: gardasil, batch, entries: [first] });
  assert.equal(hot.verdict.rule, 'absolute-max');

  // A cumulative profile keeps the 1.0.0 rules: no single-excursion hold, and the mean kinetic temperature
  // still counts (ten hours at 30 °C in two days puts it above 8 °C).
  const cumulative = { ...gardasil, allowance: 'cumulative' };
  const again = assess({ readings: hourly(48, [30, 32]), fileHash: 'b', profile: cumulative, batch, entries: [first] });
  assert.notEqual(again.verdict.rule, 'one-time-repeat');
  assert.equal(assess({ readings: hourly(48, [10, 20]), fileHash: 'a', profile: cumulative, batch }).verdict.rule, 'mkt-high');
});

test('sample data loads the sourced profiles beside the sample ones, without a sample badge', async () => {
  const io = fakeIo();
  await loadSamples(io, 'CCD');
  const hub = await hubView(io);
  assert.deepEqual(hub.profiles.filter((p) => p.source.kind === 'real').map((p) => p.id).sort(), ['who-gardasil-9', 'who-menfive']);

  await createBatch(io, { id: 'HPV-LOT-1', productProfileId: 'who-gardasil-9' });
  const a = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Outreach day 1' });
  await io.jira.attach(a.key, 'day1.csv', warmCsv(120));
  await linkTicket(io, a, { batchId: 'HPV-LOT-1' });
  const view = await panelView(io, a);
  assert.deepEqual([view.latest.verdict.outcome, view.profile.allowance, view.profile.source.kind], ['release', 'one-time', 'real']);
  assert.match(view.profile.notes, /72 hours at 0 °C to 2 °C/);
  assert.doesNotMatch(io.log.comments.find((c) => c.key === a.key && /^Cold Tab assessed/.test(c.text)).text, /sample data/);

  const b = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Outreach day 2' });
  await io.jira.attach(b.key, 'day2.csv', warmCsv(30, '2026-12-06'));
  await linkTicket(io, b, { batchId: 'HPV-LOT-1' });
  assert.equal((await panelView(io, b)).latest.verdict.rule, 'one-time-repeat');
});

test('re-saving a sourced profile keeps its quote while the link is the same', async () => {
  const io = fakeIo();
  await loadSamples(io, 'CCD');
  const stored = await io.kv.get('profile:who-menfive');
  const { quote, ...rest } = stored.source;
  const saved = await saveProfile(io, { ...stored, source: rest, budgetMinutes: stored.budgetMinutes });
  assert.equal(saved.source.quote, quote);
  assert.equal(saved.allowance, 'one-time');
  const moved = await saveProfile(io, { ...stored, source: { ...rest, url: 'https://example.org/other.pdf' } });
  assert.equal(moved.source.quote, undefined, 'a new document needs its own quote');
});
