import React, { useRef, useState } from 'react';
import {
  DynamicTable, Heading, Inline, Label, Link, LoadingButton, Lozenge, SectionMessage, Select, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, Textfield,
} from '@forge/react';
import { BrandHeader, cells, ErrorNote, field, fmtMinutes, head, Outcome, Stats, useScreen, when } from './shared';

const Source = ({ source }) =>
  source?.kind === 'real' ? <Link href={source.url} openNewTab>{source.title}</Link> : <Lozenge appearance="new">Sample data</Lozenge>;

const NewBatch = ({ profiles, busy, act }) => {
  const [id, setId] = useState('');
  const [profile, setProfile] = useState(null);
  const [prior, setPrior] = useState('0');
  const [note, setNote] = useState('');
  const [value, setValue] = useState('');
  const [round, setRound] = useState(0); // changes after a save, so the fields are redrawn empty
  const create = async () => {
    if (await act('createBatch', { id: id.trim(), productProfileId: profile, priorMinutes: Number(prior), priorNote: note, value: value.trim() })) {
      setId('');
      setPrior('0');
      setNote('');
      setValue('');
      setRound((n) => n + 1);
    }
  };
  return (
    <Stack space="space.100">
      <Heading size="small">New batch</Heading>
      <Label labelFor="batch-id">Batch (lot) number</Label>
      <Textfield key={`id${round}`} id="batch-id" placeholder="For example LOT-2291" defaultValue={id} onChange={field(setId)} />
      <Label labelFor="batch-profile">Product profile</Label>
      <Select inputId="batch-profile" placeholder="Choose a product" options={profiles.map((p) => ({ label: p.name, value: p.id }))} onChange={(option) => setProfile(option?.value ?? null)} />
      <Label labelFor="batch-prior">Warm time already recorded elsewhere, in minutes</Label>
      <Textfield key={`prior${round}`} id="batch-prior" type="number" min={0} defaultValue={prior} onChange={field(setPrior)} />
      <Label labelFor="batch-note">Where that figure comes from</Label>
      <Textfield id="batch-note" key={`note${round}`} placeholder="Needed only when the figure above is not zero" defaultValue={note} onChange={field(setNote)} />
      <Label labelFor="batch-value">Value of the batch (optional, for the saved-loss figure)</Label>
      <Textfield id="batch-value" key={`value${round}`} type="number" min={0} placeholder="For example 48000" defaultValue={value} onChange={field(setValue)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!id.trim() || !profile} onClick={create}>Create batch</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Routes = ({ view }) => (
  <Stack space="space.100">
    <Text>Trips and incidents per route, from assessed logger files and trips the feed reported in range. A route is flagged after {view.routeRule.count} incidents within {view.routeRule.days} days, and one corrective-action ticket is opened.</Text>
    <DynamicTable
      head={head('Route', 'Trips', 'Incidents', `In the last ${view.routeRule.days} days`, 'Warm time in incidents', 'Usual cost', 'Team', 'Corrective action')}
      rows={view.routes.map((r) => ({
        key: r.key,
        cells: cells(
          <Inline space="space.050" alignBlock="center"><Text>{r.route}</Text>{r.sampleHistory ? <Lozenge appearance="new">Sample data</Lozenge> : null}</Inline>,
          String(r.trips), String(r.incidents), String(r.incidentsInWindow), fmtMinutes(r.warmMinutes),
          r.usualMinutes == null ? 'Not enough history' : fmtMinutes(r.usualMinutes),
          r.team?.name ?? '–',
          r.corrective ? <Link href={`/browse/${r.corrective.issueKey}`}>{r.corrective.issueKey}</Link> : '–',
        ),
      }))}
      emptyView={<Text>No shipment has an origin and a destination yet. They come from the feed, or from the handover times on a ticket.</Text>}
    />
  </Stack>
);

const PRESHIP = { safe: ['success', 'Safe'], risky: ['warning', 'Risky'], 'do-not-ship': ['error', 'Do not ship this way'], 'not-enough-history': ['information', 'Not enough history'] };

const PreShip = ({ view, busy, act }) => {
  const [batch, setBatch] = useState(null);
  const [route, setRoute] = useState(null);
  const [result, setResult] = useState(null);
  const check = async () => setResult(await act('preShip', { batchId: batch, routeKey: route }, true));
  const [appearance, label] = PRESHIP[result?.outcome] ?? [];
  return (
    <Stack space="space.150">
      <Text>Before a batch leaves, compare what is left on its tab with what the route usually costs: the 75th percentile of warm time over the route's recent trips. A record of past trips, not a forecast.</Text>
      <Label labelFor="preship-batch">Batch</Label>
      <Select inputId="preship-batch" placeholder="Choose a batch" options={view.batches.filter((b) => !b.splitAt).map((b) => ({ label: `${b.id} (${b.tab.balanceMinutes < 0 ? `overdrawn by ${fmtMinutes(-b.tab.balanceMinutes)}` : `${fmtMinutes(b.tab.balanceMinutes)} left`})`, value: b.id }))} onChange={(o) => { setBatch(o?.value ?? null); setResult(null); }} />
      <Label labelFor="preship-route">Route</Label>
      <Select inputId="preship-route" placeholder="Choose a route" options={view.routes.map((r) => ({ label: r.route, value: r.key }))} onChange={(o) => { setRoute(o?.value ?? null); setResult(null); }} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!batch || !route} onClick={check}>Check</LoadingButton>
      </Inline>
      {result ? (
        <SectionMessage appearance={appearance} title={`${label}: ${result.batchId} on ${result.route}`}>
          <Text>{result.reason}</Text>
          {result.sampleHistory ? <Text size="small">Part of this route's history is sample data.</Text> : null}
          {result.limitsAreSample ? <Text size="small">The batch's product limits are sample data, not real product limits.</Text> : null}
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

const PLAN = { safe: ['success', 'Safe'], risky: ['moved', 'Risky'], 'do-not-ship': ['removed', 'Do not ship'], 'not-enough-history': ['default', 'No history'] };

/** Every batch against every route. The suggestion saves batches with plenty of time left for the hard routes. */
const Dispatch = ({ plan }) => (
  <Stack space="space.200">
    <Text>Warm time is a stock that runs out. The plan gives each route the batch with the least time left that still arrives safely, so batches with plenty left stay free for harder trips.</Text>
    {plan.suggestions.length ? (
      <SectionMessage appearance="success" title="Suggested loads">
        {plan.suggestions.map((s) => (
          <Text key={`${s.batchId}-${s.routeKey}`}>{s.batchId} on {s.route}: {fmtMinutes(s.balanceMinutes)} left now, {fmtMinutes(s.afterMinutes)} after a usual trip.</Text>
        ))}
      </SectionMessage>
    ) : <Text>No batch can be suggested for a route yet. A route needs at least five recorded trips.</Text>}
    <DynamicTable
      head={head('Batch', 'Left now', ...plan.routes.map((r) => `${r.route} (${r.usualMinutes == null ? 'no usual cost yet' : `usually ${fmtMinutes(r.usualMinutes)}`})`), 'Can be planned')}
      rows={plan.rows.map((r) => ({
        key: r.batchId,
        cells: cells(
          <Inline space="space.050" alignBlock="center"><Text>{r.batchId}</Text>{r.limitsAreSample ? <Lozenge appearance="new">Sample data</Lozenge> : null}</Inline>,
          r.balanceMinutes < 0 ? `Over by ${fmtMinutes(-r.balanceMinutes)}` : fmtMinutes(r.balanceMinutes),
          ...plan.routes.map((route) => {
            const [appearance, label] = PLAN[r.cells[route.key].outcome];
            return <Lozenge appearance={appearance}>{label}</Lozenge>;
          }),
          r.blocked ?? 'Yes',
        ),
      }))}
      emptyView={<Text>No batches yet.</Text>}
    />
    <Text size="small">The usual cost is the 75th percentile of warm time over the route's recorded trips: a record, not a forecast. The plan suggests; it moves and reserves nothing.</Text>
  </Stack>
);

const RECHECK = {
  'release-at-risk': ['removed', 'Release at risk'], 'reject-in-doubt': ['moved', 'Rejection in doubt'], split: ['default', 'Split, see its sub-lots'], unknown: ['moved', 'Check by hand'],
  'open-changes': ['inprogress', 'Not decided, result changes'], 'in-review': ['default', 'Already in review'], reviewed: ['success', 'Reviewed'], stands: ['success', 'Stands'],
};
const DIRECTIONS = [{ label: 'Too low (goods were warmer than logged)', value: -1 }, { label: 'Too high (goods were colder than logged)', value: 1 }];
const minutesLeft = (m) => (m < 0 ? `over by ${fmtMinutes(-m)}` : `${fmtMinutes(m)} left`);

/** A logger failed its calibration: which signed decisions relied on it, and do they still hold? */
const Recheck = ({ view, busy, act }) => {
  const [logger, setLogger] = useState(null);
  const [direction, setDirection] = useState(null);
  const [size, setSize] = useState('');
  const [since, setSince] = useState('');
  const [result, setResult] = useState(null);
  const edits = useRef(0);
  const change = (setter) => (value) => { edits.current += 1; setter(value); setResult(null); };
  // The answer is kept with the input it belongs to, and dropped when the form changed while it was on its way.
  const check = async () => {
    const input = { logger, errorC: direction * Number(size), since: since.trim() };
    const asked = edits.current;
    const answer = await act('recheckLogger', input, true);
    if (answer && asked === edits.current) setResult({ ...answer, input });
  };
  const open = async () => {
    const { input } = result;
    const asked = edits.current;
    const answer = await act('openReviews', input);
    if (answer && asked === edits.current) setResult({ ...answer.recheck, input, reviews: answer.reviews });
  };
  const doubtful = result ? result.atRisk + result.inDoubt : 0;
  const unclear = result ? result.unreadable + result.hidden : 0;
  if (!view.loggers.length) return <Text>No logger serial is recorded yet. Cold Tab reads it from the lines above the table in a logger file, or you can type it in the panel on a ticket.</Text>;
  return (
    <Stack space="space.200">
      <Text>When a logger fails its calibration, every decision made from its files is in question. Cold Tab corrects the readings, replays each batch with the same rules and lists the decisions that no longer hold.</Text>
      <Label labelFor="recheck-logger">Logger</Label>
      <Select inputId="recheck-logger" placeholder="Choose a serial number" options={view.loggers.map((l) => ({ label: `${l.serial} (${l.files} file${l.files === 1 ? '' : 's'})`, value: l.serial }))} onChange={(o) => change(setLogger)(o?.value ?? null)} />
      <Label labelFor="recheck-direction">The logger was found to read</Label>
      <Select inputId="recheck-direction" placeholder="Choose a direction" options={DIRECTIONS} onChange={(o) => change(setDirection)(o?.value ?? null)} />
      <Label labelFor="recheck-size">By how many °C</Label>
      <Textfield id="recheck-size" placeholder="For example 0.3" defaultValue={size} onChange={field(change(setSize))} />
      <Label labelFor="recheck-since">Last good calibration (optional)</Label>
      <Textfield id="recheck-since" placeholder="YYYY-MM-DD. Empty checks every file" defaultValue={since} onChange={field(change(setSince))} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!logger || !direction || !(Number(size) > 0)} onClick={check}>Check past decisions</LoadingButton>
      </Inline>
      {result?.reviews ? (
        <SectionMessage appearance="success" title={`Fresh review opened on ${result.reviews.opened.join(', ')}`}>
          <Text>The finding is on the batch record. Earlier signatures no longer cover the evidence, so a protected release transition is refused until a person signs again.</Text>
          {result.reviews.skipped ? <Text>{result.reviews.skipped} affected ticket(s) were left alone because you cannot edit them or a file was in progress.</Text> : null}
          {result.reviews.notEditable ? <Text>{result.reviews.notEditable} more ticket(s) on these batches also need a fresh review. You cannot edit them, so they got no comment.</Text> : null}
          {result.reviews.failed ? <Text>Jira did not take the update on {result.reviews.failed} ticket(s). Press the button again to finish.</Text> : null}
        </SectionMessage>
      ) : null}
      {result ? (
        <Stack space="space.150">
          <SectionMessage appearance={doubtful || unclear ? 'warning' : result.reviews ? 'information' : 'success'} title={doubtful ? `${result.atRisk} release(s) at risk, ${result.inDoubt} rejection(s) in doubt` : unclear ? 'Not every decision could be checked' : result.reviews ? 'Decisions with the corrected readings' : 'No signed decision is in doubt'}>
            <Text>{result.finding.text}. {result.filesCorrected} file(s) corrected, {result.batches} batch(es) replayed. Stored readings and verdicts are unchanged.</Text>
            {result.hidden ? <Text>{result.hidden} more ticket(s) are affected or checked that you cannot open.</Text> : null}
            {result.unreadable ? <Text>{result.unreadable} batch(es) could not be fully replayed because stored readings are missing. Check them by hand.</Text> : null}
          </SectionMessage>
          <DynamicTable
            head={head('Work item', 'Batch', 'Decision', 'As recorded', 'Corrected', 'Result')}
            rows={result.rows.map((r) => {
              const [appearance, label] = RECHECK[r.result];
              return {
                key: `${r.issueKey}-${r.batchId}`,
                cells: cells(<Link href={`/browse/${r.issueKey}`}>{r.issueKey}</Link>, r.children.length ? `${r.batchId} (split into ${r.children.join(', ')})` : r.batchId,
                  r.decision ? `${r.decision === 'released' ? 'Released' : 'Rejected'}${r.auto ? ' by rule' : ''}` : 'None yet',
                  r.was ? <Inline space="space.050" alignBlock="center"><Outcome outcome={r.was} /><Text size="small">{minutesLeft(r.leftWas)}</Text></Inline> : 'Not shown',
                  r.now ? <Inline space="space.050" alignBlock="center"><Outcome outcome={r.now} /><Text size="small">{minutesLeft(r.leftNow)}</Text></Inline> : 'Not shown',
                  <Lozenge appearance={appearance}>{label}</Lozenge>),
              };
            })}
            emptyView={<Text>No assessed file from this logger in that period.</Text>}
          />
          {result.toOpen ? (
            <Inline><LoadingButton appearance="warning" isLoading={busy} onClick={open}>Record the finding and open a fresh review</LoadingButton></Inline>
          ) : null}
        </Stack>
      ) : null}
      <Text size="small">A constant error is assumed over the whole period. A logger that drifted needs its own assessment.</Text>
    </Stack>
  );
};

const KINDS = { recheck: ['moved', 'Review again'], reject: ['removed', 'Reject advised'], hold: ['moved', 'Hold advised'], release: ['success', 'Release advised'] };

/** The first thing on the page: which tickets wait for a person, most urgent first. */
const Worklist = ({ items }) => (
  <Stack space="space.100">
    <Heading size="medium">Needs a decision</Heading>
    <DynamicTable
      head={head('Work item', 'Batch', 'Status', 'Why', 'Since')}
      rows={items.map((w) => {
        const [appearance, label] = KINDS[w.kind];
        return { key: w.issueKey, cells: cells(<Link href={`/browse/${w.issueKey}`}>{w.issueKey}</Link>, w.batchId, <Inline space="space.050"><Lozenge appearance={appearance}>{label}</Lozenge>{w.sensitive ? <Lozenge appearance="new">Sensitive</Lozenge> : null}</Inline>, w.why, when(w.since)) };
      })}
      emptyView={<Text>Nothing is waiting for a decision.</Text>}
    />
  </Stack>
);

/** Every number is counted from stored files and tickets. */
const Impact = ({ impact }) => (
  <Stack space="space.200">
    <Text>What Cold Tab changed on this site, counted from stored files and decisions. Nothing here is estimated.</Text>
    <Stats
      stats={[
        { label: 'Files assessed', value: String(impact.files), hint: `${impact.byOutcome.release} release, ${impact.byOutcome.hold} hold, ${impact.byOutcome.reject} reject` },
        { label: 'Caught by the tab', value: String(impact.caughtByTab), hint: 'Every incident passed alone; earlier warm time made it hold or reject', tone: impact.caughtByTab ? 'warn' : 'neutral' },
        { label: 'Median time to decision', value: impact.medianDecisionMinutes == null ? 'None yet' : fmtMinutes(impact.medianDecisionMinutes), hint: `Over ${impact.decisions} signed decision${impact.decisions === 1 ? '' : 's'}`, tone: 'info' },
        { label: 'Data quality flagged', value: String(impact.qualityFlagged), hint: 'Files to review or suspect', tone: impact.qualityFlagged ? 'warn' : 'good' },
      ]}
    />
    <Stats
      stats={[
        { label: 'Signed by a person', value: String(impact.signed) },
        { label: 'Closed by rule', value: String(impact.autoClosed) },
        { label: 'Overrides', value: String(impact.overrides), hint: 'Decision differs from the recommendation', tone: impact.overrides ? 'warn' : 'neutral' },
        { label: 'Waiting for sign-off', value: String(impact.open), tone: impact.open ? 'info' : 'neutral' },
        { label: 'Releases to review again', value: String(impact.releaseReviewsOpen), tone: impact.releaseReviewsOpen ? 'warn' : 'neutral' },
        { label: 'Outcomes recorded', value: `${impact.outcomes.used} used, ${impact.outcomes.scrapped} scrapped` },
      ]}
    />
    {impact.releaseReviewQueue.length ? (
      <SectionMessage appearance="warning" title="Previously signed releases that need review">
        {impact.releaseReviewQueue.map((item) => <Text key={item.issueKey}><Link href={`/browse/${item.issueKey}`}>{item.issueKey}</Link> · batch {item.batchId}</Text>)}
      </SectionMessage>
    ) : null}
    <Heading size="small">Caught by the tab</Heading>
    <Text size="small">Files where each incident would have passed on its own, as most sites judge today, but the batch's running tab said otherwise.</Text>
    <DynamicTable
      head={head('Ticket', 'Batch', 'Incidents in the file', 'Rule', 'Tab verdict')}
      rows={impact.caught.map((c, i) => ({ key: `${c.ticketKey}:${c.batchId}:${i}`, cells: cells(<Link href={`/browse/${c.ticketKey}`}>{c.ticketKey}</Link>, c.batchId, String(c.incidents), c.rule, <Outcome outcome={c.outcome} />) }))}
      emptyView={<Text>No file yet where judging incidents alone would have missed the problem.</Text>}
    />
  </Stack>
);

/** Saved Jira searches on the ticket property. They open in Jira's own issue search. */
const Searches = ({ jql }) => (
  <Stack space="space.100">
    <Heading size="small">Jira searches</Heading>
    <Text size="small">Cold Tab writes its results to each ticket as searchable fields and labels, so you can filter, build boards and dashboards with plain JQL.</Text>
    <Inline space="space.200" shouldWrap>
      {jql.map((q) => <Link key={q.label} href={q.href} openNewTab>{q.label}</Link>)}
    </Inline>
  </Stack>
);

const STEP = { todo: ['default', 'To do'], done: ['success', 'Done'], review: ['moved', 'Review required'] };
const Step = ({ state, children }) => (
  <Inline space="space.100" alignBlock="center">
    <Lozenge appearance={STEP[state][0]}>{STEP[state][1]}</Lozenge>
    <Text>{children}</Text>
  </Inline>
);

/** The release review on sample data, step by step. Each state comes from stored decisions and files. */
const SampleReview = ({ replay, hasBatches, busy, act }) => {
  if (!replay && hasBatches) return null;
  if (!replay) {
    return (
      <SectionMessage appearance="information" title="Try a sample release review">
        <Text>Ask a Jira admin to open Apps → Cold Tab settings, select a company-managed test project and choose Load sample data. The sample ticket will appear here.</Text>
      </SectionMessage>
    );
  }
  const { handoverKey, signed, sent, lateKey, reviewNeeded } = replay;
  const handover = <Link href={`/browse/${handoverKey}`}>{handoverKey}</Link>;
  return (
    <SectionMessage appearance="information" title="Try a sample release review">
      <Stack space="space.100">
        <Step state={signed ? 'done' : 'todo'}>1. Sign a release on {handover}. Open Cold Tab there under View app actions.</Step>
        <Step state={sent ? 'done' : 'todo'}>2. Send the late logger file{lateKey ? <>. It is on <Link href={`/browse/${lateKey}`}>{lateKey}</Link>.</> : ' for the same batch, on a second ticket.'}</Step>
        {sent ? null : (
          <Inline>
            <LoadingButton appearance="primary" isLoading={busy} isDisabled={!signed} onClick={() => act('sendLateSample')}>Send the late logger file</LoadingButton>
          </Inline>
        )}
        <Step state={reviewNeeded ? 'review' : sent && signed ? 'done' : 'todo'}>3. Reopen {handover}. {reviewNeeded ? 'The release now needs a fresh review.' : 'See whether the signature still covers the evidence.'}</Step>
        <Link href="https://cold-tab.adoranto737.workers.dev/get-started#release-review" openNewTab>Get workflow setup instructions</Link>
      </Stack>
    </SectionMessage>
  );
};

const Onboarding = ({ onboarding }) => {
  if (onboarding.done) return null;
  const left = onboarding.steps.filter((s) => !s.done).length;
  return (
    <SectionMessage appearance="discovery" title={`Getting started: ${left} step${left === 1 ? '' : 's'} left`}>
      {onboarding.steps.map((s) => (
        <Inline key={s.key} space="space.100" alignBlock="center">
          <Lozenge appearance={s.done ? 'success' : 'default'}>{s.done ? 'Done' : 'To do'}</Lozenge>
          <Text>{s.label}{s.done ? '' : `: ${s.where}`}</Text>
        </Inline>
      ))}
    </SectionMessage>
  );
};

const Split = ({ view, busy, act }) => {
  const [batch, setBatch] = useState(null);
  const [children, setChildren] = useState('');
  const [round, setRound] = useState(0);
  const [done, setDone] = useState(null);
  const open = view.batches.filter((b) => !b.splitAt);
  const split = async () => {
    const result = await act('splitBatch', { batchId: batch, children });
    if (result?.split) {
      setDone(result.split);
      setChildren('');
      setRound((n) => n + 1);
    }
  };
  return (
    <Stack space="space.100">
      <Heading size="small">Split a batch</Heading>
      <Text size="small">When a batch is divided, each sub-lot starts with the warm time the whole batch had already used, so no part can have more budget left than the whole.</Text>
      <Label labelFor="split-batch">Batch to split</Label>
      <Select inputId="split-batch" placeholder="Choose a batch" options={open.map((b) => ({ label: `${b.id} (${fmtMinutes(b.tab.usedMinutes)} used)`, value: b.id }))} onChange={(o) => setBatch(o?.value ?? null)} />
      <Label labelFor="split-children">Sub-lot ids, separated by commas</Label>
      <Textfield key={`children${round}`} id="split-children" placeholder="For example LOT-2291-A, LOT-2291-B" defaultValue={children} onChange={field(setChildren)} />
      <Inline>
        <LoadingButton isLoading={busy} isDisabled={!batch || children.split(',').filter((c) => c.trim()).length < 2} onClick={split}>Split</LoadingButton>
      </Inline>
      {done ? (
        <SectionMessage appearance="success" title={`Batch ${done.parent} was split`}>
          <Text>{done.children.map((c) => c.id).join(', ')} each start with {fmtMinutes(done.inheritedMinutes)} already used.</Text>
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

const SavedLoss = ({ saved }) => (
  <Stack space="space.100">
    <Text>
      Batches the tab released that a blanket rule ("scrap any batch with an excursion over {fmtMinutes(saved.rule.scrapOverMinutes)}") would have thrown away.
      A batch rejected later is taken off again. When the ticket supports a goal, the batch is counted towards it and the ticket shows an update to post there.
    </Text>
    <Heading size="medium">
      {saved.batches} batch{saved.batches === 1 ? '' : 'es'} kept{saved.value ? `, worth ${saved.value.toLocaleString('en')} ${saved.currency}`.trimEnd() : ''}
    </Heading>
    {saved.withoutValue ? <Text size="small">{saved.withoutValue} of them have no value recorded, so they add no money.</Text> : null}
    {saved.batches ? <Text size="small">{saved.confirmed ?? 0} of them are confirmed used. A batch recorded as scrapped after release is taken off.</Text> : null}
    <DynamicTable
      head={head('Batch', 'Ticket', 'Longest excursion', 'Value', 'Goal')}
      rows={saved.items.map((s) => ({
        key: s.batchId,
        cells: cells(s.batchId, <Link href={`/browse/${s.ticketKey}`}>{s.ticketKey}</Link>, fmtMinutes(s.longestMinutes), s.value == null ? 'Not recorded' : `${s.value.toLocaleString('en')} ${saved.currency}`.trim(),
          s.goal ? (s.goal.url ? <Link href={s.goal.url} openNewTab>{s.goal.name}</Link> : s.goal.name) : '–'),
      }))}
      emptyView={<Text>No batch has been kept that the blanket rule would have scrapped.</Text>}
    />
  </Stack>
);

/** The page's headline numbers. A batch needs attention when it is overdrawn or has under a quarter of its budget left. */
const summary = (view) => {
  const attention = view.batches.filter((b) => b.tab.balanceMinutes < b.tab.budgetMinutes * 0.25).length;
  const flagged = view.routes.filter((r) => r.corrective).length;
  const saved = view.savedLoss;
  return [
    { label: 'Batches on a tab', value: String(view.batches.length) },
    { label: 'Need attention', value: String(attention), hint: 'Overdrawn, or under a quarter left', tone: attention ? 'warn' : 'good' },
    { label: 'Files assessed', value: String(view.batches.reduce((n, b) => n + b.history.length, 0)) },
    { label: 'Routes with a corrective action', value: String(flagged), tone: flagged ? 'warn' : 'neutral' },
    { label: 'Batches kept from scrap', value: String(saved.batches), hint: saved.value ? `Worth ${saved.value.toLocaleString('en')} ${saved.currency}`.trim() : undefined, tone: saved.batches ? 'good' : 'neutral' },
  ];
};

export const Hub = () => {
  const { data: view, error, busy, act } = useScreen();
  if (!view) return error ? <ErrorNote error={error} /> : <Spinner label="Loading Cold Tab" />;
  const names = Object.fromEntries(view.profiles.map((p) => [p.id, p.name]));
  const sourced = new Set(view.profiles.filter((p) => p.source?.kind === 'real').map((p) => p.id));
  // The budget is a product limit, so an unsourced one carries the badge in the same row.
  const product = (id) => (
    <Inline space="space.050" alignBlock="center">
      <Text>{names[id] ?? id}</Text>
      {sourced.has(id) ? null : <Lozenge appearance="new">Sample data</Lozenge>}
    </Inline>
  );
  return (
    <Stack space="space.300">
      <BrandHeader />
      <Text>Every batch keeps one running tab of warm time. Each incident is subtracted from the same budget.</Text>
      <ErrorNote error={error} />
      <Worklist items={view.worklist} />
      <SampleReview replay={view.sampleReplay} hasBatches={view.batches.length > 0} busy={busy} act={act} />
      <Onboarding onboarding={view.onboarding} />
      <Stats stats={summary(view)} />
      <Tabs id="coldtab-hub">
        <TabList>
          <Tab>Batches</Tab>
          <Tab>Dispatch plan</Tab>
          <Tab>Logger recheck</Tab>
          <Tab>Impact</Tab>
          <Tab>Product profiles</Tab>
        </TabList>
        <TabPanel>
          <Stack space="space.300">
            <DynamicTable
              head={head('Batch', 'Product', 'Budget', 'Used', 'Left', 'Incidents')}
              rows={view.batches.map((b) => ({
                key: b.id,
                cells: cells(
                  <Stack space="space.0">
                    <Inline space="space.050" alignBlock="center"><Text>{b.id}</Text>{b.splitAt ? <Lozenge>Split</Lozenge> : null}</Inline>
                    {b.parentId ? <Text size="small">Sub-lot of {b.parentId}</Text> : null}
                    {b.children?.length ? <Text size="small">Into {b.children.join(', ')}</Text> : null}
                  </Stack>,
                  product(b.productProfileId), fmtMinutes(b.tab.budgetMinutes), fmtMinutes(b.tab.usedMinutes),
                  b.tab.balanceMinutes < 0 ? `Over by ${fmtMinutes(-b.tab.balanceMinutes)}` : fmtMinutes(b.tab.balanceMinutes), String(b.history.length)),
              }))}
              emptyView={<Text>No batches yet. Create one below, or ask a Jira admin to load the sample data.</Text>}
            />
            <Heading size="small">Incidents</Heading>
            <DynamicTable
              head={head('Batch', 'Ticket', 'File', 'Added', 'Left after', 'Verdict')}
              rows={view.batches.flatMap((b) => b.history.map((h, i) => ({
                key: `${b.id}-${i}`,
                cells: cells(b.id, <Link href={`/browse/${h.ticketKey}`}>{h.ticketKey}</Link>, h.filename, fmtMinutes(h.addedMinutes), fmtMinutes(h.balanceMinutes), <Outcome outcome={h.outcome} />),
              })))}
              rowsPerPage={20}
              emptyView={<Text>No incidents recorded yet.</Text>}
            />
            <NewBatch profiles={view.profiles} busy={busy} act={act} />
            <Split view={view} busy={busy} act={act} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <Stack space="space.300">
            <Dispatch plan={view.dispatch} />
            <Heading size="small">Pre-ship check</Heading>
            <PreShip view={view} busy={busy} act={act} />
            <Heading size="small">Routes</Heading>
            <Routes view={view} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <Recheck view={view} busy={busy} act={act} />
        </TabPanel>
        <TabPanel>
          <Stack space="space.300">
            <Impact impact={view.impact} />
            <Heading size="small">Saved loss</Heading>
            <SavedLoss saved={view.savedLoss} />
            <Searches jql={view.jql} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <DynamicTable
            head={head('Product', 'Safe range', 'Warm-time budget', 'Kind', 'Source of the limits', 'Version')}
            rows={view.profiles.map((p) => ({
              key: p.id,
              cells: cells(p.name, `${p.lowC} to ${p.highC} °C`, fmtMinutes(p.budgetMinutes),
                p.allowance === 'one-time' ? 'One-time allowance' : 'Cumulative', <Source source={p.source} />, String(p.version)),
            }))}
            emptyView={<Text>No product profiles yet. A Jira admin adds them under Cold Tab settings.</Text>}
          />
        </TabPanel>
      </Tabs>
      <Text size="small">Decision support only. A qualified person makes the release decision.</Text>
    </Stack>
  );
};
