// Teamwork Graph lookups: who approves a ticket, and which goal it supports.
// The graph is only read as the person who opened the screen, so these run from the panel, never from a trigger.
import { getTicket, latestFor, saveTicket } from './intake.js';
import { routeStats } from './routes.js';
import { entriesOf, keys, UserError } from './store.js';

const ACCOUNT_ID = /^[A-Za-z0-9:_-]{1,128}$/;
const GRAPH_LOG_SIZE = 50;

/** What each graph query is for, shown in the admin section "What Cold Tab reads". */
export const GRAPH_READS = [
  { query: 'confluencePageOwners', scope: 'read:graph:page:confluence, read:graph:user:atlassian', why: 'The owner of a product\'s procedure page becomes the approver and assignee of its tickets.', when: 'When someone opens a ticket whose file has no approver yet' },
  { query: 'jiraWorkItemGoals', scope: 'read:graph:issue:jira, read:graph:goal:atlassian', why: 'The goal a ticket supports is shown, and a saved batch is counted towards it.', when: 'Each time the ticket panel opens' },
  { query: 'atlassianUserInTeams', scope: 'read:graph:team:atlassian, read:graph:user:atlassian', why: 'An admin picks the team that owns a route from the teams they belong to.', when: 'When an admin opens Cold Tab settings' },
  { query: 'atlassianTeamMembers', scope: 'read:graph:team:atlassian, read:graph:user:atlassian', why: 'The first assignable member of a route\'s team gets its corrective-action ticket.', when: 'When an admin saves a route team, and hourly while settings are open' },
];

/** Runs one graph read and keeps a short record of it: what was asked, why, whether it worked and how much came back. */
async function readGraph(io, { query, purpose, subject }, run) {
  const at = io.now();
  let ok = false;
  let count = null;
  let error = null;
  try {
    const result = await run();
    ok = true;
    count = Array.isArray(result) ? result.length : null;
    return result;
  } catch (e) {
    error = String(e.message ?? e).slice(0, 160);
    throw e;
  } finally {
    const log = (await io.kv.get(keys.graphLog).catch(() => null)) ?? [];
    log.push({ query, purpose, subject, at, ok, count, error });
    await io.kv.set(keys.graphLog, log.slice(-GRAPH_LOG_SIZE)).catch(() => {});
  }
}

/** The last graph reads, newest first. */
export const graphLog = async (io) => [...((await io.kv.get(keys.graphLog)) ?? [])].reverse();

/** A Confluence page link, a "?pageId=" link or a bare page id, as the numeric page id. */
export function pageIdOf(input) {
  const text = String(input ?? '').trim();
  const match = /^\d{1,20}$/.exec(text) ?? /\/pages\/(\d{1,20})(?:[/?#]|$)/.exec(text) ?? /[?&]pageId=(\d{1,20})/.exec(text);
  if (!match) throw new UserError('Paste the link to a Confluence page, for example https://your-site.atlassian.net/wiki/spaces/QA/pages/123456/Procedure.');
  return match[1] ?? match[0];
}

/** Links a product profile to its procedure page, or removes the link when `page` is empty. Does not change the profile version: no limit moves. */
export async function linkProcedurePage(io, { profileId, page }) {
  const profile = await io.kv.get(keys.profile(String(profileId ?? '')));
  if (!profile) throw new UserError('Choose a product profile.');
  let procedurePage = null;
  if (String(page ?? '').trim()) {
    const id = pageIdOf(page);
    try {
      procedurePage = await io.confluence.getPage(id);
    } catch (error) {
      console.warn(`Cold Tab: could not read Confluence page ${id}: ${error.message}`);
      throw new UserError(`Cold Tab could not open Confluence page ${id}. Check the link, and that Cold Tab is connected to Confluence on this site.`);
    }
  }
  const saved = { ...profile, procedurePage };
  await io.kv.set(keys.profile(profile.id), saved);
  return saved;
}

/** The fallback approver for when the graph names nobody. `null` removes it. */
export async function saveDefaultApprover(io, user) {
  const accountId = user?.accountId ? String(user.accountId) : null;
  if (accountId && !ACCOUNT_ID.test(accountId)) throw new UserError('Choose a person from the list.');
  const settings = { ...(await io.kv.get(keys.settings)), defaultApprover: accountId ? { accountId, name: user.name ? String(user.name).slice(0, 120) : null } : null };
  await io.kv.set(keys.settings, settings);
  return settings;
}

const sameApprover = (a, b) => a?.accountId === b?.accountId && a?.source === b?.source;

function approverComment(approver, profile) {
  const who = approver.name ?? 'the person below';
  if (approver.source === 'page-owner') {
    return [`Cold Tab set the approver to ${who}, the owner of the procedure page for ${profile.name}, found in the Teamwork Graph. Only they or the default approver can sign off.`, { text: approver.page.title, href: approver.page.url }];
  }
  if (approver.source === 'default') {
    return [`${approver.note} Cold Tab set the approver to the default approver chosen in Cold Tab settings${approver.name ? ` (${approver.name})` : ''}.`];
  }
  return [`${approver.note} No default approver is set in Cold Tab settings, so anyone who can edit this ticket may sign off.`];
}

/**
 * Works out who approves the ticket's latest file, once per file and admin choice, and assigns the ticket to them.
 * Order: the owner of the product's procedure page, then the default approver, then nobody in particular.
 * A failed lookup falls back for now and is tried again on the next call; an empty one is kept.
 */
export async function ensureApprover(io, issue, { cloudId } = {}) {
  const ticket = await getTicket(io, issue);
  if (!ticket.batchId) return null;
  const latest = latestFor(await entriesOf(io.kv, ticket.batchId), issue.id);
  // No file means nothing to approve; a recorded decision means the approver has done their part.
  if (!latest || ticket.signoff) return ticket.approver ?? null;

  const batch = await io.kv.get(keys.batch(ticket.batchId));
  const profile = (batch && (await io.kv.get(keys.profile(batch.productProfileId)))) ?? latest.profile;
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const page = profile.procedurePage ?? null;
  // What an admin chose: the linked page and the default approver. An open ticket is worked out again when
  // either changes, so linking a page after the ticket was opened is not ignored. A new owner of the same
  // page still only applies from the next ticket.
  const basis = `${page?.id ?? ''}|${settings.defaultApprover?.accountId ?? ''}`;
  if (ticket.approver?.fileHash === latest.fileHash && !ticket.approver.retry && ticket.approver.basis === basis) return ticket.approver;
  let owner = null;
  let note = null;
  let retry = false;
  if (!page) {
    note = `No procedure page is linked to ${profile.name}.`;
  } else if (!cloudId) {
    note = `The owner of the procedure page "${page.title}" could not be looked up here.`;
    retry = true;
  } else {
    try {
      [owner = null] = await readGraph(io, { query: 'confluencePageOwners', purpose: 'approver', subject: `${issue.key}: page ${page.id}` }, () => io.graph.pageOwners(cloudId, page.id));
      if (!owner) note = `The Teamwork Graph returned no owner for the procedure page "${page.title}" (it only returns what the person viewing the ticket may see).`;
    } catch (error) {
      console.warn(`Cold Tab: owner lookup for page ${page.id} failed: ${error.message}`);
      note = `The Teamwork Graph lookup for the procedure page "${page.title}" failed. It is tried again when the ticket is next opened.`;
      retry = true;
    }
  }
  const fallback = settings.defaultApprover?.accountId ? { ...settings.defaultApprover, source: 'default' } : { accountId: null, name: null, source: 'none' };
  const approver = {
    ...(owner ? { accountId: owner.accountId, name: owner.name, source: 'page-owner' } : fallback),
    page, note, retry, basis, fileHash: latest.fileHash, at: io.now(),
  };
  const changed = !sameApprover(approver, ticket.approver);
  await saveTicket(io, { ...ticket, approver });
  if (changed) {
    if (approver.accountId) {
      await io.jira.assign(issue.key, approver.accountId).catch((error) => console.warn(`Cold Tab: could not assign ${issue.key}: ${error.message}`));
    }
    await io.jira.comment(issue.key, ...approverComment(approver, profile));
  }
  return approver;
}

const TEAM_REFRESH_MS = 3600000;

/** Teams the person belongs to, as { id, name }. null when the graph cannot be asked. Never throws. */
export async function myTeams(io, accountId) {
  if (!accountId) return null;
  try {
    return await readGraph(io, { query: 'atlassianUserInTeams', purpose: 'route team choices', subject: 'the signed-in admin' }, () => io.graph.userTeams(accountId));
  } catch (error) {
    console.warn(`Cold Tab: team lookup failed: ${error.message}`);
    return null;
  }
}

/**
 * Chooses the Atlassian team that owns a route; `teamId: null` removes it. The members are read from the
 * Teamwork Graph now, while an admin is signed in, because the corrective-action ticket is opened later by a
 * trigger that cannot ask the graph. The first member Jira accepts as an assignee gets that ticket.
 */
export async function saveRouteTeam(io, { routeKey, teamId }, { accountId } = {}) {
  const key = String(routeKey ?? '');
  if (!(await routeStats(io)).some((r) => r.key === key)) throw new UserError('Choose a route from the list.');
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const routeTeams = { ...settings.routeTeams };
  if (!teamId) {
    delete routeTeams[key];
  } else {
    const team = (await myTeams(io, accountId))?.find((t) => t.id === teamId);
    if (!team) throw new UserError('Choose one of your teams from the list.');
    let members;
    try {
      members = await readGraph(io, { query: 'atlassianTeamMembers', purpose: 'route team', subject: team.name }, () => io.graph.teamMembers(team.id));
    } catch (error) {
      console.warn(`Cold Tab: member lookup for ${team.id} failed: ${error.message}`);
      throw new UserError('The members of that team could not be read from the Teamwork Graph. Try again.');
    }
    routeTeams[key] = { id: team.id, name: team.name, members, checkedAt: io.now() };
  }
  const saved = { ...settings, routeTeams };
  await io.kv.set(keys.settings, saved);
  return saved;
}

/** Re-reads the members of each route team that was last read more than an hour ago. A failure keeps the old list. */
export async function refreshRouteTeams(io) {
  const settings = (await io.kv.get(keys.settings)) ?? {};
  const stale = Object.entries(settings.routeTeams ?? {}).filter(([, t]) => io.now() - (t.checkedAt ?? 0) > TEAM_REFRESH_MS);
  if (!stale.length) return;
  const routeTeams = { ...settings.routeTeams };
  for (const [key, team] of stale) {
    try {
      routeTeams[key] = { ...team, members: await readGraph(io, { query: 'atlassianTeamMembers', purpose: 'route team refresh', subject: team.name }, () => io.graph.teamMembers(team.id)), checkedAt: io.now() };
    } catch (error) {
      console.warn(`Cold Tab: member refresh for ${team.id} failed: ${error.message}`);
    }
  }
  await io.kv.set(keys.settings, { ...(await io.kv.get(keys.settings)), routeTeams });
}

/** Goals linked to the ticket. Never throws: a missing goal must not hide the verdict. */
export async function goalsFor(io, issue, { cloudId } = {}) {
  if (!cloudId) return { goals: null, note: 'Linked goals could not be looked up here.' };
  try {
    return { goals: await readGraph(io, { query: 'jiraWorkItemGoals', purpose: 'goal', subject: issue.key }, () => io.graph.workItemGoals(cloudId, issue.id)), note: null, source: 'Teamwork Graph: jiraWorkItemGoals' };
  } catch (error) {
    console.warn(`Cold Tab: goal lookup for ${issue.key} failed: ${error.message}`);
    return { goals: null, note: 'Linked goals could not be read from the Teamwork Graph.' };
  }
}
