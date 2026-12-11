// The receipt portal: a customer reports a delivery, the request finds its batch, and the customer gets a plain answer.
// Customer answers are public comments. Every other Cold Tab comment is internal, so numbers and rules stay with the team.
import { keys, listValues } from './store.js';

const ID_CHAR = 'A-Za-z0-9_';
const escapeRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Batch ids named in free text. A match must stand alone: LOT-1 is not found inside LOT-12 or LOT-1.5. */
export function batchesNamedIn(text, batchIds) {
  return batchIds.filter((id) => new RegExp(`(?<![${ID_CHAR}.-])${escapeRegex(id)}(?![${ID_CHAR}-]|\\.[A-Za-z0-9])`, 'i').test(text));
}

export async function isPortalTicket(io, issueKey) {
  const key = ((await io.kv.get(keys.settings)) ?? {}).portalProjectKey;
  return Boolean(key) && issueKey.startsWith(`${key}-`);
}

const AUTOMATIC = 'This is an automatic first answer.';
// Said to the customer whenever the limits behind an answer were invented for a demonstration.
const SAMPLE_LIMITS = 'Note: the product limits used here are sample data, set up for a demonstration, not real product limits.';
const sampleNote = (entry) => (entry.profile?.source?.kind === 'real' ? '' : ` ${SAMPLE_LIMITS}`);

/** "Use" is said only when the rules closed the release themselves. Anything else waits for a person. */
export function firstAnswer(entry) {
  if (entry.verdict.outcome === 'release' && entry.verdict.autoClose) {
    return `Thank you for the temperature record. We checked it for batch ${entry.batchId}: the delivery stayed within the limits set for this product, so you can use it. ${AUTOMATIC}${sampleNote(entry)}`;
  }
  if (entry.verdict.outcome === 'reject') {
    return `Thank you for the temperature record. It shows that batch ${entry.batchId} was outside the limits set for this product. Do not use it. Keep it apart from other stock at its labelled storage temperature; our quality team will confirm what to do next. ${AUTOMATIC}${sampleNote(entry)}`;
  }
  return `Thank you for the temperature record. Batch ${entry.batchId} needs a review by our quality team. Please keep it in quarantine at its labelled storage temperature and do not use it until we reply here with the decision. ${AUTOMATIC}${sampleNote(entry)}`;
}

export const decisionAnswer = (batchId, decision) =>
  decision === 'released'
    ? `Our quality team has reviewed batch ${batchId} and released it. You can use it.`
    : `Our quality team has reviewed batch ${batchId} and rejected it. Do not use it. Keep it apart from other stock; we will tell you what to do with it.`;

export const unreadableAnswer = (filename) =>
  `We could not read the file ${filename}. Please send the temperature logger's own CSV export, with temperatures in °C. Until then, keep the delivery in quarantine at its labelled storage temperature.`;

const NO_BATCH = 'Thank you for your report. We could not find the batch number in it. Please reply with the batch number printed on the pack, and keep the delivery in quarantine at its labelled storage temperature until we answer.';

/** Sends a public answer when the ticket is a customer request; does nothing on any other ticket. */
export async function answerCustomer(io, issueKey, text) {
  if (await isPortalTicket(io, issueKey)) await io.jira.reply(issueKey, text);
}

/**
 * Finds the batch for a new customer request. Returns its id, or null after telling the customer and the team why not.
 * ponytail: reads every batch for each new request; index batch ids once there are thousands.
 */
export async function batchForRequest(io, issue) {
  const ids = (await listValues(io.kv, 'batch:')).map((b) => b.id);
  const named = batchesNamedIn(`${issue.summary} ${issue.description ?? ''}`, ids);
  if (named.length === 1) return named[0];
  await io.jira.comment(issue.key, named.length
    ? `Cold Tab found more than one batch number in this request (${named.join(', ')}) and did not choose. Choose the batch in the Cold Tab panel.`
    : 'Cold Tab found no known batch number in this request. Choose the batch in the Cold Tab panel.');
  if (!named.length) await io.jira.reply(issue.key, NO_BATCH);
  return null;
}
