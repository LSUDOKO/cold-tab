// Phase 6: Teamwork Graph lookups. The approver comes from the owner of the product's procedure page,
// with a default approver as the fallback, and the panel shows the goals linked to the ticket.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveProfile } from '../src/core/admin.js';
import { ensureApprover, goalsFor, linkProcedurePage, pageIdOf, saveDefaultApprover } from '../src/core/graph.js';
import { linkTicket, panelView, signOff } from '../src/core/intake.js';
import { assessExcursion } from '../src/core/tools.js';
import { setup, warmCsv } from './support.mjs';

const CLOUD = { cloudId: 'cloud-1' };
const REASON = { decision: 'released', reason: 'Stability data covers this exposure.' };
const PAGE_URL = 'https://site.invalid/wiki/spaces/QA/pages/555/Cold+chain+SOP';

/** A new ticket on LOT-1 with one assessed logger file. Each `day` gives a different file. */
async function ticketWithFile(io, day) {
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: `Delay on ${day}` });
  await io.jira.attach(issue.key, 'logger.csv', warmCsv(60, day));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  return issue;
}

test('approver: the owner of the procedure page is set, assigned and is the one who signs off', async () => {
  const io = await setup();
  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  const profile = await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  assert.deepEqual(profile.procedurePage, { id: '555', title: 'Procedure 555', url: 'https://site.invalid/wiki/spaces/QA/pages/555' });
  assert.equal(profile.version, 1, 'linking a page moves no limit, so the version stays');

  const a = await ticketWithFile(io, '2026-12-05');
  const approver = await ensureApprover(io, a, CLOUD);
  assert.deepEqual([approver.accountId, approver.name, approver.source, approver.note], ['owner-1', 'Asha Rao', 'page-owner', null]);
  assert.deepEqual(io.log.graph, [{ query: 'pageOwners', cloudId: 'cloud-1', id: '555' }]);
  assert.deepEqual(io.log.assignments, [{ key: a.key, accountId: 'owner-1' }]);
  const comment = io.log.comments.at(-1);
  assert.match(comment.text, /approver to Asha Rao, the owner of the procedure page/);
  assert.equal(comment.link.href, profile.procedurePage.url);

  // Once per file: opening the panel again neither asks the graph nor comments again.
  const comments = io.log.comments.length;
  await ensureApprover(io, a, CLOUD);
  assert.equal(io.log.graph.length, 1);
  assert.equal(io.log.comments.length, comments);
  assert.equal((await panelView(io, a)).ticket.approver.accountId, 'owner-1');

  await assert.rejects(signOff(io, a, 'someone-else', REASON), /Only the approver for this ticket, Asha Rao, or the default approver can sign off/);
  await signOff(io, a, 'owner-1', REASON);
  const view = await panelView(io, a);
  assert.deepEqual([view.ticket.signoff.by, view.ticket.signoff.approverSource], ['owner-1', 'page-owner']);
});

test('approver: changing the owner of the procedure page changes the approver on the next ticket', async () => {
  const io = await setup();
  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: '555' });
  const a = await ticketWithFile(io, '2026-12-05');
  assert.equal((await ensureApprover(io, a, CLOUD)).accountId, 'owner-1');

  io.graphData.owners.set('555', [{ accountId: 'owner-2', name: 'Ben Ito' }]);
  const b = await ticketWithFile(io, '2026-12-06');
  assert.equal((await ensureApprover(io, b, CLOUD)).accountId, 'owner-2');
  assert.equal((await ensureApprover(io, a, CLOUD)).accountId, 'owner-1', 'an open ticket keeps the approver it was given');
});

test('approver: no owner falls back to the default approver and says so on the ticket', async () => {
  const io = await setup();
  await saveDefaultApprover(io, { accountId: 'qa-lead', name: 'QA Lead' });
  io.graphData.owners.set('555', []);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  const a = await ticketWithFile(io, '2026-12-05');
  const approver = await ensureApprover(io, a, CLOUD);
  assert.deepEqual([approver.accountId, approver.source, approver.retry], ['qa-lead', 'default', false]);
  assert.match(approver.note, /returned no owner for the procedure page "Procedure 555"/);
  assert.match(io.log.comments.at(-1).text, /returned no owner.*default approver chosen in Cold Tab settings \(QA Lead\)/);
  assert.deepEqual(io.log.assignments.at(-1), { key: a.key, accountId: 'qa-lead' });
  await signOff(io, a, 'qa-lead', REASON);
  assert.equal((await panelView(io, a)).ticket.signoff.approverSource, 'default');
});

test('approver: the default approver may also sign off when the page owner is the approver', async () => {
  const io = await setup();
  await saveDefaultApprover(io, { accountId: 'qa-lead', name: 'QA Lead' });
  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  const a = await ticketWithFile(io, '2026-12-05');
  await ensureApprover(io, a, CLOUD);
  await signOff(io, a, 'qa-lead', REASON);
  assert.equal((await panelView(io, a)).ticket.signoff.approverSource, 'default');
});

test('approver: a failed lookup falls back for now and is tried again', async () => {
  const io = await setup();
  await saveDefaultApprover(io, { accountId: 'qa-lead', name: 'QA Lead' });
  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  const a = await ticketWithFile(io, '2026-12-05');

  io.graphDown = true;
  const first = await ensureApprover(io, a, CLOUD);
  assert.deepEqual([first.accountId, first.source, first.retry], ['qa-lead', 'default', true]);
  assert.match(first.note, /failed\. It is tried again/);

  io.graphDown = false;
  const second = await ensureApprover(io, a, CLOUD);
  assert.deepEqual([second.accountId, second.source, second.retry], ['owner-1', 'page-owner', false]);
  assert.deepEqual(io.log.assignments.map((x) => x.accountId), ['qa-lead', 'owner-1']);
});

test('approver: with no page and no default, anyone may sign off, and the ticket says so once', async () => {
  const io = await setup();
  const a = await ticketWithFile(io, '2026-12-05');
  const approver = await ensureApprover(io, a, CLOUD);
  assert.deepEqual([approver.accountId, approver.source], [null, 'none']);
  assert.match(approver.note, /No procedure page is linked to Example vaccine/);
  assert.match(io.log.comments.at(-1).text, /anyone who can edit this ticket may sign off/);
  assert.equal(io.log.graph.length, 0, 'nothing to look up');
  assert.equal(io.log.assignments.length, 0);
  const comments = io.log.comments.length;
  await ensureApprover(io, a, CLOUD);
  assert.equal(io.log.comments.length, comments);
  await signOff(io, a, 'anyone', REASON);
  assert.equal((await panelView(io, a)).ticket.signoff.approverSource, 'none');
});

test('approver: a ticket closed by rule or with no file needs no approver', async () => {
  const io = await setup();
  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  const empty = await io.jira.createIssue({ projectKey: 'CCD', summary: 'No file yet' });
  await linkTicket(io, empty, { batchId: 'LOT-1' });
  assert.equal(await ensureApprover(io, empty, CLOUD), null);

  const small = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Small slip' });
  await io.jira.attach(small.key, 'small.csv', warmCsv(20));
  await linkTicket(io, small, { batchId: 'LOT-1' });
  assert.equal((await panelView(io, small)).ticket.signoff.auto, true);
  assert.equal(await ensureApprover(io, small, CLOUD), null);
  assert.equal(io.log.graph.length, 0);
});

test('procedure page: links are parsed, checked in Confluence, and kept when the limits change', async () => {
  assert.equal(pageIdOf(PAGE_URL), '555');
  assert.equal(pageIdOf('https://site.invalid/wiki/pages/viewpage.action?pageId=777'), '777');
  assert.equal(pageIdOf(' 888 '), '888');
  assert.throws(() => pageIdOf('https://example.com/not-a-page'), /Paste the link to a Confluence page/);

  const io = await setup();
  await assert.rejects(linkProcedurePage(io, { profileId: 'sample-vaccine', page: '404' }), /could not open Confluence page 404/);
  await assert.rejects(linkProcedurePage(io, { profileId: 'nope', page: '555' }), /Choose a product profile/);
  io.graphData.owners.set('555', []);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: '555' });

  const current = await io.kv.get('profile:sample-vaccine');
  const saved = await saveProfile(io, { ...current, budgetMinutes: 600 });
  assert.deepEqual([saved.version, saved.procedurePage.id], [2, '555']);
  assert.equal((await linkProcedurePage(io, { profileId: 'sample-vaccine', page: '' })).procedurePage, null);

  await assert.rejects(saveDefaultApprover(io, { accountId: 'bad id with spaces' }), /Choose a person/);
  assert.equal((await saveDefaultApprover(io, null)).defaultApprover, null);
});

test('goals: the panel shows goals linked to the ticket, and a failure never hides the verdict', async () => {
  const io = await setup();
  const a = await ticketWithFile(io, '2026-12-05');
  io.graphData.goals.set(a.id, [{ id: 'ari:goal/1', key: 'WASTE-1', name: 'Cut cold-chain waste by 20%', url: 'https://home.invalid/goal/1' }]);
  assert.deepEqual(await goalsFor(io, a, CLOUD), { goals: [{ id: 'ari:goal/1', key: 'WASTE-1', name: 'Cut cold-chain waste by 20%', url: 'https://home.invalid/goal/1' }], note: null, source: 'Teamwork Graph: jiraWorkItemGoals' });
  assert.deepEqual(io.log.graph.at(-1), { query: 'workItemGoals', cloudId: 'cloud-1', id: a.id });
  io.graphDown = true;
  assert.deepEqual(await goalsFor(io, a, CLOUD), { goals: null, note: 'Linked goals could not be read from the Teamwork Graph.' });
  assert.equal((await goalsFor(io, a, {})).goals, null);
});

test('rovo tool: the assessment names the approver and the procedure page', async () => {
  const io = await setup();
  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  const a = await ticketWithFile(io, '2026-12-05');
  await ensureApprover(io, a, CLOUD);
  const answer = await assessExcursion(io, { issueKey: a.key });
  assert.deepEqual(answer.approver, {
    accountId: 'owner-1', name: 'Asha Rao', chosenBy: 'owner of the product procedure page, from the Teamwork Graph',
    procedurePage: { title: 'Procedure 555', url: 'https://site.invalid/wiki/spaces/QA/pages/555' }, note: null,
  });
});

test('approver: linking a procedure page or choosing a default approver later updates an open ticket', async () => {
  const io = await setup();
  const a = await ticketWithFile(io, '2026-12-05');
  assert.equal((await ensureApprover(io, a, CLOUD)).source, 'none');

  await saveDefaultApprover(io, { accountId: 'qa-lead', name: 'QA Lead' });
  assert.deepEqual([(await ensureApprover(io, a, CLOUD)).accountId, io.log.assignments.at(-1).accountId], ['qa-lead', 'qa-lead']);

  io.graphData.owners.set('555', [{ accountId: 'owner-1', name: 'Asha Rao' }]);
  await linkProcedurePage(io, { profileId: 'sample-vaccine', page: PAGE_URL });
  const approver = await ensureApprover(io, a, CLOUD);
  assert.deepEqual([approver.accountId, approver.source], ['owner-1', 'page-owner']);

  // Nothing changed since: no further graph call and no further comment.
  const [calls, comments] = [io.log.graph.length, io.log.comments.length];
  await ensureApprover(io, a, CLOUD);
  assert.deepEqual([io.log.graph.length, io.log.comments.length], [calls, comments]);
});
