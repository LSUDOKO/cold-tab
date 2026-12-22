// A logger file with no header row: what a person may confirm, and what the app still refuses. Every row here is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadSamples, saveReportSpace } from '../src/core/admin.js';
import { confirmUnit, createClaimPack, linkTicket, MAX_READINGS, panelView, processIssue, saveTicketLegs, signOff } from '../src/core/intake.js';
import { validateRelease } from '../src/core/release-review.js';
import { assessExcursion } from '../src/core/tools.js';
import { EngineError, parseLoggerCsv } from '../src/engine/index.js';
import { setup, warmCsv } from './support.mjs';

const refusal = (input, options) => {
  try { parseLoggerCsv(input, options); } catch (e) { assert.ok(e instanceof EngineError, e); return e; }
  return { code: 'read' };
};
const code = (input, options) => refusal(input, options).code;
const C = { confirmedUnit: 'C' };
const bare = '1,2026-12-05,00:00:00,5.1,\n2,2026-12-05,00:10:00,4.6, Inspection Mark\n3,2026-12-05,00:20:00,22.5, Download Mark, Inspection Mark\n4,2026-12-05,00:30:00,-1.5,\n';

test('a clear layout with no header asks for the unit and shows what was read', () => {
  const e = refusal(bare);
  assert.equal(e.code, 'unit-unconfirmed');
  assert.match(e.message, /no header row.*°C or °F/);
  assert.deepEqual(e.preview, {
    rows: [{ time: '2026-12-05 00:00:00', value: 5.1 }, { time: '2026-12-05 00:10:00', value: 4.6 }, { time: '2026-12-05 00:20:00', value: 22.5 }],
    count: 4, lowest: -1.5, highest: 22.5,
  });
  const parsed = parseLoggerCsv(bare, C);
  assert.equal(parsed.fileHash, e.fileHash);
  assert.deepEqual(parsed.readings.map((r) => r.c), [5.1, 4.6, 22.5, -1.5], 'the running number is not the temperature');
  assert.equal(code(bare, { confirmedUnit: 'F' }), 'unit-unconfirmed', 'only °C can be confirmed');
});

test('one date-time column, a decimal comma and a quoted slash date are read too', () => {
  const temps = (text) => parseLoggerCsv(text, C).readings.map((r) => [new Date(r.t).toISOString().slice(0, 16), r.c]);
  const expected = [['2026-12-13T00:00', 5.2], ['2026-12-13T00:10', 5.4]];
  assert.deepEqual(temps('2026-12-13 00:00;5,2\n2026-12-13 00:10;5,4\n'), expected);
  assert.deepEqual(temps('2026-12-13 00:00,5.2\n2026-12-13 00:10,5.4\n'), expected);
  assert.deepEqual(temps('"12/13/2026","12:00 AM","5.2"\n"12/13/2026","12:10 AM","5.4"\n'), expected);
});

test('the time zone the file states above its rows is used', () => {
  const [first] = parseLoggerCsv(`Note: All Date-Time values are in: UTC +05:45  \n${bare}`, C).readings;
  assert.equal(new Date(first.t).toISOString(), '2026-12-04T18:15:00.000Z');
  assert.equal(code(`Note: values are 10 times too high\n${bare}`, C), 'no-header');
});

test('an unclear layout is refused, confirmed or not', () => {
  const unclear = {
    'two numeric columns': '2026-12-05 00:00,5,60\n2026-12-05 00:10,6,61.5\n',
    'a second channel with blanks': '2026-12-05 00:00,5,60\n2026-12-05 00:10,,61\n2026-12-05 00:20,7,62.5\n',
    'a numeric column beside values the sensor marked': '2026-12-05 00:00,> 85.0,60\n2026-12-05 00:10,> 85.0,61.5\n',
    'a decimal comma in a comma file': '2026-12-05 00:00,5,2\n2026-12-05 00:10,5,3\n',
    'only a running number': '1,2026-12-05 00:00,ok\n2,2026-12-05 00:10,ok\n3,2026-12-05 00:20,ok\n',
    'a running number after the time': '2026-12-05 00:00,1\n2026-12-05 00:10,2\n2026-12-05 00:20,3\n',
    'a device number': '77,2026-12-05 00:00,5\n77,2026-12-05 00:10,6.5\n',
    'two times': '2026-12-05 00:00,2026-12-05 05:45,5\n2026-12-05 00:10,2026-12-05 05:55,6.5\n',
    'a row with no time': '2026-12-05 00:00,5\n,6.5\n2026-12-05 00:20,7\n',
    'a heading we do not know': `Date,Time,Value (°F)\n2026-12-05,00:00:00,41\n2026-12-05,00:10:00,42.5\n`,
    'a comment that may matter': `# units: imperial\n${bare}`,
    'no table': 'hello\nworld\n',
    'nothing': '',
  };
  for (const [what, text] of Object.entries(unclear)) {
    assert.equal(code(text), 'no-header', what);
    assert.equal(code(text, C), 'no-header', `${what}, confirmed`);
  }
});

test('confirming changes nothing for a file that states its unit', () => {
  const stated = (unit) => `timestamp,Temperature (${unit})\n2026-12-05 00:00,41\n2026-12-05 00:10,42.5\n`;
  assert.equal(code(stated('°F'), C), 'unit');
  assert.equal(code(stated('K'), C), 'unit');
  assert.deepEqual(parseLoggerCsv(stated('°C'), C), parseLoggerCsv(stated('°C')));
  for (const unit of ['F', '°F', 'Fahrenheit', 'K']) {
    const text = `2026-12-05 00:00,41,${unit}\n2026-12-05 00:10,42.5,${unit}\n`;
    assert.deepEqual([code(text), code(text, C)], ['unit', 'unit'], unit);
  }
  assert.equal(code('2026-12-05 00:00,41 °F\n2026-12-05 00:10,42.5 °F\n', C), 'no-header');
});

test('a file that could not be read anyway says why, and does not ask for the unit', () => {
  assert.equal(code('5/1/2026,10:00 AM,5\n5/6/2026,10:00 AM,6.5\n'), 'date-order');
  assert.equal(code('5/1/2026,10:00 AM,5\n5/6/2026,10:00 AM,6.5\n', C), 'date-order');
  assert.equal(code('1,2026-12-05,00:00:00,5.1,\n2,2026-12-05,00:10:00,> 85.0,\n'), 'bad-temperature');
  assert.equal(code('1,2026-12-05,00:00:00,5.1,\n2,2026-12-05,00:10:00,, INVALID\n'), 'bad-temperature');
});

const noHeader = (csv) => csv.split('\n').slice(1).join('\n');
const REASON = 'Logger is set to °C, manual page 4';

/** A ticket on LOT-1 with one attached file that has no header row. */
const ticketWith = async (csv = noHeader(warmCsv(0)), filename = 'bare.csv') => {
  const io = await setup();
  const created = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Delivery' });
  await io.jira.attach(created.key, filename, csv);
  await linkTicket(io, created, { batchId: 'LOT-1' });
  const issue = { id: created.id, key: created.key }; // all the panel gets from Forge
  const [error] = (await panelView(io, issue)).ticket.errors;
  return { io, issue, error, ask: { attachmentId: error?.attachmentId, fileHash: error?.fileHash, reason: REASON } };
};
const entriesIn = (io) => [...io.data].filter(([k]) => k.startsWith('entry:')).map(([, v]) => v);

test('the ticket keeps what the panel needs, and nothing is assessed before a person confirms', async () => {
  const { io, issue, error } = await ticketWith();
  assert.deepEqual([error.code, error.filename, error.preview.lowest, error.preview.highest], ['unit-unconfirmed', 'bare.csv', 5, 8]);
  assert.equal(error.attachmentId, io.issues.get(issue.key).attachments[0].id);
  assert.match(error.fileHash, /^[0-9a-f]{64}$/);
  assert.equal(entriesIn(io).length, 0);
  assert.match(io.log.comments.at(-1).text, /confirm °C/);
});

test('a confirmed file is assessed, recorded with who and why, and left to a person', async () => {
  const { io, issue, ask } = await ticketWith();
  await saveReportSpace(io, '900');
  await confirmUnit(io, issue, 'acc-1', { ...ask, reason: `  ${REASON} <b>  ` });
  const view = await panelView(io, issue);
  const { at, ...confirmed } = view.latest.unitConfirmed;
  assert.deepEqual(confirmed, { unit: 'C', by: 'acc-1', reason: `${REASON} <b>` });
  assert.ok(at > 0);
  assert.deepEqual(entriesIn(io)[0].unitConfirmed, view.latest.unitConfirmed);
  assert.deepEqual([view.latest.verdict.autoClose, view.ticket.signoff, view.ticket.errors], [true, null, []], 'the rule alone would have closed it');
  assert.match(io.log.comments.at(-1).text, /states no unit.*confirmed.*°C.*manual page 4/);
  assert.deepEqual((await assessExcursion(io, { issueKey: issue.key })).file.unitConfirmed, { unit: 'C', byAccountId: 'acc-1', at: new Date(at).toISOString(), reason: `${REASON} <b>` });

  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Reviewed the batch evidence.' });
  assert.equal((await validateRelease(io, issue.id)).result, true);
  const { body } = io.log.pages.at(-1);
  assert.match(body, /Temperature unit confirmed by a person/);
  assert.match(body, /manual page 4 &lt;b&gt;/);
});

test('a later file on the same ticket does not close it by rule', async () => {
  const { io, issue, ask } = await ticketWith();
  await confirmUnit(io, issue, 'acc-1', ask);
  await io.jira.attach(issue.key, 'normal.csv', warmCsv(0, '2026-12-06'));
  await processIssue(io, issue.key);
  const { latest, ticket } = await panelView(io, issue);
  assert.deepEqual([latest.filename, latest.verdict.autoClose, latest.unitConfirmed, ticket.signoff], ['normal.csv', true, null, null]);
  await saveReportSpace(io, '900');
  await signOff(io, issue, 'acc-1', { decision: 'released', reason: 'Reviewed the batch evidence.' });
  assert.match(io.log.pages.at(-1).body, /Temperature unit confirmed by a person.*bare\.csv/, 'the report names the earlier file');
});

test('a claim pack says that a person confirmed the unit', async () => {
  const { io, issue, ask } = await ticketWith(noHeader(warmCsv(120)));
  await saveReportSpace(io, '900');
  await confirmUnit(io, issue, 'acc-1', ask);
  await saveTicketLegs(io, issue, [{ name: 'Road', custodian: 'Carrier', start: '2026-12-05 00:00', end: '2026-12-05 10:00' }]);
  await createClaimPack(io, issue);
  assert.match(io.log.pages.at(-1).body, /The file states no unit/);
});

test('refused: no reason, no permission, not signed in, another file, a removed attachment', async () => {
  const { io, issue, ask } = await ticketWith();
  const before = structuredClone([...io.data]);
  for (const reason of [undefined, '', '   too short   ', 'x'.repeat(301)]) {
    await assert.rejects(confirmUnit(io, issue, 'acc-1', { ...ask, reason }), /10 to 300 characters/);
  }
  await assert.rejects(confirmUnit(io, issue, null, ask), /signed in/);
  io.readOnly = [issue.key];
  await assert.rejects(confirmUnit(io, issue, 'acc-1', ask), /permission to edit/);
  io.readOnly = [];
  await assert.rejects(confirmUnit(io, issue, 'acc-1', { ...ask, fileHash: 'f'.repeat(64) }), /Reload the panel/);
  await assert.rejects(confirmUnit(io, issue, 'acc-1', { ...ask, attachmentId: 'att-999' }), /Reload the panel/);
  await assert.rejects(confirmUnit(io, issue, 'acc-1', { reason: REASON }), /Reload the panel/);
  const { download } = io.jira;
  io.jira.download = async () => Buffer.from(noHeader(warmCsv(120)));
  await assert.rejects(confirmUnit(io, issue, 'acc-1', ask), /Reload the panel/);
  io.jira.download = download;
  const { attachments } = io.issues.get(issue.key);
  const [file] = attachments.splice(0);
  await assert.rejects(confirmUnit(io, issue, 'acc-1', ask), /no longer attached/);
  attachments.push(file);
  assert.deepEqual([...io.data], before, 'a refusal stores nothing');
});

test('a file from another ticket cannot be confirmed here', async () => {
  const { io, ask } = await ticketWith();
  const other = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Other' });
  await linkTicket(io, other, { batchId: 'LOT-1' });
  await assert.rejects(confirmUnit(io, other, 'acc-1', ask), /Reload the panel/);
  assert.equal(entriesIn(io).length, 0);
});

test('confirming twice, one after the other or at once, counts the file once', async () => {
  const { io, issue, ask } = await ticketWith(noHeader(warmCsv(120)));
  const results = await Promise.allSettled([confirmUnit(io, issue, 'acc-1', ask), confirmUnit(io, issue, 'acc-2', ask)]);
  assert.ok(results.some((r) => r.status === 'fulfilled'));
  const said = io.log.comments.length;
  const first = entriesIn(io)[0].unitConfirmed;
  await confirmUnit(io, issue, 'acc-2', ask);
  const view = await panelView(io, issue);
  assert.deepEqual([entriesIn(io).length, view.tab.usedMinutes, io.log.comments.length], [1, 120, said]);
  assert.deepEqual([entriesIn(io)[0].unitConfirmed, view.ticket.errors], [first, []]);
  assert.equal(io.data.get(`ticket:${issue.id}`).log.length, 1);
});

test('the same file on a second ticket of the batch is not counted again', async () => {
  const { io, issue, ask } = await ticketWith(noHeader(warmCsv(120)));
  await confirmUnit(io, issue, 'acc-1', ask);
  const second = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Again' });
  await io.jira.attach(second.key, 'copy.csv', noHeader(warmCsv(120)));
  await linkTicket(io, second, { batchId: 'LOT-1' });
  const [error] = (await panelView(io, second)).ticket.errors;
  await confirmUnit(io, second, 'acc-1', { attachmentId: error.attachmentId, fileHash: error.fileHash, reason: REASON });
  assert.match(io.log.comments.at(-1).text, /already counted for batch LOT-1/);
  assert.deepEqual([entriesIn(io).length, (await panelView(io, second)).ticket.errors.length], [1, 0]);
});

test('a file over the reading limit is refused at once, not after a confirmation', async () => {
  const rows = Array.from({ length: MAX_READINGS + 1 }, (_, i) => `${new Date(Date.UTC(2026, 0, 1) + i * 600000).toISOString()},${i % 2 ? 5 : 5.5}`);
  const { error } = await ticketWith(rows.join('\n'));
  assert.deepEqual([error.code, error.preview], ['too-long', undefined]);
});

test('a file waiting for its unit stays visible behind newer errors, and old errors still show', async () => {
  const { io, issue, error } = await ticketWith();
  const key = `ticket:${issue.id}`;
  const old = Array.from({ length: 6 }, (_, i) => ({ at: i, filename: `old-${i}.csv`, code: 'no-header', message: 'No header row was found.' }));
  io.data.set(key, { ...io.data.get(key), errors: [error, ...old] });
  const { ticket } = await panelView(io, issue);
  assert.deepEqual(ticket.errors.map((e) => e.filename), ['bare.csv', ...old.slice(1).map((e) => e.filename)]);
  io.issues.get(issue.key).attachments.length = 0;
  assert.ok((await panelView(io, issue)).ticket.errors.every((e) => e.code === 'no-header'), 'the question goes when its file is removed');
});

test('entries stored before this feature show no confirmation', async () => {
  const io = await setup();
  const { issueKeys: [key] } = await loadSamples(io, 'CCD');
  assert.ok(entriesIn(io).every((e) => !('unitConfirmed' in e)));
  assert.equal((await panelView(io, await io.jira.getIssue(key))).latest.unitConfirmed, null);
  assert.ok(!('unitConfirmed' in (await assessExcursion(io, { issueKey: key })).file));
});
