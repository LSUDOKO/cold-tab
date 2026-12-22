// Reads a logger file into readings. Pure: no Forge imports, same input gives same output.
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';

/** An input problem the user can fix. `code` is stable; `message` is shown on the ticket. `details` become fields. */
export class EngineError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
    Object.assign(this, details);
  }
}

const DELIMITERS = [',', ';', '\t'];
const TEMP_HEADER = /temp|celsius|°\s*c\b/i;
const FAHRENHEIT = /°\s*f\b|\(\s*f\s*\)|fahrenheit|deg\.?\s*f\b/i;
const KELVIN = /\(\s*k\s*\)|kelvin/i;
const OTHER_UNIT_CELL = /^°?\s*[fk]$/i;
// The one line that may stand above a table with no header row. It states the time zone of every row.
const ZONE_NOTE = /^"?Note: All Date-Time values are in: UTC ?([+-]\d{2}:\d{2})\s*"?$/i;
const ISO_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3})\d*)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

// Dates such as "5/13/2018 2:31:15 PM", the usual export of many logger programs. The order is settled per file.
const SLASH_TIME = /^(\d{1,2})\/(\d{1,2})\/(\d{4}) (\d{1,2}):(\d{2})(?::(\d{2}))?(?: ?([ap])m)?$/i;

// A serial number written above the table, as most logger exports do: "Serial Number: AB-123" or "Logger ID;AB-123".
const LOGGER_LINE = /(?:serial(?:\s*(?:number|no\.?|#))?|(?:logger|device)\s*(?:id|serial|number|no\.?))"?\s*[:;,\t=]\s*"?([^\s",;]+)/i;

/** A logger serial in one spelling, or null when it cannot be one. */
export function cleanLogger(value) {
  const serial = String(value ?? '').trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9._/-]{1,39}$/.test(serial) ? serial : null;
}

const clean = (cell) => cell.trim().replace(/^"(.*)"$/, '$1').trim();

/** Parses one timestamp. Times without a zone are read as UTC. Returns epoch milliseconds or null. */
export function parseTime(text) {
  const s = String(text).trim();
  if (/^\d{10}$/.test(s)) return Number(s) * 1000;
  if (/^\d{13}$/.test(s)) return Number(s);
  const m = ISO_TIME.exec(s);
  if (!m) return null;
  const [, y, mo, d, h, mi, sec = '0', frac = '0', zone] = m;
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +sec, +frac.padEnd(3, '0'));
  const check = new Date(utc);
  if (check.getUTCMonth() !== +mo - 1 || check.getUTCDate() !== +d || +h > 23 || +mi > 59 || +sec > 59) return null;
  if (!zone || /^z$/i.test(zone)) return utc;
  const sign = zone[0] === '-' ? -1 : 1;
  const [zh, zm] = [zone.slice(1, 3), zone.slice(-2)];
  return utc - sign * (+zh * 60 + +zm) * 60000;
}

/**
 * Whether a file writes the day first. Only a number above 12 proves the order; a file without one is refused,
 * because a wrong guess would move readings by months and still look valid.
 */
function isDayFirst(stamps) {
  const dates = stamps.map((s) => SLASH_TIME.exec(s)).filter(Boolean);
  const dayFirst = dates.some((m) => +m[1] > 12);
  const monthFirst = dates.some((m) => +m[2] > 12);
  if (dayFirst === monthFirst) {
    throw new EngineError(
      'date-order',
      `Dates such as "${dates[0][0]}" could be day/month or month/day, and ${dayFirst ? 'this file has some of each' : 'no date in this file settles it'}. Export the file with dates as YYYY-MM-DD and attach it again.`,
    );
  }
  return dayFirst;
}

function parseSlashTime(text, dayFirst, zone) {
  const m = SLASH_TIME.exec(text);
  if (!m) return null;
  const [, a, b, y, h, mi, sec = '00', half] = m;
  if (half && (+h < 1 || +h > 12)) return null;
  const hour = half ? (+h % 12) + (/p/i.test(half) ? 12 : 0) : +h;
  const [mo, d, hh] = [dayFirst ? b : a, dayFirst ? a : b, hour].map((n) => String(n).padStart(2, '0'));
  return parseTime(`${y}-${mo}-${d} ${hh}:${mi}:${sec}${zone}`);
}

function findHeader(lines) {
  for (let i = 0; i < Math.min(lines.length, 50); i++) {
    for (const delimiter of DELIMITERS) {
      const cells = lines[i].split(delimiter).map(clean);
      if (cells.length < 2) continue;
      const temp = cells.findIndex((c) => TEMP_HEADER.test(c));
      if (temp < 0) continue;
      const date = cells.findIndex((c) => /^date$/i.test(c));
      const time = cells.findIndex((c) => /^time$/i.test(c));
      const stamp = cells.findIndex((c, j) => j !== temp && /time|date/i.test(c));
      if (date >= 0 && time >= 0) return { row: i, delimiter, temp, date, time, header: cells[temp] };
      if (stamp >= 0) return { row: i, delimiter, temp, stamp, header: cells[temp] };
    }
  }
  return null;
}

const isStamp = (cell) => parseTime(cell) !== null || SLASH_TIME.test(cell);
const isRunningNumber = (cells) => cells.every((c, i) => /^\d+$/.test(c) && (i === 0 || +c === +cells[i - 1] + 1));

/**
 * The columns of a table with no header row, or null unless there is only one way to read it: every row has one date
 * and time, and one other column has numbers. A running number (1, 2, 3) in the first column is skipped, and a
 * running number is never the temperature.
 */
function findColumns(lines) {
  const first = lines.findIndex((l) => l.trim());
  const zone = ZONE_NOTE.exec(lines[first] ?? '')?.[1];
  const row = zone ? first : -1;
  const table = lines.slice(row + 1).filter((l) => l.trim());
  if (!table.length) return null;
  const found = DELIMITERS.flatMap((delimiter) => {
    const rows = table.map((l) => l.split(delimiter).map(clean));
    const column = (j) => rows.map((cells) => cells[j] ?? '');
    const inEveryRow = (test) => rows[0].flatMap((_, j) => (rows.every((cells) => test(cells[j] ?? '')) ? [j] : []));
    const stamps = inEveryRow(isStamp);
    const dates = inEveryRow((c) => isStamp(`${c} 00:00`));
    const times = inEveryRow((c) => isStamp(`2000-01-01 ${c}`) || isStamp(`1/1/2000 ${c}`));
    const count = [stamps, dates, times].map((x) => x.length).join();
    if (count !== '1,0,0' && count !== '0,1,1') return [];
    const known = [...stamps, ...dates, ...times];
    if (+rows[0][0] <= 1 && isRunningNumber(column(0))) known.push(0);
    // Any other cell with a digit could be a measurement, so a second such column makes the file unclear.
    const measured = new Set(rows.flatMap((cells) => cells.flatMap((c, j) => (/\d/.test(c) && !known.includes(j) ? [j] : []))));
    const [temp] = measured;
    if (measured.size !== 1 || isRunningNumber(column(temp)) || !column(temp).some((c) => /^[+-]?\d+(?:[.,]\d+)?$/.test(c))) return [];
    const otherUnit = rows.some((cells) => cells.some((c) => OTHER_UNIT_CELL.test(c)));
    return [{ row, delimiter, temp, zone, otherUnit, ...(stamps.length ? { stamp: stamps[0] } : { date: dates[0], time: times[0] }) }];
  });
  return found.length === 1 ? found[0] : null;
}

/** Sorts readings, drops exact duplicates, rejects conflicting ones and files that are too short. */
export function normalizeReadings(list) {
  const sorted = [...list].sort((a, b) => a.t - b.t);
  const readings = [];
  for (const r of sorted) {
    if (!Number.isFinite(r.t) || !Number.isFinite(r.c)) {
      throw new EngineError('bad-reading', 'A reading has a time or temperature that is not a number.');
    }
    const last = readings[readings.length - 1];
    if (last && last.t === r.t) {
      if (last.c === r.c) continue;
      throw new EngineError(
        'conflict',
        `Two readings at ${new Date(r.t).toISOString()} show different temperatures (${last.c} and ${r.c} °C).`,
      );
    }
    readings.push({ t: r.t, c: r.c });
  }
  if (readings.length < 2) {
    throw new EngineError('too-few', 'The file needs at least two readings to measure time.');
  }
  return readings;
}

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/**
 * Parses a CSV logger file.
 * @param {Uint8Array|string} input file bytes (or text)
 * @param {{ confirmedUnit?: 'C' }} [options] a person confirmed °C for a file with no header row. No effect on any other file
 * @returns {{ fileHash: string, readings: {t: number, c: number}[], rawCount: number, logger: string|null }} `logger` is the serial the file states
 */
export function parseLoggerCsv(input, { confirmedUnit } = {}) {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  // Older logger programs write "°" as one Latin-1 byte, which is not valid UTF-8.
  const text = bytes.toString(isUtf8(bytes) ? 'utf8' : 'latin1').replace(/^﻿/, '');
  const lines = text.split(/\r?\n/);
  const named = findHeader(lines);
  const head = named ?? findColumns(lines);
  if (!head) {
    throw new EngineError(
      'no-header',
      'No header row was found. The file needs a time column and a temperature column, for example "timestamp,temperature".',
    );
  }
  if (!named && (head.otherUnit || FAHRENHEIT.test(text) || KELVIN.test(text))) {
    throw new EngineError('unit', 'The file names a temperature unit other than Celsius. Export the file in °C and attach it again.');
  }
  if (named && (FAHRENHEIT.test(head.header) || KELVIN.test(head.header))) {
    throw new EngineError(
      'unit',
      `The temperature column "${head.header}" is not in Celsius. Export the file in °C and attach it again.`,
    );
  }
  const decimalComma = head.delimiter !== ',';
  const rows = [];
  for (let i = head.row + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const cells = line.split(head.delimiter).map(clean);
    if (cells.every((c) => c === '')) continue;
    const stamp = head.stamp !== undefined ? cells[head.stamp] : `${cells[head.date]} ${cells[head.time]}`;
    rows.push({ i, cells, stamp });
  }
  // The first row sets the form of every date in the file; a row in another form is refused.
  const slashed = SLASH_TIME.test(rows[0]?.stamp ?? '');
  const dayFirst = slashed && isDayFirst(rows.map((r) => r.stamp));
  const zone = head.zone ?? '';
  const raw = [];
  for (const { i, cells, stamp } of rows) {
    const t = slashed ? parseSlashTime(stamp ?? '', dayFirst, zone) : parseTime(`${stamp ?? ''}${zone}`);
    if (t === null) {
      throw new EngineError(
        'bad-time',
        `Line ${i + 1}: the time "${stamp}" is not in the form YYYY-MM-DD HH:MM (ISO 8601)${slashed ? ' or in the form of the first row' : ''}.`,
      );
    }
    const cell = cells[head.temp] ?? '';
    const c = cell === '' ? NaN : Number(decimalComma ? cell.replace(',', '.') : cell);
    if (!Number.isFinite(c)) {
      throw new EngineError('bad-temperature', `Line ${i + 1}: the temperature "${cell}" is not a number.`);
    }
    raw.push({ t, c });
  }
  const readings = normalizeReadings(raw);
  const fileHash = sha256(bytes);
  if (!named && confirmedUnit !== 'C') {
    const temps = readings.map((r) => r.c);
    throw new EngineError(
      'unit-unconfirmed',
      'It has no header row, so nothing states whether its readings are in °C or °F. A person who knows can confirm °C in the Cold Tab panel, or you can attach an export that states the unit.',
      { fileHash, preview: { rows: raw.slice(0, 3).map(({ c }, i) => ({ time: rows[i].stamp.slice(0, 40), value: c })), count: readings.length, lowest: Math.min(...temps), highest: Math.max(...temps) } },
    );
  }
  const logger = named ? cleanLogger(lines.slice(0, head.row).map((line) => LOGGER_LINE.exec(line)?.[1]).find(Boolean)) : null;
  return { fileHash, readings, rawCount: raw.length, logger };
}
