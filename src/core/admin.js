// Profiles, batches, feed settings and sample data.
import { randomBytes } from 'node:crypto';
import { validateProfile } from '../engine/index.js';
import { MIN_TRIPS, percentile75 } from '../engine/index.js';
import { myTeams, refreshRouteTeams } from './graph.js';
import { assessData, getTicket, saveShipmentLegs, tabOf } from './intake.js';
import { everWarm, repeatFlag, REPEAT_DEFAULTS, routeStats } from './routes.js';
import { BLANKET_DEFAULT, savedLoss } from './savings.js';
import { loggersOf } from './calibration.js';
import { impactView } from './impact.js';
import { dispatchPlan } from './dispatch.js';
import { worklist } from './worklist.js';
import { REFERENCE_PROFILES } from './profiles.js';
import { SAMPLE_BATCHES, SAMPLE_CASES, SAMPLE_PROFILES, SAMPLE_ROUTE_HISTORY, SAMPLE_SHIPMENT } from './sample.js';
import { keys, listValues, requireId, UserError } from './store.js';

export async function requireAdmin(io) {
  if (!(await io.jira.isAdmin())) throw new UserError('You must be a Jira administrator to change Cold Tab settings.');
}

const slug = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const numberOrNull = (v) => (v === '' || v == null ? null : Number(v));

/** Creates or updates a product profile. Every save raises the version, which is stored with each verdict. */
export async function saveProfile(io, input) {
  const profile = {
    name: String(input.name ?? '').trim(),
    lowC: Number(input.lowC), highC: Number(input.highC), budgetMinutes: Number(input.budgetMinutes),
    holdBelowFraction: numberOrNull(input.holdBelowFraction) ?? 0.25,
    singleExcursionMaxMinutes: numberOrNull(input.singleExcursionMaxMinutes),
    absoluteMaxC: numberOrNull(input.absoluteMaxC), freezeLimitC: numberOrNull(input.freezeLimitC),
    freezeSensitive: Boolean(input.freezeSensitive), autoCloseMaxMinutes: numberOrNull(input.autoCloseMaxMinutes) ?? 0,
    allowance: input.allowance === 'one-time' ? 'one-time' : 'cumulative',
    source: {
      kind: input.source?.kind, title: String(input.source?.title ?? '').trim(), url: String(input.source?.url ?? '').trim(),
      ...(input.source?.quote ? { quote: String(input.source.quote).trim().slice(0, 1000) } : {}),
    },
    notes: String(input.notes ?? '').trim().slice(0, 500),
  };
  const errors = validateProfile(profile);
  if (errors.length) throw new UserError(errors.join(' '));
  const id = input.id ? requireId(input.id, 'The profile id') : requireId(slug(profile.name), 'The profile name');
  const existing = await io.kv.get(keys.profile(id));
  if (existing && !input.id) throw new UserError(`A profile named "${existing.name}" already exists.`);
  // The quoted passage belongs to the document: kept while the link stays the same, dropped when it changes.
  if (existing?.source?.url && existing.source.url === profile.source.url && !profile.source.quote && existing.source.quote) {
    profile.source = { ...profile.source, quote: existing.source.quote, ...(existing.source.alsoListedIn ? { alsoListedIn: existing.source.alsoListedIn } : {}) };
  }
  // The procedure page is not a limit, so it is kept as it was; it is set with linkProcedurePage.
  const saved = { ...profile, id, procedurePage: existing?.procedurePage ?? null, version: (existing?.version ?? 0) + 1, updatedAt: io.now() };
  await io.kv.set(keys.profile(id), saved);
  return saved;
}

/** Creates a batch. Its budget is fixed from the profile at this moment; later profile edits do not move it. */
export async function createBatch(io, input) {
  const id = requireId(input.id, 'The batch id');
  if (await io.kv.get(keys.batch(id))) throw new UserError(`Batch ${id} already exists.`);
  const profile = await io.kv.get(keys.profile(String(input.productProfileId ?? '')));
  if (!profile) throw new UserError('Choose a product profile for the batch.');
  const priorMinutes = Number(input.priorMinutes ?? 0);
  if (!Number.isInteger(priorMinutes) || priorMinutes < 0) throw new UserError('Earlier warm time must be a whole number of minutes, zero or more.');
  const priorNote = String(input.priorNote ?? '').trim().slice(0, 300);
  if (priorMinutes > 0 && !priorNote) throw new UserError('Say where the earlier warm time comes from.');
  const value = input.value === '' || input.value == null ? null : Number(input.value);
  if (value !== null && !(Number.isFinite(value) && value >= 0)) throw new UserError('The batch value must be a number, zero or more.');
  const batch = { id, productProfileId: profile.id, profileVersion: profile.version, budgetMinutes: profile.budgetMinutes, priorMinutes, priorNote, value, createdAt: io.now() };
  await io.kv.set(keys.batch(id), batch);
  return batch;
}

const MAX_CHILDREN = 20;

/**
 * Splits a batch into sub-lots. Each sub-lot starts with the parent's warm time already used, so a part of a
 * batch can never have more budget left than the whole had. The parent takes no new files after the split.
 */
export async function splitBatch(io, { batchId, children, values = {} }) {
  const parent = await io.kv.get(keys.batch(requireId(batchId, 'The batch id')));
  if (!parent) throw new UserError(`Batch ${batchId} does not exist.`);
  if (parent.splitAt) throw new UserError(`Batch ${parent.id} was already split into ${parent.children.join(', ')}.`);
  const ids = [...new Set((Array.isArray(children) ? children : String(children ?? '').split(/[\s,]+/)).map((c) => String(c).trim()).filter(Boolean))];
  if (ids.length < 2 || ids.length > MAX_CHILDREN) throw new UserError(`Give between 2 and ${MAX_CHILDREN} sub-lot ids.`);
  ids.forEach((c) => requireId(c, 'A sub-lot id'));
  for (const c of ids) if (await io.kv.get(keys.batch(c))) throw new UserError(`Batch ${c} already exists.`);
  const entries = (await listValues(io.kv, `entry:${parent.id}:`)).sort((a, b) => a.appliedAt - b.appliedAt);
  const tab = tabOf(parent, entries);
  // An excursion that rounds to 0 minutes still counts as one, so a sub-lot starts with at least a minute.
  const inheritedMinutes = everWarm(parent, entries) ? Math.max(1, tab.usedMinutes) : 0;
  const at = io.now();
  const made = [];
  for (const c of ids) {
    const value = values[c] === '' || values[c] == null ? null : Number(values[c]);
    if (value !== null && !(Number.isFinite(value) && value >= 0)) throw new UserError(`The value of ${c} must be a number, zero or more.`);
    const child = {
      id: c, productProfileId: parent.productProfileId, profileVersion: parent.profileVersion, budgetMinutes: parent.budgetMinutes,
      priorMinutes: inheritedMinutes, priorNote: `Inherited from parent batch ${parent.id} when it was split (${entries.length} file${entries.length === 1 ? '' : 's'} on its tab).`,
      value, parentId: parent.id, createdAt: at,
    };
    made.push(child);
  }
  for (const child of made) await io.kv.set(keys.batch(child.id), child);
  await io.kv.set(keys.batch(parent.id), { ...parent, splitAt: at, children: ids });
  return { parent: parent.id, inheritedMinutes, children: made };
}

/** What the overview page shows about each route: its incidents, its usual cost and its corrective-action ticket. */
async function routeSummaries(io) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const rule = { ...REPEAT_DEFAULTS, ...settings.routeMemory };
  const routes = await routeStats(io);
  return Promise.all(routes.map(async (r) => {
    const { inWindow } = repeatFlag(r.incidents, rule);
    const corrective = await io.kv.get(keys.corrective(r.key));
    return {
      key: r.key, route: r.route, origin: r.origin, destination: r.destination, trips: r.trips.length, incidents: r.incidents.length,
      incidentsInWindow: inWindow.length, warmMinutes: r.warmMinutes, usualMinutes: r.recentTripMinutes.length >= MIN_TRIPS ? percentile75(r.recentTripMinutes) : null,
      sampleHistory: r.trips.some((t) => t.sample), corrective: corrective && { issueKey: corrective.issueKey, openedAt: corrective.openedAt },
      team: settings.routeTeams?.[r.key] ? { name: settings.routeTeams[r.key].name } : null,
    };
  }));
}

/** Saved JQL searches built on the indexed ticket property, so a list on the overview opens in Jira's own search. */
export const JQL_LINKS = [
  { label: 'Waiting for sign-off', jql: 'coldTabState = "under-assessment" ORDER BY created DESC' },
  { label: 'Recommended hold', jql: 'coldTabVerdict = hold ORDER BY created DESC' },
  { label: 'Recommended reject', jql: 'coldTabVerdict = reject ORDER BY created DESC' },
  { label: 'Data quality to review', jql: 'coldTabQuality in (review, suspect) ORDER BY created DESC' },
  { label: 'Overrides', jql: 'coldTabOverride = yes ORDER BY updated DESC' },
  { label: 'Under 2 hours left', jql: 'coldTabMinutesLeft < 120 ORDER BY coldTabMinutesLeft ASC' },
  { label: 'Released, outcome not recorded', jql: 'coldTabDecision = released AND coldTabOutcome IS EMPTY ORDER BY updated DESC' },
];
const jqlHref = (jql) => `/issues/?jql=${encodeURIComponent(jql)}`;

/** First-run steps, each read from stored settings. */
async function onboarding(io, settings, counts) {
  const steps = [
    { key: 'profiles', label: 'Product profiles exist', done: counts.profiles > 0, where: 'Cold Tab settings, or Load sample data' },
    { key: 'batch', label: 'At least one batch is on a tab', done: counts.batches > 0, where: 'Batches tab below' },
    { key: 'file', label: 'A logger file has been assessed', done: counts.files > 0, where: 'Attach a CSV to a ticket linked to a batch' },
    { key: 'reports', label: 'A Confluence space is chosen for reports', done: Boolean(settings.reportSpaceId), where: 'Cold Tab settings' },
    { key: 'approver', label: 'An approver is set (procedure page or default)', done: Boolean(settings.defaultApprover?.accountId) || counts.procedurePages > 0, where: 'Cold Tab settings' },
  ];
  return { steps, done: steps.every((s) => s.done) };
}

/** Batches with their current tab, the profiles with their sources, routes and the saved-loss figure. */
export async function hubView(io) {
  const [profiles, batches, entries] = await Promise.all([listValues(io.kv, 'profile:'), listValues(io.kv, 'batch:'), listValues(io.kv, 'entry:')]);
  const settings = (await io.kv.get(keys.settings)) ?? {};
  // ponytail: reads every entry to build the list. Keep a per-batch summary once there are thousands.
  return {
    routes: await routeSummaries(io),
    routeRule: { ...REPEAT_DEFAULTS, ...settings.routeMemory },
    savedLoss: await savedLoss(io),
    impact: await impactView(io),
    dispatch: await dispatchPlan(io),
    worklist: await worklist(io),
    jql: JQL_LINKS.map((l) => ({ ...l, href: jqlHref(l.jql) })),
    onboarding: await onboarding(io, settings, { profiles: profiles.length, batches: batches.length, files: entries.length, procedurePages: profiles.filter((p) => p.procedurePage).length }),
    loggers: loggersOf(entries),
    profiles: profiles.sort((a, b) => a.name.localeCompare(b.name)),
    batches: batches.sort((a, b) => a.id.localeCompare(b.id)).map((batch) => {
      const mine = entries.filter((e) => e.batchId === batch.id).sort((a, b) => a.appliedAt - b.appliedAt);
      return {
        ...batch, tab: tabOf(batch, mine),
        history: mine.map((e) => ({ ticketKey: e.ticketKey, filename: e.filename, appliedAt: e.appliedAt, addedMinutes: e.tab.addedMinutes, balanceMinutes: e.tab.balanceMinutes, outcome: e.verdict.outcome })),
      };
    }),
  };
}

export async function adminView(io, { accountId } = {}) {
  await refreshRouteTeams(io);
  const settings = (await io.kv.get(keys.settings)) ?? {};
  return {
    routes: (await routeStats(io)).map((r) => ({ key: r.key, route: r.route, team: settings.routeTeams?.[r.key] ?? null })),
    // Teams the admin belongs to, from the Teamwork Graph. null when the lookup is not possible.
    myTeams: await myTeams(io, accountId),
    routeRule: { ...REPEAT_DEFAULTS, ...settings.routeMemory },
    blanketRule: { ...BLANKET_DEFAULT, ...settings.blanketRule },
    profiles: (await listValues(io.kv, 'profile:')).sort((a, b) => a.name.localeCompare(b.name)),
    projects: await io.jira.listProjects(),
    settings,
    feedUrl: await io.feedUrl(),
    hasSecret: Boolean(await io.kv.getSecret(keys.feedSecret)),
    // null means the app is not connected to Confluence on this site (or Confluence refused the call).
    spaces: await io.confluence.listSpaces().catch(() => null),
  };
}

/** Chooses the project in which customers report deliveries. New requests there are linked and answered automatically. */
export async function savePortalProject(io, projectKey) {
  const project = (await io.jira.listProjects()).find((p) => p.key === projectKey);
  if (!project) throw new UserError('Choose a project from the list.');
  const settings = { ...(await io.kv.get(keys.settings)), portalProjectKey: project.key, portalProjectName: project.name };
  await io.kv.set(keys.settings, settings);
  return settings;
}

/** How many incidents within how many days flag a route, and where corrective-action tickets are opened. */
export async function saveRouteMemory(io, { count, days, projectKey }) {
  const c = Number(count);
  const d = Number(days);
  if (!Number.isInteger(c) || c < 2 || c > 50) throw new UserError('The number of incidents must be a whole number from 2 to 50.');
  if (!Number.isInteger(d) || d < 1 || d > 730) throw new UserError('The number of days must be a whole number from 1 to 730.');
  let correctiveProjectKey;
  if (projectKey) {
    const project = (await io.jira.listProjects()).find((p) => p.key === projectKey);
    if (!project) throw new UserError('Choose a project from the list.');
    correctiveProjectKey = project.key;
  }
  const current = (await io.kv.get(keys.settings)) ?? {};
  const settings = { ...current, routeMemory: { count: c, days: d }, ...(correctiveProjectKey ? { correctiveProjectKey } : {}) };
  await io.kv.set(keys.settings, settings);
  return settings;
}

/** Chooses the Confluence space in which decision reports are saved. */
export async function saveReportSpace(io, spaceId) {
  const space = (await io.confluence.listSpaces()).find((s) => s.id === String(spaceId));
  if (!space) throw new UserError('Choose a Confluence space from the list.');
  const settings = { ...(await io.kv.get(keys.settings)), reportSpaceId: space.id, reportSpaceKey: space.key, reportSpaceName: space.name };
  await io.kv.set(keys.settings, settings);
  return settings;
}

/** Makes a new feed secret and returns it once. Only its presence is ever shown again. */
export async function rotateFeedSecret(io) {
  const secret = randomBytes(32).toString('base64url');
  await io.kv.setSecret(keys.feedSecret, secret);
  return secret;
}

async function issueTypeFor(io, projectKey) {
  const types = (await io.jira.issueTypes(projectKey)).filter((t) => !t.subtask);
  const type = types.find((t) => /deviation/i.test(t.name)) ?? types.find((t) => /task/i.test(t.name)) ?? types[0];
  if (!type) throw new UserError(`Project ${projectKey} has no issue type that can be created.`);
  return type;
}

/** Chooses the project in which the feed opens deviation tickets. */
export async function saveFeedProject(io, projectKey) {
  const type = await issueTypeFor(io, requireId(projectKey, 'The project key'));
  const settings = { ...(await io.kv.get(keys.settings)), feedProjectKey: projectKey, feedIssueTypeId: type.id, feedIssueTypeName: type.name };
  await io.kv.set(keys.settings, settings);
  return settings;
}

/** Loads the sample profiles, batches, route history and ready-made tickets. Running it again adds only what an upgrade brought. */
export async function loadSamples(io, projectKey) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  // Profiles, batches and route history are topped up on every run, so an install that loaded samples
  // before an upgrade still gets what the upgrade added. Each ticket is only ever created once.
  for (const profile of [...SAMPLE_PROFILES, ...REFERENCE_PROFILES]) {
    if (!(await io.kv.get(keys.profile(profile.id)))) await io.kv.set(keys.profile(profile.id), { ...profile, version: 1, updatedAt: io.now() });
  }
  for (const batch of SAMPLE_BATCHES) {
    if (!(await io.kv.get(keys.batch(batch.id)))) await createBatch(io, batch);
  }
  for (const trip of SAMPLE_ROUTE_HISTORY) {
    if (!(await io.kv.get(keys.shipment(trip.id)))) await io.kv.set(keys.shipment(trip.id), { ...trip, updatedAt: io.now() });
  }
  await saveShipmentLegs(io, SAMPLE_SHIPMENT.id, SAMPLE_SHIPMENT.legs, { origin: SAMPLE_SHIPMENT.origin, destination: SAMPLE_SHIPMENT.destination, source: 'sample' });
  // Files from an install that loaded samples before serials were kept get theirs now.
  for (const sample of SAMPLE_CASES) {
    for (const entry of (await listValues(io.kv, `entry:${sample.batchId}:`)).filter((e) => e.source === 'sample' && e.filename === sample.filename && !e.logger)) {
      await io.kv.set(keys.entry(entry.batchId, entry.fileHash), { ...entry, logger: sample.logger });
    }
  }
  const issueKeys = [...(settings.sample?.issueKeys ?? [])];
  if (issueKeys.length >= SAMPLE_CASES.length) return settings.sample;
  const type = await issueTypeFor(io, requireId(projectKey, 'The project key'));

  // Progress is saved after each step, so a run that dies resumes on the ticket it had made instead of making another.
  const progress = async (extra = {}) => {
    const sample = { issueKeys: [...issueKeys], projectKey, loadedAt: io.now(), ...extra };
    await io.kv.set(keys.settings, { ...(await io.kv.get(keys.settings)), sample });
    return sample;
  };
  let { pending } = settings.sample ?? {};
  let done;
  for (const sample of SAMPLE_CASES.slice(issueKeys.length)) {
    const issue = pending ?? await io.jira.createIssue({ projectKey, issueTypeId: type.id, summary: sample.summary, description: `${sample.description} This ticket and its data are sample data.` });
    await progress({ pending: { id: issue.id, key: issue.key } });
    pending = null;
    const ticket = await getTicket(io, issue);
    let [attachmentId = null] = Object.keys(ticket.seen);
    if (!ticket.batchId) {
      try {
        attachmentId = await io.jira.attach(issue.key, sample.filename, sample.csv);
      } catch (error) {
        // The sample is still assessed from the same bytes; only the downloadable copy is missing.
        console.warn(`Cold Tab: could not attach ${sample.filename} to ${issue.key}: ${error.message}`);
      }
    }
    await io.kv.set(keys.ticket(issue.id), { ...ticket, batchId: sample.batchId, shipmentId: sample.shipmentId ?? null, seen: attachmentId ? { [attachmentId]: 'sample' } : {} });
    await assessData(io, issue, { source: 'sample', filename: sample.filename, attachmentId, bytes: Buffer.from(sample.csv), logger: sample.logger });
    issueKeys.push(issue.key);
    done = await progress();
  }
  return done;
}
