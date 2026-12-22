// Phase 7, the app layer: route memory and its corrective-action ticket (with the route's team), the pre-ship
// check, incident fingerprints and similar incidents, saved loss, and the claim pack.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBatch, hubView, loadSamples, saveReportSpace, saveRouteMemory } from '../src/core/admin.js';
import { refreshRouteTeams, saveRouteTeam } from '../src/core/graph.js';
import { createClaimPack, linkTicket, panelView, saveTicketLegs, signOff } from '../src/core/intake.js';
import { preShipCheck, routeKey } from '../src/core/routes.js';
import { draftGoalUpdate, saveSavingsSettings, savedLoss } from '../src/core/savings.js';
import { preShip } from '../src/core/tools.js';
import { setup, warmCsv } from './support.mjs';

const DAY = 86400000;
const FILE_DAY = Date.parse('2026-12-05T00:00:00Z');
const ROUTE = { origin: 'Plant', destination: 'Depot' };
const LEGS = [{ name: 'Road', custodian: 'Carrier A', start: '2026-12-05 00:00', end: '2026-12-05 23:59' }];
const RELEASE = { decision: 'released', reason: 'Stability data covers this exposure.' };

/** An earlier trip on the test route, recorded without a file. */
const pastTrip = (io, id, daysBefore, warmMinutes) =>
  io.kv.set(`shipment:${id}`, { id, ...ROUTE, legs: [], recorded: { at: FILE_DAY - daysBefore * DAY, warmMinutes, perLeg: warmMinutes ? [{ name: 'Road', custodian: 'Carrier A', minutes: warmMinutes }] : [] } });

/** A ticket on LOT-1 for one shipment, with a warm file assessed and the route entered with the handover times. */
async function incident(io, shipmentId, minutes = 60, day = '2026-12-05') {
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: `Incident on ${shipmentId}` });
  await io.jira.attach(issue.key, `${shipmentId}.csv`, warmCsv(minutes, day));
  await linkTicket(io, issue, { batchId: 'LOT-1', shipmentId });
  await saveTicketLegs(io, issue, LEGS.map((l) => ({ ...l, start: l.start.replace('2026-12-05', day), end: l.end.replace('2026-12-05', day) })), ROUTE);
  return issue;
}
const correctiveTickets = (io) => [...io.issues.values()].filter((i) => i.summary.startsWith('Repeat temperature incidents'));

test('route memory: the third incident on one route within 60 days opens one corrective-action ticket', async () => {
  const io = await setup();
  await pastTrip(io, 'OLD-1', 20, 30);
  await pastTrip(io, 'OLD-2', 70, 50); // outside the window
  await pastTrip(io, 'OLD-3', 10, 0); // a trip without an incident
  const first = await incident(io, 'SHP-1');
  assert.equal(correctiveTickets(io).length, 0, 'two incidents within 60 days are not enough');

  await pastTrip(io, 'OLD-4', 5, 40);
  const second = await incident(io, 'SHP-2', 30, '2026-12-06');
  const [corrective] = correctiveTickets(io);
  assert.ok(corrective, 'the third incident within 60 days opens a ticket');
  assert.equal(corrective.summary, 'Repeat temperature incidents on Plant to Depot');
  assert.match(corrective.description, /had 4 temperature incidents within 60 days \(the limit is 3\)/);
  assert.match(corrective.description, /Carrier A: /);
  assert.match(io.log.comments.at(-1).text, new RegExp(`Cold Tab opened ${corrective.key} because the route Plant to Depot`));
  assert.equal(io.log.comments.at(-1).key, second.key);
  assert.equal((await panelView(io, first)).corrective.issueKey, corrective.key);

  // No second ticket while the first is open; a new one once it is done.
  await incident(io, 'SHP-3', 40, '2026-12-07');
  assert.equal(correctiveTickets(io).length, 1);
  io.issues.get(corrective.key).statusCategory = 'done';
  await incident(io, 'SHP-4', 50, '2026-12-08');
  assert.equal(correctiveTickets(io).length, 2);
});

test('route memory: the counts are settings, and the corrective ticket goes to the route team', async () => {
  const io = await setup();
  await saveRouteMemory(io, { count: 2, days: 30, projectKey: 'HELP' });
  await assert.rejects(saveRouteMemory(io, { count: 1, days: 30 }), /from 2 to 50/);
  await assert.rejects(saveRouteMemory(io, { count: 2, days: 30, projectKey: 'NOPE' }), /Choose a project/);
  await pastTrip(io, 'OLD-1', 40, 30); // outside 30 days
  await pastTrip(io, 'SEED', 1, 0); // makes the route known before any incident, so its team can be chosen
  io.graphData.teams.set('admin-1', [{ id: 'ari:cloud:identity::team/t1', name: 'Plant logistics' }]);
  io.graphData.members.set('ari:cloud:identity::team/t1', [{ accountId: 'lead-1', name: 'Lee' }, { accountId: 'm-2', name: 'Mo' }]);
  const key = routeKey(ROUTE);
  await assert.rejects(saveRouteTeam(io, { routeKey: key, teamId: 'ari:cloud:identity::team/other' }, { accountId: 'admin-1' }), /Choose one of your teams/);
  await assert.rejects(saveRouteTeam(io, { routeKey: 'nowhere', teamId: 'x' }, { accountId: 'admin-1' }), /Choose a route/);
  const settings = await saveRouteTeam(io, { routeKey: key, teamId: 'ari:cloud:identity::team/t1' }, { accountId: 'admin-1' });
  assert.deepEqual(settings.routeTeams[key].members.map((m) => m.accountId), ['lead-1', 'm-2']);

  await incident(io, 'SHP-1');
  assert.equal(correctiveTickets(io).length, 0);
  await incident(io, 'SHP-2', 30, '2026-12-06');
  const [corrective] = correctiveTickets(io);
  assert.equal(corrective.projectKey, 'HELP');
  assert.match(corrective.description, /owned by the team Plant logistics \(Lee, Mo\)/);
  assert.deepEqual(io.log.assignments.at(-1), { key: corrective.key, accountId: 'lead-1' });

  // Members are read again when they are more than an hour old; a failed read keeps the old list.
  const stored = await io.kv.get('settings');
  await io.kv.set('settings', { ...stored, routeTeams: { [key]: { ...stored.routeTeams[key], checkedAt: 0 } } });
  io.graphData.members.set('ari:cloud:identity::team/t1', [{ accountId: 'm-2', name: 'Mo' }]);
  await refreshRouteTeams(io);
  assert.deepEqual((await io.kv.get('settings')).routeTeams[key].members.map((m) => m.accountId), ['m-2']);
  assert.equal((await saveRouteTeam(io, { routeKey: key, teamId: null }, {})).routeTeams[key], undefined);
});

test('pre-ship: the sample batches on the sample route are safe, and do not ship this way', async () => {
  const io = await setup();
  await loadSamples(io, 'CCD');
  const a = await preShipCheck(io, { batchId: 'SAMPLE-LOT-A', destination: 'clinic' });
  assert.deepEqual([a.outcome, a.usualMinutes, a.trips, a.afterMinutes, a.sampleHistory], ['safe', 90, 7, 610, true]);
  const b = await preShipCheck(io, { batchId: 'SAMPLE-LOT-B', destination: 'clinic' });
  assert.deepEqual([b.outcome, b.balanceMinutes, b.afterMinutes], ['do-not-ship', 58, -32]);

  const tool = await preShip(io, { batchId: 'sample-lot-b', destination: 'Regional clinic' });
  assert.equal(tool.recommendation, 'do not ship this way');
  assert.deepEqual([tool.leftOnTabNow.minutes, tool.usualRouteCost.minutes, tool.leftAfterUsualTrip.minutes], [58, 90, -32]);
  assert.match(tool.historyIsSample, /sample data/);
  assert.equal((await preShip(io, { batchId: 'SAMPLE-LOT-A', destination: 'Mars' })).found, false);
  assert.equal((await preShip(io, { batchId: 'SAMPLE-LOT-A' })).found, false);
  assert.equal((await preShip(io, { batchId: 'NOPE', destination: 'clinic' })).found, false);

  const hub = await hubView(io);
  assert.deepEqual(hub.routes.map((r) => [r.route, r.trips, r.incidents, r.incidentsInWindow, r.usualMinutes, Boolean(r.corrective)]),
    [['Distribution centre to Regional clinic', 7, 4, 3, 90, true], ['Distribution centre to City hospital', 6, 3, 3, 15, false]]);
});

test('pre-ship: a route with fewer than five trips has not enough history', async () => {
  const io = await setup();
  await incident(io, 'SHP-1');
  const check = await preShipCheck(io, { batchId: 'LOT-1', destination: 'Depot' });
  assert.deepEqual([check.outcome, check.trips], ['not-enough-history', 1]);
  await assert.rejects(preShipCheck(io, { batchId: 'LOT-1', destination: 'Nowhere' }), /No route/);
});

test('fingerprint: each excursion carries its shape, and similar past incidents are listed', async () => {
  const io = await setup();
  const a = await incident(io, 'SHP-1', 120, '2026-12-05');
  const spike = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Door' });
  await io.jira.attach(spike.key, 'door.csv', warmCsv(20, '2026-12-06'));
  await linkTicket(io, spike, { batchId: 'LOT-1' });
  const b = await incident(io, 'SHP-2', 150, '2026-12-07');

  const view = await panelView(io, b);
  assert.deepEqual(view.latest.excursions.map((x) => [x.shape, x.shapeLabel, x.cause]), [['step', 'Step', 'The cooling unit probably failed']]);
  assert.deepEqual([view.similar.shape, view.similar.label], ['step', 'Step']);
  assert.deepEqual(view.similar.items.map((i) => [i.ticketKey, i.sameRoute, i.sameCustodian, i.sameProduct]), [[a.key, true, true, true]]);
  assert.deepEqual((await panelView(io, spike)).latest.excursions.map((x) => x.shape), ['spike']);
  assert.deepEqual((await panelView(io, spike)).similar.items, []);
});

test('saved loss: a release the blanket rule would have scrapped adds the batch value, once; a later reject removes it', async () => {
  const io = await setup();
  await saveSavingsSettings(io, { scrapOverMinutes: 60, currency: 'EUR' });
  await assert.rejects(saveSavingsSettings(io, { scrapOverMinutes: -1 }), /whole number of minutes/);
  await createBatch(io, { id: 'LOT-V', productProfileId: 'sample-vaccine', value: 50000 });
  await assert.rejects(createBatch(io, { id: 'LOT-X', productProfileId: 'sample-vaccine', value: -5 }), /zero or more/);

  const long = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Two hours warm' });
  await io.jira.attach(long.key, 'long.csv', warmCsv(120));
  await linkTicket(io, long, { batchId: 'LOT-V' });
  await signOff(io, long, 'qa-1', RELEASE);
  let figure = await savedLoss(io);
  assert.deepEqual([figure.batches, figure.value, figure.withoutValue, figure.currency], [1, 50000, 0, 'EUR']);
  assert.equal(figure.items[0].longestMinutes, 120);

  // A short excursion closed by rule: the blanket rule would not have scrapped it either.
  const short = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Door' });
  await io.jira.attach(short.key, 'short.csv', warmCsv(20, '2026-12-06'));
  await linkTicket(io, short, { batchId: 'LOT-1' });
  assert.equal((await savedLoss(io)).batches, 1);

  // A batch with no value counts as one saved batch and adds no money.
  const noValue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Long, no value' });
  await io.jira.attach(noValue.key, 'long2.csv', warmCsv(90, '2026-12-07'));
  await linkTicket(io, noValue, { batchId: 'LOT-1' });
  await signOff(io, noValue, 'qa-1', RELEASE);
  figure = await savedLoss(io);
  assert.deepEqual([figure.batches, figure.value, figure.withoutValue], [2, 50000, 1]);

  // LOT-V is rejected on a later ticket: it was not saved after all.
  const later = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Later' });
  await io.jira.attach(later.key, 'later.csv', warmCsv(100, '2026-12-08'));
  await linkTicket(io, later, { batchId: 'LOT-V' });
  assert.deepEqual([(await savedLoss(io)).batches, (await savedLoss(io)).value], [1, 0], 'a release overtaken by new evidence is not a saving');
  await signOff(io, later, 'qa-1', { decision: 'rejected', reason: 'Too much warm time overall.' });
  figure = await savedLoss(io);
  assert.deepEqual([figure.batches, figure.value], [1, 0]);
  assert.equal((await hubView(io)).savedLoss.batches, 1);
});

test('claim pack: one click saves a page with the chart, the handover times and the verdict', async () => {
  const io = await setup();
  const { issueKeys } = await loadSamples(io, 'CCD');
  const hold = await io.jira.getIssue(issueKeys[1]);
  await assert.rejects(createClaimPack(io, hold), /No Confluence space is chosen/);
  await saveReportSpace(io, '900');
  const pack = await createClaimPack(io, hold);
  assert.deepEqual([pack.custodian, pack.minutes], ['Airport handler', 140]);
  const page = io.log.pages.at(-1);
  assert.match(page.title, /^Cold Tab claim pack: CCD-\d+, Airport handler \(/);
  assert.match(page.body, /ac:name="chart"/);
  assert.match(page.body, /<h2>Handover times<\/h2><table>.*Airport handover.*Airport handler/);
  assert.match(page.body, /<strong>HOLD<\/strong>: Little budget left/);
  assert.match(page.body, /<strong>sample data<\/strong>/);
  assert.match(page.body, /not legal advice/);
  assert.equal((await panelView(io, hold)).claimPack.url, pack.url);
  assert.equal(io.log.links.at(-1).url, pack.url);

  // The release sample has no handover times, so no custodian to claim against.
  await assert.rejects(createClaimPack(io, await io.jira.getIssue(issueKeys[0])), /nothing to claim/);
});

test('shapes: a file assessed before shapes existed gets them when its ticket is opened', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Old file' });
  await io.jira.attach(issue.key, 'logger.csv', warmCsv(90));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  const before = (await panelView(io, issue)).latest.excursions[0];
  assert.ok(before.shape, 'a new file has a shape');

  // The older stored form: the same entry without shapes.
  const [{ key, value }] = await io.kv.list('entry:LOT-1:');
  delete value.shapes;
  await io.kv.set(key, value);
  assert.equal((await panelView(io, issue)).latest.excursions[0].shape, before.shape);
  assert.deepEqual((await io.kv.get(key)).shapes, [before.shape]);
});

test('route memory: a team member Jira refuses as assignee is skipped for the next one', async () => {
  const io = await setup();
  await saveRouteMemory(io, { count: 2, days: 30 });
  await pastTrip(io, 'SEED', 1, 0);
  io.graphData.teams.set('admin-1', [{ id: 'ari:cloud:identity::team/t1', name: 'Plant logistics' }]);
  io.graphData.members.set('ari:cloud:identity::team/t1', [{ accountId: 'bot-1', name: 'sync-bot' }, { accountId: 'lead-1', name: 'Lee' }]);
  await saveRouteTeam(io, { routeKey: routeKey(ROUTE), teamId: 'ari:cloud:identity::team/t1' }, { accountId: 'admin-1' });
  io.unassignable = ['bot-1'];

  await incident(io, 'SHP-1');
  await incident(io, 'SHP-2', 30, '2026-12-06');
  const [corrective] = correctiveTickets(io);
  assert.deepEqual(io.log.assignments.at(-1), { key: corrective.key, accountId: 'lead-1' });
  assert.equal((await io.kv.list('corrective:'))[0].value.assignee, 'lead-1');
});

test('saved loss: a saved batch is tied to the goal its ticket supports, with an update drafted for a person to post', async () => {
  const io = await setup();
  await createBatch(io, { id: 'LOT-V', productProfileId: 'sample-vaccine', value: 48000 });
  await saveSavingsSettings(io, { scrapOverMinutes: 60, currency: 'EUR' });
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Long delay' });
  await io.jira.attach(issue.key, 'logger.csv', warmCsv(90));
  await linkTicket(io, issue, { batchId: 'LOT-V' });
  const ticket = { batchId: 'LOT-V', issueKey: issue.key };
  const goals = [{ id: 'ari:goal/1', key: 'G-1', name: 'Scrap less', url: 'https://home.invalid/goal/G-1' }, { id: 'ari:goal/2', name: 'Other' }];

  assert.equal(await draftGoalUpdate(io, ticket, goals), null, 'nothing before the batch is released');
  await signOff(io, issue, 'qa-1', RELEASE);
  assert.equal(await draftGoalUpdate(io, ticket, []), null, 'no linked goal, no draft');
  assert.equal(await draftGoalUpdate(io, { ...ticket, issueKey: 'CCD-999' }, goals), null, 'only the ticket that saved the batch');

  const draft = await draftGoalUpdate(io, ticket, goals);
  assert.deepEqual(draft.goal, { id: 'ari:goal/1', name: 'Scrap less', url: 'https://home.invalid/goal/G-1' });
  assert.match(draft.text, new RegExp(`batch LOT-V was released on ${issue.key} after an excursion of 1 h 30 min`));
  assert.match(draft.text, /scrap any batch with an excursion over 1 h/);
  assert.match(draft.text, /Kept so far: 1 batch, worth 48,000 EUR\./);
  assert.match(draft.text, /sample data, not real product limits/);

  // The goal is kept with the saved batch, so the overview shows it and a later unlink does not lose it.
  assert.equal((await savedLoss(io)).items[0].goal.name, 'Scrap less');
  assert.equal((await draftGoalUpdate(io, ticket, [])).goal.name, 'Scrap less');
});
