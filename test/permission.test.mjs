import assert from 'node:assert/strict';
import { test } from 'node:test';
import { askJira } from '../src/core/permission.js';

const asker = (...replies) => {
  const ask = async () => { ask.calls += 1; const reply = replies.shift(); if (reply instanceof Error) throw reply; return reply; };
  ask.calls = 0;
  return ask;
};
const ok = { ok: true, status: 200 };
const failed = (status) => ({ ok: false, status });

test('a dropped connection, a rate limit and a Jira error are asked once more', async () => {
  for (const first of [new Error('socket closed'), failed(429), failed(503)]) {
    const ask = asker(first, ok);
    assert.equal(await askJira(ask), true);
    assert.equal(ask.calls, 2);
  }
});

test('a refusal is an answer and is not asked again', async () => {
  for (const status of [401, 403, 404]) {
    const ask = asker(failed(status), ok);
    assert.equal(await askJira(ask), false);
    assert.equal(ask.calls, 1);
  }
});

test('two failures count as no, and so does a reply without the permission', async () => {
  assert.equal(await askJira(asker(new Error('a'), new Error('b'))), false);
  assert.equal(await askJira(asker(failed(500), failed(500))), false);
  assert.equal(await askJira(asker(ok), () => undefined), false);
});
