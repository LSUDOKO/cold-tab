import React, { useState } from 'react';
import {
  DynamicTable, Heading, Inline, Label, Link, LoadingButton, Lozenge, Select, Spinner, Stack, Tab, TabList, TabPanel, Tabs, Text, Textfield,
} from '@forge/react';
import { cells, ErrorNote, field, fmtMinutes, head, Outcome, useScreen } from './shared';

const Source = ({ source }) =>
  source?.kind === 'real' ? <Link href={source.url} openNewTab>{source.title}</Link> : <Lozenge appearance="new">Sample data</Lozenge>;

const NewBatch = ({ profiles, busy, act }) => {
  const [id, setId] = useState('');
  const [profile, setProfile] = useState(null);
  const [prior, setPrior] = useState('0');
  const [note, setNote] = useState('');
  const [round, setRound] = useState(0); // changes after a save, so the fields are redrawn empty
  const create = async () => {
    if (await act('createBatch', { id: id.trim(), productProfileId: profile, priorMinutes: Number(prior), priorNote: note })) {
      setId('');
      setPrior('0');
      setNote('');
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
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!id.trim() || !profile} onClick={create}>Create batch</LoadingButton>
      </Inline>
    </Stack>
  );
};

export const Hub = () => {
  const { data: view, error, busy, act } = useScreen();
  if (!view) return error ? <ErrorNote error={error} /> : <Spinner label="Loading Cold Tab" />;
  const names = Object.fromEntries(view.profiles.map((p) => [p.id, p.name]));
  return (
    <Stack space="space.300">
      <Text>Every batch keeps one running tab of warm time. Each incident is subtracted from the same budget.</Text>
      <ErrorNote error={error} />
      <Tabs id="coldtab-hub">
        <TabList>
          <Tab>Batches</Tab>
          <Tab>Incidents</Tab>
          <Tab>Product profiles</Tab>
        </TabList>
        <TabPanel>
          <Stack space="space.300">
            <DynamicTable
              head={head('Batch', 'Product', 'Budget', 'Used', 'Left', 'Incidents')}
              rows={view.batches.map((b) => ({
                key: b.id,
                cells: cells(b.id, names[b.productProfileId] ?? b.productProfileId, fmtMinutes(b.tab.budgetMinutes), fmtMinutes(b.tab.usedMinutes),
                  b.tab.balanceMinutes < 0 ? `Over by ${fmtMinutes(-b.tab.balanceMinutes)}` : fmtMinutes(b.tab.balanceMinutes), String(b.history.length)),
              }))}
              emptyView={<Text>No batches yet. Create one below, or ask a Jira admin to load the sample data.</Text>}
            />
            <NewBatch profiles={view.profiles} busy={busy} act={act} />
          </Stack>
        </TabPanel>
        <TabPanel>
          <DynamicTable
            head={head('Batch', 'Ticket', 'File', 'Added', 'Left after', 'Verdict')}
            rows={view.batches.flatMap((b) => b.history.map((h, i) => ({
              key: `${b.id}-${i}`,
              cells: cells(b.id, <Link href={`/browse/${h.ticketKey}`}>{h.ticketKey}</Link>, h.filename, fmtMinutes(h.addedMinutes), fmtMinutes(h.balanceMinutes), <Outcome outcome={h.outcome} />),
            })))}
            rowsPerPage={20}
            emptyView={<Text>No incidents recorded yet.</Text>}
          />
        </TabPanel>
        <TabPanel>
          <DynamicTable
            head={head('Product', 'Safe range', 'Warm-time budget', 'Source of the limits', 'Version')}
            rows={view.profiles.map((p) => ({
              key: p.id,
              cells: cells(p.name, `${p.lowC} to ${p.highC} °C`, fmtMinutes(p.budgetMinutes), <Source source={p.source} />, String(p.version)),
            }))}
            emptyView={<Text>No product profiles yet. A Jira admin adds them under Cold Tab settings.</Text>}
          />
        </TabPanel>
      </Tabs>
      <Text size="small">Decision support only. A qualified person makes the release decision.</Text>
    </Stack>
  );
};
