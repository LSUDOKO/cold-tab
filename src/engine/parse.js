// Reads a logger file into readings. Pure: no Forge imports, same input gives same output.
import { createHash } from 'node:crypto';

/** An input problem the user can fix. `code` is stable; `message` is shown on the ticket. */
export class EngineError extends Error {
  constructor(code, message) {
    super(message);
    this.name = 'EngineError';
    this.code = code;
  }
}

const DELIMITERS = [',', ';', '\t'];
const TEMP_HEADER = /temp|celsius|°\s*c\b/i;
const FAHRENHEIT = /°\s*f\b|\(\s*f\s*\)|fahrenheit|deg\.?\s*f\b/i;
const KELVIN = /\(\s*k\s*\)|kelvin/i;
const ISO_TIME =
  /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3})\d*)?)?\s*(Z|[+-]\d{2}:?\d{2})?$/i;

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
 * @returns {{ fileHash: string, readings: {t: number, c: number}[], rawCount: number, logger: string|null }} `logger` is the serial the file states
 */
export function parseLoggerCsv(input) {
  const bytes = typeof input === 'string' ? Buffer.from(input, 'utf8') : Buffer.from(input);
  const text = bytes.toString('utf8').replace(/^﻿/, '');
  const lines = text.split(/\r?\n/);
  const head = findHeader(lines);
  if (!head) {
    throw new EngineError(
      'no-header',
      'No header row was found. The file needs a time column and a temperature column, for example "timestamp,temperature".',
    );
  }
  if (FAHRENHEIT.test(head.header) || KELVIN.test(head.header)) {
    throw new EngineError(
      'unit',
      `The temperature column "${head.header}" is not in Celsius. Export the file in °C and attach it again.`,
    );
  }
  const decimalComma = head.delimiter !== ',';
  const raw = [];
  for (let i = head.row + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const cells = line.split(head.delimiter).map(clean);
    if (cells.every((c) => c === '')) continue;
    const stamp = head.stamp !== undefined ? cells[head.stamp] : `${cells[head.date]} ${cells[head.time]}`;
    const t = parseTime(stamp ?? '');
    if (t === null) {
      throw new EngineError(
        'bad-time',
        `Line ${i + 1}: the time "${stamp}" is not in the form YYYY-MM-DD HH:MM (ISO 8601).`,
      );
    }
    const cell = cells[head.temp] ?? '';
    const c = cell === '' ? NaN : Number(decimalComma ? cell.replace(',', '.') : cell);
    if (!Number.isFinite(c)) {
      throw new EngineError('bad-temperature', `Line ${i + 1}: the temperature "${cell}" is not a number.`);
    }
    raw.push({ t, c });
  }
  const logger = cleanLogger(lines.slice(0, head.row).map((line) => LOGGER_LINE.exec(line)?.[1]).find(Boolean));
  return { fileHash: sha256(bytes), readings: normalizeReadings(raw), rawCount: raw.length, logger };
}
