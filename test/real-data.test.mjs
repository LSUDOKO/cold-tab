// What real logger exports made the parser learn. Every row here is invented; only the format is real. See docs/real-data.md.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EngineError, parseLoggerCsv } from '../src/engine/index.js';

const latin1 = (text) => Buffer.from(text, 'latin1');
const code = (input) => {
  try { parseLoggerCsv(input); } catch (e) { assert.ok(e instanceof EngineError); return e.code; }
  return 'read';
};
const times = (input) => parseLoggerCsv(input).readings.map((r) => new Date(r.t).toISOString().slice(0, 19));

test('reads a common logger export: Latin-1 degree sign, quoted month/day dates, AM and PM', () => {
  const parsed = parseLoggerCsv(latin1([
    'Index,Date,Time,Readings (°C),Type',
    '1,"5/9/2018","11:55:15 PM","5.1","Pre-Start"',
    '2,"5/10/2018","12:05:15 AM","5.0",',
    '3,"5/10/2018","12:05:15 PM","5.2","Download Mark, Inspection Mark"',
    '4,"5/13/2018","1:05:15 PM","5",', '',
  ].join('\r\n')));
  assert.deepEqual(parsed.readings.map((r) => [new Date(r.t).toISOString(), r.c]), [
    ['2018-05-09T23:55:15.000Z', 5.1], ['2018-05-10T00:05:15.000Z', 5],
    ['2018-05-10T12:05:15.000Z', 5.2], ['2018-05-13T13:05:15.000Z', 5],
  ]);
});

test('reads day/month dates when a day above 12 proves the order', () => {
  assert.deepEqual(times('timestamp,temp\n12/01/2026 23:50,5\n13/01/2026 00:00,5\n'), ['2026-01-12T23:50:00', '2026-01-13T00:00:00']);
});

test('refuses dates whose order the file does not prove', () => {
  const open = 'timestamp,temp\n5/1/2019 10:00 AM,5\n5/6/2019 10:00 AM,5\n';
  assert.equal(code(open), 'date-order');
  assert.throws(() => parseLoggerCsv(open), /day\/month or month\/day, and no date in this file settles it.*YYYY-MM-DD/);
  assert.equal(code('timestamp,temp\n13/01/2026 10:00,5\n01/14/2026 10:00,5\n'), 'date-order');
});

test('refuses rows in another form than the first, and times that do not exist', () => {
  assert.equal(code('timestamp,temp\n1/13/2026 10:00,5\n2026-01-13 10:10,5\n'), 'bad-time');
  assert.equal(code('timestamp,temp\n1/13/2026 13:00 PM,5\n1/13/2026 1:10 PM,5\n'), 'bad-time');
  assert.equal(code('timestamp,temp\n1/13/2026 0:10 AM,5\n1/13/2026 1:10 AM,5\n'), 'bad-time');
  assert.equal(code('timestamp,temp\n2/30/2026 10:00,5\n2/28/2026 10:10,5\n'), 'bad-time');
});

test('a Fahrenheit file is refused in Latin-1 too, not read as Celsius', () => {
  assert.equal(code(latin1('timestamp,Temperature (°F)\n2026-01-13 10:00,41\n2026-01-13 10:10,41\n')), 'unit');
});

test('a file that states no unit, and a reading beyond the sensor, are not read as they are', () => {
  assert.equal(code('1,2019-04-29,15:28:21,26.7,\n2,2019-04-29,15:38:21,4.6,\n'), 'unit-unconfirmed');
  assert.equal(code(latin1('Index,Date,Time,Readings (°C),Type\n1,2019-04-29,15:28:21,5,\n2,2019-04-29,15:38:21,> 85.0,\n')), 'bad-temperature');
});
