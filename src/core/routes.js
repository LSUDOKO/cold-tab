// Route memory: what happened on each route, worked out from stored trips. A route is a shipment's origin
// and destination. Also the pre-ship check and the corrective-action ticket for repeat problems.
import { fmtMinutes, preShipVerdict, unionIntervals } from '../engine/index.js';
import { entriesOf, keys, listValues, NOTICE, UserError } from './store.js';

/** Current tab of a batch, computed from its entries so that it can never drift from them. */
export function tabOf(batch, entries) {
  const warmMs = unionIntervals(entries.flatMap((e) => e.warmIntervals)).reduce((sum, [s, e]) => sum + (e - s), 0);
  const usedMinutes = (batch.priorMinutes ?? 0) + Math.round(warmMs / 60000);
  return { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes ?? 0, usedMinutes, balanceMinutes: batch.budgetMinutes - usedMinutes };
}

/** Has the batch ever been warm? Asked of the intervals, because a short excursion can round to 0 minutes. */
export const everWarm = (batch, entries) => (batch.priorMinutes ?? 0) > 0 || entries.some((e) => e.warmIntervals.length > 0);

export const routeName = (shipment) => `${shipment.origin} to ${shipment.destination}`;
export const routeKey = (shipment) => routeName(shipment).toLowerCase().replace(/\s+/g, ' ').trim();

export const REPEAT_DEFAULTS = { count: 3, days: 60 };
const MAX_ASSIGN_TRIES = 10;
/** How many recent trips the pre-ship check reads. */
export const RECENT_TRIPS = 20;
const DAY = 86400000;

/**
 * One trip per shipment that has evidence: an assessed file, or a record that it arrived in range.
 * Goods on one shipment travel together, so when several batches' files exist the trip costs the largest.
 */
export function tripOf(shipment, entries) {
  const mine = entries.filter((e) => e.shipmentId === shipment.id);
  if (mine.length) {
    const worst = mine.reduce((a, b) => (b.custody.totalMinutes > a.custody.totalMinutes ? b : a));
    return {
      shipmentId: shipment.id, at: Math.min(...mine.map((e) => e.stats.firstAt)), warmMinutes: worst.custody.totalMinutes,
      perLeg: worst.custody.perLeg, incident: mine.some((e) => e.excursions.length > 0),
      ticketKey: worst.ticketKey, batchId: worst.batchId, outcome: worst.verdict.outcome, entries: mine,
    };
  }
  if (shipment.recorded) {
    const { at, warmMinutes = 0, perLeg = [] } = shipment.recorded;
    return { shipmentId: shipment.id, at, warmMinutes, perLeg, incident: warmMinutes > 0, ticketKey: null, batchId: null, outcome: null, entries: [], sample: shipment.source === 'sample' };
  }
  return null;
}

/**
 * One row per route with at least one shipment that has an origin and a destination.
 * An incident is a trip with at least one excursion.
 * ponytail: reads every entry and shipment on each call; keep per-route counters once there are thousands.
 */
export async function routeStats(io) {
  const [stored, entries] = await Promise.all([listValues(io.kv, 'shipment:'), listValues(io.kv, 'entry:')]);
  const shipments = stored.filter((s) => s.origin && s.destination);
  const routes = new Map();
  for (const shipment of shipments) {
    const key = routeKey(shipment);
    const route = routes.get(key) ?? {
      key, route: routeName(shipment), origin: shipment.origin, destination: shipment.destination,
      shipments: 0, filesAssessed: 0, trips: [], incidents: [], warmMinutes: 0, outcomes: { release: 0, hold: 0, reject: 0 }, custodians: {},
    };
    route.shipments += 1;
    const trip = tripOf(shipment, entries);
    if (trip) {
      route.trips.push(trip);
      route.filesAssessed += trip.entries.length;
      for (const entry of trip.entries) route.outcomes[entry.verdict.outcome] += 1;
      if (trip.incident) {
        route.incidents.push({ ticketKey: trip.ticketKey, batchId: trip.batchId, shipmentId: shipment.id, at: trip.at, addedMinutes: trip.warmMinutes, outcome: trip.outcome, sample: Boolean(trip.sample) });
        route.warmMinutes += trip.warmMinutes;
        for (const leg of trip.perLeg) route.custodians[leg.custodian] = (route.custodians[leg.custodian] ?? 0) + leg.minutes;
      }
    }
    routes.set(key, route);
  }
  return [...routes.values()]
    .map((r) => {
      const trips = r.trips.sort((a, b) => a.at - b.at);
      return { ...r, trips: trips.map(({ entries: _, ...t }) => t), recentTripMinutes: trips.slice(-RECENT_TRIPS).map((t) => t.warmMinutes), incidents: r.incidents.sort((a, b) => a.at - b.at) };
    })
    .sort((a, b) => b.incidents.length - a.incidents.length || a.route.localeCompare(b.route));
}

/** The incidents inside the window that ends at the latest incident, and whether there are enough to flag the route. */
export function repeatFlag(incidents, { count, days } = REPEAT_DEFAULTS) {
  if (!incidents.length) return { flagged: false, inWindow: [] };
  const last = incidents.at(-1).at;
  const inWindow = incidents.filter((i) => i.at > last - days * DAY);
  return { flagged: inWindow.length >= count, inWindow };
}

async function correctiveIssueType(io, projectKey) {
  const types = (await io.jira.issueTypes(projectKey)).filter((t) => !t.subtask);
  return types.find((t) => /corrective|capa/i.test(t.name)) ?? types.find((t) => /task/i.test(t.name)) ?? types[0] ?? null;
}

const when = (ms) => new Date(ms).toISOString().slice(0, 10);

function correctiveText(route, inWindow, rule, team) {
  const custodians = Object.entries(route.custodians).sort((a, b) => b[1] - a[1]).map(([c, m]) => `${c}: ${fmtMinutes(m)}`).join('; ');
  const lines = inWindow.map((i) => `${when(i.at)}: ${fmtMinutes(i.addedMinutes)} warm${i.ticketKey ? ` (${i.ticketKey}, batch ${i.batchId})` : i.sample ? ' (sample history)' : ''}`).join('; ');
  return `Cold Tab route memory opened this ticket because the route ${route.route} had ${inWindow.length} temperature incidents within ${rule.days} days (the limit is ${rule.count}). ` +
    `Incidents: ${lines}. Warm time on this route so far, by who had the goods: ${custodians || 'no handover times recorded'}. ` +
    `${team ? `The route is owned by the team ${team.name}${team.members?.length ? ` (${team.members.map((m) => m.name ?? m.accountId).join(', ')})` : ''}. ` : ''}` +
    `Find the cause and agree a corrective action. ${NOTICE}`;
}

/**
 * Opens one corrective-action ticket when a route has too many incidents in the window, and no other while that
 * ticket is open. Assigns it to the first member of the route's team that Jira accepts, when an admin has chosen one.
 * ponytail: two assessments on one route in the same instant could each open a ticket (no conditional writes).
 */
export async function checkRoute(io, shipmentId) {
  const shipment = shipmentId ? await io.kv.get(keys.shipment(shipmentId)) : null;
  if (!shipment?.origin || !shipment?.destination) return null;
  const key = routeKey(shipment);
  const route = (await routeStats(io)).find((r) => r.key === key);
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const rule = { ...REPEAT_DEFAULTS, ...settings.routeMemory };
  const { flagged, inWindow } = repeatFlag(route?.incidents ?? [], rule);
  if (!flagged) return null;

  const existing = await io.kv.get(keys.corrective(key));
  if (existing) {
    const issue = await io.jira.getIssue(existing.issueKey).catch(() => null);
    if (issue && issue.statusCategory !== 'done') return { opened: false, issueKey: existing.issueKey };
  }
  const latestTicket = [...inWindow].reverse().find((i) => i.ticketKey)?.ticketKey;
  const projectKey = settings.correctiveProjectKey ?? latestTicket?.split('-')[0] ?? settings.feedProjectKey;
  if (!projectKey) return null;
  const type = await correctiveIssueType(io, projectKey);
  if (!type) return null;
  const team = settings.routeTeams?.[key] ?? null;
  const issue = await io.jira.createIssue({
    projectKey, issueTypeId: type.id,
    summary: `Repeat temperature incidents on ${route.route}`,
    description: correctiveText(route, inWindow, rule, team),
  });
  // The first member Jira accepts as an assignee. A team can list accounts that cannot hold a ticket (an app or
  // a bot, or someone without access to the project), so a refusal moves on to the next member.
  let assignee = null;
  for (const member of (team?.members ?? []).slice(0, MAX_ASSIGN_TRIES)) {
    try {
      await io.jira.assign(issue.key, member.accountId);
      assignee = member.accountId;
      break;
    } catch (error) {
      console.warn(`Cold Tab: could not assign ${issue.key} to a member of ${team.name}: ${error.message}`);
    }
  }
  const record = { issueKey: issue.key, issueId: issue.id, route: route.route, openedAt: io.now(), incidents: inWindow.length, team: team ? { id: team.id, name: team.name } : null, assignee };
  await io.kv.set(keys.corrective(key), record);
  if (latestTicket) {
    await io.jira.comment(latestTicket, `Cold Tab opened ${issue.key} because the route ${route.route} has had ${inWindow.length} incidents within ${rule.days} days.`).catch(() => {});
  }
  return { opened: true, ...record };
}

/** Never lets route memory break the assessment that called it. */
export const checkRouteSafely = (io, shipmentId) =>
  checkRoute(io, shipmentId).catch((error) => console.error('Cold Tab route memory failure:', error));

/** The corrective-action ticket opened for a route, if any. */
export const correctiveFor = async (io, shipment) =>
  (shipment?.origin && shipment?.destination ? (await io.kv.get(keys.corrective(routeKey(shipment)))) ?? null : null);

/**
 * Can this batch go on this route? Compares what is left on its tab with what the route usually costs.
 * Origin and destination match part of a name; together they must pick exactly one route.
 */
export async function preShipCheck(io, { batchId, origin, destination, routeKey: wanted }) {
  const id = String(batchId ?? '').trim();
  const batch = id ? await io.kv.get(keys.batch(id)) : null;
  if (!batch) throw new UserError(id ? `Batch ${id} is not known to Cold Tab.` : 'Choose a batch.');
  if (batch.splitAt) throw new UserError(`Batch ${batch.id} was split into ${batch.children.join(', ')}. Choose a sub-lot for the planned shipment.`);
  const has = (value, part) => !part || value.toLowerCase().includes(String(part).trim().toLowerCase());
  const routes = (await routeStats(io)).filter((r) => (wanted ? r.key === wanted : has(r.origin, origin) && has(r.destination, destination)));
  if (routes.length !== 1) {
    throw new UserError(routes.length ? `More than one route matches: ${routes.map((r) => r.route).join('; ')}. Name the origin and the destination.` : 'No route with that origin and destination has shipments in Cold Tab.');
  }
  const [route] = routes;
  const entries = await entriesOf(io.kv, batch.id);
  const { balanceMinutes } = tabOf(batch, entries);
  const profile = (await io.kv.get(keys.profile(batch.productProfileId))) ?? {};
  const verdict = preShipVerdict({
    balanceMinutes, budgetMinutes: batch.budgetMinutes, holdBelowFraction: profile.holdBelowFraction ?? 0.25, tripMinutes: route.recentTripMinutes,
    oneTimeUsed: profile.allowance === 'one-time' && everWarm(batch, entries),
  });
  return {
    batchId: batch.id, route: route.route, routeKey: route.key, balanceMinutes, budgetMinutes: batch.budgetMinutes,
    sampleHistory: route.trips.some((t) => t.sample), limitsAreSample: profile.source?.kind !== 'real', ...verdict,
  };
}
