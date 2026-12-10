import React, { useState } from 'react';
import {
  Checkbox, Code, Heading, Inline, Label, LoadingButton, SectionMessage, Select, Spinner, Stack, Text, Textfield,
} from '@forge/react';
import { ErrorNote, field, useScreen } from './shared';

const KINDS = [
  { label: 'Real: taken from a document I can link to', value: 'real' },
  { label: 'Sample: invented for demonstration', value: 'sample' },
];
const BLANK = {
  id: null, name: '', lowC: '2', highC: '8', budgetMinutes: '', holdBelowFraction: '0.25', singleExcursionMaxMinutes: '', absoluteMaxC: '',
  freezeLimitC: '', freezeSensitive: false, autoCloseMaxMinutes: '0', kind: 'real', title: '', url: '',
};
const text = (v) => (v == null ? '' : String(v));
const toForm = (p) => ({
  id: p.id, name: p.name, lowC: text(p.lowC), highC: text(p.highC), budgetMinutes: text(p.budgetMinutes), holdBelowFraction: text(p.holdBelowFraction),
  singleExcursionMaxMinutes: text(p.singleExcursionMaxMinutes), absoluteMaxC: text(p.absoluteMaxC), freezeLimitC: text(p.freezeLimitC),
  freezeSensitive: Boolean(p.freezeSensitive), autoCloseMaxMinutes: text(p.autoCloseMaxMinutes), kind: p.source?.kind ?? 'real', title: p.source?.title ?? '', url: p.source?.url ?? '',
});

const NUMBER_FIELDS = [
  ['lowC', 'Low limit, °C'], ['highC', 'High limit, °C'], ['budgetMinutes', 'Warm-time budget, minutes'],
  ['holdBelowFraction', 'Hold when less than this share of the budget is left (0 to 1)'],
  ['singleExcursionMaxMinutes', 'Longest single excursion before a hold, minutes (optional)'],
  ['absoluteMaxC', 'Absolute maximum, °C (optional)'], ['freezeLimitC', 'Freeze limit, °C (optional)'],
  ['autoCloseMaxMinutes', 'Close a release automatically when no excursion is longer than, minutes'],
];

const Profiles = ({ view, busy, act }) => {
  const [form, setForm] = useState(BLANK);
  const [round, setRound] = useState(0); // changes when another profile is loaded, so the fields are redrawn
  const load = (next) => {
    setForm(next);
    setRound((n) => n + 1);
  };
  const set = (key) => (event) => {
    const { value } = event.target;
    setForm((now) => ({ ...now, [key]: value }));
  };
  const save = async () => {
    const { kind, title, url, ...rest } = form;
    if (await act('saveProfile', { ...rest, source: { kind, title, url } })) load(BLANK);
  };
  const options = [{ label: 'New profile', value: '' }, ...view.profiles.map((p) => ({ label: `${p.name} (version ${p.version})`, value: p.id }))];
  return (
    <Stack space="space.100">
      <Heading size="medium">Product profiles</Heading>
      <Text>The limits decide every verdict. Take each number from the product's own stability data and link the document. Saving raises the version, and each verdict records the version it used.</Text>
      <Label labelFor="profile-pick">Profile to edit</Label>
      <Select inputId="profile-pick" options={options} placeholder="New profile" onChange={(option) => load(option?.value ? toForm(view.profiles.find((p) => p.id === option.value)) : BLANK)} />
      <Label labelFor="profile-name">Product name</Label>
      <Textfield key={`name${round}`} id="profile-name" defaultValue={form.name} onChange={set('name')} isDisabled={Boolean(form.id)} />
      {NUMBER_FIELDS.map(([key, label]) => (
        <Stack key={key} space="space.050">
          <Label labelFor={`profile-${key}`}>{label}</Label>
          <Textfield key={`${key}${round}`} id={`profile-${key}`} defaultValue={form[key]} onChange={set(key)} />
        </Stack>
      ))}
      <Checkbox label="Freeze-sensitive: any reading below the freeze limit rejects the batch" isChecked={form.freezeSensitive} onChange={(event) => { const { checked } = event.target; setForm((now) => ({ ...now, freezeSensitive: checked })); }} />
      <Label labelFor="profile-kind">Where the limits come from</Label>
      <Select inputId="profile-kind" options={KINDS} value={KINDS.find((k) => k.value === form.kind)} onChange={(option) => setForm((now) => ({ ...now, kind: option?.value ?? 'real' }))} />
      <Label labelFor="profile-title">Source document title</Label>
      <Textfield key={`title${round}`} id="profile-title" defaultValue={form.title} onChange={set('title')} />
      <Label labelFor="profile-url">Link to the source (https)</Label>
      <Textfield key={`url${round}`} id="profile-url" defaultValue={form.url} onChange={set('url')} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!form.name.trim()} onClick={save}>{form.id ? 'Save new version' : 'Create profile'}</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Feed = ({ view, busy, act }) => {
  const [secret, setSecret] = useState(null);
  const [project, setProject] = useState(null);
  const rotate = async () => setSecret((await act('rotateSecret', undefined, true))?.secret ?? null);
  return (
    <Stack space="space.100">
      <Heading size="medium">Feed from a transport system</Heading>
      <Text>A system such as CargoFlow can send readings and handover times to this address. Every call must carry the secret in the X-ColdTab-Secret header.</Text>
      <Code>{view.feedUrl}</Code>
      <Text>{view.hasSecret || secret ? 'A secret is set.' : 'No secret is set, so every call is refused.'}</Text>
      {secret && (
        <SectionMessage appearance="warning" title="Copy the secret now. It is not shown again.">
          <Code>{secret}</Code>
        </SectionMessage>
      )}
      <Inline>
        <LoadingButton isLoading={busy} onClick={rotate}>{view.hasSecret ? 'Replace the secret' : 'Create a secret'}</LoadingButton>
      </Inline>
      <Label labelFor="feed-project">Project in which the feed opens deviation tickets</Label>
      <Select inputId="feed-project" placeholder={view.settings.feedProjectKey ? `Now: ${view.settings.feedProjectKey} (${view.settings.feedIssueTypeName})` : 'Choose a project'} options={view.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))} onChange={(option) => setProject(option?.value ?? null)} />
      <Inline>
        <LoadingButton isLoading={busy} isDisabled={!project} onClick={() => act('saveFeedProject', { projectKey: project })}>Save project</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Reports = ({ view, busy, act }) => {
  const [space, setSpace] = useState(null);
  const { settings, spaces } = view;
  return (
    <Stack space="space.100">
      <Heading size="medium">Decision reports</Heading>
      <Text>Each signed decision is saved as a Confluence page with the numbers, the approver, the engine version and the file fingerprint.</Text>
      {spaces === null ? (
        <SectionMessage appearance="warning" title="Cold Tab is not connected to Confluence on this site">
          <Text>A site admin can connect it under Connected apps. Until then, decisions are still recorded on the ticket, without a page.</Text>
        </SectionMessage>
      ) : (
        <>
          <Label labelFor="report-space">Space for report pages</Label>
          <Select inputId="report-space" placeholder={settings.reportSpaceKey ? `Now: ${settings.reportSpaceName} (${settings.reportSpaceKey})` : 'Choose a space'} options={spaces.map((s) => ({ label: `${s.name} (${s.key})`, value: s.id }))} onChange={(option) => setSpace(option?.value ?? null)} />
          <Inline>
            <LoadingButton isLoading={busy} isDisabled={!space} onClick={() => act('saveReportSpace', { spaceId: space })}>Save space</LoadingButton>
          </Inline>
        </>
      )}
    </Stack>
  );
};

const Portal = ({ view, busy, act }) => {
  const [project, setProject] = useState(null);
  const { settings } = view;
  return (
    <Stack space="space.100">
      <Heading size="medium">Customer requests</Heading>
      <Text>When a customer reports a delivery in this project and names one batch, Cold Tab links the request, assesses the attached logger file and answers in plain words. It says "you can use it" only when the rules close the release themselves; otherwise the customer is asked to keep the goods in quarantine until quality decides.</Text>
      <Label labelFor="portal-project">Project in which customers report deliveries</Label>
      <Select inputId="portal-project" placeholder={settings.portalProjectKey ? `Now: ${settings.portalProjectName} (${settings.portalProjectKey})` : 'Choose a project'} options={view.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))} onChange={(option) => setProject(option?.value ?? null)} />
      <Inline>
        <LoadingButton isLoading={busy} isDisabled={!project} onClick={() => act('savePortalProject', { projectKey: project })}>Save project</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Samples = ({ view, busy, act }) => {
  const [project, setProject] = useState(null);
  const [loaded, setLoaded] = useState(view.settings.sample ?? null);
  const load = async () => setLoaded((await act('loadSamples', { projectKey: project }, true))?.sample ?? loaded);
  if (loaded) {
    return (
      <SectionMessage appearance="success" title="Sample data is loaded">
        <Text>Three sample tickets show a release, a hold and a reject: {loaded.issueKeys.join(', ')} in project {loaded.projectKey}. Open one and look at the Cold Tab panel.</Text>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100">
      <Heading size="medium">Sample data</Heading>
      <Text>Creates three sample product profiles, three batches and three tickets with logger files in the project you choose. Everything is labelled as sample data.</Text>
      <Label labelFor="sample-project">Project for the sample tickets</Label>
      <Select inputId="sample-project" placeholder="Choose a project" options={view.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))} onChange={(option) => setProject(option?.value ?? null)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!project} onClick={load}>Load sample data</LoadingButton>
      </Inline>
    </Stack>
  );
};

export const Admin = () => {
  const { data: view, error, busy, act } = useScreen();
  if (!view) return error ? <ErrorNote error={error} /> : <Spinner label="Loading Cold Tab settings" />;
  return (
    <Stack space="space.400">
      <ErrorNote error={error} />
      <Samples view={view} busy={busy} act={act} />
      <Profiles view={view} busy={busy} act={act} />
      <Reports view={view} busy={busy} act={act} />
      <Portal view={view} busy={busy} act={act} />
      <Feed view={view} busy={busy} act={act} />
    </Stack>
  );
};
