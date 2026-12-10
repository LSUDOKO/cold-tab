// The receipt portal: a customer request finds its batch and gets a plain answer.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBatch, savePortalProject } from '../src/core/admin.js';
import { linkTicket, panelView, processCreated, processIssue, signOff } from '../src/core/intake.js';
import { batchesNamedIn } from '../src/core/portal.js';
import { setup, warmCsv } from './support.mjs';

async function request(io, { summary = 'Delivery arrived warm', description, csv }) {
  const issue = await io.jira.createIssue({ projectKey: 'HELP', summary, description });
  if (csv) await io.jira.attach(issue.key, 'logger.csv', csv);
  return { issue, result: await processCreated(io, issue.key) };
}

test('a batch id is found only when it stands alone', () => {
  const ids = ['LOT-1', 'LOT-12', 'A.7'];
  assert.deepEqual(batchesNamedIn('Box of lot-1 came warm.', ids), ['LOT-1']);
  assert.deepEqual(batchesNamedIn('Batch LOT-12, second pallet', ids), ['LOT-12']);
  assert.deepEqual(batchesNamedIn('LOT-1.5 and XLOT-1 and LOT-1-B', ids), []);
  assert.deepEqual(batchesNamedIn('Ref (A.7).', ids), ['A.7']);
  assert.deepEqual(batchesNamedIn('A+7 and A17', ids), []);
});

test('a request that names one batch is linked, assessed and told to wait for quality', async () => {
  const io = await setup();
  await savePortalProject(io, 'HELP');
  const { issue, result } = await request(io, { description: 'Batch LOT-1 was on the dock for hours.', csv: warmCsv(480) });
  assert.deepEqual(result, { portal: true, linked: true, assessed: 1 });
  assert.equal((await panelView(io, issue)).latest.verdict.outcome, 'hold');
  assert.equal(io.log.replies.length, 1);
  assert.match(io.log.replies[0].text, /LOT-1 needs a review .* do not use it until/);
  assert.ok(!/min|budget|rule/i.test(io.log.replies[0].text), 'the customer answer carries no internal numbers');

  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Stability data covers 8 h at 10 °C.' });
  assert.match(io.log.replies.at(-1).text, /reviewed batch LOT-1 and released it\. You can use it\./);
  assert.ok(!io.log.replies.at(-1).text.includes('Stability data'), 'the internal reason is not sent to the customer');
});

test('"you can use it" is said only when the rules close the release themselves', async () => {
  const io = await setup();
  await savePortalProject(io, 'HELP');
  const cold = await request(io, { summary: 'Check LOT-1 please', csv: warmCsv(0) });
  assert.equal((await panelView(io, cold.issue)).state, 'released');
  assert.match(io.log.replies.at(-1).text, /so you can use it/);

  await createBatch(io, { id: 'LOT-9', productProfileId: 'sample-vaccine' });
  await request(io, { summary: 'LOT-9 was left out overnight', csv: warmCsv(540, '2026-12-08').replaceAll(',10', ',30') });
  assert.match(io.log.replies.at(-1).text, /outside the limits .* Do not use it\./);
});

test('no batch, or more than one, is never guessed', async () => {
  const io = await setup();
  await savePortalProject(io, 'HELP');
  await createBatch(io, { id: 'LOT-2', productProfileId: 'sample-vaccine' });
  const none = await request(io, { description: 'The box felt warm.', csv: warmCsv(120) });
  assert.deepEqual(none.result, { portal: true, linked: false, assessed: 0 });
  assert.match(io.log.replies.at(-1).text, /could not find the batch number/);
  assert.match(io.log.comments.at(-1).text, /no known batch number/);

  const replies = io.log.replies.length;
  const two = await request(io, { description: 'LOT-1 and LOT-2 came together.', csv: warmCsv(120) });
  assert.equal(two.result.linked, false);
  assert.match(io.log.comments.at(-1).text, /more than one batch number .*LOT-1, LOT-2/);
  assert.equal(io.log.replies.length, replies);

  // An agent links it by hand; the customer then gets the answer.
  await linkTicket(io, two.issue, { batchId: 'LOT-2' });
  assert.match(io.log.replies.at(-1).text, /LOT-2/);
});

test('a file that cannot be read is said so to the customer', async () => {
  const io = await setup();
  await savePortalProject(io, 'HELP');
  await request(io, { summary: 'LOT-1', csv: 'time,Temp (°F)\n2026-12-01 00:00,41\n2026-12-01 00:10,42\n' });
  assert.match(io.log.replies.at(-1).text, /could not read the file logger\.csv/);
});

test('tickets outside the customer-request project get no customer answer', async () => {
  const io = await setup();
  const before = await io.jira.createIssue({ projectKey: 'HELP', summary: 'LOT-1 warm' });
  assert.deepEqual(await processCreated(io, before.key), { portal: false });

  await savePortalProject(io, 'HELP');
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'LOT-1 internal deviation' });
  assert.deepEqual(await processCreated(io, issue.key), { portal: false });
  await io.jira.attach(issue.key, 'truck.csv', warmCsv(120));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  await processIssue(io, issue.key);
  assert.equal(io.log.replies.length, 0);
  await assert.rejects(savePortalProject(io, 'NOPE'), /Choose a project/);
});
