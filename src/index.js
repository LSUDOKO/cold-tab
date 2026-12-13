// Forge entry points: three resolvers (one per screen), the attachment trigger and the feed web trigger.
import Resolver from '@forge/resolver';
import { adminView, createBatch, hubView, loadSamples, rotateFeedSecret, saveFeedProject, savePortalProject, saveProfile, saveReportSpace, saveRouteMemory } from './core/admin.js';
import { handleFeed } from './core/feed.js';
import { ensureApprover, goalsFor, linkProcedurePage, saveDefaultApprover, saveRouteTeam } from './core/graph.js';
import { createClaimPack, linkTicket, panelView, processCreated, processIssue, publishReport, recalculateTicket, saveTicketLegs, signOff } from './core/intake.js';
import { preShipCheck } from './core/routes.js';
import { draftGoalUpdate, saveSavingsSettings } from './core/savings.js';
import { UserError } from './core/store.js';
import { assessExcursion, getLotBudget, laneRisk, preShip } from './core/tools.js';
import { EngineError } from './engine/index.js';
import { io } from './forge-io.js';

/** Problems the user can fix are returned as { error }. Anything else is logged and kept vague. */
const safely = (handler) => async (request) => {
  try {
    return (await handler(request)) ?? { ok: true };
  } catch (error) {
    if (error instanceof UserError || error instanceof EngineError) return { error: error.message };
    console.error('Cold Tab failure:', error);
    return { error: 'Something went wrong. Try again; if it keeps happening, contact your Jira admin.' };
  }
};

/** Each resolver only answers the screen it belongs to. The issue comes from Forge, never from the browser. */
const only = (type, context) => {
  if (context.extension?.type !== type) throw new UserError('This action is not available here.');
};
const issueOf = (context) => {
  only('jira:issuePanel', context);
  const { id, key } = context.extension.issue ?? {};
  if (!id || !key) throw new UserError('This panel must be opened on a work item.');
  return { id: String(id), key };
};

/**
 * The panel's view. The Teamwork Graph can only be read as a user, so the approver and goal lookups happen
 * here, while someone has the ticket open, and never in the trigger. A failed lookup never hides the verdict.
 */
async function panelScreen(context) {
  const issue = issueOf(context);
  const graph = { cloudId: context.cloudId };
  await ensureApprover(io, issue, graph).catch((error) => console.error('Cold Tab approver lookup failure:', error));
  const view = await panelView(io, issue);
  if (!view.linked) return view;
  const goals = await goalsFor(io, issue, graph);
  const goalUpdate = await draftGoalUpdate(io, view.ticket, goals.goals).catch((error) => {
    console.error('Cold Tab goal update failure:', error);
    return null;
  });
  return { ...view, goals, goalUpdate };
}

const panelResolver = new Resolver();
panelResolver.define('view', safely(({ context }) => panelScreen(context)));
panelResolver.define('link', safely(async ({ payload, context }) => {
  await linkTicket(io, issueOf(context), payload);
  return panelScreen(context);
}));
panelResolver.define('saveLegs', safely(async ({ payload, context }) => {
  await saveTicketLegs(io, issueOf(context), payload.legs, { origin: payload.origin, destination: payload.destination });
  return panelScreen(context);
}));
panelResolver.define('claimPack', safely(async ({ context }) => {
  await createClaimPack(io, issueOf(context));
  return panelScreen(context);
}));
panelResolver.define('signOff', safely(async ({ payload, context }) => {
  // Look the approver up first, so a ticket whose file arrived since the panel opened is checked against the right person.
  await ensureApprover(io, issueOf(context), { cloudId: context.cloudId });
  await signOff(io, issueOf(context), context.accountId, payload);
  return panelScreen(context);
}));
panelResolver.define('refresh', safely(async ({ context }) => {
  await processIssue(io, issueOf(context).key, { retryClaimed: true });
  return panelScreen(context);
}));
panelResolver.define('recalculate', safely(async ({ context }) => {
  await recalculateTicket(io, issueOf(context));
  return panelScreen(context);
}));
panelResolver.define('publishReport', safely(async ({ context }) => {
  await publishReport(io, issueOf(context));
  return panelScreen(context);
}));
export const panel = panelResolver.getDefinitions();

const hubResolver = new Resolver();
hubResolver.define('view', safely(({ context }) => (only('jira:globalPage', context), hubView(io))));
hubResolver.define('createBatch', safely(async ({ payload, context }) => {
  only('jira:globalPage', context);
  await createBatch(io, payload);
  return hubView(io);
}));
// Answers with the check alone; the screen keeps its view.
hubResolver.define('preShip', safely(({ payload, context }) => (only('jira:globalPage', context), preShipCheck(io, { batchId: payload.batchId, routeKey: payload.routeKey }))));
export const hub = hubResolver.getDefinitions();

// The admin page is shown to Jira admins only, and this resolver is referenced by that page alone.
const adminResolver = new Resolver();
const asAdmin = (handler) => safely((request) => (only('jira:adminPage', request.context), handler(request)));
/** Saves, then answers with the fresh settings view. The admin's own teams come from the graph, as the admin. */
const adminSave = (save) => asAdmin(async ({ payload, context }) => (await save(payload, context), adminView(io, { accountId: context.accountId })));
adminResolver.define('view', asAdmin(({ context }) => adminView(io, { accountId: context.accountId })));
adminResolver.define('saveProfile', adminSave((p) => saveProfile(io, p)));
adminResolver.define('saveFeedProject', adminSave((p) => saveFeedProject(io, p.projectKey)));
adminResolver.define('savePortalProject', adminSave((p) => savePortalProject(io, p.projectKey)));
adminResolver.define('saveReportSpace', adminSave((p) => saveReportSpace(io, p.spaceId)));
adminResolver.define('linkProcedurePage', adminSave((p) => linkProcedurePage(io, p)));
adminResolver.define('saveDefaultApprover', adminSave((p) => saveDefaultApprover(io, p.user)));
adminResolver.define('saveRouteMemory', adminSave((p) => saveRouteMemory(io, p)));
adminResolver.define('saveRouteTeam', adminSave((p, context) => saveRouteTeam(io, p, { accountId: context.accountId })));
adminResolver.define('saveSavings', adminSave((p) => saveSavingsSettings(io, p)));
adminResolver.define('rotateSecret', asAdmin(async () => ({ secret: await rotateFeedSecret(io) })));
adminResolver.define('loadSamples', asAdmin(async ({ payload }) => ({ sample: await loadSamples(io, payload.projectKey) })));
export const admin = adminResolver.getDefinitions();

/** Runs when a work item is created or changes. Only customer requests and attachment changes on linked tickets lead to any work. */
export async function onIssueUpdated(event) {
  if (event.eventType === 'avi:jira:created:issue') return void (await processCreated(io, event.issue.key));
  const items = event.changelog?.items;
  if (items && !items.some((item) => /^attachment$/i.test(item.field ?? item.fieldId ?? ''))) return;
  await processIssue(io, event.issue.key);
}

// Tools for Rovo agents and MCP clients. They only read. Inputs come from a language model, so each tool checks them itself.
const tool = (run) => async (payload) => {
  try {
    return await run(payload ?? {});
  } catch (error) {
    console.error('Cold Tab tool failure:', error);
    return { found: false, message: 'Cold Tab could not answer this. Try again; if it keeps happening, contact your Jira admin.' };
  }
};
export const assessExcursionTool = tool((p) => assessExcursion(io, { issueKey: p.issueKey || p.context?.jira?.issueKey }));
export const lotBudgetTool = tool((p) => getLotBudget(io, { batchId: p.batchId }));
export const laneRiskTool = tool((p) => laneRisk(io, { origin: p.origin, destination: p.destination }));
export const preShipTool = tool((p) => preShip(io, { batchId: p.batchId, origin: p.origin, destination: p.destination }));

/** The feed. Responses are fixed in the manifest, so no stored data can leave through this door. */
export async function feed(request) {
  try {
    return { outputKey: await handleFeed(io, request) };
  } catch (error) {
    console.error('Cold Tab feed failure:', error);
    return { outputKey: 'error' };
  }
}
