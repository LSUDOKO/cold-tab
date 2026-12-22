import React, { useState } from 'react';
import {
  Checkbox, Code, DynamicTable, Heading, Inline, Label, Link, LoadingButton, Lozenge, SectionMessage, Select, Spinner, Stack, Text, Textfield, UserPicker,
} from '@forge/react';
import { BrandHeader, call, cells, ErrorNote, field, head, useScreen, when } from './shared';

const KINDS = [
  { label: 'Real: taken from a document I can link to', value: 'real' },
  { label: 'Sample: invented for demonstration', value: 'sample' },
];
const BLANK = {
  id: null, name: '', lowC: '2', highC: '8', budgetMinutes: '', holdBelowFraction: '0.25', singleExcursionMaxMinutes: '', absoluteMaxC: '',
  freezeLimitC: '', freezeSensitive: false, autoCloseMaxMinutes: '0', kind: 'real', title: '', url: '', allowance: 'cumulative', notes: '',
};
const ALLOWANCES = [
  { label: 'Cumulative: every excursion comes off one budget', value: 'cumulative' },
  { label: 'One-time: a single excursion just before use (for example WHO controlled temperature chain)', value: 'one-time' },
];
const text = (v) => (v == null ? '' : String(v));
const toForm = (p) => ({
  id: p.id, name: p.name, lowC: text(p.lowC), highC: text(p.highC), budgetMinutes: text(p.budgetMinutes), holdBelowFraction: text(p.holdBelowFraction),
  singleExcursionMaxMinutes: text(p.singleExcursionMaxMinutes), absoluteMaxC: text(p.absoluteMaxC), freezeLimitC: text(p.freezeLimitC),
  freezeSensitive: Boolean(p.freezeSensitive), autoCloseMaxMinutes: text(p.autoCloseMaxMinutes), kind: p.source?.kind ?? 'real', title: p.source?.title ?? '', url: p.source?.url ?? '',
  allowance: p.allowance ?? 'cumulative', notes: p.notes ?? '',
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
      <Label labelFor="profile-allowance">Kind of allowance</Label>
      <Select inputId="profile-allowance" options={ALLOWANCES} value={ALLOWANCES.find((a) => a.value === form.allowance)} onChange={(option) => setForm((now) => ({ ...now, allowance: option?.value ?? 'cumulative' }))} />
      <Label labelFor="profile-notes">What Cold Tab does not check for this product (shown with every verdict)</Label>
      <Textfield key={`notes${round}`} id="profile-notes" defaultValue={form.notes} onChange={set('notes')} />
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

const Approvers = ({ view, busy, act }) => {
  const [profileId, setProfileId] = useState(null);
  const [page, setPage] = useState('');
  const [round, setRound] = useState(0);
  const [user, setUser] = useState(undefined); // undefined: unchanged; null: cleared
  const current = view.settings.defaultApprover;
  const linkPage = async (value) => {
    if (await act('linkProcedurePage', { profileId, page: value })) {
      setPage('');
      setRound((n) => n + 1);
    }
  };
  return (
    <Stack space="space.100">
      <Heading size="medium">Approvers</Heading>
      <Text>Link each product to its procedure page in Confluence. The owner of that page, read from the Teamwork Graph, becomes the approver of every new deviation ticket for the product and is assigned the ticket. Only the approver or the default approver can then sign off. Change the page owner in Confluence and the next ticket goes to the new owner.</Text>
      <DynamicTable
        head={head('Product', 'Procedure page')}
        rows={view.profiles.map((p) => ({ key: p.id, cells: cells(p.name, p.procedurePage ? <Link href={p.procedurePage.url} openNewTab>{p.procedurePage.title}</Link> : 'None') }))}
        emptyView={<Text>No product profiles yet.</Text>}
      />
      <Label labelFor="procedure-profile">Product</Label>
      <Select inputId="procedure-profile" placeholder="Choose a product" options={view.profiles.map((p) => ({ label: p.name, value: p.id }))} onChange={(option) => setProfileId(option?.value ?? null)} />
      <Label labelFor="procedure-page">Link to the procedure page</Label>
      <Textfield key={`page${round}`} id="procedure-page" placeholder="https://your-site.atlassian.net/wiki/spaces/QA/pages/123456/…" defaultValue={page} onChange={field(setPage)} />
      <Inline space="space.100">
        <LoadingButton isLoading={busy} isDisabled={!profileId || !page.trim()} onClick={() => linkPage(page)}>Link page</LoadingButton>
        <LoadingButton appearance="subtle" isLoading={busy} isDisabled={!profileId || !view.profiles.find((p) => p.id === profileId)?.procedurePage} onClick={() => linkPage('')}>Remove link</LoadingButton>
      </Inline>
      <UserPicker
        label="Default approver"
        name="default-approver"
        description="Used when a product has no procedure page, or the Teamwork Graph names no owner. The ticket says so when this happens. With no default, anyone who can edit the ticket may sign off."
        defaultValue={current?.accountId}
        onChange={(picked) => setUser(picked?.id ? { accountId: picked.id, name: picked.name } : null)}
      />
      <Inline space="space.100">
        <LoadingButton isLoading={busy} isDisabled={user === undefined} onClick={() => act('saveDefaultApprover', { user })}>Save default approver</LoadingButton>
        {current ? <LoadingButton appearance="subtle" isLoading={busy} onClick={() => act('saveDefaultApprover', { user: null })}>Remove default approver</LoadingButton> : null}
      </Inline>
    </Stack>
  );
};

const RouteMemory = ({ view, busy, act }) => {
  const [count, setCount] = useState(String(view.routeRule.count));
  const [days, setDays] = useState(String(view.routeRule.days));
  const [project, setProject] = useState(null);
  const [route, setRoute] = useState(null);
  const [team, setTeam] = useState(null);
  const { settings } = view;
  const chosen = view.routes.find((r) => r.key === route);
  return (
    <Stack space="space.100">
      <Heading size="medium">Route memory</Heading>
      <Text>A route with too many temperature incidents in a short time gets one corrective-action ticket. No second ticket is opened while it is open.</Text>
      <Inline space="space.100" alignBlock="end">
        <Stack space="space.050">
          <Label labelFor="route-count">Incidents</Label>
          <Textfield id="route-count" type="number" min={2} defaultValue={count} onChange={field(setCount)} />
        </Stack>
        <Stack space="space.050">
          <Label labelFor="route-days">Within this many days</Label>
          <Textfield id="route-days" type="number" min={1} defaultValue={days} onChange={field(setDays)} />
        </Stack>
      </Inline>
      <Label labelFor="route-project">Project for corrective-action tickets</Label>
      <Select inputId="route-project" placeholder={settings.correctiveProjectKey ? `Now: ${settings.correctiveProjectKey}` : 'Now: the project of the latest incident'} options={view.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))} onChange={(option) => setProject(option?.value ?? null)} />
      <Inline>
        <LoadingButton isLoading={busy} onClick={() => act('saveRouteMemory', { count, days, projectKey: project })}>Save route memory</LoadingButton>
      </Inline>

      <Heading size="small">Team that owns each route</Heading>
      <Text>The first member of the route's team that Jira accepts as an assignee gets its corrective-action ticket. Teams and their members are read from the Teamwork Graph; you can choose from the teams you belong to.</Text>
      {view.myTeams === null ? (
        <SectionMessage appearance="warning" title="Teams could not be read from the Teamwork Graph">
          <Text>An organisation admin may need to approve Cold Tab's Teamwork Graph permissions under Connected apps.</Text>
        </SectionMessage>
      ) : null}
      <DynamicTable
        head={head('Route', 'Team', 'Members')}
        rows={view.routes.map((r) => ({ key: r.key, cells: cells(r.route, r.team?.name ?? 'None', r.team ? r.team.members.map((m) => m.name ?? m.accountId).join(', ') || 'No members found' : '–') }))}
        emptyView={<Text>No routes yet. A route appears when a shipment has an origin and a destination.</Text>}
      />
      <Label labelFor="team-route">Route</Label>
      <Select inputId="team-route" placeholder="Choose a route" options={view.routes.map((r) => ({ label: r.route, value: r.key }))} onChange={(option) => setRoute(option?.value ?? null)} />
      <Label labelFor="team-team">Team</Label>
      <Select inputId="team-team" placeholder="Choose a team" options={(view.myTeams ?? []).map((t) => ({ label: t.name, value: t.id }))} onChange={(option) => setTeam(option?.value ?? null)} />
      <Inline space="space.100">
        <LoadingButton isLoading={busy} isDisabled={!route || !team} onClick={() => act('saveRouteTeam', { routeKey: route, teamId: team })}>Save team</LoadingButton>
        <LoadingButton appearance="subtle" isLoading={busy} isDisabled={!chosen?.team} onClick={() => act('saveRouteTeam', { routeKey: route, teamId: null })}>Remove team</LoadingButton>
      </Inline>
    </Stack>
  );
};

const Savings = ({ view, busy, act }) => {
  const [minutes, setMinutes] = useState(String(view.blanketRule.scrapOverMinutes));
  const [currency, setCurrency] = useState(view.settings.currency ?? '');
  return (
    <Stack space="space.100">
      <Heading size="medium">Saved loss</Heading>
      <Text>The blanket rule Cold Tab is compared with: the rule a company would use without a tab. A release it would have scrapped counts as a saved batch, with the batch's value when one is recorded.</Text>
      <Label labelFor="blanket-minutes">Scrap any batch with an excursion longer than, minutes</Label>
      <Textfield id="blanket-minutes" type="number" min={0} defaultValue={minutes} onChange={field(setMinutes)} />
      <Label labelFor="currency">Currency of batch values (a label only)</Label>
      <Textfield id="currency" placeholder="For example EUR" defaultValue={currency} onChange={field(setCurrency)} />
      <Inline>
        <LoadingButton isLoading={busy} onClick={() => act('saveSavings', { scrapOverMinutes: minutes, currency })}>Save</LoadingButton>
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
        <Text>Sample tickets in project {loaded.projectKey}: {loaded.issueKeys.join(', ')}. They show a release, a hold, a reject and a near miss. Open one and look at the Cold Tab panel.</Text>
        <Text>After an upgrade, add the sample batches, routes and tickets this version brings. Tickets you already have are not created again.</Text>
        <Inline>
          <LoadingButton isLoading={busy} onClick={async () => setLoaded((await act('loadSamples', { projectKey: loaded.projectKey }, true))?.sample ?? loaded)}>Add new sample data</LoadingButton>
        </Inline>
      </SectionMessage>
    );
  }
  return (
    <Stack space="space.100">
      <Heading size="medium">Sample data</Heading>
      <Text>Creates three sample product profiles, six batches, two routes and four tickets with logger files in the project you choose. Everything is labelled as sample data.</Text>
      <Label labelFor="sample-project">Project for the sample tickets</Label>
      <Select inputId="sample-project" placeholder="Choose a project" options={view.projects.map((p) => ({ label: `${p.name} (${p.key})`, value: p.key }))} onChange={(option) => setProject(option?.value ?? null)} />
      <Inline>
        <LoadingButton appearance="primary" isLoading={busy} isDisabled={!project} onClick={load}>Load sample data</LoadingButton>
      </Inline>
    </Stack>
  );
};

const HEALTH = { ok: ['success', 'OK'], warn: ['moved', 'Check'], fail: ['removed', 'Fails'] };
const OVERALL = { ok: ['success', 'Everything Cold Tab needs is in place'], warn: ['warning', 'Cold Tab works, with things to check'], fail: ['error', 'Something Cold Tab needs is missing'] };

/** Runs on demand, so opening settings stays fast. Each check says what to do when it is not OK. */
const Health = () => {
  const [result, setResult] = useState(null);
  const [running, setRunning] = useState(false);
  const [failed, setFailed] = useState(null);
  const run = async () => {
    setRunning(true);
    setFailed(null);
    try {
      setResult(await call('health'));
    } catch (e) {
      setFailed(e.message);
    } finally {
      setRunning(false);
    }
  };
  const [appearance, title] = OVERALL[result?.health.status] ?? [];
  return (
    <Stack space="space.150">
      <Heading size="medium">Health check</Heading>
      <Text>Checks storage, the stored schema version, profiles, batches, the feed, Confluence, approvers and recent Teamwork Graph reads.</Text>
      <Inline><LoadingButton appearance="primary" isLoading={running} onClick={run}>{result ? 'Run again' : 'Run the health check'}</LoadingButton></Inline>
      <ErrorNote error={failed} />
      {result ? (
        <>
          <SectionMessage appearance={appearance} title={title}><Text size="small">Checked {when(result.health.at)}.</Text></SectionMessage>
          <DynamicTable
            head={head('Check', 'Result', 'What Cold Tab found', 'What to do')}
            rows={result.health.checks.map((c) => {
              const [tone, label] = HEALTH[c.status];
              return { key: c.name, cells: cells(c.name, <Lozenge appearance={tone} isBold>{label}</Lozenge>, c.detail, c.fix ?? '–') };
            })}
          />
          <GraphReads graph={result.graph} />
        </>
      ) : null}
    </Stack>
  );
};

/** Every Teamwork Graph query the app makes, why, and a log of the last reads. */
const GraphReads = ({ graph }) => (
  <Stack space="space.100">
    <Heading size="medium">What Cold Tab reads from the Teamwork Graph</Heading>
    <Text>Cold Tab reads the graph only as the signed-in person, so it never sees more than they may see. It never writes to the graph.</Text>
    <DynamicTable
      head={head('Query', 'Scopes', 'Why', 'When')}
      rows={graph.reads.map((r) => ({ key: r.query, cells: cells(<Code>{r.query}</Code>, r.scope, r.why, r.when) }))}
    />
    <Heading size="small">Last reads</Heading>
    <DynamicTable
      head={head('When', 'Query', 'For', 'About', 'Result')}
      rows={graph.log.map((r, i) => ({
        key: `g${i}`,
        cells: cells(when(r.at), <Code>{r.query}</Code>, r.purpose, r.subject, r.ok ? <Lozenge appearance="success">{r.count == null ? 'OK' : `${r.count} returned`}</Lozenge> : <Lozenge appearance="removed">{r.error ?? 'Failed'}</Lozenge>),
      }))}
      rowsPerPage={10}
      emptyView={<Text>No graph read yet. Reads happen when someone opens a ticket's Cold Tab panel or saves a route team.</Text>}
    />
  </Stack>
);

export const Admin = () => {
  const { data: view, error, busy, act } = useScreen();
  if (!view) return error ? <ErrorNote error={error} /> : <Spinner label="Loading Cold Tab settings" />;
  return (
    <Stack space="space.400">
      <BrandHeader />
      <ErrorNote error={error} />
      <Health />
      <Samples view={view} busy={busy} act={act} />
      <Profiles view={view} busy={busy} act={act} />
      <Approvers view={view} busy={busy} act={act} />
      <RouteMemory view={view} busy={busy} act={act} />
      <Savings view={view} busy={busy} act={act} />
      <Reports view={view} busy={busy} act={act} />
      <Portal view={view} busy={busy} act={act} />
      <Feed view={view} busy={busy} act={act} />
    </Stack>
  );
};
