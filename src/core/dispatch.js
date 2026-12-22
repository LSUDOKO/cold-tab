// The dispatch plan: every batch against every route, so scarce warm time is spent where it is needed.
// Fixed arithmetic over stored tabs and recorded trips. It suggests; it moves and reserves nothing.
import { MIN_TRIPS, percentile75, preShipVerdict } from '../engine/index.js';
import { hasUnassessedFiles, needsReview, reviewStatus } from './release-review.js';
import { everWarm, RECENT_TRIPS, routeStats, tabOf } from './routes.js';
import { keys, listValues, NOTICE } from './store.js';

const OVERDRAWN = 'Its warm-time budget is overdrawn.';
const HIDDEN = 'It is waiting on a work item you cannot open.';

/**
 * Why a batch may not be planned yet, as { reason, issueKey }; null when nothing stands in the way. `lineage` is the
 * batch and then the batches it was split from, each with its linked tickets: a sub-lot of a rejected or undecided
 * batch is blocked too.
 */
export function dispatchBlock(tab, lineage) {
  if (tab.balanceMinutes < 0) return { reason: OVERDRAWN, issueKey: null };
  const find = (test, say) => {
    for (const { batch, tickets, index } of lineage) {
      const ticket = tickets.find((t) => test(t, batch, index));
      if (ticket) return { reason: say(batch === lineage[0].batch ? 'it' : `batch ${batch.id} (which it was split from)`), issueKey: ticket.issueKey };
    }
    return null;
  };
  return find((t) => t.signoff?.decision === 'rejected', (it) => `A person rejected ${it}.`)
    ?? find((t) => Object.values(t.seen).some((s) => s === 'pending' || s === 'error'), (it) => `A logger file for ${it} has no result yet.`)
    // Splitting ends new decisions on the parent, so its last one is judged as it stood before the split.
    ?? find((t, batch, index) => t.assessed && (!t.signoff || needsReview(reviewStatus({ ...batch, splitAt: null }, t, index))), (it) => `A decision on the evidence for ${it} is still open.`);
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
      const { usualMinutes, afterMinutes } = pick.cells[route.key];
      out.push({ batchId: pick.batchId, product: pick.product, routeKey: route.key, route: route.route, usualMinutes, balanceMinutes: pick.balanceMinutes, afterMinutes });
    }
  }
  return out;
}

export async function dispatchPlan(io, { destination } = {}) {
  const [batches, entries, tickets, profiles, indexes, stats] = await Promise.all([
    listValues(io.kv, 'batch:'), listValues(io.kv, 'entry:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'profile:'), io.kv.list('evidence:'), routeStats(io),
  ]);
  const evidence = new Map(indexes.map(({ key, value }) => [key, value]));
  const profileOf = new Map(profiles.map((p) => [p.id, p]));
  const byId = new Map(batches.map((b) => [b.id, b]));
  const entriesFor = (id) => entries.filter((e) => e.batchId === id);
  const lineageOf = (batch) => {
    const out = [];
    for (let b = batch; b; b = byId.get(b.parentId)) {
      const { id } = b;
      const assessed = new Set(entriesFor(id).map((e) => e.issueId));
      out.push({ batch: b, tickets: tickets.filter((t) => t.batchId === id).map((t) => ({ ...t, assessed: assessed.has(t.issueId) })), index: evidence.get(keys.evidence(id)) });
    }
    return out;
  };
  const part = String(destination ?? '').trim().toLowerCase();
  const routes = stats.filter((r) => r.destination.toLowerCase().includes(part)).map((r) => {
    const recent = (trips) => trips.slice(-RECENT_TRIPS).map((t) => t.warmMinutes);
    const all = recent(r.trips);
    return {
      key: r.key, route: r.route, all, recorded: recent(r.trips.filter((t) => !t.sample)), sampleHistory: r.trips.some((t) => t.sample),
      usualMinutes: all.length >= MIN_TRIPS ? percentile75(all) : null,
    };
  });
  const rows = batches.filter((b) => !b.splitAt).map((batch) => {
    const profile = profileOf.get(batch.productProfileId) ?? {};
    const limitsAreSample = profile.source?.kind !== 'real';
    const mine = entriesFor(batch.id);
    const tab = tabOf(batch, mine);
    const cells = Object.fromEntries(routes.map((r) => {
      const { outcome, reason, usualMinutes = null, afterMinutes = null } = preShipVerdict({
        balanceMinutes: tab.balanceMinutes, budgetMinutes: batch.budgetMinutes, holdBelowFraction: profile.holdBelowFraction ?? 0.25,
        // Invented trips never support a suggestion for a product with real limits.
        tripMinutes: limitsAreSample ? r.all : r.recorded, oneTimeUsed: profile.allowance === 'one-time' && everWarm(batch, mine),
      });
      return [r.key, { outcome, reason, usualMinutes, afterMinutes }];
    }));
    const lineage = lineageOf(batch);
    return {
      batchId: batch.id, productId: batch.productProfileId, product: profile.name ?? batch.productProfileId, limitsAreSample,
      balanceMinutes: tab.balanceMinutes, budgetMinutes: tab.budgetMinutes, cells, lineage, blocked: dispatchBlock(tab, lineage),
    };
  }).sort((a, b) => a.balanceMinutes - b.balanceMinutes || a.batchId.localeCompare(b.batchId));

  // A file attached a moment ago is known to Jira before it is known here, so ask Jira about each suggested batch.
  // ponytail: only suggested batches are asked about; other rows rely on stored state and are checked if they move up.
  const checked = new Set();
  let suggestions = suggestLoads(rows, routes);
  for (;;) {
    const fresh = rows.filter((r) => !checked.has(r.batchId) && suggestions.some((s) => s.batchId === r.batchId));
    if (!fresh.length) break;
    await Promise.all(fresh.map(async (row) => {
      checked.add(row.batchId);
      const linked = row.lineage.flatMap((l) => l.tickets);
      const waiting = await Promise.all(linked.map((t) => io.jira.getIssue(t.issueId).then((issue) => hasUnassessedFiles(issue, t), () => true)));
      const last = linked.findLast((_, i) => waiting[i]);
      if (last) row.blocked = { reason: 'A logger file on its work item has no result yet, or the work item could not be read.', issueKey: last.issueKey };
    }));
    suggestions = suggestLoads(rows, routes);
  }
  // The batch stays blocked, but a decision on a restricted work item is not described to someone who cannot open it.
  const visible = new Map();
  await Promise.all([...new Set(rows.map((r) => r.blocked?.issueKey).filter(Boolean))].map(async (key) => visible.set(key, await io.jira.visibleToUser(key))));
  return {
    routes: routes.map(({ all, recorded, ...r }) => ({ ...r, trips: all.length })),
    rows: rows.map(({ lineage, blocked, ...r }) => ({ ...r, blocked: !blocked ? null : !blocked.issueKey || visible.get(blocked.issueKey) ? blocked.reason : HIDDEN })),
    suggestions, notice: NOTICE,
  };
}
