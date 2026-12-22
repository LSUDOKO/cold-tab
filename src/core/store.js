// Storage keys and small helpers. `io.kv` is the only way the app touches storage, so tests can swap it.
import { createHash } from 'node:crypto';

/** A problem the user can fix; its message is safe to show in the UI. */
export class UserError extends Error {
  constructor(message) {
    super(message);
    this.name = 'UserError';
  }
}

export const NOTICE = 'Decision support only. A qualified person makes the release decision.';

/** Ids appear inside storage keys, so they are limited to these characters. */
export const ID_PATTERN = /^[A-Za-z0-9._-]{1,80}$/;

export const requireId = (value, label) => {
  const id = String(value ?? '').trim();
  if (!ID_PATTERN.test(id)) {
    throw new UserError(`${label} may use letters, digits, dots, dashes and underscores only (up to 80 characters).`);
  }
  return id;
};

export const keys = {
  profile: (id) => `profile:${id}`,
  batch: (id) => `batch:${id}`,
  entry: (batchId, fileHash) => `entry:${batchId}:${fileHash}`,
  evidence: (batchId) => `evidence:${batchId}`,
  evidenceLock: (batchId) => `evidence-lock:${batchId}`,
  /** Set once a ticket has been told about a calibration finding, so a retry does not repeat the comment. */
  told: (findingId, issueId) => `told:${findingId}:${issueId}`,
  readings: (batchId, fileHash) => `readings:${batchId}:${fileHash}`,
  ticket: (issueId) => `ticket:${issueId}`,
  report: (issueId, signedAt) => `report:${issueId}:${signedAt}`,
  shipment: (id) => `shipment:${id}`,
  feedTicket: (batchId, shipmentId) => `feedticket:${batchId}:${shipmentId}`,
  /** The corrective-action ticket of a route. Route keys contain spaces, so they are hashed into the key. */
  corrective: (routeKey) => `corrective:${createHash('sha256').update(routeKey).digest('hex').slice(0, 32)}`,
  saved: (batchId) => `saved:${batchId}`,
  settings: 'settings',
  feedSecret: 'feed-secret',
  graphLog: 'graph-log',
  schema: 'schema',
  feedRate: (minute) => `feed-rate:${minute}`,
};

export const listValues = async (kv, prefix) => (await kv.list(prefix)).map((item) => item.value);

export async function evidenceOf(kv, batchId) {
  const index = await kv.get(keys.evidence(batchId));
  if (index) {
    const entries = await kv.getMany(index.files.map((hash) => keys.entry(batchId, hash)));
    if (entries.some((entry) => !entry)) throw new Error('Batch evidence is incomplete.');
    return { index, entries };
  }
  // Legacy batches predate the index. The first new assessment adopts their stored entries in order.
  const entries = (await listValues(kv, `entry:${batchId}:`))
    .sort((a, b) => a.appliedAt - b.appliedAt || a.fileHash.localeCompare(b.fileHash));
  return { index: null, entries };
}

export const entriesOf = async (kv, batchId) => (await evidenceOf(kv, batchId)).entries;

/** Readings are stored as two parallel arrays to stay well inside the 240 KiB value limit. */
export const packReadings = (readings) => ({ t: readings.map((r) => r.t), c: readings.map((r) => r.c) });
export const unpackReadings = (packed) => packed.t.map((t, i) => ({ t, c: packed.c[i] }));
