// The decision report and the re-run check.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSamples, saveReportSpace } from '../src/core/admin.js';
import { linkTicket, panelView, publishReport, recalculateTicket, signOff } from '../src/core/intake.js';
import { setup, warmCsv } from './support.mjs';

async function heldTicket(io, reason = 'Manufacturer stability data covers 8 h at 10 °C.') {
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Long delay' });
  await io.jira.attach(issue.key, 'long.csv', warmCsv(480, '2026-12-06'));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  await signOff(io, issue, 'acc-1', { decision: 'released', reason });
  return issue;
}

test('a sign-off saves a report page with the numbers, the approver and the fingerprint', async () => {
  const io = await setup();
  await saveReportSpace(io, '900');
  const issue = await heldTicket(io);
  assert.equal(io.log.pages.length, 1);
  const [page] = io.log.pages;
  assert.equal(page.spaceId, '900');
  assert.match(page.title, new RegExp(`^Cold Tab decision: ${issue.key}, batch LOT-1 \\(`));
  for (const expected of ['8 h', '4 h', 'ri:account-id="acc-1"', 'Manufacturer stability data', 'Engine version', 'Sample data', 'gave the same verdict', `https://site.invalid/browse/${issue.key}`]) {
    assert.ok(page.body.includes(expected), `the page should contain "${expected}"`);
  }
  const view = await panelView(io, issue);
  assert.ok(page.body.includes(view.latest.fileHash), 'the full fingerprint is on the page');
  assert.equal(view.report.published, true);
  assert.equal(view.report.url, 'https://site.invalid/wiki/pages/1');
  assert.equal(view.report.recalc.same, true);
  assert.deepEqual(io.log.links.at(-1), { key: issue.key, url: view.report.url, title: page.title });
  assert.equal(io.log.comments.at(-1).link.href, view.report.url);
});

test('a sign-off still succeeds when no space is chosen or Confluence refuses', async () => {
  const io = await setup();
  const first = await heldTicket(io);
  let view = await panelView(io, first);
  assert.equal(view.state, 'released');
  assert.equal(view.report.published, false);
  assert.match(view.report.note, /No Confluence space is chosen/);

  await saveReportSpace(io, '900');
  io.confluenceDown = true;
  await publishReport(io, first);
  view = await panelView(io, first);
  assert.equal(view.report.published, false);
  assert.match(view.report.note, /could not be saved/);

  io.confluenceDown = false;
  await publishReport(io, first);
  assert.equal((await panelView(io, first)).report.published, true);
  assert.equal(io.log.pages.length, 1);
});

test('text typed by a person cannot inject markup into the page', async () => {
  const io = await setup();
  await saveReportSpace(io, '900');
  await heldTicket(io, 'Covered by <script>alert(1)</script> & "QA-77" data.');
  const { body } = io.log.pages[0];
  assert.ok(!body.includes('<script>'));
  assert.ok(body.includes('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &quot;QA-77&quot;'));
});

test('re-running the stored inputs gives the same verdict, and a change in them is noticed', async () => {
  const io = await setup();
  const issue = await heldTicket(io);
  let recalc = await recalculateTicket(io, issue);
  assert.equal(recalc.same, true);
  assert.deepEqual(recalc.differences, []);
  assert.equal((await panelView(io, issue)).recalc.same, true);

  // Someone tampers with the stored readings: the re-run no longer matches what was recorded.
  const key = [...io.data.keys()].find((k) => k.startsWith('readings:LOT-1:'));
  const packed = io.data.get(key);
  io.data.set(key, { ...packed, c: packed.c.map(() => 5) });
  recalc = await recalculateTicket(io, issue);
  assert.equal(recalc.same, false);
  assert.ok(recalc.differences.some((d) => /warm minutes added: recorded 480, re-run gives 0/.test(d)));
});

test('a release closed by rule gets a report too, and a hold waits for its sign-off', async () => {
  const io = await setup();
  await saveReportSpace(io, '900');
  const { issueKeys } = await loadSamples(io, 'CCD');
  assert.equal(io.log.pages.length, 1);
  assert.ok(io.log.pages[0].title.includes(issueKeys[0]));
  assert.ok(io.log.pages[0].body.includes('Closed by rule'));
  const hold = await io.jira.getIssue(issueKeys[1]);
  assert.equal((await panelView(io, hold)).report, null);
});

test('only spaces that exist can be chosen for reports', async () => {
  const io = await setup();
  await assert.rejects(saveReportSpace(io, '1'), /Choose a Confluence space/);
});
