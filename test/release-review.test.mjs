import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveReportSpace } from '../src/core/admin.js';
import { impactView } from '../src/core/impact.js';
import { contextLozenge, linkTicket, panelView, processIssue, signOff } from '../src/core/intake.js';
import { releaseReview, validateRelease } from '../src/core/release-review.js';
import { keys } from '../src/core/store.js';
import { assessExcursion } from '../src/core/tools.js';
import { setup, warmCsv } from './support.mjs';

async function visit(io, filename, csv) {
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: filename });
  await io.jira.attach(issue.key, filename, csv);
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  return issue;
}

const release = { decision: 'released', reason: 'Sample review of the available stability evidence.' };

test('later evidence on a sibling Jira ticket invalidates a release while preserving the signed report', async () => {
  const io = await setup();
  await saveReportSpace(io, '900');
  const first = await visit(io, 'departure.csv', warmCsv(400, '2026-12-05'));
  const before = await panelView(io, first);
  assert.equal((await validateRelease(io, first.id)).result, false);
  await signOff(io, first, 'acc-1', { ...release, evidenceRevision: before.review.revision });
  assert.deepEqual(await validateRelease(io, first.id), { result: true });
  const signedPage = io.log.pages[0];
  assert.match(signedPage.body, /Evidence revision at sign-off/);

  const late = await visit(io, 'late-logger.csv', warmCsv(400, '2026-12-06'));
  const view = await panelView(io, first);
  assert.deepEqual([view.state, view.review.signed.balanceMinutes, view.review.balanceMinutes], ['review-required', 320, -80]);
  assert.deepEqual(view.review.newFiles, [{ ticketKey: late.key, filename: 'late-logger.csv', recommendation: 'reject', balanceWithoutFile: 320 }]);
  assert.equal(view.review.previous.by, 'acc-1');
  assert.equal(view.report.url, 'https://site.invalid/wiki/pages/1');
  assert.ok(!signedPage.body.includes('late-logger.csv'));
  assert.equal((await contextLozenge(io, first)).label, 'Review required');
  assert.equal((await validateRelease(io, first.id)).result, false);
  assert.deepEqual((await impactView(io)).releaseReviewQueue, [{ issueKey: first.key, batchId: 'LOT-1' }]);

  io.hidden = [late.key];
  const tool = await assessExcursion(io, { issueKey: first.key });
  assert.equal(tool.decision, null);
  assert.deepEqual([tool.releaseReview.status, tool.releaseReview.newFileCount, tool.releaseReview.visibleNewFiles], ['changed', 1, []]);
  await assert.rejects(signOff(io, first, 'acc-1', { ...release, evidenceRevision: before.review.revision }), /batch evidence changed/);

  // A duplicate across tickets neither spends warm time nor changes the revision being reviewed.
  await io.jira.attach(first.key, 'second-copy.csv', warmCsv(400, '2026-12-06'));
  await processIssue(io, first.key);
  assert.equal((await panelView(io, first)).review.revision, view.review.revision);
  await signOff(io, first, 'acc-1', { decision: 'rejected', reason: 'The late logger puts the full batch over budget.', evidenceRevision: view.review.revision });
  assert.equal((await panelView(io, first)).review.status, 'current');
  assert.equal((await validateRelease(io, first.id)).result, false);
  assert.match(io.log.pages.at(-1).body, /late-logger.csv/);
  assert.equal((await impactView(io)).releaseReviewsOpen, 0);
});

test('automatic and legacy decisions cannot authorize Jira release', async () => {
  const io = await setup();
  const issue = await visit(io, 'short.csv', warmCsv(20));
  assert.equal((await panelView(io, issue)).review.status, 'automatic');
  assert.equal((await validateRelease(io, issue.id)).result, false);
  const ticket = await io.kv.get(keys.ticket(issue.id));
  ticket.signoff = { ...ticket.signoff, auto: false, by: 'acc-1' };
  delete ticket.signoff.evidence;
  await io.kv.set(keys.ticket(issue.id), ticket);
  assert.equal((await panelView(io, issue)).review.status, 'unverified');
  assert.match((await validateRelease(io, issue.id)).errorMessage, /fresh review/);
});

test('KVS list lag does not hide a committed new file or preserve the old release', async () => {
  const io = await setup();
  const first = await visit(io, 'first.csv', warmCsv(400));
  await signOff(io, first, 'acc-1', release);
  const list = io.kv.list;
  io.kv.list = (prefix) => prefix.startsWith('entry:') ? [] : list(prefix);
  const second = await visit(io, 'late.csv', warmCsv(400, '2026-12-06'));
  assert.equal((await panelView(io, second)).latest.verdict.rule, 'overdrawn');
  assert.equal((await validateRelease(io, first.id)).result, false);
});

test('each late file is compared with all other evidence, including overlapping late files', () => {
  const file = (start, end) => ({ warmIntervals: [[start * 60000, end * 60000]], verdict: { outcome: 'hold' } });
  const entries = [file(0, 20), file(10, 50), file(40, 60), file(0, 20)];
  const batch = { budgetMinutes: 65, priorMinutes: 10 };
  const ticket = { signoff: { evidence: { fileCount: 1, revision: 'old' } } };
  const review = releaseReview(batch, ticket, { index: { revision: 'new' }, entries }, { balanceMinutes: -5 });
  assert.deepEqual(review.newFiles.map((f) => f.balanceWithoutFile), [15, 5, -5]);
});

test('a late file on another ticket tells the signed ticket once, without naming the other ticket', async () => {
  const io = await setup();
  const first = await visit(io, 'departure.csv', warmCsv(400, '2026-12-05'));
  await signOff(io, first, 'acc-1', release);
  const told = () => io.log.comments.filter((c) => c.key === first.key && /new evidence/i.test(c.text)).map((c) => c.text);
  const property = () => io.log.properties[first.key];
  assert.deepEqual(told(), []);

  const late = await visit(io, 'late-logger.csv', warmCsv(400, '2026-12-06'));
  assert.equal(told().length, 1);
  assert.match(told()[0], /signed release no longer covers batch LOT-1.*1 h 20 min over/s);
  assert.ok(!told()[0].includes(late.key) && !told()[0].includes('late-logger.csv'), 'the reader may not be allowed to open the other ticket');
  assert.deepEqual([property().state, property().decision], ['review-required', null]);

  await visit(io, 'later-still.csv', warmCsv(30, '2026-12-07'));
  assert.equal(told().length, 1, 'one comment for each signature');

  await signOff(io, first, 'acc-1', { decision: 'rejected', reason: 'Over budget on all three files.' });
  await visit(io, 'fourth.csv', warmCsv(30, '2026-12-08'));
  assert.equal(told().length, 2, 'a new signature can be overtaken again');
  assert.match(told()[1], /signed rejection/);
});
