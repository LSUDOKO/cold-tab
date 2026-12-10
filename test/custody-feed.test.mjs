// Custody split from handover times, and the feed web trigger.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adminView, rotateFeedSecret, saveFeedProject } from '../src/core/admin.js';
import { fromEpcis, handleFeed } from '../src/core/feed.js';
import { linkTicket, panelView, saveTicketLegs } from '../src/core/intake.js';
import { SAMPLE_CASES, SAMPLE_SHIPMENT } from '../src/core/sample.js';
import { parseLoggerCsv } from '../src/engine/index.js';
import { setup } from './support.mjs';

test('custody: legs entered by hand split the warm minutes; bad legs are refused', async () => {
  const io = await setup();
  const issue = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Handover' });
  await io.jira.attach(issue.key, 'trip.csv', SAMPLE_CASES[1].csv);
  await linkTicket(io, issue, { batchId: 'LOT-1' });
  assert.equal((await panelView(io, issue)).latest.custody.notAttributedMinutes, 182);

  await saveTicketLegs(io, issue, SAMPLE_SHIPMENT.legs.slice(0, 2));
  let view = await panelView(io, issue);
  assert.deepEqual(view.latest.custody.perLeg.map((l) => l.minutes), [0, 140]);
  assert.equal(view.latest.custody.notAttributedMinutes, 42);
  assert.equal(view.tab.usedMinutes, 182, 'legs never change the tab');
  await saveTicketLegs(io, issue, SAMPLE_SHIPMENT.legs);
  view = await panelView(io, issue);
  assert.deepEqual(view.latest.custody.perLeg.map((l) => l.minutes), [0, 140, 42]);
  assert.equal(view.legs.length, 3);

  const [first, second] = SAMPLE_SHIPMENT.legs;
  await assert.rejects(saveTicketLegs(io, issue, [first, { ...second, start: '2026-12-01 07:00' }]), /overlap/);
  await assert.rejects(saveTicketLegs(io, issue, [{ ...first, custodian: ' ' }]), /name and a custodian/);
  await assert.rejects(saveTicketLegs(io, issue, [{ ...first, end: first.start }]), /end after it starts/);
  await assert.rejects(saveTicketLegs(io, issue, [{ ...first, start: '01/12/2026' }]), /YYYY-MM-DD/);
});

const trip = parseLoggerCsv(SAMPLE_CASES[1].csv).readings.map((r) => ({ t: new Date(r.t).toISOString(), c: r.c }));
const post = (secret, body) => ({ method: 'POST', headers: { 'X-ColdTab-Secret': [secret] }, body: JSON.stringify(body) });

test('feed: a wrong secret is rejected; a warm trip opens a ticket with the custody split', async () => {
  const io = await setup();
  const body = { shipmentId: 'CF-SG-VAX-0401', batchId: 'LOT-1', legs: SAMPLE_SHIPMENT.legs, readings: trip };
  assert.equal(await handleFeed(io, post('anything', body)), 'unauthorized', 'no secret has been set yet');
  const secret = await rotateFeedSecret(io);
  assert.equal(await handleFeed(io, post('wrong', body)), 'unauthorized');
  assert.equal(await handleFeed(io, { method: 'POST', headers: {}, body: JSON.stringify(body) }), 'unauthorized');
  assert.equal(io.data.has('shipment:CF-SG-VAX-0401'), false, 'a rejected call stores nothing');
  assert.equal(await handleFeed(io, { ...post(secret, body), method: 'GET' }), 'bad-request');
  assert.equal(await handleFeed(io, { method: 'POST', headers: { authorization: [`Bearer ${secret}`] }, body: '{not json' }), 'bad-request');
  assert.equal(await handleFeed(io, post(secret, { ...body, batchId: 'UNKNOWN' })), 'unknown-batch');
  assert.equal(await handleFeed(io, post(secret, { ...body, shipmentId: 'bad id!' })), 'bad-request');

  assert.equal(await handleFeed(io, post(secret, body)), 'not-configured');
  assert.equal(io.issues.size, 0);
  const settings = await saveFeedProject(io, 'CCD');
  assert.equal(settings.feedIssueTypeName, 'Deviation');

  assert.equal(await handleFeed(io, post(secret, body)), 'accepted');
  assert.equal(io.issues.size, 1);
  const [issue] = [...io.issues.values()];
  const view = await panelView(io, issue);
  assert.deepEqual(view.latest.custody.perLeg.map((l) => l.minutes), [0, 140, 42]);
  assert.deepEqual([view.latest.source, view.tab.usedMinutes], ['feed', 182]);

  assert.equal(await handleFeed(io, post(secret, body)), 'accepted');
  assert.equal(io.issues.size, 1, 'the same shipment enriches its ticket');
  assert.equal((await panelView(io, issue)).tab.usedMinutes, 182, 'a replay is not counted twice');

  const cold = trip.map((r) => ({ ...r, c: 5 }));
  assert.equal(await handleFeed(io, post(secret, { shipmentId: 'CF-OK', batchId: 'LOT-1', readings: cold })), 'in-range');
  assert.equal(io.issues.size, 1);
  const view2 = await adminView(io);
  assert.deepEqual([view2.hasSecret, view2.feedUrl], [true, 'https://feed.invalid/x']);
  assert.equal(JSON.stringify(view2).includes(secret), false, 'the secret is never sent back to a screen');
});

test('feed: an EPCIS document becomes cautious readings and legs', () => {
  const sensor = (end, probes) => ({
    type: 'ObjectEvent', bizStep: 'sensor_reporting', eventTime: end,
    sensorElementList: probes.map(([min, mean, max]) => ({
      sensorMetadata: { startTime: end, endTime: end },
      sensorReport: [{ type: 'Temperature', uom: 'CEL', minValue: min, meanValue: mean, maxValue: max }, { type: 'RelativeHumidity', uom: 'P1', maxValue: 67 }],
    })),
  });
  const doc = { type: 'EPCISDocument', epcisBody: { eventList: [
    { type: 'ObjectEvent', bizStep: 'shipping', eventTime: '2026-10-04T08:00:00.000Z', 'coldtab:custodian': 'Carrier A' },
    sensor('2026-10-04T08:10:00.000Z', [[4.88, 5.01, 5.1], [4.91, 5.09, 5.26]]),
    sensor('2026-10-04T08:20:00.000Z', [[1.5, 6, 9.4], [5, 6, 8.1]]),
    { type: 'ObjectEvent', bizStep: 'https://ref.gs1.org/cbv/BizStep-receiving', eventTime: '2026-10-04T09:00:00.000Z' },
  ] } };
  const out = fromEpcis(doc);
  assert.deepEqual(out.readings.map((r) => r.c), [5.26, 9.4]);
  assert.deepEqual(out.observed, { minC: 1.5 });
  assert.deepEqual(out.legs, [{ name: 'shipping to receiving', custodian: 'Carrier A', start: '2026-10-04T08:00:00.000Z', end: '2026-10-04T09:00:00.000Z' }]);
  doc.epcisBody.eventList[1].sensorElementList[0].sensorReport[0].uom = 'FAH';
  assert.throws(() => fromEpcis(doc), /Only Celsius/);
});
