// The website's try page runs the real engine in a browser. Its stand-ins for Node must give the same answers as Node.
import assert from 'node:assert/strict';
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as shim from '../site/try-shim.js';

const bytesOf = (n) => Uint8Array.from({ length: n }, (_, i) => (i * 151 + n) % 256);

test('try page: SHA-256 matches Node around every padding boundary and on a long file', () => {
  for (const n of [0, 1, 3, 54, 55, 56, 57, 63, 64, 65, 119, 120, 128, 1000, 70001]) {
    assert.equal(shim.createHash('sha256').update(bytesOf(n)).digest('hex'), createHash('sha256').update(bytesOf(n)).digest('hex'), `${n} bytes`);
  }
});

test('try page: text decoding matches Node, including a Latin-1 degree sign and a byte order mark', () => {
  const latin = Uint8Array.from([0x54, 0x20, 0xb0, 0x43, 0x80, 0x9f]);
  for (const bytes of [latin, new TextEncoder().encode('\uFEFFtemp °C,5')]) {
    assert.equal(shim.isUtf8(bytes), isUtf8(bytes));
    for (const encoding of ['utf8', 'latin1']) assert.equal(shim.ByteText.from(bytes).toString(encoding), Buffer.from(bytes).toString(encoding));
  }
});

test('try page: every Node module the engine imports has a stand-in on the page', () => {
  const page = readFileSync(new URL('../site/try.html', import.meta.url), 'utf8');
  const map = JSON.parse(/<script type="importmap">(.*?)<\/script>/s.exec(page)[1]).imports;
  const source = ['alone', 'custody', 'excursions', 'fingerprint', 'index', 'mkt', 'parse', 'preship', 'quality', 'stress', 'tab', 'verdict']
    .map((name) => readFileSync(new URL(`../src/engine/${name}.js`, import.meta.url), 'utf8')).join('\n');
  const needed = [...source.matchAll(/^import \{ (.*?) \} from '(node:.*?)'/gm)];
  assert.ok(needed.length);
  for (const [, names, module] of needed) {
    assert.equal(map[module], '/try-shim.js', module);
    for (const name of names.split(', ')) assert.equal(typeof shim[name], 'function', name);
  }
});
