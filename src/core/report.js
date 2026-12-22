// The decision report: a lasting record of one sign-off, and a re-run that shows the verdict can be repeated.
import { findingsFor } from './replay.js';
import { assess, fmtMinutes, LOGGER_TOLERANCE, STRESS_METHOD, stressText } from '../engine/index.js';
import { entriesOf, evidenceOf, keys, NOTICE, unpackReadings } from './store.js';

const MAX_READING_ROWS = 500;

const esc = (value) => String(value ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const when = (ms) => `${new Date(ms).toISOString().slice(0, 19).replace('T', ' ')} UTC`;
const table = (head, rows) =>
  `<table><tbody><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const facts = (pairs) => table(['Item', 'Value'], pairs.map(([k, v]) => [esc(k), v]));
const macro = (name, body, title) =>
  `<ac:structured-macro ac:name="${name}">${title ? `<ac:parameter ac:name="title">${esc(title)}</ac:parameter>` : ''}<ac:rich-text-body>${body}</ac:rich-text-body></ac:structured-macro>`;

/**
 * Runs the engine again on the stored readings, the stored profile snapshot and the entries that came before,
 * and compares the result with what was recorded. Nothing is changed.
 */
export async function recalculate(io, entry) {
  const packed = await io.kv.get(keys.readings(entry.batchId, entry.fileHash));
  const batch = await io.kv.get(keys.batch(entry.batchId));
  if (!packed || !batch) return { same: false, checkedAt: io.now(), differences: ['The stored readings or the batch are missing, so the verdict cannot be re-run.'] };
  const all = await entriesOf(io.kv, entry.batchId);
  const earlier = all.slice(0, Math.max(0, all.findIndex((e) => e.fileHash === entry.fileHash)));
  const again = assess({
    readings: unpackReadings(packed), fileHash: entry.fileHash, profile: entry.profile,
    batch: { budgetMinutes: batch.budgetMinutes, priorMinutes: batch.priorMinutes },
    entries: earlier, observed: entry.observed ?? { minC: entry.stats.minC, maxC: entry.stats.maxC },
  });
  const checks = [
    ['verdict', entry.verdict.outcome, again.verdict.outcome],
    ['rule', entry.verdict.rule, again.verdict.rule],
    ['warm minutes added', entry.tab.addedMinutes, again.tab.addedMinutes],
    ['minutes left', entry.tab.balanceMinutes, again.tab.balanceMinutes],
    ['mean kinetic temperature', entry.mktC, again.mktC],
    ['number of excursions', entry.excursions.length, again.excursions.length],
  ];
  const differences = checks.filter(([, was, now]) => was !== now).map(([what, was, now]) => `${what}: recorded ${was}, re-run gives ${now}`);
  return { same: differences.length === 0, checkedAt: io.now(), engineVersion: again.engineVersion, recordedEngineVersion: entry.engineVersion, differences };
}

const userLink = (accountId) => `<ac:link><ri:user ri:account-id="${esc(accountId)}" /></ac:link>`;

const approverBasis = (source, page) => {
  if (source === 'page-owner' && page) return `Owner of the procedure page <a href="${esc(page.url)}">${esc(page.title)}</a>, found in the Teamwork Graph`;
  if (source === 'default') return 'Default approver, chosen in Cold Tab settings';
  return 'No approver was set, so anyone who could edit the ticket could sign off';
};

/** The report as a Confluence page body (storage format). Every value is escaped. */
export function reportHtml({ ticket, entry, batch, findings = [], history, legs, recalc, jiraUrl }) {
  const { signoff } = ticket;
  const p = entry.profile;
  const approver = signoff.auto ? 'Closed by rule; no review was needed' : userLink(signoff.by);
  const confirmed = history.filter((e) => e.unitConfirmed);
  const ticketCell = jiraUrl ? `<a href="${esc(jiraUrl)}/browse/${esc(ticket.issueKey)}">${esc(ticket.issueKey)}</a>` : esc(ticket.issueKey);
  const source = p.source?.kind === 'real' && p.source.url ? `<a href="${esc(p.source.url)}">${esc(p.source.title || p.source.url)}</a>` : '<strong>Sample data</strong>, not real product limits';
  const sections = [
    macro('info', `<p>${esc(NOTICE)} This page records the decision and the numbers behind it. It is not a certificate.</p>`),
    '<h2>Decision</h2>',
    facts([
      ['Decision', `<strong>${esc(signoff.decision === 'released' ? 'Released' : 'Rejected')}</strong>${signoff.override ? ' (overrides the recommendation)' : ''}`],
      ['Decided by', approver],
      ...(signoff.approverSource ? [['Allowed to decide as', approverBasis(signoff.approverSource, ticket.approver?.page)]] : []),
      ['Reason', esc(signoff.reason)],
      ['Decided at', esc(when(signoff.at))],
      ['Deviation ticket', ticketCell],
    ]),
    '<h2>Recommendation from the rules</h2>',
    facts([
      ['Recommendation', `<strong>${esc(entry.verdict.outcome.toUpperCase())}</strong>`],
      ['Rule that fired', `${esc(entry.verdict.ruleName)} (<code>${esc(entry.verdict.rule)}</code>)`],
      ['Why', esc(entry.verdict.reason)],
    ]),
    ...(entry.stress ? ['<h2>Decision stress test</h2>', `<p><strong>${esc(stressText(entry.stress).headline)}.</strong> ${esc([...stressText(entry.stress).lines, stressText(entry.stress).settle].filter(Boolean).join(' '))}</p>`,
      `<p>${esc(STRESS_METHOD)} Tolerance from <a href="${esc(LOGGER_TOLERANCE.url)}">${esc(LOGGER_TOLERANCE.title)}</a>.</p>`] : []),
    ...(findings.length ? ['<h2>Calibration findings known at the decision</h2>', table(['Logger', 'Error found', 'This file with corrected readings', 'Recorded at'], findings.map((f) =>
      [esc(f.logger), `${esc(Math.abs(f.errorC))} °C ${f.errorC < 0 ? 'low' : 'high'}`, f.own ? `${esc(f.own.now)} (recorded: ${esc(f.own.was)})` : f.unreadable ? 'Could not be replayed' : 'Not affected', esc(when(f.at))]))] : []),
    ...(confirmed.length ? ['<h2>Temperature unit confirmed by a person</h2>', '<p>These files state no unit. A person confirmed that their readings are in °C.</p>',
      table(['Ticket', 'File', 'Confirmed by', 'Confirmed at', 'How they know'], confirmed.map((e) => [esc(e.ticketKey), esc(e.filename), userLink(e.unitConfirmed.by), esc(when(e.unitConfirmed.at)), esc(e.unitConfirmed.reason)]))] : []),
    '<h2>Numbers</h2>',
    facts([
      ['Batch', esc(batch.id)],
      ['Product', `${esc(p.name)}, safe range ${esc(p.lowC)} to ${esc(p.highC)} °C`],
      ['Limits taken from', `${source}${p.source?.kind === 'real' && p.source.quote ? `<br/><em>"${esc(p.source.quote)}"</em>` : ''}`],
      ['Kind of allowance', p.allowance === 'one-time' ? 'One-time: a single excursion just before use; a second one holds the batch' : 'Cumulative: every excursion is taken from one budget'],
      ...(p.notes ? [['What Cold Tab does not check', esc(p.notes)]] : []),
      ['Warm-time budget', esc(fmtMinutes(entry.tab.budgetMinutes))],
      ['Warm time recorded before tracking', esc(batch.priorMinutes ? `${fmtMinutes(batch.priorMinutes)} (${batch.priorNote})` : 'None')],
      ['Added by this file', esc(fmtMinutes(entry.tab.addedMinutes))],
      ['Used after this file', esc(fmtMinutes(entry.tab.usedMinutes))],
      ['Left after this file', esc(entry.tab.balanceMinutes < 0 ? `Over by ${fmtMinutes(-entry.tab.balanceMinutes)}` : fmtMinutes(entry.tab.balanceMinutes))],
      ['Mean kinetic temperature', `${esc(entry.mktC)} °C`],
      ['Lowest and highest reading', `${esc(entry.stats.minC)} °C and ${esc(entry.stats.maxC)} °C`],
      ['Readings', `${esc(entry.stats.count)}, from ${esc(when(entry.stats.firstAt))} to ${esc(when(entry.stats.lastAt))}`],
      ['Gaps in the data', esc(entry.gaps.length ? `${entry.gaps.length} (the verdict treats a gap as a reason to hold)` : 'None')],
    ]),
    '<h2>Excursions</h2>',
    entry.excursions.length
      ? table(['Direction', 'From', 'To', 'Length', 'Peak'], entry.excursions.map((x) => [x.direction === 'warm' ? 'Above range' : 'Below range', esc(when(x.start)), esc(when(x.end)), esc(fmtMinutes(x.minutes)), `${esc(x.peakC)} °C`]))
      : '<p>None. Every reading was inside the safe range.</p>',
    '<h2>Who had the goods while they were warm</h2>',
    table(['Leg', 'Custodian', 'Warm time'], [
      ...entry.custody.perLeg.map((l) => [esc(l.name), esc(l.custodian), esc(fmtMinutes(l.minutes))]),
      ...(entry.custody.notAttributedMinutes > 0 || entry.custody.perLeg.length === 0 ? [['Not attributed', 'No handover times cover this', esc(fmtMinutes(entry.custody.notAttributedMinutes))]] : []),
    ]),
    legs.length ? `<p>Handover times: ${legs.map((l) => `${esc(l.name)} (${esc(l.custodian)}) ${esc(when(Date.parse(l.start)))} to ${esc(when(Date.parse(l.end)))}`).join('; ')}.</p>` : '',
    '<h2>The batch tab at the time of the decision</h2>',
    ...(signoff.evidence?.fileCount == null ? [] : [facts([
      ['Logger files reviewed', esc(signoff.evidence.fileCount)],
      ['Batch budget left at sign-off', esc(fmtMinutes(signoff.evidence.balanceMinutes))],
      ['Evidence revision at sign-off', `<code>${esc(signoff.evidence.revision)}</code>`],
    ]), '<p>This page records one point in time. Open the Jira work item to check the current release review status.</p>']),
    table(['Ticket', 'File', 'Assessed', 'Added', 'Left after', 'Recommendation'], history.map((h) => [esc(h.ticketKey), esc(h.filename), esc(when(h.appliedAt)), esc(fmtMinutes(h.tab.addedMinutes)), esc(fmtMinutes(h.tab.balanceMinutes)), esc(h.verdict.outcome)])),
    '<h2>How to repeat this result</h2>',
    facts([
      ['Engine version', esc(entry.engineVersion)],
      ['Product profile version', esc(entry.profileVersion)],
      ['File', esc(entry.filename)],
      ['Logger serial', esc(entry.logger ?? 'Not recorded')],
      ['File fingerprint (SHA-256)', `<code>${esc(entry.fileHash)}</code>`],
      ['Re-run check', esc(recalc.same ? `Re-run on ${when(recalc.checkedAt)} gave the same verdict and the same numbers.` : `Re-run on ${when(recalc.checkedAt)} did NOT match: ${recalc.differences.join('; ')}`)],
    ]),
    '<p>The same readings, the same profile version and the same earlier entries always give the same verdict. No AI takes part in the calculation.</p>',
  ];
  return sections.join('');
}

const CLAIM_CHART_ROWS = 120;

/** A line chart (Confluence chart macro) of the readings against both limits, thinned to a readable number of rows. */
function chartHtml(readings, profile) {
  if (!readings.length) return '<p>The readings are not stored, so no chart can be drawn. The file is attached to the ticket.</p>';
  const stride = Math.max(1, Math.ceil(readings.length / CLAIM_CHART_ROWS));
  const rows = readings.filter((_, i) => i % stride === 0 || i === readings.length - 1)
    .map((r) => [esc(when(r.t).replace(' UTC', '')), esc(r.c), esc(profile.highC), esc(profile.lowC)]);
  const param = (name, value) => `<ac:parameter ac:name="${name}">${esc(value)}</ac:parameter>`;
  return `<ac:structured-macro ac:name="chart">${param('type', 'line')}${param('title', 'Temperature (°C), UTC')}${param('dataOrientation', 'vertical')}${param('width', '900')}${param('height', '400')}` +
    `<ac:rich-text-body>${table(['Time', 'Temperature', 'High limit', 'Low limit'], rows)}</ac:rich-text-body></ac:structured-macro>`;
}

/** A claim pack as a Confluence page body: the chart, the handover times and the verdict, for one custodian. */
export function claimPackHtml({ ticket, entry, shipment, readings, target, jiraUrl }) {
  const p = entry.profile;
  const ticketCell = jiraUrl ? `<a href="${esc(jiraUrl)}/browse/${esc(ticket.issueKey)}">${esc(ticket.issueKey)}</a>` : esc(ticket.issueKey);
  const legs = shipment?.legs ?? [];
  const decision = ticket.signoff
    ? `${ticket.signoff.decision === 'released' ? 'Released' : 'Rejected'}${ticket.signoff.auto ? ' by rule' : ` on ${when(ticket.signoff.at)}`}`
    : 'No decision recorded yet';
  return [
    macro('info', `<p>Prepared from Cold Tab records to support a claim. It states what the records show; it is not legal advice and not a certificate. ${esc(NOTICE)}</p>`),
    '<h2>Claim</h2>',
    facts([
      ['Against', `<strong>${esc(target.custodian)}</strong>`],
      ['Warm time while they had the goods', `<strong>${esc(fmtMinutes(target.minutes))}</strong> of ${esc(fmtMinutes(entry.custody.totalMinutes))} in this record`],
      ['Deviation ticket', ticketCell],
      ['Batch', esc(entry.batchId)],
      ['Shipment', esc(shipment ? `${shipment.id}${shipment.origin ? `, ${shipment.origin} to ${shipment.destination}` : ''}` : 'Not recorded')],
      ['Product and safe range', `${esc(p.name)}, ${esc(p.lowC)} to ${esc(p.highC)} °C${p.source?.kind === 'real' ? '' : ' (<strong>sample data</strong>, not real product limits)'}`],
    ]),
    '<h2>Temperature record</h2>',
    chartHtml(readings, p),
    '<h2>Who had the goods while they were warm</h2>',
    table(['Leg', 'Custodian', 'Warm time'], [
      ...entry.custody.perLeg.map((l) => [esc(l.name), esc(l.custodian), esc(fmtMinutes(l.minutes))]),
      ...(entry.custody.notAttributedMinutes > 0 ? [['Not attributed', 'No handover times cover this', esc(fmtMinutes(entry.custody.notAttributedMinutes))]] : []),
    ]),
    '<h2>Handover times</h2>',
    legs.length
      ? table(['Leg', 'Custodian', 'From', 'To'], legs.map((l) => [esc(l.name), esc(l.custodian), esc(when(Date.parse(l.start))), esc(when(Date.parse(l.end)))]))
      : '<p>No handover times are recorded.</p>',
    '<h2>Excursions</h2>',
    entry.excursions.length
      ? table(['Direction', 'From', 'To', 'Length', 'Peak'], entry.excursions.map((x) => [x.direction === 'warm' ? 'Above range' : 'Below range', esc(when(x.start)), esc(when(x.end)), esc(fmtMinutes(x.minutes)), `${esc(x.peakC)} °C`]))
      : '<p>None.</p>',
    '<h2>Verdict</h2>',
    facts([
      ['Recommendation from the rules', `<strong>${esc(entry.verdict.outcome.toUpperCase())}</strong>: ${esc(entry.verdict.ruleName)}. ${esc(entry.verdict.reason)}`],
      ['Decision', esc(decision)],
      ['File', esc(entry.filename)],
      ...(entry.unitConfirmed ? [['Temperature unit', `The file states no unit. ${userLink(entry.unitConfirmed.by)} confirmed °C on ${esc(when(entry.unitConfirmed.at))}: ${esc(entry.unitConfirmed.reason)}`]] : []),
      ['File fingerprint (SHA-256)', `<code>${esc(entry.fileHash)}</code>`],
      ['Engine version and product profile version', `${esc(entry.engineVersion)}, version ${esc(entry.profileVersion)}`],
    ]),
  ].join('');
}

const readingsHtml = (readings) => {
  const rows = readings.slice(0, MAX_READING_ROWS).map((r) => [esc(when(r.t)), esc(r.c)]);
  const note = readings.length > MAX_READING_ROWS ? `<p>The first ${MAX_READING_ROWS} of ${readings.length} readings are shown. The full file is attached to the ticket.</p>` : '';
  return macro('expand', note + table(['Time', '°C'], rows), `Readings used (${readings.length})`);
};

/**
 * Writes the report for the ticket's current sign-off, once. Never throws: a sign-off must not fail
 * because Confluence is unreachable. The outcome is kept on the ticket and shown in the panel.
 */
export async function ensureReport(io, ticket, entry, { force = false } = {}) {
  if (!ticket.signoff || !entry) return ticket.report ?? null;
  const reportKey = keys.report(ticket.issueId, ticket.signoff.at);
  const existing = await io.kv.get(reportKey) ?? ticket.report;
  if (existing?.decisionAt === ticket.signoff.at && (existing.published || !force)) return existing;
  const recalc = await recalculate(io, entry);
  const report = { decisionAt: ticket.signoff.at, at: io.now(), recalc, published: false, pageId: null, url: null, title: null, note: null };
  try {
    const settings = (await io.kv.get(keys.settings)) ?? {};
    if (!settings.reportSpaceId) {
      report.note = 'No Confluence space is chosen for reports. A Jira admin can choose one in Cold Tab settings.';
    } else {
      const batch = await io.kv.get(keys.batch(entry.batchId));
      const { index, entries: all } = await evidenceOf(io.kv, entry.batchId);
      const findings = (await findingsFor(io, batch, index, entry.fileHash)).filter((f) => f.at <= ticket.signoff.at);
      const history = all.slice(0, ticket.signoff.evidence?.fileCount ?? (all.findIndex((e) => e.fileHash === entry.fileHash) + 1));
      const shipment = ticket.shipmentId ? await io.kv.get(keys.shipment(ticket.shipmentId)) : null;
      const packed = await io.kv.get(keys.readings(entry.batchId, entry.fileHash));
      const jiraUrl = await io.jira.baseUrl().catch(() => null);
      const body = reportHtml({ ticket, entry, batch, findings, history, legs: shipment?.legs ?? [], recalc, jiraUrl }) + (packed ? readingsHtml(unpackReadings(packed)) : '');
      report.title = `Cold Tab decision: ${ticket.issueKey}, batch ${batch.id} (${when(ticket.signoff.at)})`;
      const page = await io.confluence.createPage({ spaceId: settings.reportSpaceId, title: report.title, body });
      Object.assign(report, { published: true, pageId: page.id, url: page.url });
      await io.jira.link(ticket.issueKey, page.url, report.title).catch((error) => console.warn(`Cold Tab: could not link the report to ${ticket.issueKey}: ${error.message}`));
      await io.jira.comment(ticket.issueKey, 'Cold Tab saved the decision report in Confluence:', { text: report.title, href: page.url });
    }
  } catch (error) {
    console.warn(`Cold Tab: report for ${ticket.issueKey} was not published: ${error.message}`);
    report.note = 'The report could not be saved in Confluence. Check that Cold Tab is connected to Confluence, then publish it again from the ticket.';
  }
  await io.kv.set(reportKey, report);
  return report;
}
