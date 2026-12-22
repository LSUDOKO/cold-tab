// The feed: an HTTPS call that brings readings and handover times from a transport system such as CargoFlow.
import { createHash, timingSafeEqual } from 'node:crypto';
import { EngineError, findExcursions, findGaps, normalizeReadings, parseTime, sha256 } from '../engine/index.js';
import { assessData, getTicket, saveShipmentLegs } from './intake.js';
import { keys, requireId, UserError } from './store.js';

const digest = (text) => createHash('sha256').update(String(text)).digest();

/** Header names are case-insensitive and Forge delivers each value as an array. */
const header = (headers = {}, name) => {
  const hit = Object.keys(headers).find((k) => k.toLowerCase() === name);
  return hit ? String([].concat(headers[hit])[0] ?? '') : '';
};

export async function isAuthorized(io, headers) {
  const expected = await io.kv.getSecret(keys.feedSecret);
  const given = header(headers, 'x-coldtab-secret') || header(headers, 'authorization').replace(/^Bearer\s+/i, '');
  return Boolean(expected && given) && timingSafeEqual(digest(expected), digest(given));
}

const step = (event) => String(event?.bizStep ?? '').split(/[-:/#]/).pop();
const CUSTODY_STEPS = new Set(['shipping', 'departing', 'transporting', 'arriving', 'receiving', 'accepting', 'loading', 'unloading']);

/**
 * Reads a GS1 EPCIS 2.0 document.
 * Sensor events carry aggregates per reporting period, not raw readings, so each period becomes one reading
 * at its highest temperature across probes. That is the cautious choice for warm time; the lowest value seen
 * is kept separately for the freeze rule.
 */
export function fromEpcis(doc) {
  const events = doc?.epcisBody?.eventList;
  if (!Array.isArray(events)) throw new UserError('The EPCIS document has no epcisBody.eventList.');
  const byTime = new Map();
  let minC = Infinity;
  for (const event of events.filter((e) => step(e) === 'sensor_reporting')) {
    for (const element of event.sensorElementList ?? []) {
      for (const report of (element.sensorReport ?? []).filter((r) => /temperature$/i.test(String(r.type ?? '')))) {
        if (report.uom && report.uom !== 'CEL') throw new EngineError('unit', `A temperature report uses unit ${report.uom}. Only Celsius (CEL) is accepted.`);
        const high = report.maxValue ?? report.value ?? report.meanValue;
        const low = report.minValue ?? report.value ?? report.meanValue;
        const t = parseTime(element.sensorMetadata?.endTime ?? event.eventTime ?? '');
        if (t === null || !Number.isFinite(high)) throw new EngineError('bad-reading', 'A sensor report has no usable time or temperature.');
        byTime.set(t, Math.max(byTime.get(t) ?? -Infinity, high));
        if (Number.isFinite(low)) minC = Math.min(minC, low);
      }
    }
  }
  const custody = events.filter((e) => CUSTODY_STEPS.has(step(e)) && parseTime(e.eventTime ?? '') !== null)
    .sort((a, b) => parseTime(a.eventTime) - parseTime(b.eventTime));
  const legs = custody.slice(1).map((next, i) => ({
    name: `${step(custody[i])} to ${step(next)}`,
    // EPCIS has no standard field for the carrier in possession, so it is read from an explicit extension only.
    custodian: String(custody[i]['coldtab:custodian'] ?? 'Not stated'),
    start: custody[i].eventTime,
    end: next.eventTime,
  })).filter((leg) => parseTime(leg.end) > parseTime(leg.start));
  return {
    readings: [...byTime].map(([t, c]) => ({ t, c })),
    observed: Number.isFinite(minC) ? { minC } : {},
    legs,
  };
}

async function ticketFor(io, payload, batchId, shipmentId) {
  if (payload.issueKey) return io.jira.getIssue(String(payload.issueKey));
  const known = await io.kv.get(keys.feedTicket(batchId, shipmentId));
  if (known) return known;
  const settings = (await io.kv.get(keys.settings)) ?? {};
  if (!settings.feedProjectKey || !settings.feedIssueTypeId) return null;
  const issue = await io.jira.createIssue({
    projectKey: settings.feedProjectKey, issueTypeId: settings.feedIssueTypeId,
    summary: `Temperature deviation: batch ${batchId}, shipment ${shipmentId}`,
    description: `Opened by the Cold Tab feed because shipment ${shipmentId} reported readings out of range for batch ${batchId}.`,
  });
  await io.kv.set(keys.feedTicket(batchId, shipmentId), { id: issue.id, key: issue.key });
  return issue;
}

/** The largest body the feed reads, and how many calls a minute it answers. */
export const FEED_LIMITS = { maxBodyBytes: 512 * 1024, perMinute: 60 };

/**
 * Counts this call against the current minute. Over the limit, the call is refused before any work.
 * ponytail: a read then a write, so a burst can slip a few calls past the limit; enough to stop a runaway client.
 */
async function overRate(io) {
  const minute = Math.floor(io.now() / 60000);
  const key = keys.feedRate(minute);
  const count = ((await io.kv.get(key)) ?? 0) + 1;
  await io.kv.set(key, count);
  if (count === 1) await io.kv.delete(keys.feedRate(minute - 1)).catch(() => {});
  return count > FEED_LIMITS.perMinute;
}

/**
 * Handles one feed call and returns the key of a fixed response (the web trigger is static, so nothing
 * from storage can leave through it).
 * Body: { shipmentId, batchId, logger?, issueKey?, origin?, destination?, legs?, readings?: [{t, c}], epcis? }
 */
export async function handleFeed(io, request) {
  if (await overRate(io)) return 'rate-limited';
  if (!(await isAuthorized(io, request?.headers))) return 'unauthorized';
  if (request.method !== 'POST') return 'bad-request';
  if (Buffer.byteLength(String(request.body ?? '')) > FEED_LIMITS.maxBodyBytes) return 'too-large';
  try {
    const payload = JSON.parse(request.body ?? '');
    const shipmentId = requireId(payload.shipmentId, 'shipmentId');
    const batchId = requireId(payload.batchId, 'batchId');
    const batch = await io.kv.get(keys.batch(batchId));
    const profile = batch && (await io.kv.get(keys.profile(batch.productProfileId)));
    if (!profile) return 'unknown-batch';
    if (batch.splitAt) return 'bad-request';

    const epcis = payload.epcis ? fromEpcis(payload.epcis) : { readings: [], observed: {}, legs: [] };
    const legs = Array.isArray(payload.legs) ? payload.legs : epcis.legs;
    await saveShipmentLegs(io, shipmentId, legs, { origin: payload.origin, destination: payload.destination, source: 'feed' });

    const raw = Array.isArray(payload.readings)
      ? payload.readings.map((r) => ({ t: typeof r.t === 'number' ? r.t : parseTime(r.t ?? ''), c: r.c }))
      : epcis.readings;
    if (raw.length === 0) return 'accepted';
    const readings = normalizeReadings(raw);
    const gaps = findGaps(readings);
    const outOfRange = findExcursions(readings, profile, gaps).length > 0 || gaps.length > 0
      || (profile.freezeSensitive && epcis.observed.minC < profile.freezeLimitC);
    if (!outOfRange && !payload.issueKey) {
      // A trip without an incident still counts for route memory: it is what makes a route's usual cost honest.
      const shipment = await io.kv.get(keys.shipment(shipmentId));
      await io.kv.set(keys.shipment(shipmentId), { ...shipment, recorded: { at: readings[0].t, warmMinutes: 0, perLeg: [] } });
      return 'in-range';
    }

    const issue = await ticketFor(io, payload, batchId, shipmentId);
    if (!issue) return 'not-configured';
    const ticket = await getTicket(io, issue);
    if (ticket.batchId && ticket.batchId !== batchId) return 'bad-request';
    await io.kv.set(keys.ticket(issue.id), { ...ticket, batchId, shipmentId });
    const fileHash = sha256(Buffer.from(JSON.stringify({ shipmentId, batchId, readings })));
    await assessData(io, issue, { source: 'feed', filename: `feed-${shipmentId}.json`, fileHash, readings, observed: epcis.observed, logger: payload.logger });
    return 'accepted';
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof UserError || error instanceof EngineError) return 'bad-request';
    throw error;
  }
}
