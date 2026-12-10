// What happened on each route, worked out from stored entries. A route is a shipment's origin and destination.
import { listValues } from './store.js';

export const routeName = (shipment) => `${shipment.origin} to ${shipment.destination}`;
const routeKey = (shipment) => routeName(shipment).toLowerCase().replace(/\s+/g, ' ').trim();

/**
 * One row per route with at least one shipment that has an origin and a destination.
 * An incident is an assessed file with at least one excursion.
 * ponytail: reads every entry and shipment on each call; keep per-route counters once there are thousands.
 */
export async function routeStats(io) {
  const shipments = (await listValues(io.kv, 'shipment:')).filter((s) => s.origin && s.destination);
  const entries = await listValues(io.kv, 'entry:');
  const routes = new Map();
  for (const shipment of shipments) {
    const key = routeKey(shipment);
    const route = routes.get(key) ?? {
      key, route: routeName(shipment), origin: shipment.origin, destination: shipment.destination,
      shipments: 0, filesAssessed: 0, incidents: [], warmMinutes: 0, outcomes: { release: 0, hold: 0, reject: 0 }, custodians: {},
    };
    route.shipments += 1;
    for (const entry of entries.filter((e) => e.shipmentId === shipment.id)) {
      route.filesAssessed += 1;
      route.outcomes[entry.verdict.outcome] += 1;
      if (!entry.excursions.length) continue;
      route.incidents.push({ ticketKey: entry.ticketKey, batchId: entry.batchId, shipmentId: shipment.id, at: entry.appliedAt, addedMinutes: entry.tab.addedMinutes, outcome: entry.verdict.outcome });
      route.warmMinutes += entry.tab.addedMinutes;
      for (const leg of entry.custody.perLeg) route.custodians[leg.custodian] = (route.custodians[leg.custodian] ?? 0) + leg.minutes;
    }
    routes.set(key, route);
  }
  return [...routes.values()].map((r) => ({ ...r, incidents: r.incidents.sort((a, b) => a.at - b.at) })).sort((a, b) => b.incidents.length - a.incidents.length || a.route.localeCompare(b.route));
}
