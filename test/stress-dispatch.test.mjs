// The decision stress test, the dispatch plan and the worklist.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hubView, loadSamples, splitBatch } from '../src/core/admin.js';
import { dispatchPlan, suggestLoads } from '../src/core/dispatch.js';
import { contextLozenge, linkTicket, panelView, processIssue, signOff } from '../src/core/intake.js';
import { assessExcursion, dispatchPlanTool, explainVerdict } from '../src/core/tools.js';
import { worklist } from '../src/core/worklist.js';
import { keys as storeKeys } from '../src/core/store.js';
import { preShipCheck } from '../src/core/routes.js';
import { preShipVerdict, stressTest, stressText } from '../src/engine/index.js';
import { SAMPLE_PROFILES } from '../src/core/sample.js';
import { fakeIo, setup, warmCsv } from './support.mjs';

const MIN = 60000;
const profile = SAMPLE_PROFILES[0];
const flat = (c, minutes = 600, step = 10) => Array.from({ length: minutes / step + 1 }, (_, i) => ({ t: i * step * MIN, c }));
const stress = (readings, extra = {}) => stressTest({ readings, fileHash: 'h', profile, batch: { budgetMinutes: 720 }, ...extra });
const samples = async () => {
  const io = fakeIo();
  const { issueKeys } = await loadSamples(io, 'CCD');
  return { io, keys: issueKeys };
};

test('stress test: well inside the range is firm, just under the limit is sensitive', () => {
  assert.equal(stress(flat(5)).status, 'firm');
  const near = stress(flat(7.8));
  assert.deepEqual([near.outcome, near.status, near.warmer.offsetC, near.warmer.outcome, near.warmer.withinTolerance], ['release', 'sensitive', 0.21, 'hold', true]);
  assert.equal(near.colder, null);
  assert.match(stressText(near).headline, /^Sensitive/);
});

test('stress test: a flip outside the logger tolerance is reported but stays firm', () => {
  const s = stress(flat(7.2));
  assert.deepEqual([s.status, s.warmer.offsetC, s.warmer.withinTolerance], ['firm', 0.9, false]);
});

test('stress test: a colder true temperature can cross the freeze limit', () => {
  const s = stress(flat(5).map((r, i) => (i === 30 ? { ...r, c: 0.2 } : r)));
  assert.deepEqual([s.status, s.colder.offsetC, s.colder.outcome, s.colder.rule], ['sensitive', -0.21, 'reject', 'freeze']);
});

test('stress test: missing time counted as warm shows whether the budget could be gone', () => {
  const s = stress([...flat(5, 300), ...flat(5, 300).map((r) => ({ ...r, t: r.t + 1200 * MIN }))]);
  assert.deepEqual([s.gapsWarm.missingMinutes, s.gapsWarm.balanceMinutes, s.gapsWarm.overdrawn], [900, -180, true]);
});

test('stress test: an outcome that changes and changes back between coarse steps is still found', () => {
  const readings = [7.78, 7.78, 7.74, 7.74, 7.78, 7.78].map((c, i) => ({ t: i * 10 * MIN, c }));
  const s = stress(readings, { profile: { ...profile, allowance: 'one-time' } });
  assert.deepEqual([s.status, s.warmer.rule], ['sensitive', 'one-time-repeat']);
});

test('stress test: the input readings are not changed', () => {
  const readings = flat(7.8);
  const copy = structuredClone(readings);
  stress(readings);
  assert.deepEqual(readings, copy);
});

test('a near miss is never closed by rule, and the panel, comment and tools say why', async () => {
  const { io, keys } = await samples();
  const key = keys[3];
  const view = await panelView(io, await io.jira.getIssue(key));
  assert.equal(view.ticket.signoff, null);
  assert.equal(view.latest.verdict.autoClose, true, 'the rule alone would have closed it');
  assert.equal(view.latest.stress.status, 'sensitive');
  assert.equal(view.checklist.find((r) => r.code === 'stress-test').status, 'attention');
  assert.ok(io.log.comments.some((c) => c.key === key && /Sensitive/.test(c.text)));
  const explained = await explainVerdict(io, { issueKey: key });
  assert.deepEqual([explained.stressTest.status, explained.stressTest.changesIfWarmerByC, explained.recommendation.outcome], ['sensitive', 0.21, 'release']);
  assert.equal((await assessExcursion(io, { issueKey: key })).recommendation.outcome, 'release');
  assert.deepEqual(await contextLozenge(io, await io.jira.getIssue(key)), { label: 'Release, sensitive', type: 'moved' });
});

test('a 24-hour file gives every reading its own place on the chart', async () => {
  const { io, keys } = await samples();
  assert.ok(io.log.comments.some((c) => c.key === keys[2] && /is now 1 h over its 12 h budget/.test(c.text)));
  for (const key of keys) {
    const { chart } = await panelView(io, await io.jira.getIssue(key));
    const labels = chart.filter((row) => row[2] === 'Temperature').map((row) => row[0]);
    assert.equal(new Set(labels).size, labels.length, key);
    assert.deepEqual([labels[0], labels.at(-1)], ['00:00', '00:00 +1d']);
  }
});

test('a customer is never told to use a batch that still waits for a person', async () => {
  const io = await setup();
  await io.kv.set('settings', { portalProjectKey: 'HELP' });
  const issue = await io.jira.createIssue({ projectKey: 'HELP', summary: 'Delivery of LOT-1' });
  const near = warmCsv(0).split('\n').map((l) => l.replace(/,(5|8|10)$/, ',7.8')).join('\n');
  await io.jira.attach(issue.key, 'near.csv', near);
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  const reply = io.log.replies.at(-1).text;
  assert.match(reply, /needs a review/);
  assert.doesNotMatch(reply, /you can use it/i);
});

test('pre-ship: an excursion that rounds to 0 minutes still uses a one-time allowance, also after a split', async () => {
  const { io } = await samples();
  await io.kv.set('profile:one', { ...profile, id: 'one', version: 1, allowance: 'one-time' });
  await io.kv.set('batch:ONE-1', { id: 'ONE-1', productProfileId: 'one', budgetMinutes: 720, priorMinutes: 0, createdAt: 1 });
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Blip' });
  await io.jira.attach(issue.key, 'blip.csv', 'timestamp,temperature\n2026-12-05T00:00:00Z,8.1\n2026-12-05T00:01:00Z,7\n2026-12-05T00:02:00Z,7');
  await linkTicket(io, issue, { batchId: 'ONE-1' });
  assert.equal((await panelView(io, issue)).tab.usedMinutes, 0);
  assert.equal((await preShipCheck(io, { batchId: 'ONE-1', destination: 'hospital' })).outcome, 'do-not-ship');
  await splitBatch(io, { batchId: 'ONE-1', children: ['ONE-1A', 'ONE-1B'] });
  assert.equal((await preShipCheck(io, { batchId: 'ONE-1A', destination: 'hospital' })).outcome, 'do-not-ship');
});

test('samples: a run that fails after making the ticket resumes on that ticket', async () => {
  const io = fakeIo();
  const set = io.kv.commit;
  let calls = 0;
  io.kv.commit = async (items) => { calls += 1; if (calls === 4) throw new Error('storage down'); return set(items); };
  await assert.rejects(loadSamples(io, 'CCD'), /storage down/);
  const made = io.issues.size;
  io.kv.commit = set;
  const sample = await loadSamples(io, 'CCD');
  assert.equal(io.issues.size, made);
  assert.equal(new Set(sample.issueKeys).size, 4);
  assert.equal(sample.pending, undefined);
  assert.equal(io.issues.get(sample.issueKeys[3]).attachments.length, 1);
});

test('pre-ship: a one-time allowance already used is not shippable on a route that usually warms', () => {
  const input = { balanceMinutes: 700, budgetMinutes: 720, tripMinutes: [10, 10, 10, 10, 10] };
  assert.equal(preShipVerdict(input).outcome, 'safe');
  assert.equal(preShipVerdict({ ...input, oneTimeUsed: true }).outcome, 'do-not-ship');
  assert.equal(preShipVerdict({ ...input, oneTimeUsed: true, tripMinutes: [0, 0, 0, 0, 0] }).outcome, 'safe');
});

test('dispatch plan: the tight batch goes on the gentle route and blocked batches are never suggested', async () => {
  const { io } = await samples();
  const plan = await dispatchPlan(io);
  const by = Object.fromEntries(plan.suggestions.map((s) => [s.route.split(' to ')[1], s.batchId]));
  assert.deepEqual(by, { 'Regional clinic': 'SAMPLE-LOT-F', 'City hospital': 'SAMPLE-LOT-E' });
  const blocked = Object.fromEntries(plan.rows.map((r) => [r.batchId, r.blocked]));
  assert.match(blocked['SAMPLE-LOT-C'], /overdrawn/);
  assert.match(blocked['SAMPLE-LOT-B'], /still open/);
  assert.match(blocked['SAMPLE-LOT-D'], /still open/);
  assert.equal(blocked['SAMPLE-LOT-A'], null);
});

test('dispatch plan: sub-lots of an undecided or rejected batch are blocked, and of a released one are not', async () => {
  const blockedAfter = async (key, batchId, decision) => {
    const { io, keys } = await samples();
    if (decision) await signOff(io, await io.jira.getIssue(keys[key]), 'acc-1', { decision, reason: 'Reviewed against stability data.' });
    await splitBatch(io, { batchId, children: ['SUB-1', 'SUB-2'] });
    return (await dispatchPlan(io)).rows.find((r) => r.batchId === 'SUB-1').blocked;
  };
  assert.match(await blockedAfter(3, 'SAMPLE-LOT-D'), /SAMPLE-LOT-D \(which it was split from\) is still open/);
  assert.match(await blockedAfter(3, 'SAMPLE-LOT-D', 'rejected'), /rejected batch SAMPLE-LOT-D/);
  assert.equal(await blockedAfter(3, 'SAMPLE-LOT-D', 'released'), null);
});

test('dispatch plan: each batch is suggested once, and only where it stays safe', () => {
  const cell = (outcome) => ({ outcome, afterMinutes: 1 });
  const row = (batchId, balanceMinutes, x, y, blocked = null) => ({ batchId, productId: 'p', product: 'P', balanceMinutes, blocked, cells: { x: cell(x), y: cell(y) } });
  const routes = [{ key: 'x', route: 'X', usualMinutes: 90 }, { key: 'y', route: 'Y', usualMinutes: 10 }];
  const pairs = (rows) => suggestLoads(rows, routes).map((s) => [s.routeKey, s.batchId]);
  assert.deepEqual(pairs([row('A', 500, 'safe', 'safe')]), [['x', 'A']]);
  assert.deepEqual(pairs([row('A', 500, 'safe', 'safe'), row('B', 200, 'risky', 'safe')]), [['x', 'A'], ['y', 'B']]);
  assert.deepEqual(pairs([row('A', 500, 'safe', 'safe', 'A person rejected it.')]), []);
});

test('dispatch plan: a file Jira has but Cold Tab has not assessed blocks the batch', async () => {
  const { io, keys } = await samples();
  assert.equal((await dispatchPlan(io, { destination: 'clinic' })).suggestions[0].batchId, 'SAMPLE-LOT-F');
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Linked, file still arriving' });
  await linkTicket(io, issue, { batchId: 'SAMPLE-LOT-F' });
  await io.jira.attach(issue.key, 'new.csv', warmCsv(20));
  const plan = await dispatchPlan(io, { destination: 'clinic' });
  assert.equal(plan.suggestions[0].batchId, 'SAMPLE-LOT-A', 'the next batch moves up');
  assert.match(plan.rows.find((r) => r.batchId === 'SAMPLE-LOT-F').blocked, /no result yet/);
  await io.jira.attach(keys[0], 'bad.csv', 'not a logger file');
  await processIssue(io, keys[0]);
  assert.match((await dispatchPlan(io)).rows.find((r) => r.batchId === 'SAMPLE-LOT-A').blocked, /no result yet/);
});

test('dispatch plan: sample trips never support a suggestion for a product with real limits', async () => {
  const { io } = await samples();
  await io.kv.set(storeKeys.profile('real'), { ...profile, id: 'real', version: 1, source: { kind: 'real', title: 'Insert', url: 'https://example.org' } });
  await io.kv.set(storeKeys.batch('REAL-1'), { id: 'REAL-1', productProfileId: 'real', budgetMinutes: 720, priorMinutes: 0, createdAt: 1 });
  const plan = await dispatchPlan(io);
  assert.ok(!plan.suggestions.some((s) => s.batchId === 'REAL-1'));
  assert.ok(Object.values(plan.rows.find((r) => r.batchId === 'REAL-1').cells).every((c) => c.outcome === 'not-enough-history'));
});

test('dispatch plan: a decision on a work item the viewer cannot open is not described', async () => {
  const { io, keys } = await samples();
  io.hidden = [keys[1]];
  const { blocked } = (await dispatchPlan(io)).rows.find((r) => r.batchId === 'SAMPLE-LOT-B');
  assert.match(blocked, /cannot open/);
});

test('dispatch plan tool: filters by destination and says when nothing matches', async () => {
  const { io } = await samples();
  const one = await dispatchPlanTool(io, { destination: 'hospital' });
  assert.deepEqual([one.routes.length, one.suggestions.length, one.suggestions[0].batchId], [1, 1, 'SAMPLE-LOT-E']);
  assert.equal((await dispatchPlanTool(io, { destination: 'Distribution centre' })).found, false, 'an origin is not a destination');
  assert.equal((await dispatchPlanTool(io, { destination: 'Mars' })).found, false);
  assert.equal((await dispatchPlanTool(fakeIo())).found, false);
});

test('worklist: most urgent first, and a signed release overtaken by new evidence goes to the top', async () => {
  const { io, keys } = await samples();
  assert.deepEqual((await worklist(io)).map((w) => [w.issueKey, w.kind]), [[keys[2], 'reject'], [keys[1], 'hold'], [keys[3], 'release']]);
  await signOff(io, await io.jira.getIssue(keys[1]), 'acc-1', { decision: 'released', reason: 'Stability data covers the extra time.' });
  assert.ok(!(await worklist(io)).some((w) => w.issueKey === keys[1]));
  const late = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Late logger' });
  await io.jira.attach(late.key, 'late.csv', warmCsv(120));
  await linkTicket(io, late, { batchId: 'SAMPLE-LOT-B' });
  assert.deepEqual([(await worklist(io))[0].issueKey, (await worklist(io))[0].kind], [keys[1], 'recheck']);
  assert.match((await worklist(io))[0].why, /New evidence arrived/);
  io.hidden = [keys[1]];
  assert.ok(!(await worklist(io)).some((w) => w.issueKey === keys[1]), 'a ticket the viewer cannot see is left out');
  assert.ok((await hubView(io)).worklist.length > 0);
});
