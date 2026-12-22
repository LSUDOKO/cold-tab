// Decision insight: incidents judged alone, data quality, the rule walk, outcomes, batch split, impact,
// the graph read log, feed limits, schema migration, the health check and the sidebar lozenge.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBatch, hubView, loadSamples, requireAdmin, rotateFeedSecret, splitBatch } from '../src/core/admin.js';
import { FEED_LIMITS, handleFeed } from '../src/core/feed.js';
import { goalsFor, graphLog } from '../src/core/graph.js';
import { healthCheck, migrate, SCHEMA_VERSION } from '../src/core/health.js';
import { impactView } from '../src/core/impact.js';
import { contextLozenge, labelsFor, linkTicket, panelView, processIssue, recordOutcome, requireTicketEdit, signOff } from '../src/core/intake.js';
import { keys } from '../src/core/store.js';
import { explainVerdict, preShipClearance } from '../src/core/tools.js';
import { checkQuality, judgeAlone } from '../src/engine/index.js';
import { setup, warmCsv } from './support.mjs';

async function samples() {
  const io = await setup();
  const { issueKeys } = await loadSamples(io, 'CCD');
  return { io, release: issueKeys[0], hold: issueKeys[1], reject: issueKeys[2] };
}

const profile = { lowC: 2, highC: 8, budgetMinutes: 720, singleExcursionMaxMinutes: 240, absoluteMaxC: 25 };
const warm = (minutes, peakC = 10) => ({ direction: 'warm', start: Date.UTC(2026, 11, 1), minutes, peakC });

test('judged alone: each incident against its own limits, and the tab can be stricter', () => {
  const passing = judgeAlone({ profile, excursions: [warm(60), warm(90)], tabOutcome: 'hold', tabRule: 'low-balance' });
  assert.deepEqual(passing.each.map((x) => x.outcome), ['pass', 'pass']);
  assert.equal(passing.allPassedAlone, true);
  assert.equal(passing.tabStricter, true);
  assert.match(passing.summary, /all 2 incidents pass.*recommendation is hold/);
  const gap = judgeAlone({ profile, excursions: [warm(60)], tabOutcome: 'hold', tabRule: 'data-gap' });
  assert.equal(gap.tabStricter, false, 'a hold for missing readings is not the tab\'s doing');
  assert.match(gap.summary, /other than the batch's warm time/);

  assert.equal(judgeAlone({ profile, excursions: [warm(300)], tabOutcome: 'hold' }).worst, 'hold');
  assert.equal(judgeAlone({ profile, excursions: [warm(30, 30)], tabOutcome: 'reject' }).worst, 'reject');
  assert.equal(judgeAlone({ profile, excursions: [warm(800)], tabOutcome: 'reject' }).worst, 'reject');
  const none = judgeAlone({ profile, excursions: [], tabOutcome: 'release' });
  assert.equal(none.allPassedAlone, false);
  assert.equal(none.summary, 'No warm incident in this file.');
});

test('data quality: sensor faults, stuck sensors, repeated rows and a clock in the future', () => {
  const start = Date.UTC(2026, 11, 1);
  const series = (temps, step = 10) => temps.map((c, i) => ({ t: start + i * step * 60000, c }));
  const varied = Array.from({ length: 30 }, (_, i) => 4 + (i % 3));

  assert.equal(checkQuality({ readings: series(varied), appliedAt: start + 1e8 }).status, 'clean');

  const faulty = checkQuality({ readings: series([...varied.slice(0, 29), 120]), appliedAt: start + 1e8 });
  assert.equal(faulty.status, 'suspect');
  assert.ok(faulty.checks.some((c) => c.code === 'impossible' && c.severity === 'error'));

  const flat = checkQuality({ readings: series(Array(40).fill(5)), appliedAt: start + 1e8 });
  assert.equal(flat.status, 'review');
  assert.deepEqual(flat.checks.map((c) => c.code), ['flatline']);

  const repeated = checkQuality({ readings: series(varied), rawCount: 33, appliedAt: start + 1e8 });
  assert.deepEqual([repeated.status, repeated.checks[0].code], ['clean', 'duplicates']);
  assert.match(repeated.checks[0].message, /^3 repeated rows/);

  const ahead = checkQuality({ readings: series(varied), appliedAt: start });
  assert.ok(ahead.checks.some((c) => c.code === 'clock-ahead'));
});

test('the sample hold is stricter than judging its incident alone, and the panel carries both', async () => {
  const { io, hold, release } = await samples();
  const view = await panelView(io, await io.jira.getIssue(hold));
  assert.equal(view.latest.verdict.outcome, 'hold');
  assert.equal(view.latest.alone.allPassedAlone, true);
  assert.equal(view.latest.alone.tabStricter, true);
  assert.equal(view.latest.quality.status, 'clean');
  const released = await panelView(io, await io.jira.getIssue(release));
  assert.equal(released.latest.alone.tabStricter, false);
});

test('explain-verdict walks the nine rules and reproduces every stored verdict', async () => {
  const { io, release, hold, reject } = await samples();
  for (const [key, rule] of [[release, 'in-budget'], [hold, 'low-balance'], [reject, 'overdrawn']]) {
    const result = await explainVerdict(io, { issueKey: key });
    assert.equal(result.found, true);
    assert.equal(result.rules.length, 9);
    assert.equal(result.recommendation.rule, rule);
    assert.equal(result.reproduced, true, `${key} reproduces`);
    const decided = result.rules.filter((r) => r.result === 'matched: this rule decided');
    assert.deepEqual(decided.map((r) => r.rule), [rule]);
    const after = result.rules.slice(decided[0].step);
    assert.ok(after.every((r) => r.result === 'not reached'));
  }
  const hold9 = await explainVerdict(io, { issueKey: hold });
  assert.equal(hold9.rules.find((r) => r.rule === 'one-time-repeat').result, 'does not apply to this product');
  assert.equal(hold9.judgedAlone.tabIsStricter, true);

  assert.equal((await explainVerdict(io, { issueKey: 'not a key' })).found, false);
  assert.match((await explainVerdict(io, { issueKey: 'CCD-999' })).message, /does not exist or you are not allowed/);
  io.hidden = [hold];
  assert.match((await explainVerdict(io, { issueKey: hold })).message, /does not exist or you are not allowed/);
});

test('pre-ship clearance is a draft with the check and the tab, and a line for a person to sign', async () => {
  const { io } = await samples();
  const draft = await preShipClearance(io, { batchId: 'sample-lot-b', destination: 'Regional clinic' });
  assert.equal(draft.found, true);
  assert.equal(draft.draft, true);
  assert.equal(draft.batchId, 'SAMPLE-LOT-B');
  assert.match(draft.draftNote, /^DRAFT pre-ship clearance for batch SAMPLE-LOT-B/);
  assert.match(draft.draftNote, /Warm time left on the tab now: 58 min of 12 h \(720 minutes\)/);
  assert.match(draft.draftNote, /Cold Tab check: /);
  assert.match(draft.draftNote, /sample data/);
  assert.match(draft.draftNote, /the tab would be overdrawn by 32 min/);
  assert.match(draft.draftNote, /not a forecast/);
  assert.equal(draft.leftAfterUsualTrip.minutes, -32);
  assert.match(draft.draftNote, /Cleared by: _+ {2}Date: _+$/);
  assert.equal((await preShipClearance(io, { batchId: 'NOPE', destination: 'Regional clinic' })).found, false);
  assert.equal((await preShipClearance(io, { batchId: 'SAMPLE-LOT-B' })).found, false);
  const overdrawn = await preShipClearance(io, { batchId: 'SAMPLE-LOT-C', destination: 'Regional clinic' });
  assert.equal(overdrawn.leftOnTabNow.minutes, -60);
  assert.match(overdrawn.draftNote, /already overdrawn by 1 h \(60 minutes\)/);
});

test('outcome follow-up: needs a decision, fits the decision, and moves the saved-loss figure', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Long delay' });
  await io.jira.attach(issue.key, 'long.csv', warmCsv(180, '2026-12-06'));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  await assert.rejects(recordOutcome(io, issue, 'acc-1', { outcome: 'used' }), /Sign off the decision first/);
  await assert.rejects(recordOutcome(io, issue, null, { outcome: 'used' }), /signed in/);
  await assert.rejects(recordOutcome(io, issue, 'acc-1', { outcome: 'lost' }), /used or scrapped/);

  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Inside the budget and the single limit.' });
  assert.equal((await io.kv.get(keys.saved('LOT-1'))).confirmed, undefined, 'a 3 h excursion beats the 1 h blanket rule');
  await recordOutcome(io, issue, 'acc-1', { outcome: 'used', note: 'Administered at the clinic.' });
  assert.equal((await io.kv.get(keys.saved('LOT-1'))).confirmed, true);
  assert.deepEqual(io.log.labels[issue.key], ['coldtab-release', 'coldtab-used']);
  assert.equal(io.log.properties[issue.key].outcome, 'used');
  assert.match(io.log.comments.at(-1).text, /LOT-1 was used after the release\. Note: Administered/);

  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Reconfirmed after reviewing the record.' });
  assert.equal((await io.kv.get(keys.saved('LOT-1'))).confirmed, undefined, 'a replacement decision needs fresh follow-up');
  await recordOutcome(io, issue, 'acc-1', { outcome: 'used' });
  await io.jira.attach(issue.key, 'later.csv', warmCsv(70, '2026-12-07'));
  await processIssue(io, issue.key);
  assert.equal((await panelView(io, issue)).ticket.outcome, null);
  assert.equal((await io.kv.get(keys.saved('LOT-1'))).confirmed, undefined, 'new evidence invalidates the old follow-up confirmation');
  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Reviewed both logger files and the remaining budget.' });
  await recordOutcome(io, issue, 'acc-1', { outcome: 'used' });
  assert.equal((await io.kv.get(keys.saved('LOT-1'))).confirmed, true);

  await recordOutcome(io, issue, 'acc-1', { outcome: 'scrapped', note: 'Damaged in the store.' });
  assert.equal(await io.kv.get(keys.saved('LOT-1')), undefined, 'scrapped after release is not a saving');
  assert.deepEqual(io.log.labels[issue.key], ['coldtab-data-quality', 'coldtab-release', 'coldtab-scrapped']);
  const impact = await impactView(io);
  assert.deepEqual(impact.outcomes, { used: 0, scrapped: 1 });

  await createBatch(io, { id: 'LOT-R', productProfileId: 'sample-vaccine' });
  const rejected = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Rejected' });
  await io.jira.attach(rejected.key, 'r.csv', warmCsv(60, '2026-12-08'));
  await linkTicket(io, rejected, { batchId: 'LOT-R' });
  await signOff(io, rejected, 'acc-1', { decision: 'rejected', reason: 'Customer asked for a replacement.' });
  await assert.rejects(recordOutcome(io, rejected, 'acc-1', { outcome: 'used' }), /cannot be recorded as used/);
  await recordOutcome(io, rejected, 'acc-1', { outcome: 'scrapped' });
  assert.ok(io.log.labels[rejected.key].includes('coldtab-override'));
});

test('viewer edit permission and Jira administrator permission are enforced before mutations', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Read only' });
  await io.jira.attach(issue.key, 'logger.csv', warmCsv(180));
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  io.readOnly = [issue.key];
  const before = structuredClone([...io.data]);
  await assert.rejects(requireTicketEdit(io, issue), /permission to edit/);
  await assert.rejects(signOff(io, issue, 'acc-viewer', { decision: 'released', reason: 'Trying to bypass the viewer permissions.' }), /permission to edit/);
  await assert.rejects(recordOutcome(io, issue, 'acc-viewer', { outcome: 'scrapped' }), /permission to edit/);
  assert.deepEqual([...io.data], before, 'permission failures write nothing');
  io.admin = false;
  await assert.rejects(requireAdmin(io), /Jira administrator/);
  io.admin = true;
  await requireAdmin(io);
  io.readOnly = [];
  assert.deepEqual(await requireTicketEdit(io, issue), issue);
});

test('labels follow the verdict, data quality, overrides and outcomes, and remove the rest', () => {
  const latest = { verdict: { outcome: 'hold' }, quality: { status: 'review' } };
  assert.deepEqual(labelsFor({ signoff: null, outcome: null }, latest).add, ['coldtab-hold', 'coldtab-data-quality']);
  const both = labelsFor({ signoff: { override: true }, outcome: { outcome: 'scrapped' } }, { verdict: { outcome: 'release' }, quality: { status: 'clean' } });
  assert.deepEqual(both.add, ['coldtab-release', 'coldtab-override', 'coldtab-scrapped']);
  assert.ok(both.remove.includes('coldtab-hold') && !both.remove.includes('coldtab-release'));
});

test('batch split: sub-lots inherit the warm time used, and the parent takes no new file', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Before split' });
  await io.jira.attach(issue.key, 'a.csv', warmCsv(120));
  await linkTicket(io, issue, { batchId: 'LOT-1' });

  await assert.rejects(splitBatch(io, { batchId: 'LOT-1', children: 'ONLY-ONE' }), /between 2 and 20/);
  await assert.rejects(splitBatch(io, { batchId: 'NOPE', children: ['A', 'B'] }), /does not exist/);
  await assert.rejects(splitBatch(io, { batchId: 'LOT-1', children: ['LOT-1A', 'LOT-1B'], values: { 'LOT-1B': -1 } }), /must be a number/);
  assert.equal(await io.kv.get(keys.batch('LOT-1A')), undefined, 'invalid child values write no children');
  const { commit } = io.kv;
  io.kv.commit = async () => { throw new Error('storage failed'); };
  await assert.rejects(splitBatch(io, { batchId: 'LOT-1', children: ['LOT-1A', 'LOT-1B'] }), /storage failed/);
  io.kv.commit = commit;
  assert.equal(await io.kv.get(keys.batch('LOT-1A')), undefined, 'a failed split leaves no sub-lot behind');
  await io.kv.tryLock(keys.evidenceLock('LOT-1'));
  await assert.rejects(splitBatch(io, { batchId: 'LOT-1', children: ['LOT-1A', 'LOT-1B'] }), /being assessed/);
  await io.kv.delete(keys.evidenceLock('LOT-1'));
  const split = await splitBatch(io, { batchId: 'LOT-1', children: 'LOT-1A, LOT-1B', values: { 'LOT-1A': '500' } });
  assert.equal(split.inheritedMinutes, 120);
  assert.deepEqual(split.children.map((c) => [c.id, c.priorMinutes, c.budgetMinutes, c.parentId, c.value]),
    [['LOT-1A', 120, 720, 'LOT-1', 500], ['LOT-1B', 120, 720, 'LOT-1', null]]);
  assert.deepEqual((await io.kv.get(keys.batch('LOT-1'))).children, ['LOT-1A', 'LOT-1B']);
  await assert.rejects(splitBatch(io, { batchId: 'LOT-1', children: ['X', 'Y'] }), /already split/);
  const draft = await preShipClearance(io, { batchId: 'LOT-1', destination: 'Regional clinic' });
  assert.equal(draft.found, false);
  assert.match(draft.message, /was split/);

  const later = await io.jira.createIssue({ projectKey: 'CCD', summary: 'After split' });
  await assert.rejects(linkTicket(io, later, { batchId: 'LOT-1' }), /was split into LOT-1A, LOT-1B/);
  const secret = await rotateFeedSecret(io);
  assert.equal(await handleFeed(io, { method: 'POST', headers: { 'X-ColdTab-Secret': [secret] }, body: JSON.stringify({ shipmentId: 'SPLIT-PARENT', batchId: 'LOT-1' }) }), 'bad-request');
  assert.equal(await io.kv.get(keys.shipment('SPLIT-PARENT')), undefined);
  await io.jira.attach(later.key, 'b.csv', warmCsv(60, '2026-12-07'));
  await linkTicket(io, later, { batchId: 'LOT-1B' });
  const view = await panelView(io, later);
  assert.deepEqual([view.tab.usedMinutes, view.tab.balanceMinutes], [180, 540]);
  assert.equal(io.log.properties[later.key].parent, 'LOT-1');

  const hub = await hubView(io);
  assert.deepEqual(hub.batches.map((b) => [b.id, b.tab.usedMinutes]), [['LOT-1', 120], ['LOT-1A', 120], ['LOT-1B', 180]]);
});

test('impact counts what the tab caught, decisions and overrides, from stored records only', async () => {
  const { io, hold } = await samples();
  let impact = await impactView(io);
  assert.equal(impact.files, 4);
  assert.deepEqual(impact.byOutcome, { release: 2, hold: 1, reject: 1 });
  assert.ok(impact.caughtByTab >= 1);
  assert.ok(impact.caught.some((c) => c.ticketKey === hold));
  assert.deepEqual([impact.autoClosed, impact.signed, impact.open, impact.medianDecisionMinutes], [1, 0, 3, null]);

  await signOff(io, await io.jira.getIssue(hold), 'acc-1', { decision: 'released', reason: 'Stability data covers the extra time.' });
  impact = await impactView(io);
  assert.deepEqual([impact.signed, impact.open, impact.decisions], [1, 2, 1]);
  assert.equal(typeof impact.medianDecisionMinutes, 'number');
  assert.equal((await hubView(io)).impact.files, 4);
});

test('every Teamwork Graph read is logged, failures included', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Goal' });
  await goalsFor(io, issue, { cloudId: 'cloud-1' });
  io.graphDown = true;
  await goalsFor(io, issue, { cloudId: 'cloud-1' });
  const log = await graphLog(io);
  assert.deepEqual(log.map((r) => [r.query, r.ok]), [['jiraWorkItemGoals', false], ['jiraWorkItemGoals', true]]);
  assert.match(log[0].error, /503/);
  assert.equal(log[1].count, 0);
  assert.equal(log[1].subject, issue.key);
});

test('the feed refuses a body over the size limit and calls over the rate limit', async () => {
  const io = await setup();
  const secret = await rotateFeedSecret(io);
  const post = (body) => ({ method: 'POST', headers: { 'X-ColdTab-Secret': [secret] }, body });
  assert.equal(await handleFeed(io, post('x'.repeat(FEED_LIMITS.maxBodyBytes + 1))), 'too-large');
  io.now = () => Date.UTC(2026, 11, 10, 9, 0, 30);
  let last;
  for (let i = 0; i < FEED_LIMITS.perMinute; i += 1) last = await handleFeed(io, post('{}'));
  assert.notEqual(last, 'rate-limited');
  assert.equal(await handleFeed(io, post('{}')), 'rate-limited');
  io.now = () => Date.UTC(2026, 11, 10, 9, 1, 30);
  assert.notEqual(await handleFeed(io, post('{}')), 'rate-limited', 'the next minute starts fresh');
});

test('migration brings old batches and tickets up to the schema once, and running it again does nothing', async () => {
  const io = await setup();
  await io.kv.set(keys.batch('OLD'), { id: 'OLD', productProfileId: 'sample-vaccine', budgetMinutes: 720, priorMinutes: 0 });
  await io.kv.set(keys.ticket('77'), { issueId: '77', issueKey: 'CCD-77', batchId: 'OLD', log: [] });
  const first = await migrate(io);
  assert.deepEqual(first, { from: 1, to: SCHEMA_VERSION, ran: [2] });
  assert.deepEqual([(await io.kv.get(keys.batch('OLD'))).parentId, (await io.kv.get(keys.batch('OLD'))).children], [null, []]);
  assert.equal((await io.kv.get(keys.ticket('77'))).outcome, null);
  assert.deepEqual(await migrate(io), { from: SCHEMA_VERSION, to: SCHEMA_VERSION, ran: [] });
  assert.equal((await io.kv.get(keys.schema)).history.length, 1);
});

test('health check: warns on a bare install, fails on real faults, never throws', async () => {
  const io = await setup();
  let health = await healthCheck(io);
  const status = Object.fromEntries(health.checks.map((c) => [c.name, c.status]));
  assert.equal(health.status, 'warn');
  assert.deepEqual([status.Storage, status['Schema version'], status['Product profiles'], status.Batches, status['Feed secret']], ['ok', 'warn', 'warn', 'ok', 'warn']);
  assert.ok(health.checks.every((c) => c.status === 'ok' || c.fix || c.name === 'Teamwork Graph'));

  await migrate(io);
  await rotateFeedSecret(io);
  await io.kv.set(keys.batch('ORPHAN'), { id: 'ORPHAN', productProfileId: 'gone' });
  io.confluence.listSpaces = async () => { throw new Error('boom'); };
  health = await healthCheck(io);
  const byName = Object.fromEntries(health.checks.map((c) => [c.name, c]));
  assert.equal(health.status, 'fail');
  assert.equal(health.checks[0].status, 'fail', 'failures come first');
  assert.match(byName.Batches.detail, /ORPHAN/);
  assert.deepEqual([byName['Schema version'].status, byName['Feed secret'].status, byName.Confluence.status], ['ok', 'ok', 'warn']);
});

test('the sidebar lozenge reads the stored state of each ticket', async () => {
  const { io, release, hold, reject } = await samples();
  const lozenge = async (key) => contextLozenge(io, await io.jira.getIssue(key));
  assert.deepEqual(await lozenge(release), { label: 'Released', type: 'success' });
  assert.deepEqual(await lozenge(hold), { label: 'Hold advised', type: 'moved' });
  assert.deepEqual(await lozenge(reject), { label: 'Reject advised', type: 'removed' });
  const bare = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Nothing yet' });
  assert.deepEqual(await contextLozenge(io, bare), { label: 'Not linked', type: 'default' });
  await linkTicket(io, bare, { batchId: 'LOT-1' });
  assert.deepEqual(await contextLozenge(io, bare), { label: 'No file yet', type: 'new' });
  assert.deepEqual(await contextLozenge(io, undefined), { label: 'Cold Tab', type: 'default' });
  await signOff(io, await io.jira.getIssue(reject), 'acc-1', { decision: 'rejected', reason: 'Overdrawn tab, as recommended.' });
  assert.deepEqual(await lozenge(reject), { label: 'Rejected', type: 'removed' });
});
