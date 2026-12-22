// Read-only views: the last-straw timeline of a batch tab and the decision evidence checklist.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSamples } from '../src/core/admin.js';
import { panelView, reviewChecklist, signOff, tabTimeline } from '../src/core/intake.js';
import { explainVerdict, getLotBudget } from '../src/core/tools.js';
import { setup } from './support.mjs';

const batch = (priorMinutes = 0) => ({ id: 'LOT-T', budgetMinutes: 720, priorMinutes });
const entry = (ticketKey, addedMinutes) => {
  const start = Number(ticketKey.split('-')[1]) * 2000 * 60000;
  return { ticketKey, filename: `${ticketKey}.csv`, warmIntervals: [[start, start + addedMinutes * 60000]], profile: { holdBelowFraction: 0.25 } };
};
const milestones = (rows) => rows.map((r) => r.milestone);

test('timeline: the first entry below the review threshold is marked once', () => {
  const rows = tabTimeline(batch(), [entry('C-1', 300, 420), entry('C-2', 250, 170), entry('C-3', 60, 110)]);
  assert.deepEqual(milestones(rows), [null, 'review-threshold', null]);
  assert.deepEqual(rows[1], { ticketKey: 'C-2', filename: 'C-2.csv', addedMinutes: 250, balanceMinutes: 170, milestone: 'review-threshold' });
});

test('timeline: the first entry below zero is the last straw, and no milestone repeats', () => {
  const rows = tabTimeline(batch(), [entry('C-1', 600, 120), entry('C-2', 200, -80), entry('C-3', 30, -110)]);
  assert.deepEqual(milestones(rows), ['review-threshold', 'overdrawn', null]);
  // One file can take the tab from healthy straight past zero: it is the last straw, and the threshold is not marked later.
  assert.deepEqual(milestones(tabTimeline(batch(), [entry('C-1', 800, -80), entry('C-2', 10, -90)])), ['overdrawn', null]);
});

test('timeline: earlier warm time is its own row, and can already be below the threshold', () => {
  const rows = tabTimeline(batch(660), [entry('C-1', 120, -60)]);
  assert.deepEqual(rows[0], { ticketKey: null, filename: null, prior: true, addedMinutes: 660, balanceMinutes: 60, milestone: 'review-threshold' });
  assert.deepEqual(milestones(rows), ['review-threshold', 'overdrawn']);
  assert.equal(tabTimeline(batch(100), [entry('C-1', 10, 610)])[0].milestone, null);
  assert.equal(tabTimeline(batch(0), [entry('C-1', 10, 710)]).length, 1, 'no prior row without earlier warm time');
});

test('timeline: an empty history gives an empty timeline', () => {
  assert.deepEqual(tabTimeline(batch(), []), []);
  assert.deepEqual(tabTimeline(batch(300), []), []);
});

test('timeline: overlaps spend only the new minutes even if per-file stored balances disagree', () => {
  const hour = 3600000;
  const rows = tabTimeline(batch(360), [
    { ...entry('C-1', 0), warmIntervals: [[0, 4 * hour]], tab: { addedMinutes: 240 } },
    { ...entry('C-2', 0), warmIntervals: [[3 * hour, 7 * hour]], tab: { addedMinutes: 240 } },
  ]);
  assert.deepEqual(rows.map(({ addedMinutes, balanceMinutes, milestone }) => [addedMinutes, balanceMinutes, milestone]),
    [[360, 360, null], [240, 120, 'review-threshold'], [180, -60, 'overdrawn']]);
});

const clean = {
  verdict: { rule: 'in-budget' }, quality: { status: 'clean', checks: [] },
  custody: { totalMinutes: 30, perLeg: [{ name: 'Truck', custodian: 'Carrier', minutes: 30 }], notAttributedMinutes: 0 },
  stress: { status: 'firm', toleranceC: 0.5 },
};
const signed = { signoff: { decision: 'released', by: 'acc-1', at: 1, reason: 'Within budget.', auto: false } };
const statusOf = (rows) => Object.fromEntries(rows.map((r) => [r.code, r.status]));

test('checklist: a clean, reproduced, signed assessment is all ok', () => {
  const rows = reviewChecklist({ latest: { ...clean, logger: 'L-1' }, ticket: signed, reproduced: true });
  assert.deepEqual(statusOf(rows), { 'data-quality': 'ok', custody: 'ok', 'rule-reproduced': 'ok', 'stress-test': 'ok', calibration: 'ok', 'signed-decision': 'ok' });
  for (const r of rows) assert.ok(r.message.length > 10);
});

test('checklist: suspect data and warm time with no custodian need attention', () => {
  const latest = { ...clean, quality: { status: 'suspect', checks: [] }, custody: { totalMinutes: 90, perLeg: [], notAttributedMinutes: 90 } };
  const rows = statusOf(reviewChecklist({ latest, ticket: signed, reproduced: true }));
  assert.equal(rows['data-quality'], 'attention');
  assert.equal(rows.custody, 'attention');
  const noCustody = statusOf(reviewChecklist({ latest: { ...clean, custody: null, quality: null }, ticket: signed, reproduced: true }));
  assert.deepEqual([noCustody['data-quality'], noCustody.custody], ['unknown', 'unknown']);
});

test('checklist: a rule walk that does not match the stored verdict needs attention', () => {
  assert.equal(statusOf(reviewChecklist({ latest: clean, ticket: signed, reproduced: false }))['rule-reproduced'], 'attention');
  assert.equal(statusOf(reviewChecklist({ latest: clean, ticket: signed }))['rule-reproduced'], 'unknown');
});

test('checklist: with no assessment every evidence row is unknown, never ok', () => {
  const rows = statusOf(reviewChecklist({ latest: null, ticket: { signoff: null }, reproduced: undefined }));
  assert.deepEqual(rows, { 'data-quality': 'unknown', custody: 'unknown', 'rule-reproduced': 'unknown', 'stress-test': 'unknown', calibration: 'unknown', 'signed-decision': 'attention' });
});

test('checklist: only a person\'s signature counts as a signed decision', () => {
  const status = (ticket) => statusOf(reviewChecklist({ latest: clean, ticket, reproduced: true }))['signed-decision'];
  assert.equal(status(signed), 'ok');
  assert.equal(status({ signoff: null }), 'attention');
  assert.equal(status({ signoff: { ...signed.signoff, auto: true } }), 'attention');
});

test('the panel, get-lot-budget and explain-verdict carry the views without changing the verdict', async () => {
  const io = await setup();
  const [, hold, reject] = (await loadSamples(io, 'CCD')).issueKeys;
  const lot = await getLotBudget(io, { batchId: 'SAMPLE-LOT-B' });
  assert.deepEqual(lot.timeline.map((r) => [r.ticketKey, r.milestone]), [[null, null], [hold, 'review-threshold']]);
  const lotC = await getLotBudget(io, { batchId: 'SAMPLE-LOT-C' });
  assert.deepEqual(lotC.timeline.map((r) => [r.ticketKey, r.milestone]), [[null, 'review-threshold'], [reject, 'overdrawn']]);

  const view = await panelView(io, await io.jira.getIssue(hold));
  assert.deepEqual(view.timeline, (await getLotBudget(io, { batchId: 'SAMPLE-LOT-B' })).timeline);
  assert.equal(view.checklist.find((r) => r.code === 'rule-reproduced').status, 'ok');

  const before = await explainVerdict(io, { issueKey: hold });
  assert.equal(before.checklist.find((r) => r.code === 'signed-decision').status, 'attention');
  await signOff(io, await io.jira.getIssue(hold), 'acc-9', { decision: 'rejected', reason: 'Stability data does not cover this.' });
  const after = await explainVerdict(io, { issueKey: hold });
  assert.equal(after.checklist.find((r) => r.code === 'signed-decision').status, 'ok');
  assert.deepEqual(after.recommendation, before.recommendation);
});
