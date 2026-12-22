// The only file that talks to Forge storage and the Jira and Confluence REST APIs. Everything else receives `io`.
import { asApp, asUser, route, webTrigger } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';

const PROPERTY_KEY = 'coldtab';
const PAGE = 20; // values read side by side
const LIST_PAGE = 100; // the most one Forge storage query returns

async function jira(path, options = {}) {
  const response = await asApp().requestJira(path, {
    ...options,
    headers: { Accept: 'application/json', ...(options.body && typeof options.body === 'string' ? { 'Content-Type': 'application/json' } : {}), ...options.headers },
  });
  if (!response.ok) {
    throw new Error(`Jira ${options.method ?? 'GET'} request failed with status ${response.status}`);
  }
  return response;
}

const json = async (path, options) => (await jira(path, options)).json();
const send = (path, method, body) => jira(path, { method, body: JSON.stringify(body) });
/** All text inside an Atlassian document, in reading order. */
const plainText = (node) => (node ? `${node.text ?? ''}${(node.content ?? []).map(plainText).join(' ')}` : '');

// In a service project a comment is shown to the customer unless it carries this property. It does nothing elsewhere.
const INTERNAL = [{ key: 'sd.public.comment', value: { internal: true } }];

const adf = (text, link) => ({
  type: 'doc', version: 1,
  content: [{ type: 'paragraph', content: [{ type: 'text', text }, ...(link ? [{ type: 'text', text: ' ' }, { type: 'text', text: link.text, marks: [{ type: 'link', attrs: { href: link.href } }] }] : [])] }],
});

async function confluence(path, options = {}) {
  const response = await asApp().requestConfluence(path, {
    ...options,
    headers: { Accept: 'application/json', ...(options.body ? { 'Content-Type': 'application/json' } : {}) },
  });
  if (!response.ok) throw new Error(`Confluence ${options.method ?? 'GET'} request failed with status ${response.status}`);
  return response.json();
}

/**
 * Teamwork Graph curated queries. The API is only offered as the user (not as the app), so every answer is
 * filtered by what the person who opened the screen may see. Throws on any failure; callers fall back.
 */
async function teamworkGraph(query, variables) {
  const response = await asUser().requestTeamworkGraph(query, variables);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) throw new Error(`Teamwork Graph request failed with status ${response.status}`);
  if (body.errors?.length) throw new Error(`Teamwork Graph: ${body.errors.map((e) => e.message).join('; ')}`);
  return body.data ?? {};
}
const nodesOf = (connection) => (connection?.edges ?? []).map((edge) => edge?.node).filter(Boolean);

const PAGE_OWNERS = `query coldTab_pageOwners($id: ID!) {
  confluencePageOwners(id: $id, first: 5) { edges { node { __typename ... on AtlassianUser { id accountId name } } } }
}`;
const WORK_ITEM_GOALS = `query coldTab_workItemGoals($id: ID!) {
  jiraWorkItemGoals(id: $id, first: 5) { edges { node { __typename ... on AtlassianGoal { id key name url } } } }
}`;

const USER_TEAMS = `query coldTab_userTeams($userId: ID!) {
  atlassianUserInTeams(userId: $userId, first: 25) { edges { node { __typename ... on AtlassianTeam { id displayName } } } }
}`;
const TEAM_MEMBERS = `query coldTab_teamMembers($teamAri: ID!) {
  atlassianTeamMembers(teamAri: $teamAri, first: 25) { edges { node { __typename ... on AtlassianUser { id accountId name } } } }
}`;
const userOf = (n) => ({ accountId: n.accountId ?? String(n.id ?? '').split('/').pop(), name: n.name ?? null });

let jiraBaseUrl;

export const io = {
  now: () => Date.now(),
  feedUrl: () => webTrigger.getUrl('coldtab-feed'),

  kv: {
    get: (key) => kvs.get(key),
    set: (key, value) => kvs.set(key, value),
    async getMany(keys) {
      const values = [];
      for (let start = 0; start < keys.length; start += PAGE) {
        values.push(...await Promise.all(keys.slice(start, start + PAGE).map((key) => kvs.get(key))));
      }
      return values;
    },
    async commit(items) {
      const transaction = kvs.transact();
      for (const [key, value] of items) transaction.set(key, value);
      await transaction.execute();
    },
    async tryLock(key) {
      try {
        // Longer than a synchronous Forge invocation. Normal completion releases it immediately.
        await kvs.set(key, true, { keyPolicy: 'FAIL_IF_EXISTS', ttl: { unit: 'MINUTES', value: 2 } });
        return true;
      } catch (error) {
        if (await kvs.get(key)) return false;
        throw error;
      }
    },
    delete: (key) => kvs.delete(key),
    getSecret: (key) => kvs.getSecret(key),
    setSecret: (key, value) => kvs.setSecret(key, value),
    async list(prefix) {
      const items = [];
      let cursor;
      do {
        let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(LIST_PAGE);
        if (cursor) query = query.cursor(cursor);
        const page = await query.getMany();
        items.push(...page.results);
        cursor = page.nextCursor;
      } while (cursor);
      return items;
    },
  },

  jira: {
    async getIssue(key) {
      const issue = await json(route`/rest/api/3/issue/${key}?fields=summary,attachment,description,project,status`);
      return {
        id: issue.id,
        key: issue.key,
        statusCategory: issue.fields.status?.statusCategory?.key ?? null, // 'new', 'indeterminate' or 'done'
        summary: issue.fields.summary,
        description: plainText(issue.fields.description).trim(),
        projectKey: issue.fields.project.key,
        attachments: (issue.fields.attachment ?? []).map((a) => ({ id: a.id, filename: a.filename, size: a.size })),
      };
    },
    /** Whether the person who made this call may see the ticket. Any failure counts as no. */
    async visibleToUser(key) {
      try {
        return (await asUser().requestJira(route`/rest/api/3/issue/${key}?fields=summary`, { headers: { Accept: 'application/json' } })).ok;
      } catch {
        return false;
      }
    },
    async canEdit(key) {
      try {
        const response = await asUser().requestJira(route`/rest/api/3/mypermissions?issueKey=${key}&permissions=EDIT_ISSUES`, { headers: { Accept: 'application/json' } });
        return response.ok && (await response.json()).permissions?.EDIT_ISSUES?.havePermission === true;
      } catch {
        return false;
      }
    },
    async isAdmin() {
      try {
        const response = await asUser().requestJira(route`/rest/api/3/mypermissions?permissions=ADMINISTER`, { headers: { Accept: 'application/json' } });
        return response.ok && (await response.json()).permissions?.ADMINISTER?.havePermission === true;
      } catch {
        return false;
      }
    },
    async download(attachmentId) {
      // redirect=false makes Jira return the bytes directly instead of a redirect to the media service.
      const response = await jira(route`/rest/api/3/attachment/content/${attachmentId}?redirect=false`, { headers: { Accept: '*/*' } });
      return Buffer.from(await response.arrayBuffer());
    },
    setProperty: (key, value) => send(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, 'PUT', value),
    /** Adds and removes labels in one edit, without touching the ticket's other labels. */
    setLabels: (key, { add = [], remove = [] }) =>
      send(route`/rest/api/3/issue/${key}?notifyUsers=false`, 'PUT', { update: { labels: [...add.map((l) => ({ add: l })), ...remove.map((l) => ({ remove: l }))] } }),
    /** A note for the team. Customers of a service project do not see it. */
    comment: (key, text, link) => send(route`/rest/api/3/issue/${key}/comment`, 'POST', { body: adf(text, link), properties: INTERNAL }),
    /** An answer the customer of a service project sees. */
    reply: (key, text) => send(route`/rest/api/3/issue/${key}/comment`, 'POST', { body: adf(text) }),
    /** Adds a web link on the ticket, shown under "Web links". */
    link: (key, url, title) => send(route`/rest/api/3/issue/${key}/remotelink`, 'POST', { globalId: `coldtab:${url}`, object: { url, title } }),
    async baseUrl() {
      jiraBaseUrl ??= (await json(route`/rest/api/3/serverInfo`)).baseUrl;
      return jiraBaseUrl;
    },
    async createIssue({ projectKey, issueTypeId, summary, description }) {
      const response = await send(route`/rest/api/3/issue`, 'POST', {
        fields: { project: { key: projectKey }, issuetype: { id: issueTypeId }, summary, description: adf(description) },
      });
      const { id, key } = await response.json();
      return { id, key };
    },
    async attach(key, filename, text) {
      const form = new FormData();
      form.append('file', new Blob([text], { type: 'text/csv' }), filename);
      const response = await jira(route`/rest/api/3/issue/${key}/attachments`, { method: 'POST', body: form, headers: { 'X-Atlassian-Token': 'no-check' } });
      const [attachment] = await response.json();
      return attachment.id;
    },
    /** Moves the ticket to a status whose name matches, when the workflow has one. Never fails the caller. */
    async transitionTo(key, pattern) {
      try {
        const { transitions } = await json(route`/rest/api/3/issue/${key}/transitions`);
        const match = transitions.find((t) => pattern.test(t.to?.name ?? '') || pattern.test(t.name));
        if (!match) return false;
        await send(route`/rest/api/3/issue/${key}/transitions`, 'POST', { transition: { id: match.id } });
        return true;
      } catch (error) {
        console.warn(`Cold Tab: could not move ${key}: ${error.message}`);
        return false;
      }
    },
    /** Makes the person the ticket's assignee. */
    assign: (key, accountId) => send(route`/rest/api/3/issue/${key}/assignee`, 'PUT', { accountId }),
    async listProjects() {
      const page = await json(route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
      return page.values.map((p) => ({ key: p.key, name: p.name }));
    },
    async issueTypes(projectKey) {
      const page = await json(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
      return (page.issueTypes ?? page.values ?? []).map((t) => ({ id: t.id, name: t.name, subtask: Boolean(t.subtask) }));
    },
  },

  // Works only when the site admin has also connected the app to Confluence. Callers treat a failure as "not connected".
  confluence: {
    async listSpaces() {
      const page = await confluence(route`/wiki/api/v2/spaces?limit=100&type=global&status=current&sort=name`);
      return page.results.map((s) => ({ id: s.id, key: s.key, name: s.name }));
    },
    async createPage({ spaceId, title, body }) {
      const page = await confluence(route`/wiki/api/v2/pages`, {
        method: 'POST',
        body: JSON.stringify({ spaceId, status: 'current', title, body: { representation: 'storage', value: body } }),
      });
      return { id: page.id, url: `${page._links.base}${page._links.webui}` };
    },
    async getPage(pageId) {
      const page = await confluence(route`/wiki/api/v2/pages/${pageId}`);
      return { id: String(page.id), title: page.title, url: `${page._links?.base ?? ''}${page._links?.webui ?? ''}` };
    },
  },

  graph: {
    /** Owners of a Confluence page, as { accountId, name }. */
    async pageOwners(cloudId, pageId) {
      const data = await teamworkGraph(PAGE_OWNERS, { id: `ari:cloud:confluence:${cloudId}:page/${pageId}` });
      return nodesOf(data.confluencePageOwners).map(userOf).filter((u) => u.accountId);
    },
    /** Atlassian teams a user belongs to, as { id (team ARI), name }. */
    async userTeams(accountId) {
      const data = await teamworkGraph(USER_TEAMS, { userId: `ari:cloud:identity::user/${accountId}` });
      return nodesOf(data.atlassianUserInTeams).filter((n) => n.id).map((n) => ({ id: n.id, name: n.displayName ?? 'Unnamed team' }));
    },
    /** Members of a team, as { accountId, name }. */
    async teamMembers(teamAri) {
      const data = await teamworkGraph(TEAM_MEMBERS, { teamAri });
      return nodesOf(data.atlassianTeamMembers).map(userOf).filter((u) => u.accountId);
    },
    /** Atlassian goals linked to a Jira work item, as { id, key, name, url }. */
    async workItemGoals(cloudId, issueId) {
      const data = await teamworkGraph(WORK_ITEM_GOALS, { id: `ari:cloud:jira:${cloudId}:issue/${issueId}` });
      return nodesOf(data.jiraWorkItemGoals).filter((n) => n.id).map((n) => ({ id: n.id, key: n.key ?? null, name: n.name ?? n.key ?? 'Unnamed goal', url: n.url ?? null }));
    },
  },
};
