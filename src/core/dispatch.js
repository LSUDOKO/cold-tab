// The dispatch plan: every batch against every route, so scarce warm time is spent where it is needed.
// Fixed arithmetic over stored tabs and recorded trips. It suggests; it moves and reserves nothing.
import { preShipVerdict } from '../engine/index.js';
import { needsReview, reviewStatus } from './release-review.js';
import { routeStats, tabOf } from './routes.js';
import { keys, listValues, NOTICE } from './store.js';

/**
 * Why a batch may not be planned yet; null when nothing stands in the way. `lineage` is the batch and then the
 * batches it was split from, each with its assessed tickets: a sub-lot of a rejected or undecided batch is blocked too.
 */
export function dispatchBlock(tab, lineage) {
  if (tab.balanceMinutes < 0) return 'Its warm-time budget is overdrawn.';
  const some = (test) => lineage.find(({ batch, tickets, index }) => tickets.some((t) => test(t, batch, index)));
  const of = (found) => (found === lineage[0] ? 'it' : `batch ${found.batch.id} (which it was split from)`);
  const rejected = some((t) => t.signoff?.decision === 'rejected');
  if (rejected) return `A person rejected ${of(rejected)}.`;
  // Splitting ends new decisions on the parent, so its last one is judged as it stood before the split.
  const open = some((t, batch, index) => !t.signoff || needsReview(reviewStatus({ ...batch, splitAt: null }, t, index)));
  return open ? `A decision on the evidence for ${of(open)} is still open.` : null;
}

/**
 * Gives the hardest route the batch with the least warm time that still arrives above its review line, then the
 * next route. Batches with plenty left stay free for routes that need them. Each batch is suggested once.
 */
export function suggestLoads(rows, routes) {
  const used = new Set();
  const out = [];
  for (const productId of [...new Set(rows.map((r) => r.productId))]) {
    for (const route of [...routes].sort((a, b) => (b.usualMinutes ?? -1) - (a.usualMinutes ?? -1) || a.route.localeCompare(b.route))) {
      const [pick] = rows
        .filter((r) => r.productId === productId && !r.blocked && !used.has(r.batchId) && r.cells[route.key].outcome === 'safe')
        .sort((a, b) => a.balanceMinutes - b.balanceMinutes || a.batchId.localeCompare(b.batchId));
      if (!pick) continue;
      used.add(pick.batchId);
      out.push({ batchId: pick.batchId, product: pick.product, routeKey: route.key, route: route.route, usualMinutes: route.usualMinutes, balanceMinutes: pick.balanceMinutes, afterMinutes: pick.cells[route.key].afterMinutes });
    }
  }
  return out;
}

export async function dispatchPlan(io) {
  const [batches, entries, tickets, profiles, indexes, stats] = await Promise.all([
    listValues(io.kv, 'batch:'), listValues(io.kv, 'entry:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'profile:'), io.kv.list('evidence:'), routeStats(io),
  ]);
  const evidence = new Map(indexes.map(({ key, value }) => [key, value]));
  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const byId = new Map(batches.map((b) => [b.id, b]));
  const lineageOf = (batch) => {
    const out = [];
    for (let b = batch; b; b = byId.get(b.parentId)) {
      const { id } = b;
      const assessed = new Set(entries.filter((e) => e.batchId === id).map((e) => e.issueId));
      out.push({ batch: b, tickets: tickets.filter((t) => t.batchId === id && assessed.has(t.issueId)), index: evidence.get(keys.evidence(id)) });
    }
    return out;
  };
  const routes = stats.map((r) => ({ key: r.key, route: r.route, trips: r.recentTripMinutes, sampleHistory: r.trips.some((t) => t.sample) }));
  const rows = batches.filter((b) => !b.splitAt).map((batch) => {
    const profile = profileOf.get(batch.productProfileId) ?? {};
    const tab = tabOf(batch, entries.filter((e) => e.batchId === batch.id));
    const cells = Object.fromEntries(routes.map((r) => {
      const { outcome, reason, usualMinutes, afterMinutes } = preShipVerdict({
        balanceMinutes: tab.balanceMinutes, budgetMinutes: batch.budgetMinutes, holdBelowFraction: profile.holdBelowFraction ?? 0.25,
        tripMinutes: r.trips, oneTimeUsed: profile.allowance === 'one-time' && tab.usedMinutes > 0,
      });
      r.usualMinutes = usualMinutes ?? null;
      return [r.key, { outcome, reason, afterMinutes: afterMinutes ?? null }];
    }));
    return {
      batchId: batch.id, productId: batch.productProfileId, product: profile.name ?? batch.productProfileId, limitsAreSample: profile.source?.kind !== 'real',
      balanceMinutes: tab.balanceMinutes, budgetMinutes: tab.budgetMinutes, cells,
      blocked: dispatchBlock(tab, lineageOf(batch)),
    };
  }).sort((a, b) => a.balanceMinutes - b.balanceMinutes || a.batchId.localeCompare(b.batchId));
  const planned = routes.map(({ trips, ...r }) => ({ ...r, usualMinutes: r.usualMinutes ?? null, trips: trips.length }));
  return { routes: planned, rows, suggestions: suggestLoads(rows, planned), notice: NOTICE };
}
