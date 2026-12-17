// The storage schema version, its migrations, and the admin health self-check.
import { ENGINE_VERSION } from '../engine/index.js';
import { GRAPH_READS, graphLog } from './graph.js';
import { keys, listValues } from './store.js';

/** Bump when stored shapes change, and add a step below that brings older data up to it. */
export const SCHEMA_VERSION = 2;

/**
 * Each step takes data from version n-1 to n. Steps must be safe to run twice: a migration interrupted
 * half way is simply run again on the next screen load.
 */
const STEPS = {
  // 2: batches gain parentId and children (batch split); tickets gain outcome. Absent fields read as none.
  2: async (io) => {
    for (const batch of await listValues(io.kv, 'batch:')) {
      if (batch.parentId === undefined || batch.children === undefined) {
        await io.kv.set(keys.batch(batch.id), { parentId: null, children: [], ...batch });
      }
    }
    for (const ticket of await listValues(io.kv, 'ticket:')) {
      if (ticket.outcome === undefined) await io.kv.set(keys.ticket(ticket.issueId), { ...ticket, outcome: null });
    }
  },
};

/** Brings stored data up to SCHEMA_VERSION. Returns what it did. Cheap when already current: one read. */
export async function migrate(io) {
  const stored = (await io.kv.get(keys.schema)) ?? { version: 1, history: [] };
  if (stored.version >= SCHEMA_VERSION) return { from: stored.version, to: stored.version, ran: [] };
  const ran = [];
  for (let v = stored.version + 1; v <= SCHEMA_VERSION; v += 1) {
    await STEPS[v]?.(io);
    ran.push(v);
    stored.history = [...stored.history, { version: v, at: io.now() }];
    await io.kv.set(keys.schema, { version: v, history: stored.history });
  }
  return { from: ran[0] - 1, to: SCHEMA_VERSION, ran };
}

const check = (name, status, detail, fix = null) => ({ name, status, detail, fix });

/** Runs every check an admin needs before trusting Cold Tab on a site. Each check fails alone; none throws. */
export async function healthCheck(io) {
  const checks = [];
  const guard = async (name, run, fix) => {
    try {
      checks.push(await run());
    } catch (error) {
      checks.push(check(name, 'fail', `The check itself failed: ${String(error.message ?? error).slice(0, 160)}`, fix));
    }
  };

  await guard('Storage', async () => {
    const probe = `health:${io.now()}`;
    await io.kv.set(probe, { ok: true });
    const back = await io.kv.get(probe);
    await io.kv.delete(probe);
    return back?.ok ? check('Storage', 'ok', 'Cold Tab can write, read and delete in Forge storage.') : check('Storage', 'fail', 'A value written to storage did not read back.', 'Reinstall the app, or contact Atlassian support if it persists.');
  });

  await guard('Schema version', async () => {
    const stored = (await io.kv.get(keys.schema))?.version ?? 1;
    return stored === SCHEMA_VERSION
      ? check('Schema version', 'ok', `Stored data is at schema ${stored}, the version this code expects. Engine ${ENGINE_VERSION}.`)
      : check('Schema version', 'warn', `Stored data is at schema ${stored}; this code expects ${SCHEMA_VERSION}.`, 'Open this page again: the migration runs on load.');
  });

  const profiles = await listValues(io.kv, 'profile:').catch(() => []);
  await guard('Product profiles', async () => {
    if (!profiles.length) return check('Product profiles', 'fail', 'No product profile exists, so no file can be assessed.', 'Load sample data, or add a profile under Product profiles.');
    const sample = profiles.filter((p) => p.source?.kind !== 'real').length;
    return sample
      ? check('Product profiles', 'warn', `${profiles.length} profile(s); ${sample} use sample limits, not a manufacturer's.`, 'Add the real source to each profile before using it for real batches.')
      : check('Product profiles', 'ok', `${profiles.length} profile(s), each with a real source.`);
  });

  await guard('Batches', async () => {
    const batches = await listValues(io.kv, 'batch:');
    const orphans = batches.filter((b) => !profiles.some((p) => p.id === b.productProfileId));
    if (orphans.length) return check('Batches', 'fail', `${orphans.length} batch(es) point at a profile that no longer exists: ${orphans.slice(0, 5).map((b) => b.id).join(', ')}.`, 'Recreate the profile with the same name.');
    return check('Batches', batches.length ? 'ok' : 'warn', batches.length ? `${batches.length} batch(es), each with a profile.` : 'No batch yet.', batches.length ? null : 'Create a batch on the Cold Tab page.');
  });

  const settings = (await io.kv.get(keys.settings).catch(() => null)) ?? {};
  await guard('Feed secret', async () => (await io.kv.getSecret(keys.feedSecret)
    ? check('Feed secret', 'ok', 'A feed secret is set. Its value is never shown again.')
    : check('Feed secret', 'warn', 'No feed secret is set, so the transport feed refuses every call.', 'Create one under Transport feed (only needed if you use the feed).')));

  await guard('Feed tickets', async () => (settings.feedProjectKey
    ? check('Feed tickets', 'ok', `Feed tickets open in project ${settings.feedProjectKey}.`)
    : check('Feed tickets', 'warn', 'No project is chosen for feed tickets; feed calls without issueKey are refused.', 'Choose a project under Transport feed.')));

  await guard('Confluence', async () => {
    const spaces = await io.confluence.listSpaces().catch(() => null);
    if (spaces === null) return check('Confluence', 'warn', 'Confluence did not answer. Decisions are still recorded; no report page is saved.', 'Connect Cold Tab to Confluence on this site, if you want report pages.');
    if (!settings.reportSpaceId) return check('Confluence', 'warn', `Confluence answers (${spaces.length} space(s)), but no report space is chosen.`, 'Choose a space under Reports.');
    return spaces.some((s) => String(s.id) === String(settings.reportSpaceId))
      ? check('Confluence', 'ok', 'The report space is reachable.')
      : check('Confluence', 'fail', 'The chosen report space is no longer visible to Cold Tab.', 'Choose the space again under Reports.');
  });

  await guard('Approver', async () => {
    const linked = profiles.filter((p) => p.procedurePage).length;
    if (settings.defaultApprover?.accountId) return check('Approver', 'ok', `Default approver set${settings.defaultApprover.name ? ` (${settings.defaultApprover.name})` : ''}; ${linked} profile(s) link a procedure page.`);
    return linked
      ? check('Approver', 'warn', `${linked} profile(s) link a procedure page, but there is no default approver for the rest.`, 'Choose a default approver under Approvers.')
      : check('Approver', 'warn', 'No procedure page is linked and no default approver is set, so anyone who can edit a ticket may sign off.', 'Link a procedure page or choose a default approver.');
  });

  await guard('Teamwork Graph', async () => {
    const log = await graphLog(io);
    if (!log.length) return check('Teamwork Graph', 'warn', 'No graph read has happened yet. Reads run when a ticket panel is opened.', null);
    const recent = log.slice(0, 10);
    const failed = recent.filter((r) => !r.ok).length;
    return failed
      ? check('Teamwork Graph', failed === recent.length ? 'fail' : 'warn', `${failed} of the last ${recent.length} graph reads failed. Latest error: ${recent.find((r) => !r.ok).error}`, 'Check that the app is installed with its graph scopes, then open a ticket again.')
      : check('Teamwork Graph', 'ok', `The last ${recent.length} graph reads worked.`);
  });

  const order = { fail: 0, warn: 1, ok: 2 };
  return {
    at: io.now(),
    status: checks.some((c) => c.status === 'fail') ? 'fail' : checks.some((c) => c.status === 'warn') ? 'warn' : 'ok',
    checks: checks.sort((a, b) => order[a.status] - order[b.status]),
  };
}

/** What the admin section "What Cold Tab reads" shows: each graph query, why, and the recent log. */
export const graphReads = async (io) => ({ reads: GRAPH_READS, log: (await graphLog(io)).slice(0, 25) });
