// The three Node features the engine uses, for the browser. test/try-page.test.mjs checks them against Node's own.
const K = [];
const H0 = [];
for (let n = 2; K.length < 64; n++) {
  let prime = true;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) prime = false;
  if (!prime) continue;
  const frac = (x) => Math.floor((x - Math.floor(x)) * 2 ** 32) | 0;
  if (H0.length < 8) H0.push(frac(Math.sqrt(n)));
  K.push(frac(Math.cbrt(n)));
}
const rotr = (x, n) => (x >>> n) | (x << (32 - n));

function sha256Hex(bytes) {
  const size = ((bytes.length + 8) >> 6) * 64 + 64;
  const data = new Uint8Array(size);
  data.set(bytes);
  data[bytes.length] = 0x80;
  const view = new DataView(data.buffer);
  view.setUint32(size - 8, Math.floor(bytes.length / 2 ** 29));
  view.setUint32(size - 4, bytes.length << 3);
  const h = [...H0];
  const w = new Int32Array(64);
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 64; i++) {
      if (i < 16) { w[i] = view.getInt32(at + i * 4); continue; }
      const a = w[i - 15], b = w[i - 2];
      w[i] = w[i - 16] + (rotr(a, 7) ^ rotr(a, 18) ^ (a >>> 3)) + w[i - 7] + (rotr(b, 17) ^ rotr(b, 19) ^ (b >>> 10));
    }
    let [a, b, c, d, e, f, g, k] = h;
    for (let i = 0; i < 64; i++) {
      const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, k].forEach((x, i) => { h[i] = (h[i] + x) | 0; });
  }
  return h.map((x) => (x >>> 0).toString(16).padStart(8, '0')).join('');
}

export const createHash = () => {
  let bytes = new Uint8Array();
  const hash = { update: (b) => { bytes = typeof b === 'string' ? new TextEncoder().encode(b) : b; return hash; }, digest: () => sha256Hex(bytes) };
  return hash;
};

export function isUtf8(bytes) {
  try { new TextDecoder('utf-8', { fatal: true }).decode(bytes); return true; } catch { return false; }
}

export class ByteText extends Uint8Array {
  static from(input) { return new ByteText(typeof input === 'string' ? new TextEncoder().encode(input) : input); }

  toString(encoding) {
    if (encoding !== 'latin1') return new TextDecoder('utf-8', { ignoreBOM: true }).decode(this);
    let text = '';
    for (const b of this) text += String.fromCharCode(b);
    return text;
  }
}
globalThis.Buffer ??= ByteText;
