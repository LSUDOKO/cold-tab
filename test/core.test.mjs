// The app layer: sample data, the attachment flow, bad files, sign-off, profiles and batches.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBatch, hubView, loadSamples, saveProfile } from '../src/core/admin.js';
import { linkTicket, panelView, processIssue, signOff } from '../src/core/intake.js';
import { fakeIo, setup, warmCsv } from './support.mjs';

test('sample data: a fresh install shows release, hold, reject and a near miss that waits for a person', async () => {
  const io = fakeIo();
  const sample = await loadSamples(io, 'CCD');
  assert.equal(sample.issueKeys.length, 4);
  const views = [];
  for (const key of sample.issueKeys) views.push(await panelView(io, await io.jira.getIssue(key)));
  assert.deepEqual(views.map((v) => [v.latest.verdict.outcome, v.latest.verdict.rule, v.tab.balanceMinutes]),
    [['release', 'in-budget', 700], ['hold', 'low-balance', 58], ['reject', 'overdrawn', -60], ['release', 'in-budget', 720]]);
  assert.deepEqual(views.map((v) => v.state), ['released', 'under-assessment', 'under-assessment', 'under-assessment']);
  assert.equal(views[0].ticket.signoff.auto, true);
  assert.deepEqual(views[1].latest.custody.perLeg.map((l) => [l.custodian, l.minutes]),
    [['Carrier A', 0], ['Airport handler', 140], ['Carrier B', 42]]);
  assert.equal(views[1].latest.custody.notAttributedMinutes, 0);
  assert.equal(views[1].profile.source.kind, 'sample');
  assert.ok(views[1].chart.length > 0 && views[1].chart.some((row) => row[1] === 13));
  assert.deepEqual(io.log.properties[sample.issueKeys[1]], {
    batch: 'SAMPLE-LOT-B', state: 'under-assessment', decision: null, approver: null,
    override: 'no', outcome: null, parent: null,
    verdict: 'hold', rule: 'low-balance', balanceMinutes: 58, usedMinutes: 662, budgetMinutes: 720,
    quality: 'clean', passedAlone: true, decisionMinutes: null,
  });
  assert.deepEqual(io.log.labels[sample.issueKeys[1]], ['coldtab-hold']);
  assert.equal(views[1].latest.alone.tabStricter, true);
  assert.equal(io.issues.get(sample.issueKeys[0]).attachments[0].filename, 'sample-small-slip.csv');

  const before = io.data.size;
  assert.deepEqual(await loadSamples(io, 'CCD'), sample);
  assert.equal(io.data.size, before);
  // Four sample tickets, plus the corrective-action ticket the bad handover opens: it is the third incident on its route within 60 days.
  assert.equal(io.issues.size, 5);
  assert.equal([...io.issues.values()].filter((i) => i.summary === 'Repeat temperature incidents on Distribution centre to Regional clinic').length, 1);
  // The attached copy is the same file, so the trigger does not count it again.
  assert.deepEqual(await processIssue(io, sample.issueKeys[1]), { linked: true, assessed: 0 });
  const hub = await hubView(io);
  assert.deepEqual(hub.batches.map((b) => b.tab.balanceMinutes), [700, 58, -60, 720, 220, 660]);
  assert.equal(hub.profiles.length, 5, 'three sample profiles and two sourced ones');
});

test('attachment flow: link, assess once, never count a file twice', async () => {
  const io = await setup();
  const a = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Truck delay' });
  await io.jira.attach(a.key, 'truck.csv', warmCsv(120));
  await io.jira.attach(a.key, 'photo.png', 'not a logger file');
  assert.deepEqual(await processIssue(io, a.key), { linked: false, assessed: 0 });
  assert.equal((await panelView(io, a)).linked, false);

  assert.deepEqual(await linkTicket(io, a, { batchId: 'LOT-1' }), { linked: true, assessed: 1 });
  assert.deepEqual(await processIssue(io, a.key), { linked: true, assessed: 0 });
  let view = await panelView(io, a);
  assert.deepEqual([view.tab.usedMinutes, view.tab.balanceMinutes, view.latest.verdict.outcome], [120, 600, 'release']);
  assert.equal(view.latest.custody.notAttributedMinutes, 120);

  const b = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Same file again' });
  await io.jira.attach(b.key, 'copy-of-truck.csv', warmCsv(120));
  await linkTicket(io, b, { batchId: 'LOT-1' });
  view = await panelView(io, b);
  assert.equal(view.tab.usedMinutes, 120);
  assert.equal(view.history.length, 1);
  assert.match(io.log.comments.at(-1).text, /already counted for batch LOT-1 on CCD-/);

  await assert.rejects(linkTicket(io, a, { batchId: 'NOPE' }), /does not exist/);
  await createBatch(io, { id: 'LOT-2', productProfileId: 'sample-vaccine' });
  await assert.rejects(linkTicket(io, a, { batchId: 'LOT-2' }), /already has files assessed/);
});

test('a bad file gives a clear error on the ticket and is not retried', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Fahrenheit logger' });
  await io.jira.attach(issue.key, 'us-logger.csv', 'time,Temp (°F)\n2026-12-01 00:00,41\n2026-12-01 00:10,42\n');
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  const view = await panelView(io, issue);
  assert.equal(view.latest, null);
  assert.equal(view.state, 'quarantined');
  assert.match(view.ticket.errors[0].message, /not in Celsius/);
  assert.match(io.log.comments.at(-1).text, /could not read us-logger.csv/);
  const comments = io.log.comments.length;
  await processIssue(io, issue.key);
  assert.equal(io.log.comments.length, comments);
});

test('sign-off: a hold cannot be released without a named person and a reason', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Long delay' });
  await io.jira.attach(issue.key, 'long.csv', warmCsv(480, '2026-12-06'));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  // 480 minutes is over the 240-minute single-excursion limit, so the single-excursion rule fires.
  assert.equal((await panelView(io, issue)).latest.verdict.outcome, 'hold');
  assert.equal(io.log.properties[issue.key].decision, null);

  await assert.rejects(signOff(io, issue, null, { decision: 'released', reason: 'Stability data covers it.' }), /signed in/);
  await assert.rejects(signOff(io, issue, 'acc-1', { decision: 'released', reason: 'ok' }), /reason/);
  await assert.rejects(signOff(io, issue, 'acc-1', { decision: 'shipped', reason: 'Stability data covers it.' }), /decision/);
  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Manufacturer stability data covers 8 h at 10 °C.' });
  let view = await panelView(io, issue);
  assert.deepEqual([view.state, view.ticket.signoff.by, view.ticket.signoff.override], ['released', 'acc-1', false]);
  assert.deepEqual([io.log.properties[issue.key].decision, io.log.properties[issue.key].approver], ['released', 'acc-1']);
  assert.match(io.log.transitions.at(-1).pattern, /releas/);

  // New evidence clears the decision.
  await io.jira.attach(issue.key, 'more.csv', warmCsv(300, '2026-12-07'));
  await processIssue(io, issue.key);
  view = await panelView(io, issue);
  assert.deepEqual([view.state, view.ticket.signoff, view.latest.verdict.outcome], ['review-required', null, 'reject']);
  assert.equal(view.review.previous.by, 'acc-1');
  await signOff(io, issue, 'acc-2', { decision: 'released', reason: 'Released under concession QA-77 after review.' });
  assert.equal((await panelView(io, issue)).ticket.signoff.override, true);

  const empty = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Nothing attached' });
  await linkTicket(io, empty, { batchId: 'LOT-1' });
  await assert.rejects(signOff(io, empty, 'acc-1', { decision: 'released', reason: 'There is nothing to assess here.' }), /nothing to sign off/);
});

test('profiles and batches are validated', async () => {
  const io = fakeIo();
  await assert.rejects(saveProfile(io, { name: 'X', lowC: 8, highC: 2, budgetMinutes: 60, source: { kind: 'sample' } }), /safe range/);
  await assert.rejects(saveProfile(io, { name: 'X', lowC: 2, highC: 8, budgetMinutes: 60, source: { kind: 'real', title: 'Insert' } }), /https link/);
  const saved = await saveProfile(io, { name: 'Vaccine A', lowC: '2', highC: '8', budgetMinutes: '600', freezeSensitive: true, freezeLimitC: '0', source: { kind: 'real', title: 'Package insert', url: 'https://example.org/insert.pdf' } });
  assert.deepEqual([saved.id, saved.version, saved.holdBelowFraction, saved.absoluteMaxC], ['vaccine-a', 1, 0.25, null]);
  await assert.rejects(saveProfile(io, { ...saved, id: undefined }), /already exists/);
  assert.equal((await saveProfile(io, { ...saved, budgetMinutes: 720 })).version, 2);

  const batch = await createBatch(io, { id: 'LOT-9', productProfileId: 'vaccine-a', priorMinutes: 30, priorNote: 'Supplier report 12' });
  assert.deepEqual([batch.budgetMinutes, batch.profileVersion], [720, 2]);
  await assert.rejects(createBatch(io, { id: 'LOT-9', productProfileId: 'vaccine-a' }), /already exists/);
  await assert.rejects(createBatch(io, { id: 'LOT 10', productProfileId: 'vaccine-a' }), /letters, digits/);
  await assert.rejects(createBatch(io, { id: 'LOT-10', productProfileId: 'none' }), /product profile/);
  await assert.rejects(createBatch(io, { id: 'LOT-10', productProfileId: 'vaccine-a', priorMinutes: 30 }), /where the earlier warm time/);
});

test('loading samples again after an upgrade adds new profiles and route history, but no tickets', async () => {
  const { keys } = await import('../src/core/store.js');
  const { SAMPLE_ROUTE_HISTORY } = await import('../src/core/sample.js');
  const io = fakeIo();
  const first = await loadSamples(io, 'CCD');
  // Simulate an install that loaded samples before the upgrade: drop what the upgrade added.
  await io.kv.delete(keys.shipment(SAMPLE_ROUTE_HISTORY[0].id));
  const again = await loadSamples(io, 'CCD');
  assert.deepEqual(again, first);
  assert.ok(await io.kv.get(keys.shipment(SAMPLE_ROUTE_HISTORY[0].id)));
});

test('an install that loaded the first three samples gets only the new sample ticket after an upgrade', async () => {
  const io = fakeIo();
  const first = await loadSamples(io, 'CCD');
  await io.kv.set('settings', { ...(await io.kv.get('settings')), sample: { ...first, issueKeys: first.issueKeys.slice(0, 3) } });
  const count = io.issues.size;
  const again = await loadSamples(io, 'CCD');
  assert.equal(io.issues.size, count + 1);
  assert.deepEqual(again.issueKeys.slice(0, 3), first.issueKeys.slice(0, 3));
  assert.equal(again.issueKeys.length, 4);
});

test('two overlapping runs of the trigger handle a file once: one comment, and a dead run can be retried', async () => {
  const io = await setup();
  const first = await io.jira.createIssue({ projectKey: 'CCD', summary: 'First ticket' });
  await io.jira.attach(first.key, 'logger.csv', warmCsv(60));
  await linkTicket(io, first, { batchId: 'LOT-1' });
  const second = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Same file again' });
  await linkTicket(io, second, { batchId: 'LOT-1' });
  await io.jira.attach(second.key, 'copy.csv', warmCsv(60));

  // The second run starts while the first is downloading the file, as two Jira events close together do.
  const download = io.jira.download;
  let overlapped = false;
  io.jira.download = async (id) => {
    if (!overlapped) {
      overlapped = true;
      await processIssue(io, second.key);
    }
    return download(id);
  };
  await processIssue(io, second.key);
  const repeats = io.log.comments.filter((c) => c.key === second.key && /already counted/.test(c.text));
  assert.equal(repeats.length, 1);

  // A run that dies gives its claim back, so the next event assesses the file.
  const third = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Network fault' });
  await linkTicket(io, third, { batchId: 'LOT-1' });
  await io.jira.attach(third.key, 'new.csv', warmCsv(30, '2026-12-07'));
  io.jira.download = async () => { throw new Error('Jira GET request failed with status 503'); };
  await assert.rejects(processIssue(io, third.key), /503/);
  io.jira.download = download;
  assert.equal((await processIssue(io, third.key)).assessed, 1);
});
