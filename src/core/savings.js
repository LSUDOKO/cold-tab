// Saved loss: batches the tab released that a blanket rule would have scrapped, and what they were worth.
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

/** A batch rejected later was not saved after all. */
export const noteReject = (io, batchId) => io.kv.delete(keys.saved(batchId));

/** The saved-loss figure. */
export async function savedLoss(io) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const items = (await listValues(io.kv, 'saved:')).sort((a, b) => a.at - b.at);
  return {
    batches: items.length,
    value: items.reduce((sum, i) => sum + (i.value ?? 0), 0),
    withoutValue: items.filter((i) => i.value == null).length,
    currency: settings.currency ?? '',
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
