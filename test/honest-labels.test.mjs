// F22, honest labels: an answer that rests on invented limits says so, wherever it is read; one that rests on
// sourced limits does not carry the warning.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBatch, loadSamples, savePortalProject, saveProfile } from '../src/core/admin.js';
import { linkTicket, processCreated } from '../src/core/intake.js';
import { preShipCheck } from '../src/core/routes.js';
import { preShip } from '../src/core/tools.js';
import { setup, warmCsv } from './support.mjs';

const SAMPLE_NOTE = /product limits used here are sample data, set up for a demonstration/;

async function sourcedProfile(io) {
  return saveProfile(io, {
    name: 'Sourced vaccine', lowC: 2, highC: 8, budgetMinutes: 720, autoCloseMaxMinutes: 30,
    source: { kind: 'real', title: 'Package insert, section 6.4', url: 'https://example.org/insert.pdf' },
  });
}

test('customer answers say when the limits are sample data, and only then', async () => {
  const io = await setup();
  await savePortalProject(io, 'HELP');
  const profile = await sourcedProfile(io);
  await createBatch(io, { id: 'LOT-REAL', productProfileId: profile.id });

  for (const [batch, expectNote] of [['LOT-1', true], ['LOT-REAL', false]]) {
    const request = await io.jira.createIssue({ projectKey: 'HELP', summary: `Delivery of ${batch}` });
    await io.jira.attach(request.key, 'logger.csv', warmCsv(20));
    await processCreated(io, request.key);
    const answer = io.log.replies.at(-1).text;
    assert.match(answer, /so you can use it/);
    assert.equal(SAMPLE_NOTE.test(answer), expectNote, `${batch}: ${answer}`);
    assert.ok(!/min|budget|rule/i.test(answer), 'the note carries no internal words');
  }
});

test('the verdict comment on the ticket says when the limits are sample data', async () => {
  const io = await setup();
  const profile = await sourcedProfile(io);
  await createBatch(io, { id: 'LOT-REAL', productProfileId: profile.id });
  for (const [batch, expectNote] of [['LOT-1', true], ['LOT-REAL', false]]) {
    const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: batch });
    await io.jira.attach(issue.key, 'logger.csv', warmCsv(120));
    await linkTicket(io, issue, { batchId: batch });
    const comment = io.log.comments.find((c) => c.key === issue.key && /^Cold Tab assessed/.test(c.text)).text;
    assert.equal(/product limits are sample data/.test(comment), expectNote, comment);
  }
});

test('the pre-ship check says when the batch limits are sample data', async () => {
  const io = await setup();
  await loadSamples(io, 'CCD');
  assert.equal((await preShipCheck(io, { batchId: 'SAMPLE-LOT-A', destination: 'clinic' })).limitsAreSample, true);
  assert.match((await preShip(io, { batchId: 'SAMPLE-LOT-A', destination: 'clinic' })).limitsAreSample, /sample data/);
});
