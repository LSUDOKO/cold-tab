import React, { useState } from 'react';
import {
  Button, DynamicTable, Heading, Inline, Label, LineChart, Link, LoadingButton, Lozenge, ProgressBar,
  SectionMessage, Select, Spinner, Stack, Text, TextArea, Textfield, User,
} from '@forge/react';
import { cells, ErrorNote, field, fmtMinutes, head, Outcome, useScreen, when } from './shared';

const STATES = {
  quarantined: ['default', 'Quarantined'],
  'under-assessment': ['inprogress', 'Under assessment'],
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

const Verdict = ({ latest }) => (
  <Stack space="space.100">
    <Inline space="space.100" alignBlock="center">
      <Outcome outcome={latest.verdict.outcome} />
      <Heading size="small">{latest.verdict.ruleName}</Heading>
    </Inline>
    <Text>{latest.verdict.reason}</Text>
    <Text size="small">
      From {latest.filename}, assessed {when(latest.appliedAt)}. This file added {fmtMinutes(latest.tab.addedMinutes)} of warm time.
    </Text>
  </Stack>
);

const Tab = ({ view }) => {
  const { tab, history, batch } = view;
  const share = Math.min(1, Math.max(0, tab.balanceMinutes / tab.budgetMinutes));
  return (
    <Stack space="space.100">
      <Heading size="small">Batch tab: {batch.id}</Heading>
      <ProgressBar ariaLabel={`${fmtMinutes(tab.balanceMinutes)} left of ${fmtMinutes(tab.budgetMinutes)}`} value={share} />
      <Text>
        {tab.balanceMinutes < 0 ? `Over by ${fmtMinutes(-tab.balanceMinutes)}` : `${fmtMinutes(tab.balanceMinutes)} left`} of {fmtMinutes(tab.budgetMinutes)}. Used so far: {fmtMinutes(tab.usedMinutes)}.
      </Text>
      {tab.priorMinutes > 0 && <Text size="small">Includes {fmtMinutes(tab.priorMinutes)} recorded earlier. {batch.priorNote}</Text>}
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
};

const Excursions = ({ latest }) => (
  <Stack space="space.100">
    {latest.gaps.length > 0 && (
      <SectionMessage appearance="warning" title="The record has gaps">
        <Text>{latest.gaps.map((g) => `${when(g.start)} to ${when(g.end)} (${fmtMinutes(g.minutes)})`).join('; ')}. Missing time is not counted as warm or cold.</Text>
      </SectionMessage>
    )}
    <DynamicTable
      head={head('Excursion', 'From', 'To', 'Length', 'Peak')}
      rows={latest.excursions.map((e, i) => ({
        key: `e${i}`,
        cells: cells(e.direction === 'warm' ? 'Above range' : 'Below range', when(e.start), when(e.end), `${fmtMinutes(e.minutes)}${e.open ? ' (open-ended)' : ''}`, `${e.peakC} °C`),
      }))}
      emptyView={<Text>No reading was out of range.</Text>}
    />
  </Stack>
);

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
  const save = async () => {
    if (await act('saveLegs', { legs })) setLegs(null);
  };
  return (
    <Stack space="space.100">
      <Heading size="small">Who had the goods while they were warm</Heading>
      <DynamicTable head={head('Leg', 'Custodian', 'Warm time')} rows={rows} />
      {legs === null ? (
        <Inline>
          <Button onClick={() => setLegs(view.legs.length ? view.legs.map((l) => ({ ...l })) : [{ ...blankLeg }])}>Edit handover times</Button>
        </Inline>
      ) : (
        <Stack space="space.100">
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

const SignOff = ({ view, busy, act }) => {
  const [decision, setDecision] = useState(null);
  const [reason, setReason] = useState('');
  const { signoff } = view.ticket;
  if (signoff) {
    return (
      <SectionMessage appearance={signoff.decision === 'released' ? 'success' : 'error'} title={signoff.decision === 'released' ? 'Released' : 'Rejected'}>
        <Text>{signoff.reason}</Text>
        {signoff.auto ? null : <User accountId={signoff.by} />}
        <Text size="small">
          {signoff.auto ? 'Closed by rule, no review needed' : 'Signed off'} on {when(signoff.at)}.{signoff.override ? ' This overrides the recommendation.' : ''}
        </Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100">
      <Heading size="small">Sign-off</Heading>
      <Text>The verdict is a recommendation. Record your decision and the reason; both are kept with the ticket under your name.</Text>
      <Label labelFor="decision">Decision</Label>
      <Select inputId="decision" placeholder="Choose a decision" options={DECISIONS} onChange={(option) => setDecision(option?.value ?? null)} />
      <Label labelFor="reason">Reason</Label>
      <TextArea id="reason" placeholder="For example: stability data from the manufacturer covers this exposure (ref. QA-123)." defaultValue={reason} onChange={field(setReason)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!decision || reason.trim().length < 10} onClick={() => act('signOff', { decision, reason })}>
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
  return (
    <Stack space="space.300">
      <ErrorNote error={error} />
      <Inline space="space.100" alignBlock="center" shouldWrap>
        <Lozenge appearance={appearance}>{label}</Lozenge>
        <Text>{profile.name}, safe range {profile.lowC} to {profile.highC} °C. Limits from:</Text>
        <Source source={profile.source} />
      </Inline>
      {view.ticket.errors.map((e) => (
        <SectionMessage key={`${e.at}`} appearance="error" title={`Could not read ${e.filename}`}>
          <Text>{e.message}</Text>
        </SectionMessage>
      ))}
      {latest ? (
        <>
          <Verdict latest={latest} />
          <Tab view={view} />
          <LineChart data={view.chart} xAccessor={0} yAccessor={1} colorAccessor={2} title="Temperature (°C)" height={280} />
          <Excursions latest={latest} />
          <Custody view={view} busy={busy} act={act} />
          <SignOff view={view} busy={busy} act={act} />
          <Report view={view} busy={busy} act={act} />
          <Text size="small">
            Mean kinetic temperature {latest.mktC} °C over {latest.stats.count} readings ({latest.stats.minC} to {latest.stats.maxC} °C). Engine {latest.engineVersion}, profile version {latest.profileVersion}, file fingerprint {latest.fileHash.slice(0, 16)}.
          </Text>
        </>
      ) : (
        <>
          <SectionMessage appearance="information" title="No logger file assessed yet">
            <Text>Attach the logger's CSV file to this ticket. It is assessed automatically; that can take a few minutes.</Text>
          </SectionMessage>
          <Tab view={view} />
        </>
      )}
      <Inline>
        <LoadingButton isLoading={busy} onClick={() => act('refresh')}>Check attachments now</LoadingButton>
      </Inline>
      <Text size="small">{view.notice}</Text>
    </Stack>
  );
};
