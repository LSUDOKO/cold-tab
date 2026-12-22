import { tabOf } from './routes.js';
import { keys } from './store.js';

export const revisionOf = (index) => index?.revision ?? 'legacy';

/** The Jira validator and every decision screen use the same freshness rule. */
export function reviewStatus(batch, ticket, index) {
  if (batch?.splitAt) return 'split';
  const signoff = ticket.signoff ?? ticket.previousSignoff;
  if (!signoff) return 'unsigned';
  if (!ticket.signoff || (signoff.evidence && signoff.evidence.revision !== revisionOf(index))) return 'changed';
  if (signoff.auto) return 'automatic';
  return signoff.evidence ? 'current' : 'unverified';
}

export const needsReview = (status) => ['changed', 'unverified', 'split'].includes(status);

export const isLoggerFile = (attachment) => /\.(csv|txt)$/i.test(attachment.filename);

export function hasUnassessedFiles(issue, ticket) {
  return issue.attachments.some((file) => {
    const seen = ticket.seen?.[file.id];
    return isLoggerFile(file) && (!seen || seen === 'pending' || seen === 'error');
  });
}

export function releaseReview(batch, ticket, { index, entries }, tab) {
  const signoff = ticket.signoff ?? ticket.previousSignoff;
  const status = reviewStatus(batch, ticket, index);
  const signed = signoff?.evidence?.fileCount == null ? null : signoff.evidence;
  const added = !signed || status !== 'changed' ? [] : entries.slice(signed.fileCount);
  return {
    status, revision: revisionOf(index), fileCount: entries.length, signed,
    previous: needsReview(status) && signoff ? signoff : null,
    newFileCount: added.length,
    newFiles: added.slice(-5).map((entry) => {
      // Replay the current batch without this file. Other loggers may cover the same interval.
      const without = tabOf(batch, entries.filter((other) => other !== entry));
      return {
        ticketKey: entry.ticketKey, filename: entry.filename, recommendation: entry.verdict.outcome,
        balanceWithoutFile: without.balanceMinutes,
      };
    }),
    balanceMinutes: tab.balanceMinutes,
    rejectCount: entries.filter((e) => e.verdict.outcome === 'reject').length,
    holdCount: entries.filter((e) => e.verdict.outcome === 'hold').length,
  };
}

export async function validateRelease(io, issueId) {
  const ticket = issueId && await io.kv.get(keys.ticket(String(issueId)));
  if (!ticket?.batchId) return { result: false, errorMessage: 'Cold Tab: link and assess the batch before releasing it.' };
  const [batch, index] = await Promise.all([io.kv.get(keys.batch(ticket.batchId)), io.kv.get(keys.evidence(ticket.batchId))]);
  const status = reviewStatus(batch, ticket, index);
  if (batch && status === 'current' && ticket.signoff.decision === 'released' && ticket.signoff.by) {
    const issue = await io.jira.getIssue(String(issueId));
    if (hasUnassessedFiles(issue, ticket)) return { result: false, errorMessage: 'Cold Tab: check the logger attachments before releasing this batch.' };
    const [latestIndex, latestTicket, latestBatch] = await Promise.all([
      io.kv.get(keys.evidence(ticket.batchId)), io.kv.get(keys.ticket(ticket.issueId)), io.kv.get(keys.batch(ticket.batchId)),
    ]);
    if (latestBatch && !latestBatch.splitAt && latestTicket?.signoff?.at === ticket.signoff.at && revisionOf(latestIndex) === ticket.signoff.evidence.revision) return { result: true };
    return { result: false, errorMessage: 'Cold Tab: new batch evidence arrived. Review and sign off again.' };
  }
  if (status === 'split') return { result: false, errorMessage: 'Cold Tab: this batch was split. Review the relevant sub-lot.' };
  if (needsReview(status)) return { result: false, errorMessage: 'Cold Tab: the release needs a fresh review. Open the Cold Tab panel and sign off on the current batch evidence.' };
  return { result: false, errorMessage: 'Cold Tab: this batch has no signed release decision. Open the Cold Tab panel and sign off first.' };
}
