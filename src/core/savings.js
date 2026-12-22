// Saved loss: batches the tab released that a blanket rule would have scrapped, and what they were worth.
import { fmtMinutes } from '../engine/index.js';
import { reviewStatus } from './release-review.js';
import { keys, listValues, UserError } from './store.js';

/** The blanket rule a company might use without a tab. The spec's example; an admin can change it. */
export const BLANKET_DEFAULT = { scrapOverMinutes: 60 };

const blanketOf = (settings) => ({ ...BLANKET_DEFAULT, ...settings?.blanketRule });
const longestWarm = (entry) => entry.excursions.filter((x) => x.direction === 'warm').reduce((m, x) => Math.max(m, x.minutes), 0);

/**
 * Called when a batch is released. Counts it once if the blanket rule would have scrapped it for this file.
 * A batch with no recorded value counts as one saved batch and adds no money.
 */
export async function noteRelease(io, ticket, entry) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const rule = blanketOf(settings);
  const longest = longestWarm(entry);
  if (longest <= rule.scrapOverMinutes) return null;
  const key = keys.saved(entry.batchId);
  const existing = await io.kv.get(key);
  if (existing) return existing;
  const batch = await io.kv.get(keys.batch(entry.batchId));
  const saved = {
    batchId: entry.batchId, value: batch?.value ?? null, ticketKey: ticket.issueKey, fileHash: entry.fileHash,
    longestMinutes: longest, rule, at: io.now(),
  };
  await io.kv.set(key, saved);
  return saved;
}

/** A batch rejected later, or scrapped after release, was not saved after all. */
export const noteReject = (io, batchId) => io.kv.delete(keys.saved(batchId));

/** The batch was used after its release, so the saving is confirmed rather than expected. */
export async function confirmSaved(io, batchId, ticketKey) {
  const saved = await io.kv.get(keys.saved(batchId));
  if (!saved || saved.ticketKey !== ticketKey) return null;
  const confirmed = { ...saved, confirmed: true, confirmedAt: io.now() };
  await io.kv.set(keys.saved(batchId), confirmed);
  return confirmed;
}

export async function clearSavedConfirmation(io, batchId, ticketKey) {
  const key = keys.saved(batchId);
  const saved = await io.kv.get(key);
  if (!saved?.confirmed || saved.ticketKey !== ticketKey) return;
  const expected = { ...saved };
  delete expected.confirmed;
  delete expected.confirmedAt;
  await io.kv.set(key, expected);
}

/** The saved-loss figure. A release that newer evidence has overtaken is not a saving until someone signs again. */
export async function savedLoss(io) {
  const [settings, saved, tickets, batches, indexes] = await Promise.all([
    io.kv.get(keys.settings), listValues(io.kv, 'saved:'), listValues(io.kv, 'ticket:'), listValues(io.kv, 'batch:'), io.kv.list('evidence:'),
  ]);
  const items = saved.filter((item) => {
    const ticket = tickets.find((t) => t.issueKey === item.ticketKey && t.batchId === item.batchId);
    const index = indexes.find((i) => i.key === keys.evidence(item.batchId))?.value;
    return !ticket || reviewStatus(batches.find((b) => b.id === item.batchId), ticket, index) !== 'changed';
  });
  items.sort((a, b) => a.at - b.at);
  return {
    batches: items.length,
    confirmed: items.filter((i) => i.confirmed).length,
    value: items.reduce((sum, i) => sum + (i.value ?? 0), 0),
    withoutValue: items.filter((i) => i.value == null).length,
    currency: settings?.currency ?? '',
    rule: blanketOf(settings),
    items,
  };
}

/** Saves the blanket rule and the currency label used for batch values. */
export async function saveSavingsSettings(io, { scrapOverMinutes, currency }) {
  const minutes = Number(scrapOverMinutes);
  if (!Number.isInteger(minutes) || minutes < 0) throw new UserError('The blanket rule needs a whole number of minutes, zero or more.');
  const label = String(currency ?? '').trim().slice(0, 10);
  const settings = { ...(await io.kv.get(keys.settings)), blanketRule: { scrapOverMinutes: minutes }, currency: label };
  await io.kv.set(keys.settings, settings);
  return settings;
}

/** What the goal update says. Plain facts from the saved record; no forecast and no claim about the product. */
export function goalUpdateText(saved, total, sample) {
  const kept = `${total.batches} batch${total.batches === 1 ? '' : 'es'}${total.value ? `, worth ${total.value.toLocaleString('en')} ${total.currency}`.trimEnd() : ''}`;
  return `Cold Tab: batch ${saved.batchId} was released on ${saved.ticketKey} after an excursion of ${fmtMinutes(saved.longestMinutes)}. ` +
    `A blanket rule ("scrap any batch with an excursion over ${fmtMinutes(saved.rule.scrapOverMinutes)}") would have scrapped it` +
    `${saved.value != null ? `; the batch is recorded as worth ${saved.value.toLocaleString('en')} ${total.currency}`.trimEnd() : ''}. ` +
    `Kept so far: ${kept}.${sample ? ' The product limits behind this release are sample data, not real product limits.' : ''}`;
}

/**
 * Ties a saved batch to the first goal its ticket supports, once, and drafts the update for that goal.
 * Cold Tab cannot post the update itself: Forge refuses the Goals write scope (`write:update:goals`), so a
 * person posts the drafted text. Goals are read as a user, so this runs when someone opens the ticket's panel.
 */
export async function draftGoalUpdate(io, { batchId, issueKey }, goals) {
  const key = keys.saved(batchId);
  const saved = await io.kv.get(key);
  if (!saved || saved.ticketKey !== issueKey) return null;
  const goal = saved.goal ?? (goals?.[0] ? { id: goals[0].id, name: goals[0].name, url: goals[0].url ?? null } : null);
  if (!goal) return null;
  if (!saved.goal) await io.kv.set(key, { ...saved, goal });
  const batch = await io.kv.get(keys.batch(batchId));
  const profile = batch && (await io.kv.get(keys.profile(batch.productProfileId)));
  return { goal, text: goalUpdateText(saved, await savedLoss(io), profile?.source?.kind !== 'real') };
}
