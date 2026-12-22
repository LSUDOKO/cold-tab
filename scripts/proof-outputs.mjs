// Runs the new features on the bundled sample data in memory and writes what they return to docs/proof/output.
import { openReviews } from '../src/core/calibration.js';
import { readFile, writeFile } from 'node:fs/promises';
import { hubView, loadSamples, splitBatch } from '../src/core/admin.js';
import { healthCheck, migrate } from '../src/core/health.js';
import { contextLozenge, labelsFor, linkTicket, panelView, processIssue, recordOutcome, signOff } from '../src/core/intake.js';
import { validateRelease } from '../src/core/release-review.js';
import { assessExcursion, loggerRecheck, dispatchPlanTool, explainVerdict, preShipClearance } from '../src/core/tools.js';
import { JQL_LINKS } from '../src/core/admin.js';
import { setup } from '../test/support.mjs';

const out = new URL('../docs/proof/output/', import.meta.url);
const save = (name, value) => writeFile(new URL(name, out), `${typeof value === 'string' ? value : JSON.stringify(value, null, 2)}\n`);

const io = await setup();
await migrate(io);
const { issueKeys: [release, hold, reject, nearMiss] } = await loadSamples(io, 'CCD');
const issue = (key) => io.jira.getIssue(key);

const holdView = await panelView(io, await issue(hold));
await save('01-judged-alone-and-quality.json', { ticket: hold, verdict: holdView.latest.verdict, judgedAlone: holdView.latest.alone, dataQuality: holdView.latest.quality });
await save('02-explain-verdict.json', await explainVerdict(io, { issueKey: hold }));
const clearance = await preShipClearance(io, { batchId: 'SAMPLE-LOT-B', destination: 'Regional clinic' });
await save('03-pre-ship-clearance.json', clearance);
await save('03-pre-ship-clearance-note.txt', clearance.draftNote);
await save('04-lozenges.json', {
  [release]: await contextLozenge(io, await issue(release)),
  [hold]: await contextLozenge(io, await issue(hold)),
  [reject]: await contextLozenge(io, await issue(reject)),
});

const nearView = await panelView(io, await issue(nearMiss));
await save('13-stress-test-near-miss.json', {
  ticket: nearMiss, verdict: nearView.latest.verdict, closedByRule: Boolean(nearView.ticket.signoff), stressTest: nearView.latest.stress,
  checklist: nearView.checklist.find((c) => c.code === 'stress-test'),
});
await save('14-dispatch-plan.json', await dispatchPlanTool(io));

await signOff(io, await issue(hold), 'acc-qp', { decision: 'released', reason: 'Stability data covers the extra warm time.' });
await recordOutcome(io, await issue(hold), 'acc-qp', { outcome: 'used', note: 'Administered at the regional clinic.' });
await save('05-outcome-property-and-labels.json', {
  ticket: hold, entityProperty: io.log.properties[hold], labels: io.log.labels[hold],
  lastComment: io.log.comments.at(-1).text,
});
await save('06-split.json', await splitBatch(io, { batchId: 'SAMPLE-LOT-A', children: ['SAMPLE-LOT-A1', 'SAMPLE-LOT-A2'] }));
const hub = await hubView(io);
await save('07-impact.json', hub.impact);
await save('08-onboarding-and-jql.json', { onboarding: hub.onboarding, jql: JQL_LINKS });
await save('09-health-check.json', await healthCheck(io));
await save('10-assess-excursion-tool.json', await assessExcursion(io, { issueKey: hold }));
await save('11-labels-example.json', labelsFor({ signoff: { override: true }, outcome: null }, { verdict: { outcome: 'reject' }, quality: { status: 'review' } }));

const signed = await issue(hold);
const before = await validateRelease(io, signed.id);
const late = await io.jira.createIssue({ projectKey: 'CCD', summary: 'Sample: late logger' });
const lateCsv = await readFile(new URL('../docs/samples/sample-late-logger.csv', import.meta.url), 'utf8');
await io.jira.attach(late.key, 'sample-late-logger.csv', lateCsv);
await linkTicket(io, late, { batchId: 'SAMPLE-LOT-B' });
const lateView = await panelView(io, late);
const after = await validateRelease(io, signed.id);
const tool = await assessExcursion(io, { issueKey: signed.key });
await io.jira.attach(late.key, 'duplicate.csv', lateCsv);
const { assessed } = await processIssue(io, late.key);
await save('12-late-evidence-release-review.json', {
  originalTicket: signed.key, lateTicket: late.key, transitionBefore: before, transitionAfter: after,
  lateFile: { recommendation: lateView.latest.verdict.outcome, rule: lateView.latest.verdict.rule, addedMinutes: lateView.latest.tab.addedMinutes },
  decisionNow: tool.decision, review: tool.releaseReview, batchBalanceNow: tool.batchTabNow.left,
  duplicateFilesAssessed: assessed,
});

await signOff(io, await issue(nearMiss), 'acc-qp', { decision: 'released', reason: 'No reading left the safe range.' });
const nearId = (await issue(nearMiss)).id;
const failed = { logger: 'SAMPLE-LOG-1', errorC: -0.3 };
const recheck = await loggerRecheck(io, failed);
const transitionBefore = await validateRelease(io, nearId);
const reviews = await openReviews(io, 'acc-qp', failed);
await save('16-logger-recheck.json', {
  recheck, transitionBefore, reviews, transitionAfter: await validateRelease(io, nearId),
  panelFinding: (await panelView(io, await issue(nearMiss))).findings,
});
console.log('Wrote proof outputs to docs/proof/output');
