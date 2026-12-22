// A ticket the viewer may not open is never named: not on a screen, and not in an answer of an agent tool.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hubView, loadSamples } from '../src/core/admin.js';
import { linkTicket, panelView, processIssue } from '../src/core/intake.js';
import { listValues } from '../src/core/store.js';
import { assessExcursion, dispatchPlanTool, explainVerdict, getLotBudget, laneRisk, loggerRecheck } from '../src/core/tools.js';
import { setup, warmCsv } from './support.mjs';

test('hidden tickets: every screen and tool keeps the numbers and drops the ticket and its file name', async () => {
  const io = await setup();
  await loadSamples(io, 'CCD');
  const own = await io.jira.createIssue({ projectKey: 'CCD', summary: 'A second ticket on the same batch' });
  await io.jira.attach(own.key, 'second.csv', warmCsv(30, '2026-12-08'));
  await linkTicket(io, own, { batchId: 'SAMPLE-LOT-B' });
  await processIssue(io, own.key);

  const entries = await listValues(io.kv, 'entry:');
  const others = entries.filter((e) => e.ticketKey !== own.key);
  assert.ok(others.some((e) => e.batchId === 'SAMPLE-LOT-B'), 'another ticket shares the batch');
  const views = async () => ({
    hub: await hubView(io), panel: await panelView(io, own), lot: await getLotBudget(io, { batchId: 'SAMPLE-LOT-B' }), lanes: await laneRisk(io),
    assess: await assessExcursion(io, { issueKey: own.key }), explain: await explainVerdict(io, { issueKey: own.key }),
    plan: await dispatchPlanTool(io), recheck: await loggerRecheck(io, { logger: others.find((e) => e.logger).logger, errorC: -0.3 }),
  });
  const open = await views();
  assert.ok(open.panel.history.length > 1);
  assert.ok(others.every((e) => JSON.stringify(open.hub).includes(e.ticketKey)), 'an open ticket is named');

  io.hidden = others.map((e) => e.ticketKey);
  const closed = await views();
  for (const [name, view] of Object.entries(closed)) {
    const text = JSON.stringify(view);
    for (const e of others) {
      assert.ok(!text.includes(`"${e.ticketKey}"`), `${name} names ${e.ticketKey}`);
      assert.ok(!text.includes(e.filename), `${name} names ${e.filename}`);
    }
  }
  assert.deepEqual(closed.panel.history.map((h) => h.balanceMinutes), open.panel.history.map((h) => h.balanceMinutes));
  assert.deepEqual(closed.hub.batches.map((b) => [b.id, b.tab, b.history.length]), open.hub.batches.map((b) => [b.id, b.tab, b.history.length]));
  assert.equal(closed.panel.history.at(-1).filename, 'second.csv', 'the ticket being viewed keeps its own file name');
});
