// Forge entry points: three resolvers (one per screen), the attachment trigger and the feed web trigger.
import Resolver from '@forge/resolver';
import { adminView, createBatch, hubView, loadSamples, rotateFeedSecret, saveFeedProject, savePortalProject, saveProfile, saveReportSpace } from './core/admin.js';
import { handleFeed } from './core/feed.js';
import { linkTicket, panelView, processCreated, processIssue, publishReport, recalculateTicket, saveTicketLegs, signOff } from './core/intake.js';
import { UserError } from './core/store.js';
import { assessExcursion, getLotBudget, laneRisk } from './core/tools.js';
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

const panelResolver = new Resolver();
panelResolver.define('view', safely(({ context }) => panelView(io, issueOf(context))));
panelResolver.define('link', safely(async ({ payload, context }) => {
  await linkTicket(io, issueOf(context), payload);
  return panelView(io, issueOf(context));
}));
panelResolver.define('saveLegs', safely(async ({ payload, context }) => {
  await saveTicketLegs(io, issueOf(context), payload.legs);
  return panelView(io, issueOf(context));
}));
panelResolver.define('signOff', safely(async ({ payload, context }) => {
  await signOff(io, issueOf(context), context.accountId, payload);
  return panelView(io, issueOf(context));
}));
panelResolver.define('refresh', safely(async ({ context }) => {
  await processIssue(io, issueOf(context).key);
  return panelView(io, issueOf(context));
}));
panelResolver.define('recalculate', safely(async ({ context }) => {
  await recalculateTicket(io, issueOf(context));
  return panelView(io, issueOf(context));
}));
panelResolver.define('publishReport', safely(async ({ context }) => {
  await publishReport(io, issueOf(context));
  return panelView(io, issueOf(context));
}));
export const panel = panelResolver.getDefinitions();

const hubResolver = new Resolver();
hubResolver.define('view', safely(({ context }) => (only('jira:globalPage', context), hubView(io))));
hubResolver.define('createBatch', safely(async ({ payload, context }) => {
  only('jira:globalPage', context);
  await createBatch(io, payload);
  return hubView(io);
}));
export const hub = hubResolver.getDefinitions();

// The admin page is shown to Jira admins only, and this resolver is referenced by that page alone.
const adminResolver = new Resolver();
const asAdmin = (handler) => safely((request) => (only('jira:adminPage', request.context), handler(request)));
adminResolver.define('view', asAdmin(() => adminView(io)));
adminResolver.define('saveProfile', asAdmin(async ({ payload }) => (await saveProfile(io, payload), adminView(io))));
adminResolver.define('saveFeedProject', asAdmin(async ({ payload }) => (await saveFeedProject(io, payload.projectKey), adminView(io))));
adminResolver.define('savePortalProject', asAdmin(async ({ payload }) => (await savePortalProject(io, payload.projectKey), adminView(io))));
adminResolver.define('saveReportSpace', asAdmin(async ({ payload }) => (await saveReportSpace(io, payload.spaceId), adminView(io))));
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

/** The feed. Responses are fixed in the manifest, so no stored data can leave through this door. */
export async function feed(request) {
  try {
    return { outputKey: await handleFeed(io, request) };
  } catch (error) {
    console.error('Cold Tab feed failure:', error);
    return { outputKey: 'error' };
  }
}
