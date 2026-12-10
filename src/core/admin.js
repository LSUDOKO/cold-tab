// Profiles, batches, feed settings and sample data.
import { randomBytes } from 'node:crypto';
import { validateProfile } from '../engine/index.js';
import { assessData, getTicket, saveShipmentLegs, tabOf } from './intake.js';
import { SAMPLE_BATCHES, SAMPLE_CASES, SAMPLE_PROFILES, SAMPLE_SHIPMENT } from './sample.js';
import { keys, listValues, requireId, UserError } from './store.js';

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
    source: { kind: input.source?.kind, title: String(input.source?.title ?? '').trim(), url: String(input.source?.url ?? '').trim() },
  };
  const errors = validateProfile(profile);
  if (errors.length) throw new UserError(errors.join(' '));
  const id = input.id ? requireId(input.id, 'The profile id') : requireId(slug(profile.name), 'The profile name');
  const existing = await io.kv.get(keys.profile(id));
  if (existing && !input.id) throw new UserError(`A profile named "${existing.name}" already exists.`);
  const saved = { ...profile, id, version: (existing?.version ?? 0) + 1, updatedAt: io.now() };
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
  const batch = { id, productProfileId: profile.id, profileVersion: profile.version, budgetMinutes: profile.budgetMinutes, priorMinutes, priorNote, createdAt: io.now() };
  await io.kv.set(keys.batch(id), batch);
  return batch;
}

/** Batches with their current tab, and the profiles with their sources. */
export async function hubView(io) {
  const [profiles, batches, entries] = await Promise.all([listValues(io.kv, 'profile:'), listValues(io.kv, 'batch:'), listValues(io.kv, 'entry:')]);
  // ponytail: reads every entry to build the list. Keep a per-batch summary once there are thousands.
  return {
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

export async function adminView(io) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  return {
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

/** Loads the three sample profiles, three batches and three ready-made tickets. Running it again adds nothing. */
export async function loadSamples(io, projectKey) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  if (settings.sample?.issueKeys) return settings.sample;
  const type = await issueTypeFor(io, requireId(projectKey, 'The project key'));

  for (const profile of SAMPLE_PROFILES) {
    if (!(await io.kv.get(keys.profile(profile.id)))) await io.kv.set(keys.profile(profile.id), { ...profile, version: 1, updatedAt: io.now() });
  }
  for (const batch of SAMPLE_BATCHES) {
    if (!(await io.kv.get(keys.batch(batch.id)))) await createBatch(io, batch);
  }
  await saveShipmentLegs(io, SAMPLE_SHIPMENT.id, SAMPLE_SHIPMENT.legs, { origin: SAMPLE_SHIPMENT.origin, destination: SAMPLE_SHIPMENT.destination, source: 'sample' });

  const issueKeys = [];
  for (const sample of SAMPLE_CASES) {
    const issue = await io.jira.createIssue({ projectKey, issueTypeId: type.id, summary: sample.summary, description: `${sample.description} This ticket and its data are sample data.` });
    const ticket = await getTicket(io, issue);
    let attachmentId = null;
    try {
      attachmentId = await io.jira.attach(issue.key, sample.filename, sample.csv);
    } catch (error) {
      // The sample is still assessed from the same bytes; only the downloadable copy is missing.
      console.warn(`Cold Tab: could not attach ${sample.filename} to ${issue.key}: ${error.message}`);
    }
    await io.kv.set(keys.ticket(issue.id), { ...ticket, batchId: sample.batchId, shipmentId: sample.shipmentId ?? null, seen: attachmentId ? { [attachmentId]: 'sample' } : {} });
    await assessData(io, issue, { source: 'sample', filename: sample.filename, attachmentId, bytes: Buffer.from(sample.csv) });
    issueKeys.push(issue.key);
  }
  const sample = { issueKeys, projectKey, loadedAt: io.now() };
  await io.kv.set(keys.settings, { ...settings, sample });
  return sample;
}
