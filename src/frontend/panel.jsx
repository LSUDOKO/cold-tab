import React, { useState } from 'react';
import {
  Box, Button, DynamicTable, Heading, Inline, Label, LineChart, Link, LoadingButton, Lozenge, ProgressBar,
  SectionMessage, Select, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, TextArea, Textfield, User, xcss,
} from '@forge/react';
import { cells, ErrorNote, field, fmtMinutes, head, Outcome, Stats, useScreen, when } from './shared';

const tabBody = xcss({ width: '100%', paddingBlockStart: 'space.200' });
const files = (n) => `${n} logger file${n === 1 ? '' : 's'}`;

const STATES = {
  quarantined: ['default', 'Quarantined'],
  'under-assessment': ['inprogress', 'Under assessment'],
  'review-required': ['moved', 'Review required'],
  released: ['success', 'Released'],
  rejected: ['removed', 'Rejected'],
};
const DECISIONS = [
  { label: 'Release the batch', value: 'released' },
  { label: 'Reject the batch', value: 'rejected' },
];

const Source = ({ source }) =>
  source?.kind === 'real' ? (
    <Link href={source.url} openNewTab>{source.title}</Link>
  ) : (
    <Lozenge appearance="new">Sample data</Lozenge>
  );

const Choose = ({ view, busy, act }) => {
  const [batch, setBatch] = useState(null);
  const [shipment, setShipment] = useState('');
  if (view.batches.length === 0) {
    return (
      <SectionMessage appearance="information" title="No batches yet">
        <Text>Create a batch on the Cold Tab page (Apps menu), or ask a Jira admin to load the sample data.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.150">
      <Text>Choose the batch this ticket is about. Attached CSV logger files are assessed as soon as it is chosen.</Text>
      <Label labelFor="batch">Batch</Label>
      <Select inputId="batch" placeholder="Choose a batch" options={view.batches.map((b) => ({ label: b.id, value: b.id }))} onChange={(option) => setBatch(option?.value ?? null)} />
      <Label labelFor="shipment">Shipment id (optional)</Label>
      <Textfield id="shipment" placeholder="For example CF-2026-SG01" defaultValue={shipment} onChange={field(setShipment)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!batch} onClick={() => act('link', { batchId: batch, shipmentId: shipment.trim() || null })}>
          Assess this ticket
        </LoadingButton>
      </Inline>
    </Stack>
  );
};

const VERDICTS = { release: ['success', 'Release'], hold: ['warning', 'Hold'], reject: ['error', 'Reject'] };

/** The recommendation first, in the colour of its outcome, then the four numbers behind it. */
const Verdict = ({ latest }) => {
  const [appearance, label] = VERDICTS[latest.verdict.outcome] ?? ['information', latest.verdict.outcome];
  const { tab } = latest;
  const closeCall = latest.verdict.outcome === 'release' && latest.stress?.status === 'sensitive';
  const over = tab.balanceMinutes < 0;
  const low = !over && tab.balanceMinutes < tab.budgetMinutes * 0.25;
  return (
    <Stack space="space.150">
      <SectionMessage appearance={closeCall ? 'warning' : appearance} title={`File recommendation: ${label}${closeCall ? ', but only just' : ''}. ${latest.verdict.ruleName}`}>
        <Text>{latest.verdict.reason}</Text>
        <Text size="small">From {latest.filename}, assessed {when(latest.appliedAt)}.</Text>
      </SectionMessage>
      <Stats
        stats={[
          { label: over ? 'Over budget after file' : 'Left after this file', value: fmtMinutes(Math.abs(tab.balanceMinutes)), tone: over ? 'bad' : low ? 'warn' : 'good' },
          { label: 'Added by this file', value: fmtMinutes(tab.addedMinutes) },
          { label: 'Used so far', value: fmtMinutes(tab.usedMinutes) },
          { label: 'Budget', value: fmtMinutes(tab.budgetMinutes) },
        ]}
      />
    </Stack>
  );
};

const offset = (flip) => (flip ? `${flip.offsetC > 0 ? '+' : '−'}${Math.abs(flip.offsetC)} °C` : null);

/** Would the recommendation survive the logger's own error? The same rules, re-run on shifted readings. */
const StressTest = ({ stress }) => {
  if (!stress) return null;
  const sensitive = stress.status === 'sensitive';
  const flips = (flip) => (flip ? { value: offset(flip), hint: `Becomes ${flip.outcome}`, tone: flip.withinTolerance ? 'warn' : 'neutral' } : { value: 'No change', hint: `Tested to ${stress.testedToC} °C`, tone: 'good' });
  return (
    <Stack space="space.100">
      <Heading size="small">Decision stress test</Heading>
      <SectionMessage appearance={sensitive ? 'warning' : stress.outcome === 'release' ? 'success' : 'information'} title={stress.headline}>
        {stress.lines.map((line) => <Text key={line}>{line}</Text>)}
        {stress.settle ? <Text>{stress.settle}</Text> : null}
        {stress.gapsWarm ? <Text>If all {fmtMinutes(stress.gapsWarm.missingMinutes)} with no readings had been warm, the batch would {stress.gapsWarm.overdrawn ? `be over budget by ${fmtMinutes(-stress.gapsWarm.balanceMinutes)}` : `have ${fmtMinutes(stress.gapsWarm.balanceMinutes)} left`}.</Text> : null}
        {sensitive ? <Text>A person must decide this one. Cold Tab does not close it by rule.</Text> : null}
      </SectionMessage>
      <Stats
        stats={[
          { label: 'If really warmer', ...flips(stress.warmer) },
          { label: 'If really colder', ...flips(stress.colder) },
          { label: 'Logger tolerance', value: `±${stress.toleranceC} °C`, hint: 'WHO PQS E006/TR05.1' },
          { label: 'Warm time before review', value: fmtMinutes(stress.minutesToReview), hint: 'On this batch, after this file' },
        ]}
      />
    </Stack>
  );
};

const left = (minutes) => (minutes < 0 ? `${fmtMinutes(-minutes)} over budget` : `${fmtMinutes(minutes)} left`);

/** A logger used on this batch failed its calibration. The stored verdict stays; the corrected one stands beside it. */
const Findings = ({ findings }) => findings.map((f) => (
  <SectionMessage key={`${f.logger}-${f.at}`} appearance="warning" title={`Logger ${f.logger} was found to read ${Math.abs(f.errorC)} °C ${f.errorC < 0 ? 'low' : 'high'}`}>
    {f.own ? <Text>With corrected readings this file gives {VERDICTS[f.own.now][1]} and leaves the batch {left(f.own.leftNow)}. As recorded it gave {VERDICTS[f.own.was][1]}, with {left(f.own.leftWas)}.</Text> : <Text>{f.unreadable ? 'This file could not be replayed because stored readings are missing. Check it by hand.' : 'This ticket\'s file is not affected, but another file on the same batch is.'}</Text>}
    <Text size="small">The stored readings and verdict are unchanged. A person decides with both results in view.</Text>
    <Inline space="space.100" alignBlock="center"><Text size="small">Recorded on {when(f.at)} by</Text><User accountId={f.by} /></Inline>
  </SectionMessage>
));

/** Which logger made the file. A serial written in the file fills this in by itself. */
const Logger = ({ logger, fileHash, busy, act }) => {
  const [serial, setSerial] = useState('');
  if (logger) return <Text size="small">Logger serial: {logger}</Text>;
  return (
    <Stack space="space.100">
      <Label labelFor="logger-serial">Logger serial number</Label>
      <Text size="small">With it, Cold Tab can find this decision again if the logger later fails its calibration.</Text>
      <Inline space="space.100">
        <Textfield id="logger-serial" placeholder="For example TT-004512" defaultValue={serial} onChange={field(setSerial)} />
        <LoadingButton isLoading={busy} isDisabled={serial.trim().length < 2} onClick={() => act('setLogger', { serial, fileHash })}>Save the serial</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Balance = ({ view }) => {
  const { tab, batch } = view;
  const share = Math.min(1, Math.max(0, tab.balanceMinutes / tab.budgetMinutes));
  return (
    <Stack space="space.100">
      <Heading size="small">Whole batch now: {batch.id}</Heading>
      <ProgressBar ariaLabel={`${fmtMinutes(tab.balanceMinutes)} left of ${fmtMinutes(tab.budgetMinutes)}`} value={share} appearance={share >= 0.25 ? 'success' : 'default'} />
      <Text>
        {tab.balanceMinutes < 0 ? `${fmtMinutes(-tab.balanceMinutes)} over the ${fmtMinutes(tab.budgetMinutes)} budget` : `${fmtMinutes(tab.balanceMinutes)} left of ${fmtMinutes(tab.budgetMinutes)}`}. Used so far, all files: {fmtMinutes(tab.usedMinutes)}.
      </Text>
      {tab.priorMinutes > 0 && <Text size="small">Includes {fmtMinutes(tab.priorMinutes)} recorded earlier. {batch.priorNote}</Text>}
      {batch.parentId ? <Text size="small">Sub-lot of batch {batch.parentId}: it started with the parent's warm time already used.</Text> : null}
      {batch.children?.length ? <Text size="small">This batch was split into {batch.children.join(', ')}. New files go on the sub-lots.</Text> : null}
    </Stack>
  );
};

const History = ({ history }) => (
  <Stack space="space.100">
    <Heading size="small">Every file on this batch</Heading>
    <DynamicTable
      head={head('Ticket', 'File', 'Added', 'Left after', 'Verdict')}
      rows={history.map((h) => ({
        key: h.fileHash,
        isHighlighted: h.mine,
        cells: cells(<Link href={`/browse/${h.ticketKey}`}>{h.ticketKey}</Link>, h.filename, fmtMinutes(h.addedMinutes), fmtMinutes(h.balanceMinutes), <Outcome outcome={h.outcome} />),
      }))}
      emptyView={<Text>No incidents on this batch yet.</Text>}
    />
  </Stack>
);

const Excursions = ({ latest }) => (
  <Stack space="space.100">
    {latest.gaps.length > 0 && (
      <SectionMessage appearance="warning" title="The record has gaps">
        <Text>{latest.gaps.map((g) => `${when(g.start)} to ${when(g.end)} (${fmtMinutes(g.minutes)})`).join('; ')}. Missing time is not counted as warm or cold.</Text>
      </SectionMessage>
    )}
    <DynamicTable
      head={head('Excursion', 'From', 'To', 'Length', 'Peak', 'Shape (a suggestion)')}
      rows={latest.excursions.map((e, i) => ({
        key: `e${i}`,
        cells: cells(e.direction === 'warm' ? 'Above range' : 'Below range', when(e.start), when(e.end), `${fmtMinutes(e.minutes)}${e.open ? ' (open-ended)' : ''}`, `${e.peakC} °C`,
          e.shapeLabel ? `${e.shapeLabel}${e.cause ? `: ${e.cause.toLowerCase()}` : ''}` : '–'),
      }))}
      emptyView={<Text>No reading was out of range.</Text>}
    />
  </Stack>
);

/** What each incident would have got judged on its own, next to the tab's verdict. */
const Alone = ({ latest }) => {
  const { alone } = latest;
  if (!alone || !alone.each.length) return null;
  return (
    <Stack space="space.100">
      <Heading size="small">Judged alone, and on the tab</Heading>
      <SectionMessage appearance={alone.tabStricter ? 'warning' : 'information'} title={alone.tabStricter ? 'Every warm incident passed alone; the full assessment did not' : 'Incident by incident'}>
        <Text>{alone.summary}</Text>
      </SectionMessage>
      <DynamicTable
        head={head('Incident', 'Length', 'Peak', 'Alone it would be', 'Why', 'On the tab')}
        rows={alone.each.map((x, i) => ({
          key: `a${i}`,
          cells: cells(when(x.start), fmtMinutes(x.minutes), `${x.peakC} °C`, <Outcome outcome={x.outcome} />, x.why, <Outcome outcome={latest.verdict.outcome} />),
        }))}
      />
    </Stack>
  );
};

const MILESTONES = { overdrawn: ['removed', 'Last straw'], 'review-threshold': ['moved', 'Low balance'] };

/** The tab file by file: which file first took it below the review threshold, and which one overdrew it. */
const Timeline = ({ timeline }) => {
  if (!timeline?.length) return null;
  return (
    <Stack space="space.100">
      <Heading size="small">How the tab ran down</Heading>
      <DynamicTable
        head={head('File', 'Ticket', 'Warm added', 'Left after', 'Milestone')}
        rows={timeline.map((r, i) => {
          const [appearance, label] = MILESTONES[r.milestone] ?? [];
          return {
            key: `t${i}`,
            cells: cells(r.prior ? 'Earlier warm time' : r.filename, r.ticketKey ? <Link href={`/browse/${r.ticketKey}`}>{r.ticketKey}</Link> : '–',
              `+${fmtMinutes(r.addedMinutes)}`, fmtMinutes(r.balanceMinutes), label ? <Lozenge appearance={appearance}>{label}</Lozenge> : '–'),
          };
        })}
      />
    </Stack>
  );
};

const CHECKS = { ok: ['success', 'OK'], attention: ['moved', 'Look'], unknown: ['default', 'Unknown'] };

/** The evidence behind a decision. It never blocks sign-off and never changes the recommendation. */
const Checklist = ({ checklist }) => (checklist?.length ? (
  <Stack space="space.100">
    <Heading size="small">Evidence checklist</Heading>
    {checklist.map((c) => {
      const [appearance, label] = CHECKS[c.status];
      return (
        <Inline key={c.code} space="space.100" alignBlock="center">
          <Lozenge appearance={appearance}>{label}</Lozenge>
          <Text>{c.message}</Text>
        </Inline>
      );
    })}
  </Stack>
) : null);

const QUALITY = { clean: ['success', 'Clean'], review: ['warning', 'Review'], suspect: ['error', 'Suspect'] };

/** Checks on the file itself. They qualify the verdict and never change it. */
const Quality = ({ quality }) => {
  if (!quality) return null;
  const [appearance, label] = QUALITY[quality.status] ?? ['information', quality.status];
  const shown = quality.checks.filter((c) => c.severity !== 'info');
  const notes = quality.checks.filter((c) => c.severity === 'info');
  return (
    <SectionMessage appearance={appearance} title={`Data quality: ${label}`}>
      {shown.length ? shown.map((c) => <Text key={c.code}>{c.severity === 'error' ? 'Problem' : 'Check'}: {c.message}</Text>) : <Text>No problem found in the clock, gaps, duplicates, temperatures or handovers.</Text>}
      {notes.map((c) => <Text key={c.code} size="small">{c.message}</Text>)}
      <Text size="small">These checks do not change the recommendation. They tell the person signing off what to look at.</Text>
    </SectionMessage>
  );
};

/** Checks that found nothing take one line here. Their detail stays in the Evidence tab. */
const Calm = ({ latest: { stress, quality } }) => (
  <Stack space="space.050">
    {stress && stress.status !== 'sensitive' ? <Inline space="space.100" alignBlock="center"><Lozenge>Stress test</Lozenge><Text>{stress.headline}</Text></Inline> : null}
    {quality?.status === 'clean' ? <Inline space="space.100" alignBlock="center"><Lozenge appearance="success">Data quality</Lozenge><Text>Clean</Text></Inline> : null}
  </Stack>
);

/** The file states no unit. Who said it is in °C, and how they know. */
const UnitConfirmed = ({ confirmed }) => (confirmed ? (
  <SectionMessage appearance="information" title="A person confirmed the unit: °C">
    <Text>The file states no unit. How they know: {confirmed.reason}</Text>
    <Inline space="space.100" alignBlock="center"><Text size="small">Confirmed on {when(confirmed.at)} by</Text><User accountId={confirmed.by} /></Inline>
    <Text size="small">Cold Tab does not close this ticket by rule. A person signs off.</Text>
  </SectionMessage>
) : null);

/** A file with no header row: what was read, and the one thing a person can do about it here. */
const ConfirmUnit = ({ error, busy, act }) => {
  const [reason, setReason] = useState('');
  const { attachmentId, fileHash, filename, message, preview } = error;
  const { length } = reason.trim();
  return (
    <Stack space="space.100">
      <SectionMessage appearance="warning" title={`Is ${filename} in °C?`}>
        <Text>{message}</Text>
        <Text>Lowest {preview.lowest}, highest {preview.highest}, in {preview.count} readings. If these are °F, export the file again in °C.</Text>
      </SectionMessage>
      <DynamicTable
        head={head('Time in the file', 'Read as the temperature')}
        rows={preview.rows.map((r, i) => ({ key: `p${i}`, cells: cells(r.time, String(r.value)) }))}
      />
      <Label labelFor={`unit-${attachmentId}`}>How do you know the readings are in °C? (10 to 300 characters)</Label>
      <Textfield id={`unit-${attachmentId}`} placeholder="For example: Logger is set to °C, manual page 4" defaultValue={reason} onChange={field(setReason)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={length < 10 || length > 300} onClick={() => act('confirmUnit', { attachmentId, fileHash, reason })}>Confirm °C and assess</LoadingButton>
      </Inline>
    </Stack>
  );
};

const OUTCOMES_AFTER = [
  { label: 'The batch was used', value: 'used' },
  { label: 'The batch was scrapped', value: 'scrapped' },
];

/** After a decision: what really happened to the batch. It feeds the saved-loss figure. */
const FollowUp = ({ view, busy, act }) => {
  const [outcome, setOutcome] = useState(null);
  const [note, setNote] = useState('');
  const { signoff, outcome: recorded } = view.ticket;
  if (!signoff) return null;
  if (recorded) {
    return (
      <SectionMessage appearance={recorded.outcome === 'used' ? 'success' : 'information'} title={`Outcome: the batch was ${recorded.outcome}`}>
        {recorded.note ? <Text>{recorded.note}</Text> : null}
        <Inline space="space.100" alignBlock="center"><Text size="small">Recorded on {when(recorded.at)} by</Text><User accountId={recorded.by} /></Inline>
      </SectionMessage>
    );
  }
  const options = signoff.decision === 'rejected' ? OUTCOMES_AFTER.filter((o) => o.value === 'scrapped') : OUTCOMES_AFTER;
  return (
    <Stack space="space.100">
      <Heading size="small">What happened to the batch</Heading>
      <Text>Record what became of the batch after the decision. A released batch that was used confirms the saving; one that was scrapped removes it.</Text>
      <Label labelFor="outcome">Outcome</Label>
      <Select inputId="outcome" placeholder="Choose an outcome" options={options} onChange={(option) => setOutcome(option?.value ?? null)} />
      <Label labelFor="outcome-note">Note (optional)</Label>
      <Textfield id="outcome-note" placeholder="For example: administered at the Regional clinic, 2026-12-14" defaultValue={note} onChange={field(setNote)} />
      <Inline>
        <LoadingButton isLoading={busy} isDisabled={!outcome} onClick={() => act('recordOutcome', { outcome, note })}>Record the outcome</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Similar = ({ similar }) => {
  if (!similar?.shape) return null;
  return (
    <Stack space="space.100">
      <Heading size="small">Similar past incidents ({similar.label})</Heading>
      <Text size="small">Earlier files whose longest excursion had the same shape. The shape is worked out by fixed rules and is a suggestion to confirm, not a finding.</Text>
      <DynamicTable
        head={head('Ticket', 'Batch', 'When', 'Warm time', 'Verdict', 'In common')}
        rows={similar.items.map((s) => ({
          key: s.ticketKey,
          cells: cells(<Link href={`/browse/${s.ticketKey}`}>{s.ticketKey}</Link>, s.batchId, when(s.at), fmtMinutes(s.warmMinutes), <Outcome outcome={s.outcome} />,
            [s.sameRoute && 'route', s.sameCustodian && 'custodian', s.sameProduct && 'product'].filter(Boolean).join(', ') || 'shape only'),
        }))}
        emptyView={<Text>No earlier incident had this shape.</Text>}
      />
    </Stack>
  );
};

const blankLeg = { name: '', custodian: '', start: '', end: '' };

const Custody = ({ view, busy, act }) => {
  const [legs, setLegs] = useState(null);
  const [round, setRound] = useState(0); // changes when a row is removed, so the remaining fields are redrawn
  const { custody } = view.latest;
  const rows = custody.perLeg.map((l, i) => ({ key: `l${i}`, cells: cells(l.name, l.custodian, fmtMinutes(l.minutes)) }));
  if (custody.notAttributedMinutes > 0 || rows.length === 0) {
    rows.push({ key: 'none', cells: cells('Not attributed', 'No handover times cover this', fmtMinutes(custody.notAttributedMinutes)) });
  }
  const change = (i, key) => (event) => {
    const { value } = event.target;
    setLegs((now) => now.map((leg, j) => (j === i ? { ...leg, [key]: value } : leg)));
  };
  const remove = (i) => {
    setLegs((now) => now.filter((_, j) => j !== i));
    setRound((n) => n + 1);
  };
  const [route, setRoute] = useState({ origin: view.route?.origin ?? '', destination: view.route?.destination ?? '' });
  const save = async () => {
    if (await act('saveLegs', { legs, ...route })) setLegs(null);
  };
  const setRoutePart = (key) => (event) => {
    const { value } = event.target;
    setRoute((now) => ({ ...now, [key]: value }));
  };
  const claimable = custody.perLeg.some((l) => l.minutes > 0);
  return (
    <Stack space="space.100">
      <Heading size="small">Who had the goods while they were warm</Heading>
      {view.route ? <Text size="small">Route: {view.route.name}</Text> : null}
      <DynamicTable head={head('Leg', 'Custodian', 'Warm time')} rows={rows} />
      {view.corrective ? (
        <SectionMessage appearance="warning" title="This route has repeat incidents">
          <Text>
            Corrective-action ticket <Link href={`/browse/${view.corrective.issueKey}`}>{view.corrective.issueKey}</Link>{view.corrective.team ? `, for the team ${view.corrective.team.name}` : ''}.
          </Text>
        </SectionMessage>
      ) : null}
      {view.claimPack ? (
        <Text>Claim pack for {view.claimPack.custodian}: <Link href={view.claimPack.url} openNewTab>{view.claimPack.title}</Link></Text>
      ) : null}
      {legs === null ? (
        <Inline space="space.100">
          <Button onClick={() => setLegs(view.legs.length ? view.legs.map((l) => ({ ...l })) : [{ ...blankLeg }])}>Edit handover times</Button>
          {claimable ? <LoadingButton isLoading={busy} onClick={() => act('claimPack')}>{view.claimPack ? 'Make a new claim pack' : 'Make a claim pack'}</LoadingButton> : null}
        </Inline>
      ) : (
        <Stack space="space.100">
          <Text size="small">The route lets Cold Tab count repeat incidents and say what a route usually costs. Give both places, or neither.</Text>
          <Inline space="space.100">
            <Textfield placeholder="Origin" defaultValue={route.origin} onChange={setRoutePart('origin')} />
            <Textfield placeholder="Destination" defaultValue={route.destination} onChange={setRoutePart('destination')} />
          </Inline>
          <Text size="small">Times as YYYY-MM-DD HH:MM, in UTC unless a zone is given. Legs must not overlap.</Text>
          {legs.map((leg, i) => (
            <Inline key={`leg${round}-${i}`} space="space.100">
              <Textfield placeholder="Leg name" defaultValue={leg.name} onChange={change(i, 'name')} />
              <Textfield placeholder="Custodian" defaultValue={leg.custodian} onChange={change(i, 'custodian')} />
              <Textfield placeholder="Start" defaultValue={leg.start} onChange={change(i, 'start')} />
              <Textfield placeholder="End" defaultValue={leg.end} onChange={change(i, 'end')} />
              <Button appearance="subtle" onClick={() => remove(i)}>Remove</Button>
            </Inline>
          ))}
          <Inline space="space.100">
            <Button onClick={() => setLegs((now) => [...now, { ...blankLeg }])}>Add a leg</Button>
            <LoadingButton appearance="primary" isLoading={busy} onClick={save}>Save handover times</LoadingButton>
            <Button appearance="subtle" onClick={() => setLegs(null)}>Cancel</Button>
          </Inline>
        </Stack>
      )}
    </Stack>
  );
};

const Approver = ({ approver }) => {
  if (!approver) return <Text size="small">Looking up the approver…</Text>;
  return (
    <Stack space="space.050">
      {approver.accountId ? (
        <Inline space="space.100" alignBlock="center" shouldWrap>
          <Text>Approver:</Text>
          <User accountId={approver.accountId} />
          {approver.source === 'page-owner' ? (
            <Text>owner of the procedure page <Link href={approver.page.url} openNewTab>{approver.page.title}</Link> (from the Teamwork Graph)</Text>
          ) : (
            <Text>default approver, chosen in Cold Tab settings</Text>
          )}
        </Inline>
      ) : (
        <Text>No approver is set, so anyone who can edit this ticket may sign off.</Text>
      )}
      {approver.note ? <Text size="small">{approver.note}</Text> : null}
    </Stack>
  );
};

const Goals = ({ goals, goalUpdate }) => {
  if (!goals) return null;
  if (!goals.goals) return <Text size="small">{goals.note}</Text>;
  if (!goals.goals.length) return null;
  return (
    <Stack space="space.050">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Text>Supports goal{goals.goals.length > 1 ? 's' : ''}:</Text>
        {goals.goals.map((g) => (g.url ? <Link key={g.id} href={g.url} openNewTab>{g.name}</Link> : <Text key={g.id}>{g.name}</Text>))}
      </Inline>
      {goals.source ? <Text size="small">Read from the {goals.source} as you, so it only shows goals you may see.</Text> : null}
      {goalUpdate ? (
        <SectionMessage appearance="information" title={`Counts towards the goal: ${goalUpdate.goal.name}`}>
          <Text>This release was kept from a blanket scrap rule. Cold Tab cannot post on a goal, so post this update there yourself:</Text>
          <Text>{goalUpdate.text}</Text>
          {goalUpdate.goal.url ? <Link href={goalUpdate.goal.url} openNewTab>Open the goal</Link> : null}
        </SectionMessage>
      ) : null}
    </Stack>
  );
};

const EvidenceReview = ({ review, findings }) => {
  if (review.status === 'split') return <SectionMessage appearance="warning" title="Review the sub-lot"><Text>This batch was split. Record the next decision on the applicable sub-lot.</Text></SectionMessage>;
  if (review.status !== 'changed' && review.status !== 'unverified') return null;
  const balance = (minutes) => minutes < 0 ? `${fmtMinutes(-minutes)} over budget` : `${fmtMinutes(minutes)} left`;
  const { previous, signed, newFileCount, newFiles } = review;
  const sameNumbers = signed && signed.fileCount === review.fileCount && signed.balanceMinutes === review.balanceMinutes;
  return (
    <SectionMessage appearance="warning" title="Batch release needs fresh review">
      {sameNumbers && findings.length ? <Text>The files are the same as when it was signed. The logger finding below is why the signature no longer counts.</Text>
        : signed ? <Text>When signed: {files(signed.fileCount)}, {balance(signed.balanceMinutes)}. Now: {files(review.fileCount)}, {balance(review.balanceMinutes)}.</Text>
        : <Text>The earlier decision predates the current evidence record. Review the batch before signing again.</Text>}
      {newFileCount > 0 ? <Text>{files(newFileCount)} assessed after sign-off.</Text> : null}
      {newFiles.length ? <Text>What changed the balance? Each comparison keeps every other logger file in the batch.</Text> : null}
      {newFiles.map((file, i) => <Text key={`${file.ticketKey}-${i}`}><Link href={`/browse/${file.ticketKey}`}>{file.ticketKey}</Link> · {file.filename} · {file.recommendation}. Without this file: {balance(file.balanceWithoutFile)}. {file.balanceWithoutFile === review.balanceMinutes ? 'This file changes no counted warm minutes.' : null}</Text>)}
      {previous && !previous.auto ? <><Text size="small">Earlier decision: {previous.decision}, {when(previous.at)}. {previous.reason}</Text><User accountId={previous.by} /></> : null}
      <Text>A Jira release transition that uses the Cold Tab validator requires a fresh human sign-off.</Text>
    </SectionMessage>
  );
};

const SignOff = ({ view, busy, act }) => {
  const [decision, setDecision] = useState(null);
  const [reason, setReason] = useState('');
  const { review, ticket: { signoff } } = view;
  if (review.status === 'split') return null;
  if (review.status === 'current') {
    return (
      <SectionMessage appearance={signoff.decision === 'released' ? 'success' : 'error'} title={signoff.decision === 'released' ? 'Released' : 'Rejected'}>
        <Text>{signoff.reason}</Text>
        {signoff.auto ? null : <User accountId={signoff.by} />}
        <Text size="small">
          {signoff.auto ? 'Closed by rule, no review needed' : 'Signed off'} on {when(signoff.at)}.{signoff.override ? ' This overrides the recommendation.' : ''}
          {view.ticket.decisionMinutes != null ? ` Decided ${fmtMinutes(view.ticket.decisionMinutes)} after the file was assessed.` : ''}
        </Text>
        <Text size="small">Signed against {files(review.signed.fileCount)} on this batch.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100">
      <Heading size="small">Sign-off</Heading>
      <Approver approver={view.ticket.approver} />
      {review.status === 'automatic' ? <Text>Cold Tab closed the assessment by rule. A person still signs off before the protected Jira release transition.</Text> : null}
      <Text>Your decision covers {files(review.fileCount)} assessed on this batch.</Text>
      {review.rejectCount || review.holdCount ? <Text>Recommendations across the batch: {review.holdCount} hold, {review.rejectCount} reject. Review them before signing.</Text> : null}
      <Label labelFor="decision">Decision</Label>
      <Select inputId="decision" placeholder="Choose a decision" options={DECISIONS} onChange={(option) => setDecision(option?.value ?? null)} />
      <Label labelFor="reason">Reason</Label>
      <TextArea id="reason" placeholder="For example: stability data from the manufacturer covers this exposure (ref. QA-123)." defaultValue={reason} onChange={field(setReason)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!decision || reason.trim().length < 10} onClick={() => act('signOff', { decision, reason, evidenceRevision: review.revision })}>
          Sign off
        </LoadingButton>
      </Inline>
    </Stack>
  );
};

const Report = ({ view, busy, act }) => {
  const { report, recalc } = view;
  const check = recalc ?? report?.recalc;
  return (
    <Stack space="space.100">
      <Heading size="small">Decision report</Heading>
      {report?.published ? (
        <Text>Saved in Confluence: <Link href={report.url} openNewTab>{report.title}</Link></Text>
      ) : (
        <Text>{report?.note ?? 'A report page is saved in Confluence when the decision is signed off.'}</Text>
      )}
      {check ? (
        <SectionMessage appearance={check.same ? 'success' : 'warning'} title={check.same ? 'The verdict can be repeated' : 'The re-run does not match the record'}>
          <Text>{check.same ? `A re-run of the stored readings on ${when(check.checkedAt)} gave the same verdict and the same numbers.` : check.differences.join('; ')}</Text>
        </SectionMessage>
      ) : null}
      <Inline space="space.100">
        <LoadingButton isLoading={busy} onClick={() => act('recalculate')}>Recalculate from stored data</LoadingButton>
        {view.ticket.signoff && !report?.published ? <LoadingButton isLoading={busy} onClick={() => act('publishReport')}>Save the report again</LoadingButton> : null}
      </Inline>
    </Stack>
  );
};

/** Jira keeps an app's panel closed on a work item until someone opens it once. */
const OpenPanel = () => <Text size="small">Full panel: choose View app actions (four small squares) beside the title, then Cold Tab. It stays open on this work item.</Text>;

/** The issue-context sidebar: the verdict and the tab at a glance. The full detail stays in the panel. */
export const ContextView = () => {
  const { data: view, error } = useScreen();
  if (!view) return error ? <ErrorNote error={error} /> : <Spinner label="Loading Cold Tab" />;
  if (!view.linked) return <Stack space="space.100"><Text>Not linked to a batch yet. Choose one in the Cold Tab panel.</Text><OpenPanel /></Stack>;
  const [appearance, label] = STATES[view.state];
  const { latest, tab } = view;
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={appearance}>{label}</Lozenge>
        {latest ? <Outcome outcome={latest.verdict.outcome} /> : null}
        {latest?.quality && latest.quality.status !== 'clean' ? <Lozenge appearance="moved">Data quality: {latest.quality.status}</Lozenge> : null}
      </Inline>
      {latest ? <Text>{latest.verdict.ruleName}. {latest.verdict.reason}</Text> : <Text>No logger file assessed yet.</Text>}
      <Text>Batch {view.batch.id}: {tab.balanceMinutes < 0 ? `over by ${fmtMinutes(-tab.balanceMinutes)}` : `${fmtMinutes(tab.balanceMinutes)} left`} of {fmtMinutes(tab.budgetMinutes)}.</Text>
      {latest?.stress?.status === 'sensitive' ? <Text size="small">{latest.stress.headline}.</Text> : null}
      {latest?.alone?.tabStricter ? <Text size="small">Every incident passed on its own; the tab is why this is not a release.</Text> : null}
      {view.ticket.approver?.accountId ? <Inline space="space.050" alignBlock="center"><Text size="small">Approver:</Text><User accountId={view.ticket.approver.accountId} /></Inline> : null}
      <OpenPanel />
      <Text size="small">{view.notice}</Text>
    </Stack>
  );
};

export const Panel = () => {
  const { data: view, error, busy, act } = useScreen();
  if (!view) return error ? <ErrorNote error={error} /> : <Spinner label="Loading Cold Tab" />;
  if (!view.linked) {
    return (
      <Stack space="space.200">
        <ErrorNote error={error} />
        <Choose view={view} busy={busy} act={act} />
        <Text size="small">{view.notice}</Text>
      </Stack>
    );
  }
  const [appearance, label] = STATES[view.state];
  const { latest, profile } = view;
  const sensitive = latest?.stress?.status === 'sensitive';
  const clean = latest?.quality?.status === 'clean';
  return (
    <Stack space="space.300">
      <ErrorNote error={error} />
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={appearance}>{label}</Lozenge>
        <Text>{profile.name}, safe range {profile.lowC} to {profile.highC} °C. Limits from:</Text>
        <Source source={profile.source} />
        {profile.allowance === 'one-time' ? <Lozenge appearance="inprogress">One-time allowance</Lozenge> : null}
      </Inline>
      {profile.notes ? <Text size="small">{profile.notes}</Text> : null}
      <Goals goals={view.goals} goalUpdate={view.goalUpdate} />
      {view.ticket.errors.map((e) => (e.preview ? <ConfirmUnit key={e.attachmentId} error={e} busy={busy} act={act} /> : (
        <SectionMessage key={`${e.at}`} appearance="error" title={`Could not read ${e.filename}`}>
          <Text>{e.message}</Text>
        </SectionMessage>
      )))}
      {latest ? (
        <>
          <EvidenceReview review={view.review} findings={view.findings} />
          <Findings findings={view.findings} />
          <Verdict latest={latest} />
          <Balance view={view} />
          {latest.alone?.tabStricter ? <Text weight="medium">Every incident on this ticket passed on its own. The batch did not.</Text> : null}
          {sensitive ? <StressTest stress={latest.stress} /> : null}
          {clean ? null : <Quality quality={latest.quality} />}
          <Calm latest={latest} />
          <SignOff key={view.review.revision} view={view} busy={busy} act={act} />
          {['current', 'automatic'].includes(view.review.status) ? <FollowUp view={view} busy={busy} act={act} /> : null}
          <Tabs id="coldtab-ticket">
            <TabList>
              <Tab>Evidence</Tab>
              <Tab>Batch history</Tab>
              <Tab>Handovers</Tab>
              <Tab>Record</Tab>
            </TabList>
            <TabPanel><Box xcss={tabBody}>
              <Stack space="space.300">
                <Alone latest={latest} />
                <LineChart data={view.chart} xAccessor={0} yAccessor={1} colorAccessor={2} title="Temperature (°C)" height={280} />
                <Excursions latest={latest} />
                {sensitive ? null : <StressTest stress={latest.stress} />}
                {clean ? <Quality quality={latest.quality} /> : null}
              </Stack>
            </Box></TabPanel>
            <TabPanel><Box xcss={tabBody}>
              <Stack space="space.300">
                <History history={view.history} />
                <Timeline timeline={view.timeline} />
                <Similar similar={view.similar} />
              </Stack>
            </Box></TabPanel>
            <TabPanel><Box xcss={tabBody}>
              <Custody view={view} busy={busy} act={act} />
            </Box></TabPanel>
            <TabPanel><Box xcss={tabBody}>
              <Stack space="space.300">
                <Checklist checklist={view.checklist} />
                <Report view={view} busy={busy} act={act} />
                <UnitConfirmed confirmed={latest.unitConfirmed} />
                <Logger key={latest.fileHash} logger={latest.logger} fileHash={latest.fileHash} busy={busy} act={act} />
                <Text size="small">
                  Mean kinetic temperature {latest.mktC} °C over {latest.stats.count} readings ({latest.stats.minC} to {latest.stats.maxC} °C). Engine {latest.engineVersion}, profile version {latest.profileVersion}, file fingerprint {latest.fileHash.slice(0, 16)}.
                </Text>
              </Stack>
            </Box></TabPanel>
          </Tabs>
        </>
      ) : (
        <>
          <SectionMessage appearance="information" title="No logger file assessed yet">
            <Text>Attach the logger's CSV file to this ticket. It is assessed automatically; that can take a few minutes.</Text>
          </SectionMessage>
          <Balance view={view} />
          <History history={view.history} />
        </>
      )}
      <Inline>
        <LoadingButton isLoading={busy} onClick={() => act('refresh')}>Check attachments now</LoadingButton>
      </Inline>
      <Text size="small">{view.notice}</Text>
    </Stack>
  );
};
