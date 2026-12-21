// An in-memory stand-in for Forge storage and Jira, shared by the app-layer tests.
import { createBatch } from '../src/core/admin.js';
import { SAMPLE_PROFILES } from '../src/core/sample.js';

const clone = (v) => (v === undefined ? undefined : structuredClone(v));

export function fakeIo() {
  const data = new Map();
  const secrets = new Map();
  const issues = new Map();
  const files = new Map();
  const log = { comments: [], replies: [], properties: {}, labels: {}, transitions: [], pages: [], links: [], assignments: [], graph: [] };
  // The Teamwork Graph as tests see it: page id to owners, issue id to goals. `graphDown` makes every call fail.
  const graph = { owners: new Map(), goals: new Map(), teams: new Map(), members: new Map() };
  let clock = Date.UTC(2026, 11, 10);
  let n = 100;
  const io = {
    data, issues, log,
    now: () => (clock += 1000),
    feedUrl: async () => 'https://feed.invalid/x',
    kv: {
      get: async (k) => clone(data.get(k)),
      set: async (k, v) => void data.set(k, clone(v)),
      getMany: async (keys) => keys.map((k) => clone(data.get(k))),
      commit: async (items) => {
        for (const [k, v] of items) data.set(k, clone(v));
      },
      tryLock: async (k) => {
        if (data.has(k)) return false;
        data.set(k, true);
        return true;
      },
      delete: async (k) => void data.delete(k),
      list: async (prefix) => [...data].filter(([k]) => k.startsWith(prefix)).map(([key, value]) => ({ key, value: clone(value) })),
      getSecret: async (k) => secrets.get(k),
      setSecret: async (k, v) => void secrets.set(k, v),
    },
    jira: {
      getIssue: async (key) => {
        const issue = issues.get(key) ?? [...issues.values()].find((value) => value.id === key);
        if (!issue) throw new Error(`no issue ${key}`);
        return clone(issue);
      },
      visibleToUser: async (key) => issues.has(key) && !io.hidden?.includes(key),
      canEdit: async (key) => issues.has(key) && !io.hidden?.includes(key) && !io.readOnly?.includes(key),
      isAdmin: async () => io.admin !== false,
      download: async (id) => files.get(id),
      setProperty: async (key, value) => void (log.properties[key] = clone(value)),
      setLabels: async (key, { add = [], remove = [] }) => {
        const now = new Set(log.labels[key] ?? []);
        add.forEach((l) => now.add(l));
        remove.forEach((l) => now.delete(l));
        log.labels[key] = [...now].sort();
      },
      comment: async (key, text, link) => void log.comments.push({ key, text, link }),
      reply: async (key, text) => void log.replies.push({ key, text }),
      link: async (key, url, title) => void log.links.push({ key, url, title }),
      baseUrl: async () => 'https://site.invalid',
      createIssue: async ({ projectKey, summary, description = '' }) => {
        const id = String(++n);
        const key = `${projectKey}-${n}`;
        issues.set(key, { id, key, summary, description, projectKey, attachments: [] });
        return { id, key };
      },
      attach: async (key, filename, text) => {
        const id = `att-${++n}`;
        files.set(id, Buffer.from(text));
        issues.get(key).attachments.push({ id, filename, size: Buffer.byteLength(text) });
        return id;
      },
      transitionTo: async (key, pattern) => void log.transitions.push({ key, pattern: String(pattern) }),
      assign: async (key, accountId) => {
        if (io.unassignable?.includes(accountId)) throw new Error('Jira PUT request failed with status 400');
        log.assignments.push({ key, accountId });
      },
      listProjects: async () => [{ key: 'CCD', name: 'Cold Chain Deviations' }, { key: 'HELP', name: 'Customer Help' }],
      issueTypes: async () => [{ id: '1', name: 'Task', subtask: false }, { id: '2', name: 'Deviation', subtask: false }, { id: '3', name: 'Sub-task', subtask: true }],
    },
    confluence: {
      listSpaces: async () => [{ id: '900', key: 'QA', name: 'Quality' }],
      createPage: async ({ spaceId, title, body }) => {
        if (io.confluenceDown) throw new Error('Confluence request failed with status 403');
        log.pages.push({ spaceId, title, body });
        return { id: String(log.pages.length), url: `https://site.invalid/wiki/pages/${log.pages.length}` };
      },
      getPage: async (id) => {
        if (!graph.owners.has(id)) throw new Error('Confluence GET request failed with status 404');
        return { id, title: `Procedure ${id}`, url: `https://site.invalid/wiki/spaces/QA/pages/${id}` };
      },
    },
    graph: {
      pageOwners: async (cloudId, pageId) => {
        log.graph.push({ query: 'pageOwners', cloudId, id: pageId });
        if (io.graphDown) throw new Error('Teamwork Graph request failed with status 503');
        return clone(graph.owners.get(pageId) ?? []);
      },
      userTeams: async (accountId) => {
        log.graph.push({ query: 'userTeams', id: accountId });
        if (io.graphDown) throw new Error('Teamwork Graph request failed with status 503');
        return clone(graph.teams.get(accountId) ?? []);
      },
      teamMembers: async (teamAri) => {
        log.graph.push({ query: 'teamMembers', id: teamAri });
        if (io.graphDown) throw new Error('Teamwork Graph request failed with status 503');
        return clone(graph.members.get(teamAri) ?? []);
      },
      workItemGoals: async (cloudId, issueId) => {
        log.graph.push({ query: 'workItemGoals', cloudId, id: issueId });
        if (io.graphDown) throw new Error('Teamwork Graph request failed with status 503');
        return clone(graph.goals.get(issueId) ?? []);
      },
    },
  };
  io.graphData = graph;
  return io;
}

export const warmCsv = (minutes, day = '2026-12-05') => {
  const rows = ['timestamp,temperature'];
  for (let m = 0; m <= 600; m += 10) {
    const c = m === 60 || m === 60 + minutes ? 8 : m > 60 && m < 60 + minutes ? 10 : 5;
    rows.push(`${day}T${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}:00Z,${c}`);
  }
  return rows.join('\n');
};

export async function setup() {
  const io = fakeIo();
  for (const p of SAMPLE_PROFILES) await io.kv.set(`profile:${p.id}`, { ...p, version: 1 });
  await createBatch(io, { id: 'LOT-1', productProfileId: 'sample-vaccine' });
  return io;
}
