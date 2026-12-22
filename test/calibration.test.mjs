// The logger recheck: a failed calibration traced to past decisions, and the fresh review it opens.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { hubView, loadSamples, saveReportSpace, splitBatch } from '../src/core/admin.js';
import { openReviews, recheckLogger } from '../src/core/calibration.js';
import { linkTicket, panelView, processIssue, setLogger, signOff } from '../src/core/intake.js';
import { validateRelease } from '../src/core/release-review.js';
import { explainVerdict, loggerRecheck } from '../src/core/tools.js';
import { worklist } from '../src/core/worklist.js';
import { parseLoggerCsv, stressTest, stressText } from '../src/engine/index.js';
import { SAMPLE_PROFILES } from '../src/core/sample.js';
import { fakeIo, warmCsv } from './support.mjs';

const LOW = { logger: 'sample-log-1', errorC: -0.3 };
const HIGH = { logger: 'SAMPLE-LOG-2', errorC: 2.5 };
const samples = async () => {
  const io = fakeIo();
  const { issueKeys: keys } = await loadSamples(io, 'CCD');
  const issue = (i) => io.jira.getIssue(keys[i]);
  const sign = async (i, decision) => signOff(io, await issue(i), 'acc-1', { decision, reason: 'Reviewed the batch evidence.' });
  return { io, keys, issue, sign };
};
const byKey = (r) => Object.fromEntries(r.rows.map((x) => [x.issueKey, x]));

test('the serial is read from the lines above the table, and only from there', () => {
  const table = 'timestamp,temperature\n2026-12-05T00:00:00Z,5\n2026-12-05T00:10:00Z,5\n';
  const serial = (text) => parseLoggerCsv(text).logger;
  assert.equal(serial(`Serial Number: tt-004512\n${table}`), 'TT-004512');
  assert.equal(serial(`Device;X\nLogger ID;AB/12.3\n${table}`), 'AB/12.3');
  assert.equal(serial(`"Serial","Q-77"\n${table}`), 'Q-77');
  assert.equal(serial(`Serial Number: <script>\n${table}`), null);
  assert.equal(serial(table), null);
});

test('a sensitive release says what certificate would settle it', () => {
  const readings = Array.from({ length: 61 }, (_, i) => ({ t: i * 600000, c: 7.8 }));
  const s = stressTest({ readings, fileHash: 'h', profile: SAMPLE_PROFILES[0], batch: { budgetMinutes: 720 } });
  assert.match(stressText(s).settle, /within ±0\.2 °C/);
  assert.equal(stressText({ ...s, warmer: { ...s.warmer, offsetC: 0.01 } }).settle, null, 'no certificate shows zero error');
  assert.equal(stressText({ ...s, status: 'firm', warmer: null, colder: null }).settle, null);
});

test('a logger that read low: the signed near miss is at risk, the small slip stands', async () => {
  const { io, keys, sign } = await samples();
  assert.equal(byKey(await recheckLogger(io, LOW))[keys[3]].result, 'open-changes');
  await sign(3, 'released');
  const before = structuredClone([...io.data]);
  const r = await recheckLogger(io, LOW);
  assert.deepEqual([r.filesCorrected, r.batches, r.atRisk, r.inDoubt, r.hidden], [2, 2, 1, 0, 0]);
  assert.deepEqual([r.rows[0].issueKey, r.rows[0].result, r.rows[0].was, r.rows[0].now], [keys[3], 'release-at-risk', 'release', 'hold']);
  assert.equal(byKey(r)[keys[0]].result, 'stands');
  assert.deepEqual([...io.data], before, 'checking writes nothing');
});

test('a logger that read high: a rejected batch may have been good', async () => {
  const { io, keys, sign } = await samples();
  await sign(2, 'rejected');
  const row = byKey(await recheckLogger(io, HIGH))[keys[2]];
  assert.deepEqual([row.result, row.was, row.now], ['reject-in-doubt', 'reject', 'hold']);
  assert.ok(row.leftNow > row.leftWas);
});

test('opening the review makes the signature stale, stops the Jira release and keeps every stored number', async () => {
  const { io, keys, issue, sign } = await samples();
  await saveReportSpace(io, '900');
  await sign(3, 'released');
  const { id } = await issue(3);
  assert.equal((await validateRelease(io, id)).result, true);
  const entries = (d) => structuredClone([...d].filter(([k]) => /^(entry|readings):/.test(k)));
  const stored = entries(io.data);
  assert.deepEqual(await openReviews(io, 'acc-1', LOW), { opened: [keys[3]], skipped: 0, notEditable: 0, failed: 0 });
  assert.deepEqual(entries(io.data), stored);
  assert.equal((await validateRelease(io, id)).result, false);
  assert.equal(io.log.properties[keys[3]].decision, null);
  assert.match(io.log.comments.at(-1).text, /read 0\.3 °C low.*HOLD \(it was RELEASE\)/);
  assert.match((await worklist(io))[0].why, /SAMPLE-LOG-1 failed its calibration/);
  const view = await panelView(io, await issue(3));
  assert.deepEqual([view.review.status, view.findings[0].own.now, view.latest.verdict.outcome], ['changed', 'hold', 'release']);
  assert.equal(view.checklist.find((c) => c.code === 'calibration').status, 'attention');
  assert.equal(byKey(await recheckLogger(io, LOW))[keys[3]].result, 'in-review');
  await assert.rejects(openReviews(io, 'acc-1', LOW), /no review to open/);

  await sign(3, 'released');
  assert.equal((await validateRelease(io, id)).result, true, 'a person may still release, knowing the finding');
  assert.match(io.log.pages.at(-1).body, /Calibration findings known at the decision/);
  assert.doesNotMatch(io.log.pages[0].body, /Calibration findings/);
  assert.equal(byKey(await recheckLogger(io, LOW))[keys[3]].result, 'reviewed');
  assert.equal(byKey(await recheckLogger(io, { ...LOW, errorC: -0.4 }))[keys[3]].result, 'release-at-risk', 'a different error is a new finding');
});

test('a finding stays on the batch when a new file arrives, and stops closing by rule', async () => {
  const { io, sign } = await samples();
  await sign(3, 'released');
  await openReviews(io, 'acc-1', LOW);
  const next = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Next trip' });
  await io.jira.attach(next.key, 'next.csv', warmCsv(0));
  await linkTicket(io, next, { batchId: 'SAMPLE-LOT-D' });
  const view = await panelView(io, next);
  assert.deepEqual([view.latest.verdict.autoClose, view.ticket.signoff, view.findings.length], [true, null, 1]);
});

test('a release on one ticket is at risk when the faulty logger was used on another ticket of the batch', async () => {
  const { io, keys, sign } = await samples();
  const other = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Second leg' });
  await io.jira.attach(other.key, 'second.csv', `Serial: Z-9\n${warmCsv(0, '2026-12-06').replaceAll(',5', ',7.9')}`);
  await linkTicket(io, other, { batchId: 'SAMPLE-LOT-D' });
  await sign(3, 'released');
  const r = byKey(await recheckLogger(io, { logger: 'Z-9', errorC: -0.3 }));
  assert.equal(r[keys[3]].result, 'release-at-risk');
  assert.equal(r[other.key].result, 'open-changes');
});

test('access: hidden tickets are counted and not named, and only an editor can open a review', async () => {
  const { io, keys, sign } = await samples();
  await sign(3, 'released');
  io.hidden = [keys[3]];
  const r = await recheckLogger(io, LOW);
  assert.deepEqual([r.hidden, r.atRisk], [1, 0]);
  assert.ok(!JSON.stringify(r).includes(`"${keys[3]}"`));
  await assert.rejects(openReviews(io, 'acc-1', LOW), /permission to edit/);
  io.hidden = [];
  io.readOnly = [keys[3]];
  await assert.rejects(openReviews(io, 'acc-1', LOW), /Nothing was changed/);
  await assert.rejects(openReviews(io, null, LOW), /signed in/);
});

test('period, split batches, input checks and the serial typed on a ticket', async () => {
  const { io, keys, issue } = await samples();
  assert.equal((await recheckLogger(io, { ...LOW, since: '2026-12-03' })).batches, 0);
  assert.equal((await recheckLogger(io, { ...LOW, since: '2026-12-02' })).batches, 2, 'a file that ends on the day counts');
  for (const bad of [{ logger: '' }, { errorC: 0 }, { errorC: '' }, { errorC: 9 }, { errorC: 'x' }, { since: 'yesterday' }, { since: '2026-13-01' }, { since: '2026-02-30' }]) {
    await assert.rejects(recheckLogger(io, { ...LOW, ...bad }), { name: 'UserError' }, JSON.stringify(bad));
  }
  const { fileHash } = (await panelView(io, await issue(0))).latest;
  await assert.rejects(setLogger(io, await issue(1), 'acc-1', { serial: 'NEW-1', fileHash }), /Reload the panel/);
  await setLogger(io, await issue(0), 'acc-1', { serial: ' new-1 ', fileHash });
  assert.deepEqual((await hubView(io)).loggers.map((l) => [l.serial, l.files]), [['NEW-1', 1], ['SAMPLE-LOG-1', 1], ['SAMPLE-LOG-2', 2]]);
  await splitBatch(io, { batchId: 'SAMPLE-LOT-D', children: ['D1', 'D2'] });
  const row = byKey(await recheckLogger(io, LOW))[keys[3]];
  assert.deepEqual([row.result, row.children], ['split', ['D1', 'D2']]);
});

test('samples loaded by an earlier version get their serials on the next load', async () => {
  const { io } = await samples();
  for (const [k, v] of io.data) if (k.startsWith('entry:')) io.data.set(k, { ...v, logger: undefined });
  assert.equal((await hubView(io)).loggers.length, 0);
  await loadSamples(io, 'CCD');
  assert.equal((await hubView(io)).loggers.length, 2);
});

test('the agent tool answers from the same check and explains bad input', async () => {
  const { io, keys, sign } = await samples();
  await sign(3, 'released');
  const t = await loggerRecheck(io, LOW);
  assert.deepEqual([t.releasesAtRisk, t.tickets[0].ticket, t.tickets[0].recommendationCorrected], [1, keys[3], 'hold']);
  assert.match((await loggerRecheck(io, { logger: 'SAMPLE-LOG-1' })).message, /error found/);
  assert.equal((await loggerRecheck(io, { logger: 'NOPE-1', errorC: 1 })).found, false);
});

/** A second ticket on a sample batch, with one file from its own logger. */
const addFile = async (io, batchId, serial, day, { warm = 0, cool = 5, ticket } = {}) => {
  const issue = ticket ?? await io.jira.createIssue({ projectKey: 'CCD', summary: 'Next leg' });
  await io.jira.attach(issue.key, `${serial}.csv`, `Serial: ${serial}\n${warmCsv(warm, day).replaceAll(',5', `,${cool}`)}`);
  if (ticket) await processIssue(io, issue.key); else await linkTicket(io, issue, { batchId });
  return io.jira.getIssue(issue.key);
};
const release = async (io, issue) => signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Reviewed the batch evidence.' });

test('a released sub-lot is found when the failed logger was only used before the split', async () => {
  const { io } = await samples();
  await splitBatch(io, { batchId: 'SAMPLE-LOT-D', children: ['D1', 'D2'] });
  const child = await addFile(io, 'D1', 'OWN-1', '2026-12-06', { warm: 120 });
  await addFile(io, 'D1', 'OWN-2', '2026-12-07', { warm: 120, ticket: child });
  await release(io, child);
  const row = byKey(await recheckLogger(io, { ...LOW, errorC: -0.5 }))[child.key];
  assert.equal(row.batchId, 'D1');
  assert.ok(row.leftNow < row.leftWas, 'the inherited warm time grew');
  assert.equal(row.result, 'release-at-risk');
  assert.deepEqual((await openReviews(io, 'acc-1', { ...LOW, errorC: -0.5 })).opened, [child.key]);
  assert.equal((await validateRelease(io, child.id)).result, false);
  assert.ok((await panelView(io, child)).findings[0].own.leftNow < row.leftWas);
});

test('a second finding is recorded on a batch that already waits for a review', async () => {
  const { io, keys, issue, sign } = await samples();
  await sign(3, 'released');
  await openReviews(io, 'acc-1', LOW);
  const worse = { ...LOW, errorC: -0.5 };
  assert.equal(byKey(await recheckLogger(io, worse))[keys[3]].result, 'release-at-risk');
  assert.deepEqual((await openReviews(io, 'acc-1', worse)).opened, [keys[3]]);
  assert.deepEqual((await panelView(io, await issue(3))).findings.map((f) => f.errorC), [-0.3, -0.5]);
});

test('a file added after the finding is shown corrected too', async () => {
  const { io, sign } = await samples();
  await sign(3, 'released');
  await openReviews(io, 'acc-1', LOW);
  const next = await addFile(io, 'SAMPLE-LOT-D', 'SAMPLE-LOG-1', '2026-12-06', { cool: 7.9 });
  const [finding] = (await panelView(io, next)).findings;
  assert.ok(finding.own.corrected);
  assert.ok(finding.own.leftNow < finding.own.leftWas);
});

test('two people opening the same review record it once, and a Jira failure is finished by a retry', async () => {
  const { io, keys, issue, sign } = await samples();
  await sign(3, 'released');
  const { comment } = io.jira;
  io.jira.comment = async () => { throw new Error('Jira is down'); };
  await assert.rejects(openReviews(io, 'acc-1', LOW), /again to finish/);
  io.jira.comment = comment;
  const { revision } = io.data.get('evidence:SAMPLE-LOT-D');
  assert.equal((await validateRelease(io, (await issue(3)).id)).result, false);
  assert.equal((await recheckLogger(io, LOW)).toOpen, 1);
  const said = io.log.comments.length;
  const results = await Promise.allSettled([openReviews(io, 'acc-1', LOW), openReviews(io, 'acc-2', LOW)]);
  assert.ok(results.some((r) => r.status === 'fulfilled'));
  assert.deepEqual([io.log.comments.length - said, io.data.get('evidence:SAMPLE-LOT-D').revision === revision, io.data.get('evidence:SAMPLE-LOT-D').findings.length], [1, true, 1]);
  assert.equal(byKey(await recheckLogger(io, LOW))[keys[3]].result, 'in-review');
});

test('nothing from a ticket the person cannot open or edit is shown, named or written to', async () => {
  const { io, keys, sign } = await samples();
  const other = await addFile(io, 'SAMPLE-LOT-D', 'Z-9', '2026-12-06', { cool: 7.9 });
  await sign(3, 'released');
  const z9 = { logger: 'Z-9', errorC: -0.3 };
  io.hidden = [other.key];
  const r = await recheckLogger(io, z9);
  assert.deepEqual([r.rows.length, r.rows[0].result, r.rows[0].filename, r.rows[0].now, r.hidden], [1, 'release-at-risk', null, null, 1]);
  assert.ok(!JSON.stringify(r).includes('Z-9.csv'));
  assert.ok(!(await hubView(io)).loggers.some((l) => l.serial === 'Z-9'));
  const said = io.log.comments.length;
  assert.deepEqual(await openReviews(io, 'acc-1', z9), { opened: [keys[3]], skipped: 0, notEditable: 1, failed: 0 });
  assert.deepEqual(io.log.comments.slice(said).map((c) => c.key), [keys[3]]);
  assert.doesNotMatch(io.log.comments.at(-1).text, /Z-9\.csv/);
});

test('a rejection is judged on the file it was signed for', async () => {
  const { io, keys, issue, sign } = await samples();
  await addFile(io, 'SAMPLE-LOT-C', 'COLD-1', '2026-12-08', { cool: -3, ticket: await issue(2) });
  await sign(2, 'rejected');
  assert.equal(byKey(await recheckLogger(io, HIGH))[keys[2]].result, 'stands', 'the frozen second file still rejects');
});

test('missing readings are never reported as a decision that stands', async () => {
  const { io, keys, sign } = await samples();
  await sign(3, 'released');
  for (const k of [...io.data.keys()]) if (k.startsWith('readings:SAMPLE-LOT-D:')) io.data.delete(k);
  const r = await recheckLogger(io, LOW);
  assert.deepEqual([byKey(r)[keys[3]].result, r.unreadable, r.atRisk], ['unknown', 1, 0]);
});

test('the agent sees the finding, and a serial set after it makes the signature stale', async () => {
  const { io, keys, issue, sign } = await samples();
  const other = await addFile(io, 'SAMPLE-LOT-D', 'Z-9', '2026-12-06');
  await sign(3, 'released');
  await openReviews(io, 'acc-1', LOW);
  const told = await explainVerdict(io, { issueKey: keys[3] });
  assert.equal(told.checklist.find((c) => c.code === 'calibration').status, 'attention');
  await sign(3, 'released');
  const { id } = await issue(3);
  assert.equal((await validateRelease(io, id)).result, true);
  await setLogger(io, other, 'acc-1', { serial: 'SAMPLE-LOG-1', fileHash: (await panelView(io, other)).latest.fileHash });
  assert.equal((await validateRelease(io, id)).result, false);
});

test('sub-lots of an unreadable parent stay unknown, also below an empty sub-lot', async () => {
  const { io } = await samples();
  await splitBatch(io, { batchId: 'SAMPLE-LOT-D', children: ['D1', 'D2'] });
  await splitBatch(io, { batchId: 'D1', children: ['D11', 'D12'] });
  const child = await addFile(io, 'D11', 'OWN-1', '2026-12-06');
  await release(io, child);
  for (const k of [...io.data.keys()]) if (k.startsWith('readings:SAMPLE-LOT-D:')) io.data.delete(k);
  assert.equal(byKey(await recheckLogger(io, LOW))[child.key].result, 'unknown');
});

test('a serial changed on the parent reaches the sub-lot, and saving the same serial changes nothing', async () => {
  const { io, issue } = await samples();
  const parentFile = (await panelView(io, await issue(3))).latest.fileHash;
  await splitBatch(io, { batchId: 'SAMPLE-LOT-D', children: ['D1', 'D2'] });
  const child = await addFile(io, 'D1', 'OWN-1', '2026-12-06', { warm: 120 });
  await addFile(io, 'D1', 'OWN-2', '2026-12-07', { warm: 120, ticket: child });
  await release(io, child);
  await openReviews(io, 'acc-1', { ...LOW, errorC: -0.5 });
  await release(io, child);
  await setLogger(io, await issue(3), 'acc-1', { serial: 'SAMPLE-LOG-1', fileHash: parentFile });
  assert.equal((await validateRelease(io, child.id)).result, true);
  await setLogger(io, await issue(3), 'acc-1', { serial: 'OTHER-1', fileHash: parentFile });
  assert.equal((await validateRelease(io, child.id)).result, false);
});

test('readings from before the last good calibration are not corrected', async () => {
  const { io } = await samples();
  const long = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Two days' });
  const rows = Array.from({ length: 49 }, (_, h) => `${new Date(Date.UTC(2026, 11, 8, h)).toISOString()},7.9`);
  await io.jira.attach(long.key, 'long.csv', `Serial: L-1\ntimestamp,temperature\n${rows.join('\n')}`);
  await linkTicket(io, long, { batchId: 'SAMPLE-LOT-E' });
  const used = async (since) => { const row = byKey(await recheckLogger(io, { logger: 'L-1', errorC: -0.3, since }))[long.key]; return row.leftWas - row.leftNow; };
  // From midnight on: 24 h, plus the 40 minutes after the line from 7.9 to 8.2 °C crosses the limit.
  assert.deepEqual([await used(''), await used('2026-12-09')], [2880, 1480]);
});
