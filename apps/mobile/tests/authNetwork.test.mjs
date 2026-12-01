import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const { createDeadlineFetch } = await loadMobile('src/lib/deadlineFetch.ts');

test('a stalled auth request and stalled JSON body both end at the deadline and abort the transport', async () => {
  for (const body of [false, true]) {
    let signal;
    const wrapped = createDeadlineFetch(async (_, init) => {
      signal = init.signal;
      return body ? { headers: new Headers({ 'content-type': 'application/json' }), text: () => new Promise(() => {}) } : new Promise(() => {});
    }, 10);
    await assert.rejects(wrapped('https://example.invalid/auth/v1/token'), { code: 'NETWORK_TIMEOUT' });
    assert.equal(signal.aborted, true);
  }
});

test('caller cancellation and recovery disposal abort the request without retry or late results', async () => {
  for (const byLifetime of [false, true]) {
    const controller = new AbortController(); let count = 0, signal, complete;
    const wrapped = createDeadlineFetch(async (_, init) => { count++; signal = init.signal; return new Promise(r => { complete = r; }); }, 1000, byLifetime ? controller.signal : undefined);
    const result = wrapped('https://example.invalid/auth/v1/token', byLifetime ? undefined : { signal: controller.signal });
    await new Promise(r => setImmediate(r)); controller.abort();
    await assert.rejects(result, { name: 'AbortError' }); assert.equal(signal.aborted, true); assert.equal(count, 1);
    complete(new Response('{}', { headers: { 'content-type': 'application/json' } }));
  }
});

test('a completed auth response preserves status, headers and JSON and removes timeout observers', async () => {
  const wrapped = createDeadlineFetch(async () => new Response('{"ok":true}', { status: 201, headers: { 'content-type': 'application/json', 'x-test': 'fixture' } }), 100);
  const response = await wrapped('https://example.invalid/auth/v1/token');
  assert.equal(response.status, 201); assert.equal(response.headers.get('x-test'), 'fixture'); assert.deepEqual(await response.json(), { ok: true });
  const controller = new AbortController(); controller.abort(); let calls = 0;
  await assert.rejects(createDeadlineFetch(async () => { calls++; }, 100)('https://example.invalid', { signal: controller.signal }), { name: 'AbortError' });
  assert.equal(calls, 0);
});
