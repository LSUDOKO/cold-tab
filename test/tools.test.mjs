// The read-only tools behind the Rovo agent, the skill and the MCP server.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSamples } from '../src/core/admin.js';
import { panelView, signOff } from '../src/core/intake.js';
import { assessExcursion, getLotBudget, laneRisk } from '../src/core/tools.js';
import { setup } from './support.mjs';

async function samples() {
  const io = await setup();
  const { issueKeys } = await loadSamples(io, 'CCD');
  return { io, release: issueKeys[0], hold: issueKeys[1], reject: issueKeys[2] };
}

test('assess-excursion returns exactly the numbers the panel shows', async () => {
  const { io, hold } = await samples();
  const view = await panelView(io, await io.jira.getIssue(hold));
  const result = await assessExcursion(io, { issueKey: hold.toLowerCase() });
  assert.equal(result.found, true);
  assert.equal(result.recommendation.outcome, 'hold');
  assert.equal(result.recommendation.rule, view.latest.verdict.rule);
  assert.equal(result.warmTime.addedByThisFile.minutes, 182);
  assert.equal(result.warmTime.leftAfterThisFile.minutes, 58);
  assert.equal(result.warmTime.addedByThisFile.text, '3 h 2 min (182 minutes)');
  assert.equal(result.warmTime.leftAfterThisFile.text, '58 min');
  assert.equal(result.warmTime.addedByThisFile.minutes, view.latest.tab.addedMinutes);
  assert.equal(result.batchTabNow.left.minutes, view.tab.balanceMinutes);
  assert.deepEqual(result.excursions.map((x) => x.minutes), view.latest.excursions.map((x) => x.minutes));
  assert.equal(result.custody.perLeg.reduce((sum, l) => sum + l.warm.minutes, 0) + result.custody.notAttributed.minutes, 182);
  assert.equal(result.decision, null);
  assert.match(result.decisionNeeded, /qualified person/);
  assert.equal(result.product.limitsSource.kind, 'sample');
  assert.equal(result.repeatable.fileFingerprint, view.latest.fileHash);
});

test('assess-excursion separates the recommendation from the recorded decision', async () => {
  const { io, release, hold } = await samples();
  assert.equal((await assessExcursion(io, { issueKey: release })).decision.closedByRule, true);
  await signOff(io, await io.jira.getIssue(hold), 'acc-9', { decision: 'rejected', reason: 'Stability data does not cover this.' });
  const after = await assessExcursion(io, { issueKey: hold });
  assert.equal(after.recommendation.outcome, 'hold');
  assert.deepEqual([after.decision.decision, after.decision.byAccountId, after.decision.closedByRule], ['rejected', 'acc-9', false]);
  assert.equal(after.decisionNeeded, null);
});

test('assess-excursion gives nothing away about tickets the caller cannot see', async () => {
  const { io, hold } = await samples();
  io.hidden = [hold];
  const denied = await assessExcursion(io, { issueKey: hold });
  const absent = await assessExcursion(io, { issueKey: 'CCD-99999' });
  assert.equal(denied.found, false);
  assert.equal(denied.message.replace(hold, 'X'), absent.message.replace('CCD-99999', 'X'));
  assert.deepEqual(Object.keys(denied).sort(), ['found', 'message', 'notice']);
  for (const bad of ['', null, 'not a key', "CCD-1' OR 1=1", '../CCD-1']) assert.equal((await assessExcursion(io, { issueKey: bad })).found, false);
});

test('assess-excursion says what is missing on a ticket with no batch or no file', async () => {
  const { io } = await samples();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'New deviation' });
  assert.match((await assessExcursion(io, { issueKey: issue.key })).message, /not linked to a batch/);
});

test('get-lot-budget returns the tab and its history, and finds a batch whatever the letter case', async () => {
  const { io, hold } = await samples();
  const lot = await getLotBudget(io, { batchId: 'sample-lot-b' });
  assert.equal(lot.batchId, 'SAMPLE-LOT-B');
  assert.equal(lot.left.minutes, 58);
  assert.equal(lot.used.minutes + lot.left.minutes, lot.budget.minutes);
  assert.deepEqual(lot.history.map((h) => [h.ticket, h.added.minutes, h.recommendation]), [[hold, 182, 'hold']]);
  assert.equal((await getLotBudget(io, { batchId: 'SAMPLE-LOT-C' })).overdrawn, true);
  assert.equal((await getLotBudget(io, { batchId: 'NOPE' })).found, false);
  assert.equal((await getLotBudget(io, {})).found, false);
});

test('lane-risk counts incidents per route and who held the goods', async () => {
  const { io, hold } = await samples();
  const all = await laneRisk(io);
  assert.equal(all.routes.length, 2);
  const [route] = all.routes;
  assert.equal(route.route, 'Distribution centre to Regional clinic');
  // The sample trip plus six earlier sample trips (three of them incidents: 30, 90 and 45 minutes).
  assert.deepEqual([route.shipments, route.tripsRecorded, route.filesAssessed, route.incidents, route.warmTimeInIncidents.minutes], [7, 7, 1, 4, 347]);
  assert.equal(route.warmTimeByCustodian.reduce((sum, c) => sum + c.minutes, 0), 347);
  assert.equal(route.lastIncidents.at(-1).ticket, hold);
  assert.equal(route.lastIncidents[0].ticket, null, 'a sample history trip has no ticket');
  assert.equal((await laneRisk(io, { origin: 'distribution', destination: 'CLINIC' })).routes.length, 1);
  assert.equal((await laneRisk(io, { origin: 'Mars' })).found, false);
  assert.match(all.basis, /not a forecast/);
});
