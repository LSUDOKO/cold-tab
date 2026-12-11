// Similar past incidents: other assessed files whose main excursion has the same shape.
import { SHAPES } from '../engine/index.js';
import { routeKey } from './routes.js';

const MAX_SIMILAR = 5;

/** The shape of the longest warm excursion in an entry, or null when it has none or was stored before shapes existed. */
export function mainShape(entry) {
  if (!entry?.shapes) return null;
  let best = null;
  entry.excursions.forEach((x, i) => {
    if (x.direction === 'warm' && entry.shapes[i] && (!best || x.minutes > best.minutes)) best = { minutes: x.minutes, shape: entry.shapes[i] };
  });
  return best?.shape ?? null;
}

const mainCustodian = (entry) => [...entry.custody.perLeg].sort((a, b) => b.minutes - a.minutes).find((l) => l.minutes > 0)?.custodian ?? null;

/**
 * Up to five earlier incidents with the same main shape, from other tickets. Ranked by what they share with
 * this one: the same route counts most, then the same custodian, then the same product; the newest first after that.
 */
export function similarIncidents(entry, allEntries, shipments) {
  const shape = mainShape(entry);
  if (!shape) return { shape: null, items: [] };
  const routes = new Map(shipments.filter((s) => s.origin && s.destination).map((s) => [s.id, routeKey(s)]));
  const route = routes.get(entry.shipmentId);
  const custodian = mainCustodian(entry);
  const items = allEntries
    .filter((e) => e.issueId !== entry.issueId && mainShape(e) === shape)
    .map((e) => {
      const sameRoute = Boolean(route) && routes.get(e.shipmentId) === route;
      const sameCustodian = Boolean(custodian) && mainCustodian(e) === custodian;
      const sameProduct = e.profile?.id === entry.profile?.id;
      return {
        ticketKey: e.ticketKey, batchId: e.batchId, at: e.stats.firstAt, warmMinutes: e.custody.totalMinutes, outcome: e.verdict.outcome,
        sameRoute, sameCustodian, sameProduct, score: 2 * sameRoute + sameCustodian + sameProduct,
      };
    })
    .sort((a, b) => b.score - a.score || b.at - a.at)
    .slice(0, MAX_SIMILAR)
    .map(({ score, ...rest }) => rest);
  return { shape, label: SHAPES[shape].label, cause: SHAPES[shape].cause, items };
}
