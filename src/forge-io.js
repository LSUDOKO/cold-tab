// The only file that talks to Forge storage and the Jira REST API. Everything else receives `io`.
import { asApp, route, webTrigger } from '@forge/api';
import { kvs, WhereConditions } from '@forge/kvs';

const PROPERTY_KEY = 'coldtab';
const PAGE = 20;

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
const adf = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });

export const io = {
  now: () => Date.now(),
  feedUrl: () => webTrigger.getUrl('coldtab-feed'),

  kv: {
    get: (key) => kvs.get(key),
    set: (key, value) => kvs.set(key, value),
    getSecret: (key) => kvs.getSecret(key),
    setSecret: (key, value) => kvs.setSecret(key, value),
    async list(prefix) {
      const items = [];
      let cursor;
      do {
        let query = kvs.query().where('key', WhereConditions.beginsWith(prefix)).limit(PAGE);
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
      const issue = await json(route`/rest/api/3/issue/${key}?fields=summary,attachment`);
      return {
        id: issue.id,
        key: issue.key,
        summary: issue.fields.summary,
        attachments: (issue.fields.attachment ?? []).map((a) => ({ id: a.id, filename: a.filename, size: a.size })),
      };
    },
    async download(attachmentId) {
      // redirect=false makes Jira return the bytes directly instead of a redirect to the media service.
      const response = await jira(route`/rest/api/3/attachment/content/${attachmentId}?redirect=false`, { headers: { Accept: '*/*' } });
      return Buffer.from(await response.arrayBuffer());
    },
    setProperty: (key, value) => send(route`/rest/api/3/issue/${key}/properties/${PROPERTY_KEY}`, 'PUT', value),
    comment: (key, text) => send(route`/rest/api/3/issue/${key}/comment`, 'POST', { body: adf(text) }),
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
    async listProjects() {
      const page = await json(route`/rest/api/3/project/search?maxResults=100&orderBy=name`);
      return page.values.map((p) => ({ key: p.key, name: p.name }));
    },
    async issueTypes(projectKey) {
      const page = await json(route`/rest/api/3/issue/createmeta/${projectKey}/issuetypes`);
      return (page.issueTypes ?? page.values ?? []).map((t) => ({ id: t.id, name: t.name, subtask: Boolean(t.subtask) }));
    },
  },
};
