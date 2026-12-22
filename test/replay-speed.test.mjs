// The one-press replay of the late logger file, and the overview reading each storage prefix once.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { hubView, loadSamples, sendLateSample } from '../src/core/admin.js';
import { dispatchPlan } from '../src/core/dispatch.js';
import { impactView } from '../src/core/impact.js';
import { linkTicket, panelView, signOff } from '../src/core/intake.js';
import { validateRelease } from '../src/core/release-review.js';
import { SAMPLE_LATE } from '../src/core/sample.js';
import { savedLoss } from '../src/core/savings.js';
import { worklist } from '../src/core/worklist.js';
import { fakeIo, setup, warmCsv } from './support.mjs';

const loaded = async () => {
  const io = fakeIo();
  const { issueKeys } = await loadSamples(io, 'CCD');
  return { io, handover: await io.jira.getIssue(issueKeys[1]), issueKeys };
};
const decide = (io, issue, decision = 'released') => signOff(io, issue, 'acc-1', { decision, reason: 'Synthetic judge exercise.' });
const signedSamples = async () => {
  const made = await loaded();
  await decide(made.io, made.handover);
  return made;
};
const stateOf = async (io) => (await hubView(io)).sampleReplay;
const refuses = async (io, message) => {
  const before = io.issues.size;
  await assert.rejects(sendLateSample(io), (error) => error.name === 'UserError' && message.test(error.message));
  assert.equal(io.issues.size, before, 'no ticket is made');
};
const lateTickets = (io) => [...io.issues.values()].filter((i) => i.summary === SAMPLE_LATE.summary);

test('the late sample file is the published one, byte for byte', async () => {
  assert.ok((await readFile(new URL('../docs/samples/sample-late-logger.csv', import.meta.url))).equals(Buffer.from(SAMPLE_LATE.csv)));
});

test('replay: the late file makes the signed release stale by itself, and the handover ticket is told once', async () => {
  const { io, handover } = await loaded();
  const steps = { handoverKey: handover.key, signed: false, sent: false, reviewNeeded: false, lateKey: null };
  assert.deepEqual(await stateOf(io), steps);
  await decide(io, handover);
  assert.deepEqual(await stateOf(io), { ...steps, signed: true });
  assert.equal((await validateRelease(io, handover.id)).result, true);
  const stored = structuredClone(io.data.get(`ticket:${handover.id}`));
  const comments = io.log.comments.filter((c) => c.key === handover.key).length;

  await sendLateSample(io);
  const [late] = lateTickets(io);
  assert.deepEqual([late.projectKey, late.attachments.map((a) => a.filename)], ['CCD', ['sample-late-logger.csv']]);
  assert.deepEqual(io.data.get(`ticket:${handover.id}`), stored);
  const told = io.log.comments.filter((c) => c.key === handover.key).slice(comments);
  assert.equal(told.length, 1);
  assert.match(told[0].text, /no longer covers batch SAMPLE-LOT-B.*1 h 2 min over/s);
  assert.deepEqual(await stateOf(io), { ...steps, signed: true, sent: true, reviewNeeded: true, lateKey: late.key });
  const lateView = await panelView(io, late);
  assert.deepEqual([lateView.latest.verdict.outcome, lateView.tab.balanceMinutes, lateView.latest.source], ['reject', -62, 'sample']);
  assert.equal((await panelView(io, handover)).state, 'review-required');
  assert.equal((await validateRelease(io, handover.id)).result, false);

  // The fresh review ends the replay, and the earlier release still counts as its first step.
  await decide(io, handover, 'rejected');
  await decide(io, handover, 'rejected');
  assert.deepEqual(await stateOf(io), { ...steps, signed: true, sent: true, lateKey: late.key });
  io.hidden = [late.key];
  assert.deepEqual(await stateOf(io), { ...steps, signed: true, sent: true });
  io.hidden = [handover.key];
  assert.equal(await stateOf(io), null);
});

test('replay: refused without samples, a sample batch, edit permission or a current release', async () => {
  const empty = fakeIo();
  await refuses(empty, /not loaded/);
  assert.equal(await stateOf(empty), null);

  const { io, handover } = await loaded();
  await refuses(io, /Sign a release/);
  await decide(io, handover, 'rejected');
  await refuses(io, /Sign a release/);
  await decide(io, handover);
  io.readOnly = [handover.key];
  await refuses(io, /permission/);
  io.readOnly = [];

  const batch = io.data.get('batch:SAMPLE-LOT-B');
  for (const [other, message] of [[{ ...batch, productProfileId: 'real' }, /not the sample batch/], [{ ...batch, splitAt: 1, children: ['X', 'Y'] }, /was split/]]) {
    io.data.set('batch:SAMPLE-LOT-B', other);
    await refuses(io, message);
    assert.equal(await stateOf(io), null);
  }
  io.data.delete('batch:SAMPLE-LOT-B');
  await refuses(io, /not the sample batch/);
  io.data.set('batch:SAMPLE-LOT-B', batch);

  // Other new evidence made the release stale, so it must be signed again first.
  const extra = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Another file' });
  await io.jira.attach(extra.key, 'other.csv', warmCsv(10));
  await linkTicket(io, extra, { batchId: 'SAMPLE-LOT-B' });
  await refuses(io, /Sign a release/);
});

test('replay: pressing twice, at once or later, makes one ticket', async () => {
  const { io } = await signedSamples();
  const results = await Promise.allSettled([sendLateSample(io), sendLateSample(io)]);
  assert.deepEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
  await sendLateSample(io);
  assert.equal(lateTickets(io).length, 1);
  assert.equal([...io.data.keys()].filter((k) => k.startsWith('entry:SAMPLE-LOT-B:')).length, 2);
});

test('replay: a run that dies before or after the file is counted never makes a second ticket', async () => {
  for (const [part, method] of [['kv', 'commit'], ['jira', 'setProperty']]) {
    const { io } = await signedSamples();
    const real = io[part][method];
    io[part][method] = async () => { throw new Error('down'); };
    await assert.rejects(sendLateSample(io), /down/);
    io[part][method] = real;
    await sendLateSample(io);
    assert.deepEqual([lateTickets(io).length, lateTickets(io)[0].attachments.length], [1, 1], method);
    const { sent, reviewNeeded } = await stateOf(io);
    assert.deepEqual([sent, reviewNeeded], [true, true], method);
  }
});

test('replay: a late file attached by hand counts as sent, and there is no replay when it came before any release', async () => {
  const byHand = async (io) => {
    const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'By hand' });
    await io.jira.attach(issue.key, SAMPLE_LATE.filename, SAMPLE_LATE.csv);
    await linkTicket(io, issue, { batchId: 'SAMPLE-LOT-B' });
    return issue;
  };
  const early = await loaded();
  await byHand(early.io);
  await decide(early.io, early.handover);
  assert.equal(await stateOf(early.io), null);

  const { io } = await signedSamples();
  const issue = await byHand(io);
  assert.deepEqual([(await stateOf(io)).sent, (await stateOf(io)).lateKey], [true, issue.key]);
  await sendLateSample(io);
  assert.equal(lateTickets(io).length, 0);
});

test('replay: loading more samples later keeps the late ticket', async () => {
  const { io } = await signedSamples();
  await sendLateSample(io);
  const settings = io.data.get('settings');
  const { lateIssue, issueKeys } = settings.sample;
  assert.equal(lateIssue.key, lateTickets(io)[0].key);
  // As on a site that loaded its samples before an upgrade added the last one.
  io.data.set('settings', { ...settings, sample: { ...settings.sample, issueKeys: issueKeys.slice(0, 3) } });
  const sample = await loadSamples(io, 'CCD');
  assert.deepEqual([sample.issueKeys.length, sample.lateIssue, sample.pending], [4, lateIssue, undefined]);
});

const deepFreeze = (value) => {
  if (value && typeof value === 'object') Object.values(Object.freeze(value)).forEach(deepFreeze);
  return value;
};

test('overview: every storage read is made once, shared unchanged, and gives the same view', async () => {
  const { io } = await signedSamples();
  await sendLateSample(io);
  const separate = { savedLoss: await savedLoss(io), impact: await impactView(io), dispatch: await dispatchPlan(io), worklist: await worklist(io) };
  const calls = {};
  for (const method of ['list', 'get']) {
    const real = io.kv[method];
    io.kv[method] = async (key) => {
      calls[`${method} ${key}`] = (calls[`${method} ${key}`] ?? 0) + 1;
      return deepFreeze(await real(key)); // a part that changes a shared record throws here
    };
  }
  const view = await hubView(io);
  assert.deepEqual(Object.keys(calls).filter((k) => k.startsWith('list ')).sort(), ['batch:', 'entry:', 'evidence:', 'profile:', 'saved:', 'shipment:', 'ticket:'].map((p) => `list ${p}`));
  assert.deepEqual(Object.entries(calls).filter(([, n]) => n > 1), []);
  for (const [part, value] of Object.entries(separate)) assert.deepEqual(view[part], value, part);
  // Nothing is kept for the next load.
  await hubView(io);
  assert.equal(calls['list ticket:'], 2);
});

test('worklist: ten visible rows in order, however many hidden ones come first', async () => {
  const io = await setup();
  const made = [];
  for (let i = 0; i < 25; i += 1) {
    await io.kv.set(`batch:B-${i}`, { id: `B-${i}`, productProfileId: 'sample-vaccine', budgetMinutes: 720, priorMinutes: 700, createdAt: 1 });
    const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: `Case ${i}` });
    await io.jira.attach(issue.key, `f${i}.csv`, warmCsv(120));
    await linkTicket(io, issue, { batchId: `B-${i}` });
    made.push(issue.key);
  }
  assert.deepEqual((await worklist(io)).map((w) => w.issueKey), made.slice(0, 10));
  io.hidden = made.filter((_, i) => i < 8 || i === 12);
  assert.deepEqual((await worklist(io)).map((w) => w.issueKey), made.filter((k) => !io.hidden.includes(k)).slice(0, 10));
});
