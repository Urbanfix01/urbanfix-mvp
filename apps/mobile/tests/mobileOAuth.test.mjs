import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const tick = () => new Promise(resolve => setImmediate(resolve));
const { createAuthTransitions } = await loadMobile('src/lib/authTransitions.ts');
const OWNER = '11111111-1111-4111-8111-111111111111';
const REDIRECT = 'urbanfix-preview://auth/callback';
const CALLBACK = `${REDIRECT}?code=fictitious-pkce-code`;
const VERIFIER = 'fake-sdk-auth-code-verifier';

// Poisoned native defaults ensure unit tests cannot accidentally use a service.
const { createMobileOAuthController, MOBILE_OAUTH_ATTEMPT_KEY: KEY, MOBILE_OAUTH_TTL_MS: TTL,
  isMobileOAuthCallback } = await loadMobile('src/lib/mobileOAuth.ts', {
  '@react-native-async-storage/async-storage': `export default {getItem:async()=>{throw Error('inject fake storage')},setItem:async()=>{throw Error('inject fake storage')},removeItem:async()=>{throw Error('inject fake storage')}};`,
  './supabase': `export const supabase={auth:{exchangeCodeForSession:async()=>{throw Error('inject fake auth')}}};`,
  'expo-crypto': `export const randomUUID=()=>{throw Error('inject fake id')};`,
  '../utils/audience': `export const beginAudienceSignIn=()=>{throw Error('inject fake audience')},setStoredAudience=()=>{throw Error('inject fake audience')},cancelAudienceSignIn=()=>{throw Error('inject fake audience')};`,
});

function fixture() {
  const f = {
    time: 1800000000000, serial: 0, values: new Map([[VERIFIER, 'fictitious-verifier']]),
    writes: [], removals: [], exchanges: [], arms: [], owners: [], claims: [], cancelled: 0,
    intent: null, beforeGet: null, beforeSet: null, beforeRemove: null,
  };
  f.session = () => ({
    user: { id: OWNER, email: 'person@example.invalid', user_metadata: {} },
    expires_at: Math.floor(f.time / 1000) + 3600,
    access_token: 'fictitious-sdk-access', refresh_token: 'fictitious-sdk-refresh',
  });
  f.reply = async () => ({ data: { session: f.session() }, error: null });
  f.ports = {
    now: () => f.time,
    createId: () => `fictitious-attempt-${++f.serial}`,
    storage: {
      getItem: async key => { await f.beforeGet?.(key); return f.values.get(key) ?? null; },
      setItem: async (key, value) => { await f.beforeSet?.(key, value); f.writes.push([key, value]); f.values.set(key, value); },
      removeItem: async key => { await f.beforeRemove?.(key); f.removals.push(key); f.values.delete(key); },
    },
    auth: {
      exchangeCodeForSession: async code => {
        assert.equal(JSON.parse(f.values.get(KEY)).consumed, true, 'consume must be durable before exchange');
        assert.equal(f.values.get(VERIFIER), 'fictitious-verifier', 'SDK verifier survives controller restart');
        assert.ok(f.intent, 'audience must be armed before SDK SIGNED_IN');
        f.exchanges.push(code);
        const result = await f.reply(code);
        if (result?.data?.session && !result.error) {
          // Mimic the existing main observer claiming the event inside the SDK.
          if (f.intent) f.claims.push([f.intent, result.data.session.user?.id]);
          f.intent = null;
        }
        return result;
      },
      setSession: () => { throw Error('Bearer sessions are forbidden'); },
    },
    beginAudienceSignIn: async audience => { f.intent = audience; f.arms.push(audience); },
    setStoredAudience: async (audience, owner) => { f.owners.push([audience, owner]); },
    cancelAudienceSignIn: () => { f.intent = null; f.cancelled++; },
  };
  f.controller = () => createMobileOAuthController(f.ports);
  f.attempt = () => f.values.has(KEY) ? JSON.parse(f.values.get(KEY)) : null;
  return f;
}

test('begin only persists a bounded attempt and leaves a stable idle snapshot', async () => {
  const f = fixture(), controller = f.controller(), initial = controller.getSnapshot();
  let notifications = 0;
  const unsubscribe = controller.subscribe(() => { notifications++; });
  const { id } = await controller.begin('cliente', REDIRECT);
  assert.equal(controller.getSnapshot(), initial);
  assert.deepEqual(initial, { status: 'idle', message: '' });
  assert.equal(notifications, 0);
  assert.deepEqual(f.attempt(), { id, audience: 'cliente', redirectTo: REDIRECT, startedAt: f.time, consumed: false });
  assert.deepEqual(f.writes.map(([key]) => key), [KEY]);
  assert.deepEqual(f.arms, []);
  assert.equal(f.values.get(VERIFIER), 'fictitious-verifier');
  assert.ok(Object.isFrozen(initial));
  unsubscribe();
});

test('a queued Google exchange cannot arm the audience of an earlier account transition', async () => {
  const f = fixture(), transition = createAuthTransitions(), pending = deferred();
  f.ports.transition = transition;
  const earlier = transition(() => pending.promise);
  const controller = f.controller();
  await controller.begin('cliente', REDIRECT);
  const complete = controller.complete(CALLBACK);
  await tick();
  assert.equal(controller.getSnapshot().status, 'processing');
  assert.deepEqual(f.arms, []);
  assert.deepEqual(f.exchanges, []);
  pending.resolve();
  await earlier;
  assert.equal((await complete).user.id, OWNER);
  assert.deepEqual(f.claims, [['cliente', OWNER]]);
});

test('a delayed Google callback cannot replace a different account that is already signed in', async () => {
  const f = fixture();
  const other = { ...f.session(), user: { ...f.session().user, id: 'another-owner' } };
  let reads = 0;
  f.ports.auth.getSession = async () => { reads++; return { data: { session: other }, error: null }; };
  const controller = f.controller(); await controller.begin('cliente', REDIRECT);
  assert.equal(await controller.complete(CALLBACK), null);
  assert.equal(reads, 1); assert.equal(f.exchanges.length, 0); assert.equal(f.arms.length, 0); assert.equal(f.owners.length, 0);
  assert.equal(f.attempt(), null); assert.equal(controller.getSnapshot().status, 'idle');
});

test('Google checks the current principal inside the shared transition and fails closed on read errors', async () => {
  for (const mode of ['empty', 'error']) {
    const f = fixture(), transition = createAuthTransitions(), pending = deferred(); let reads = 0;
    f.ports.transition = transition;
    f.ports.auth.getSession = async () => { reads++; return { data: { session: null }, error: mode === 'error' ? Error('synthetic read failure') : null }; };
    const earlier = transition(() => pending.promise), controller = f.controller(); await controller.begin('tecnico', REDIRECT);
    const complete = controller.complete(CALLBACK); await tick(); assert.equal(reads, 0);
    pending.resolve(); await earlier;
    const result = await complete;
    assert.equal(reads, 1);
    assert.equal(f.exchanges.length, mode === 'empty' ? 1 : 0);
    assert.equal(result?.user.id ?? null, mode === 'empty' ? OWNER : null);
    assert.equal(controller.getSnapshot().status, mode === 'empty' ? 'idle' : 'error');
    assert.equal(f.attempt(), null);
  }
});

test('a failed Google exchange finishes cleaning its audience before the next credential transition', async () => {
  const f = fixture(), transition = createAuthTransitions(), exchange = deferred(), cleanup = deferred(), entered = deferred();
  f.ports.transition = transition;
  f.reply = () => { entered.resolve(); return exchange.promise; };
  let cleaning = false, nextStarted = false;
  f.ports.cancelAudienceSignIn = async () => { cleaning = true; await cleanup.promise; f.intent = null; };
  const controller = f.controller(); await controller.begin('cliente', REDIRECT);
  const complete = controller.complete(CALLBACK); await entered.promise;
  const next = transition(async () => { nextStarted = true; f.intent = 'tecnico'; });
  exchange.resolve(Promise.reject(Error('synthetic SDK failure')));
  await tick(); assert.equal(cleaning, true); assert.equal(nextStarted, false);
  cleanup.resolve(); assert.equal(await complete, null); await next;
  assert.equal(f.intent, 'tecnico'); assert.equal(controller.getSnapshot().status, 'error');
});

test('cold new controller awaits persistent storage and the fake SDK verifier, returning only session.user', async () => {
  for (const redirect of [REDIRECT, 'urbanfix://auth/callback', 'urbanfix://auth:4321/callback']) {
    const f = fixture();
    await f.controller().begin('cliente', redirect);
    const cold = f.controller(), read = deferred(), entered = deferred();
    f.beforeGet = async key => { assert.equal(key, KEY); entered.resolve(); await read.promise; };
    const url = `${redirect}?code=fictitious-pkce-code`;
    const first = cold.complete(url), second = cold.complete(url);
    assert.equal(first, second, 'the Promise itself is shared before hydration');
    await entered.promise;
    assert.deepEqual(f.exchanges, []);
    read.resolve();
    const result = await first;
    assert.deepEqual(result, { user: f.session().user });
    assert.deepEqual(f.exchanges, ['fictitious-pkce-code']);
    assert.deepEqual(f.arms, ['cliente']);
    assert.deepEqual(f.claims, [['cliente', OWNER]]);
    assert.deepEqual(f.owners, [['cliente', OWNER]]);
    assert.equal(f.attempt(), null);
    assert.equal(cold.getSnapshot().status, 'idle');
    const restarted = f.controller(), idle = restarted.getSnapshot();
    assert.equal(await restarted.complete(url), null, 'a completed URL cannot be replayed after restart');
    assert.equal(restarted.getSnapshot(), idle, 'a replay after restart is silent');
    for (const [key, value] of f.writes) {
      assert.equal(key, KEY);
      assert.deepEqual(Object.keys(JSON.parse(value)).sort(), ['audience', 'consumed', 'id', 'redirectTo', 'startedAt']);
      assert.doesNotMatch(value, /fictitious-pkce-code|fictitious-sdk|fictitious-verifier/);
    }
  }
});

test('Root and browser deliveries share one exchange; a durable consumed marker blocks replay after process death', async () => {
  const f = fixture(), controller = f.controller(), pending = deferred(), entered = deferred();
  await controller.begin('tecnico', REDIRECT);
  f.reply = () => { entered.resolve(); return pending.promise; };
  const first = controller.complete(CALLBACK);
  await entered.promise;
  assert.equal(controller.getSnapshot().status, 'processing');
  const processing = controller.getSnapshot();
  controller.dismiss();
  assert.equal(controller.getSnapshot(), processing, 'dismiss cannot hide active processing');
  assert.equal(first, controller.complete(CALLBACK));
  assert.equal(f.attempt().consumed, true);
  assert.equal(await f.controller().complete(CALLBACK), null);
  assert.equal(f.exchanges.length, 1);
  pending.resolve({ data: { session: f.session() }, error: null });
  const confirmed = await first;
  assert.deepEqual(confirmed, { user: f.session().user });
  assert.equal(await controller.complete(CALLBACK), confirmed);
});

test('Root completes before browser delivers: return the same confirmed user without exchange, storage or status changes', async () => {
  const f = fixture(), controller = f.controller(), states = [];
  await controller.begin('cliente', REDIRECT);
  controller.subscribe(() => states.push(controller.getSnapshot()));
  const rootResult = await controller.complete(CALLBACK);
  await tick(); // The original flight has resolved and its cleanup has run.
  const snapshot = controller.getSnapshot(), writes = f.writes.length, removals = f.removals.length;
  f.beforeGet = f.beforeSet = f.beforeRemove = () => { throw Error('sequential duplicate must stay in RAM'); };
  const browserResult = await controller.complete(CALLBACK);
  assert.equal(browserResult, rootResult);
  assert.equal(browserResult.user, rootResult.user);
  assert.equal(controller.getSnapshot(), snapshot);
  assert.deepEqual(states.map(s => s.status), ['processing', 'idle']);
  assert.deepEqual(f.exchanges, ['fictitious-pkce-code']);
  assert.deepEqual(f.owners, [['cliente', OWNER]]);
  assert.equal(f.writes.length, writes); assert.equal(f.removals.length, removals);
  assert.equal(f.attempt(), null);
});

test('a new begin immediately invalidates the RAM result and ignores its old URL without consuming the new attempt', async () => {
  const f = fixture(), controller = f.controller();
  await controller.begin('tecnico', REDIRECT);
  await controller.complete(CALLBACK); await tick();
  const pending = deferred(), entered = deferred();
  f.beforeSet = async (_key, value) => {
    if (!JSON.parse(value).consumed) { entered.resolve(); await pending.promise; }
  };
  const next = controller.begin('cliente', REDIRECT);
  assert.equal(await controller.complete(CALLBACK), null, 'invalidation precedes asynchronous storage');
  await entered.promise; pending.resolve();
  const { id } = await next, attempt = f.attempt(), idle = controller.getSnapshot();
  assert.equal(await controller.complete(CALLBACK), null);
  assert.deepEqual(f.attempt(), attempt); assert.equal(attempt.id, id); assert.equal(attempt.consumed, false);
  assert.equal(controller.getSnapshot(), idle); assert.equal(f.exchanges.length, 1);
  const newResult = await controller.complete(`${REDIRECT}?code=fictitious-new-code`);
  assert.deepEqual(newResult, { user: f.session().user });
  assert.deepEqual(f.owners, [['tecnico', OWNER], ['cliente', OWNER]]);
});

test('cancel invalidates a resolved receipt immediately, while cancellation of another ID preserves it', async () => {
  for (const withId of [false, true]) {
    const f = fixture(), controller = f.controller(), { id } = await controller.begin('cliente', REDIRECT);
    const rootResult = await controller.complete(CALLBACK); await tick();
    await controller.cancel('another-attempt');
    assert.equal(await controller.complete(CALLBACK), rootResult);
    const cleanup = withId ? controller.cancel(id) : controller.cancel();
    assert.equal(await controller.complete(CALLBACK), null);
    await cleanup;
    assert.equal(await controller.complete(CALLBACK), null);
    assert.equal(f.exchanges.length, 1); assert.equal(f.owners.length, 1);
    assert.equal(controller.getSnapshot().status, 'idle');
  }
});

test('an old cancel cannot invalidate the receipt of a newer successful attempt', async () => {
  const f = fixture(), controller = f.controller(), old = await controller.begin('tecnico', REDIRECT);
  await controller.complete(CALLBACK);
  await controller.begin('cliente', REDIRECT);
  const nextURL = `${REDIRECT}?code=fictitious-new-code`, result = await controller.complete(nextURL);
  await tick(); await controller.cancel(old.id);
  assert.equal(await controller.complete(nextURL), result);
  assert.equal(f.exchanges.length, 2); assert.equal(controller.getSnapshot().status, 'idle');
});

test('RAM receipts expire silently at ten minutes, session expiry or clock rollback and never reexchange', async () => {
  for (const elapsed of [TTL, 1000, -1]) {
    const f = fixture(), controller = f.controller();
    await controller.begin('cliente', REDIRECT);
    const session = f.session();
    if (elapsed === 1000) session.expires_at = f.time / 1000 + 1;
    f.reply = async () => ({ data: { session }, error: null });
    assert.deepEqual(await controller.complete(CALLBACK), { user: session.user }); await tick();
    const snapshot = controller.getSnapshot(); f.time += elapsed;
    assert.equal(await controller.complete(CALLBACK), null);
    assert.equal(f.exchanges.length, 1); assert.equal(controller.getSnapshot(), snapshot);
    f.time -= elapsed;
    assert.equal(await controller.complete(CALLBACK), null, 'an invalidated receipt never revives');
  }
});

test('a restored consumed attempt is silent even after TTL and never accepts fragment tokens', async () => {
  for (const elapsed of [0, TTL + 1]) {
    const old = fixture(), original = old.controller(), pending = deferred(), entered = deferred();
    await original.begin('cliente', REDIRECT);
    old.reply = () => { entered.resolve(); return pending.promise; };
    const oldResult = original.complete(CALLBACK); await entered.promise;
    // Snapshot the durable tombstone as if Android killed the process during exchange.
    const f = fixture(); f.values = new Map(old.values); f.time += elapsed;
    const restored = f.controller(), idle = restored.getSnapshot();
    assert.equal(f.attempt().consumed, true);
    assert.equal(await restored.complete(CALLBACK), null);
    assert.equal(await restored.complete(CALLBACK), null);
    assert.equal(await restored.complete(`${REDIRECT}#access_token=private&refresh_token=private`), null);
    assert.equal(await restored.complete(`${CALLBACK}#access_token=private`), null);
    assert.equal(restored.getSnapshot(), idle);
    assert.deepEqual(f.exchanges, []); assert.deepEqual(f.arms, []); assert.deepEqual(f.owners, []);
    assert.deepEqual(f.writes, []); assert.deepEqual(f.removals, []);
    assert.equal(f.values.get(VERIFIER), 'fictitious-verifier');
    pending.resolve({ data: { session: null }, error: new Error('process was discarded') });
    await oldResult;
  }
});

test('process-restored pending PKCE rejects fragments, then accepts only the SDK-confirmed code result', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const restored = f.controller(), attempt = f.attempt();
  for (const url of [`${REDIRECT}#access_token=private&refresh_token=private`, `${CALLBACK}#access_token=private`]) {
    assert.equal(await restored.complete(url), null);
    assert.deepEqual(f.attempt(), attempt); assert.deepEqual(f.exchanges, []); assert.deepEqual(f.owners, []);
  }
  const result = await restored.complete(CALLBACK); await tick();
  assert.deepEqual(result, { user: f.session().user });
  assert.equal(await restored.complete(`${CALLBACK}#access_token=private`), null);
  assert.equal(await restored.complete(CALLBACK), result);
  assert.equal(f.exchanges.length, 1); assert.equal(restored.getSnapshot().status, 'idle');
});

test('expiration at ten minutes and clock rollback fail closed without touching the SDK verifier', async () => {
  for (const elapsed of [TTL, TTL + 1, -1]) {
    const f = fixture(); await f.controller().begin('cliente', REDIRECT);
    f.time += elapsed;
    const cold = f.controller();
    assert.equal(await cold.complete(CALLBACK), null);
    assert.equal(f.attempt(), null);
    assert.equal(cold.getSnapshot().status, 'error');
    assert.deepEqual(f.exchanges, []); assert.deepEqual(f.arms, []);
    assert.equal(f.values.get(VERIFIER), 'fictitious-verifier');
  }
  const f = fixture(), controller = f.controller();
  await controller.begin('tecnico', REDIRECT); f.time += TTL - 1;
  assert.deepEqual(await controller.complete(CALLBACK), { user: f.session().user });
});

test('explicit and cold cancellation release only the selected attempt; old IDs cannot cancel a new attempt', async () => {
  const f = fixture(), controller = f.controller();
  const old = await controller.begin('tecnico', REDIRECT);
  await f.controller().cancel(old.id);
  assert.equal(await f.controller().complete(CALLBACK), null);
  const next = await controller.begin('cliente', REDIRECT);
  await controller.cancel(old.id);
  assert.equal(f.attempt().id, next.id);
  await controller.cancel();
  assert.equal(f.attempt(), null);
  assert.deepEqual(f.exchanges, []);
  assert.equal(f.values.get(VERIFIER), 'fictitious-verifier');
});

test('OAuth errors release the attempt and expose only a generic dismissible message', async () => {
  const f = fixture(), controller = f.controller();
  await controller.begin('cliente', REDIRECT);
  assert.equal(await controller.complete(`${REDIRECT}?error=access_denied&error_code=raw-private-error&error_description=raw-private-description`), null);
  assert.equal(f.attempt(), null);
  const snapshot = controller.getSnapshot();
  assert.equal(snapshot.status, 'error');
  assert.doesNotMatch(snapshot.message, /access_denied|raw-private|code=/);
  assert.equal(controller.getSnapshot(), snapshot);
  assert.deepEqual(f.exchanges, []); assert.deepEqual(f.arms, []);
  controller.dismiss();
  assert.deepEqual(controller.getSnapshot(), { status: 'idle', message: '' });
});

test('another app, authority, credentials, port and normalized or prefixed path cannot complete this attempt', async () => {
  const urls = [
    'https://auth/callback?code=private', 'otherapp://auth/callback?code=private',
    'urbanfix://auth/callback?code=private', 'urbanfix-preview://other/callback?code=private',
    'urbanfix-preview://auth:4321/callback?code=private', 'urbanfix-preview://auth/callback-extra?code=private',
    'urbanfix-preview://auth/callback/?code=private', 'urbanfix-preview://user@auth/callback?code=private',
    'urbanfix-preview://user:password@auth/callback?code=private', 'urbanfix-preview://@auth/callback?code=private',
    'urbanfix-preview://auth/a/../callback?code=private', 'urbanfix-preview://auth/%63allback?code=private',
    'urbanfix-preview://auth/%2e/callback?code=private', 'urbanfix-preview://auth/callback\\?code=private',
    ' urbanfix-preview://auth/callback?code=private', 'urbanfix-preview://auth/callback?code=private\n',
    'urbanfix-preview://auth/callback-other?error=access_denied',
  ];
  for (const url of urls) {
    const f = fixture(), controller = f.controller(); await controller.begin('cliente', REDIRECT);
    const attempt = f.attempt();
    assert.equal(await controller.complete(url), null, url);
    assert.deepEqual(f.attempt(), attempt, url);
    assert.deepEqual(f.exchanges, [], url); assert.deepEqual(f.arms, [], url);
  }
});

test('reject bearer fragments, duplicate/unknown query keys and arbitrary identity; keep the legitimate attempt usable', async () => {
  const suffixes = [
    '#access_token=private&refresh_token=private', '?code=private#access_token=private', '?code=private#',
    '?access_token=private&refresh_token=private', '?code=one&code=two', '?code=one&%63ode=two',
    '?error=one&error=two', '?error=one&error_code=a&error_code=b', '?code=private&error=access_denied',
    '?code=private&state=unexpected', '?code=private&user_id=another-owner', '?code=private&audience=tecnico',
    '?user=%7B%22id%22%3A%22another-owner%22%7D', '?code=private&session=arbitrary',
    '?error=access_denied&redirect_to=https%3A%2F%2Fexample.invalid', '?code=', '?code=two+words',
    '?code=private%0A', '?code=%ZZ', '?error_description=private', '',
  ];
  for (const suffix of suffixes) {
    const f = fixture(), controller = f.controller(); await controller.begin('cliente', REDIRECT);
    const attempt = f.attempt();
    assert.equal(await controller.complete(`${REDIRECT}${suffix}`), null, suffix);
    assert.deepEqual(f.attempt(), attempt, suffix);
    assert.deepEqual(f.exchanges, [], suffix); assert.deepEqual(f.owners, [], suffix);
    assert.doesNotMatch(controller.getSnapshot().message, /private|another-owner|unexpected/);
    assert.deepEqual(await controller.complete(CALLBACK), { user: f.session().user });
  }
});

test('begin rejects foreign or noncanonical callbacks and invalid audiences without persisting anything', async () => {
  for (const [audience, redirect] of [
    ['admin', REDIRECT], ['cliente', 'https://auth/callback'], ['cliente', 'evil://auth/callback'],
    ['cliente', `${REDIRECT}?code=private`], ['cliente', `${REDIRECT}#private`],
    ['cliente', 'urbanfix://user@auth/callback'], ['cliente', 'urbanfix://auth/../callback'],
  ]) {
    const f = fixture(), controller = f.controller();
    await assert.rejects(controller.begin(audience, redirect), error => !/private|admin|evil/.test(error.message));
    assert.deepEqual(f.writes, []); assert.deepEqual(f.arms, []);
  }
});

test('null/missing/expired sessions, a user outside session, SDK errors and lost auth results never become success', async () => {
  const responses = [
    () => ({ data: { session: null }, error: null }),
    f => ({ data: { user: f.session().user }, error: null }),
    f => ({ data: { session: { ...f.session(), user: null } }, error: null }),
    f => ({ data: { session: { ...f.session(), user: { id: '' } } }, error: null }),
    f => ({ data: { session: { ...f.session(), expires_at: f.time / 1000 } }, error: null }),
    f => ({ data: { session: { ...f.session(), expires_at: undefined } }, error: null }),
    f => ({ data: { session: { ...f.session(), expires_at: '9999999999' } }, error: null }),
    f => ({ data: { session: f.session() }, error: new Error('raw-code-and-parameters') }),
    () => null,
    () => undefined,
    () => { throw new Error('raw-code-and-parameters'); },
  ];
  for (const response of responses) {
    const f = fixture(), controller = f.controller(); await controller.begin('cliente', REDIRECT);
    f.reply = async () => response(f);
    assert.equal(await controller.complete(CALLBACK), null);
    assert.equal(controller.getSnapshot().status, 'error');
    assert.doesNotMatch(controller.getSnapshot().message, /raw-code|parameters|fictitious/);
    assert.deepEqual(f.owners, []); assert.equal(f.intent, null); assert.equal(f.attempt(), null);
  }
});

test('failed storage reads or consumed writes do not exchange, leak raw errors or touch SDK storage', async () => {
  for (const stage of ['read', 'consume']) {
    const f = fixture(); await f.controller().begin('cliente', REDIRECT);
    if (stage === 'read') f.beforeGet = () => { throw Error('raw-code-read'); };
    else f.beforeSet = (_key, value) => { if (JSON.parse(value).consumed) throw Error('raw-code-write'); };
    const cold = f.controller();
    assert.equal(await cold.complete(CALLBACK), null);
    assert.equal(cold.getSnapshot().status, 'error');
    assert.doesNotMatch(cold.getSnapshot().message, /raw-code/);
    assert.deepEqual(f.exchanges, []); assert.deepEqual(f.arms, []);
    assert.equal(f.values.get(VERIFIER), 'fictitious-verifier');
  }
});

test('cancellation while hydration/consumption is pending wins before any audience or SDK work', async () => {
  for (const stage of ['read', 'consume']) {
    const f = fixture(), old = await f.controller().begin('cliente', REDIRECT);
    const pending = deferred(), entered = deferred(), cold = f.controller();
    if (stage === 'read') f.beforeGet = async () => { entered.resolve(); await pending.promise; };
    else f.beforeSet = async (_key, value) => { if (JSON.parse(value).consumed) { entered.resolve(); await pending.promise; } };
    const result = cold.complete(CALLBACK); await entered.promise;
    const cancelled = cold.cancel(old.id); pending.resolve();
    assert.equal(await result, null); await cancelled;
    assert.equal(f.attempt(), null); assert.deepEqual(f.arms, []); assert.deepEqual(f.exchanges, []);
    assert.equal(cold.getSnapshot().status, 'idle');
  }
});

test('cancel during exchange clears observer intent; a late success cannot resurrect audience or return a user', async () => {
  const f = fixture(), controller = f.controller(), pending = deferred(), entered = deferred();
  const { id } = await controller.begin('cliente', REDIRECT);
  f.reply = () => { entered.resolve(); return pending.promise; };
  const result = controller.complete(CALLBACK); await entered.promise;
  await controller.cancel(id);
  assert.equal(f.intent, null); assert.equal(f.attempt(), null);
  pending.resolve({ data: { session: f.session() }, error: null });
  assert.equal(await result, null);
  assert.deepEqual(f.owners, []); assert.deepEqual(f.claims, []);
  assert.deepEqual(f.arms, ['cliente']); assert.equal(controller.getSnapshot().status, 'idle');
});

test('cancel or replacement disarms immediately when SDK success is already queued in this same turn', async () => {
  for (const replace of [false, true]) {
    const f = fixture(), controller = f.controller(), pending = deferred(), entered = deferred();
    const { id } = await controller.begin('tecnico', REDIRECT);
    f.reply = () => { entered.resolve(); return pending.promise; };
    const result = controller.complete(CALLBACK); await entered.promise;
    pending.resolve({ data: { session: f.session() }, error: null });
    // No await between resolving the SDK and cancelling/replacing its attempt.
    const cleanup = replace ? controller.begin('cliente', REDIRECT) : controller.cancel(id);
    assert.equal(f.intent, null, 'observer intent is cleared before the SDK microtask runs');
    assert.equal(await result, null); await cleanup;
    assert.deepEqual(f.claims, []); assert.deepEqual(f.owners, []);
    assert.equal(controller.getSnapshot().status, 'idle');
    assert.equal(f.attempt()?.audience ?? null, replace ? 'cliente' : null);
  }
});

test('cancellation during asynchronous audience preparation prevents the SDK exchange and any rearming', async () => {
  const f = fixture(), controller = f.controller(), pending = deferred(), entered = deferred();
  const { id } = await controller.begin('cliente', REDIRECT);
  const arm = f.ports.beginAudienceSignIn;
  f.ports.beginAudienceSignIn = async audience => { await arm(audience); entered.resolve(); await pending.promise; };
  const result = controller.complete(CALLBACK); await entered.promise;
  const cleanup = controller.cancel(id);
  assert.equal(f.intent, null);
  pending.resolve();
  assert.equal(await result, null); await cleanup;
  assert.deepEqual(f.exchanges, []); assert.deepEqual(f.owners, []); assert.equal(f.attempt(), null);
});

test('wrong-ID cancellation during hydration cannot cancel the current attempt', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const cold = f.controller(), pending = deferred(), entered = deferred();
  f.beforeGet = async () => { entered.resolve(); await pending.promise; };
  const result = cold.complete(CALLBACK); await entered.promise;
  const cancelled = cold.cancel('another-attempt'); pending.resolve();
  assert.deepEqual(await result, { user: f.session().user }); await cancelled;
  assert.deepEqual(f.owners, [['cliente', OWNER]]);
});

test('an old failed exchange/cancel cannot erase a new attempt or arm a newer audience prematurely', async () => {
  const f = fixture(), controller = f.controller(), pending = deferred(), entered = deferred();
  const old = await controller.begin('tecnico', REDIRECT);
  f.reply = code => {
    if (code === 'fictitious-pkce-code') { entered.resolve(); return pending.promise; }
    return Promise.resolve({ data: { session: f.session() }, error: null });
  };
  const oldResult = controller.complete(CALLBACK); await entered.promise;
  await controller.cancel(old.id);
  const next = await controller.begin('cliente', REDIRECT);
  const newResult = controller.complete(`${REDIRECT}?code=fictitious-new-code`);
  await controller.cancel(old.id); await tick();
  assert.equal(f.attempt().id, next.id);
  assert.deepEqual(f.arms, ['tecnico'], 'new observer intent waits for old SDK exchange to finish');
  pending.reject(Error('old-raw-exchange-error'));
  assert.equal(await oldResult, null);
  assert.deepEqual(await newResult, { user: f.session().user });
  assert.deepEqual(f.arms, ['tecnico', 'cliente']);
  assert.deepEqual(f.owners, [['cliente', OWNER]]);
  assert.equal(controller.getSnapshot().status, 'idle');
});

test('a delayed old OAuth error cannot remove the new attempt or overwrite its snapshot', async () => {
  const f = fixture(), controller = f.controller(), pending = deferred(), entered = deferred();
  await controller.begin('tecnico', REDIRECT);
  f.beforeRemove = async () => { entered.resolve(); await pending.promise; };
  const old = controller.complete(`${REDIRECT}?error=access_denied`); await entered.promise;
  const next = controller.begin('cliente', REDIRECT); pending.resolve();
  assert.equal(await old, null); const { id } = await next;
  assert.equal(f.attempt().id, id); assert.equal(controller.getSnapshot().status, 'idle');
});

test('sync/async subscriber failures and unsubscribing do not lose a confirmed auth result', async () => {
  const f = fixture(), controller = f.controller(), states = [];
  await controller.begin('cliente', REDIRECT);
  controller.subscribe(() => { throw Error('disappeared view'); });
  controller.subscribe(async () => { throw Error('async disappeared view'); });
  const unsubscribe = controller.subscribe(() => states.push(controller.getSnapshot()));
  assert.deepEqual(await controller.complete(CALLBACK), { user: f.session().user });
  assert.deepEqual(states.map(s => s.status), ['processing', 'idle']);
  unsubscribe(); const count = states.length;
  await controller.begin('cliente', REDIRECT);
  await controller.complete(`${REDIRECT}?error=access_denied`);
  controller.dismiss(); await tick();
  assert.equal(states.length, count);
});

test('corrupted persistent attempts fail closed and are never interpreted as identity/session data', async () => {
  for (const raw of ['{broken', '{"user":{"id":"arbitrary"}}', JSON.stringify({
    id: 'fake', audience: 'cliente', redirectTo: REDIRECT, startedAt: 1800000000000,
    consumed: false, access_token: 'must-not-be-read',
  })]) {
    const f = fixture(); f.values.set(KEY, raw);
    assert.equal(await f.controller().complete(CALLBACK), null);
    assert.equal(f.attempt(), null); assert.deepEqual(f.exchanges, []); assert.deepEqual(f.arms, []);
  }
});

const { useMobileOAuth } = await loadMobile('src/navigation/useMobileOAuth.ts', {
  'react-native': `const f=()=>globalThis.__mobileOAuthHook; export const Platform={get OS(){return f().platform}}; export const Linking={addEventListener:(event,listener)=>{f().registrations++;f().listeners.add(listener);return{remove(){f().removed++;f().listeners.delete(listener)}}},getInitialURL:()=>{f().initialReads++;return f().initial.promise}};`,
  '../lib/mobileOAuth': `const f=()=>globalThis.__mobileOAuthHook;export const isMobileOAuthCallback=url=>f().isCallback(url);export const mobileOAuth={subscribe:listener=>f().controller.subscribe(listener),getSnapshot:()=>f().controller.getSnapshot(),dismiss:()=>f().controller.dismiss(),complete:url=>{f().received.push(url);return f().controller.complete(url)}};`,
});

function hookFixture(f, platform = 'android') {
  const h = globalThis.__mobileOAuthHook = {
    controller: f.controller(), isCallback: isMobileOAuthCallback, platform,
    listeners: new Set(), registrations: 0, removed: 0, initialReads: 0, received: [], initial: deferred(),
  };
  h.emit = url => { for (const listener of h.listeners) listener({ url }); };
  return h;
}
function Consumer() { globalThis.__mobileOAuthHook.rendered = useMobileOAuth(); return null; }
async function mountHook() { let tree; await act(async () => { tree = create(React.createElement(Consumer)); }); return tree; }
async function unmountHook(tree) { await act(async () => { tree.unmount(); }); }
after(() => { delete globalThis.__mobileOAuthHook; });

test('native hook handles the cold initial callback, subscribes to snapshots and exposes dismiss', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const h = hookFixture(f), pending = deferred(), entered = deferred();
  f.reply = () => { entered.resolve(); return pending.promise; };
  const tree = await mountHook();
  try {
    await act(async () => { h.initial.resolve(CALLBACK); await entered.promise; });
    assert.equal(h.rendered.status, 'processing');
    const result = h.controller.complete(CALLBACK);
    await act(async () => { pending.resolve({ data: { session: f.session() }, error: null }); await result; });
    assert.deepEqual(h.received, [CALLBACK]); assert.equal(f.exchanges.length, 1);
    assert.equal(h.rendered.status, 'idle'); assert.equal(typeof h.rendered.dismiss, 'function');
    await h.controller.begin('tecnico', REDIRECT);
    await act(async () => { h.emit(`${REDIRECT}?error=access_denied`); await tick(); });
    assert.equal(h.rendered.status, 'error');
    await act(async () => { h.rendered.dismiss(); });
    assert.equal(h.rendered.status, 'idle');
  } finally { await unmountHook(tree); }
  assert.equal(h.registrations, 1); assert.equal(h.removed, 1);
});

test('native Root finishes and unmounts before the browser returns the same success URL', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const session = f.session(); f.reply = async () => ({ data: { session }, error: null });
  const h = hookFixture(f), tree = await mountHook();
  await act(async () => { h.initial.resolve(CALLBACK); await tick(); });
  assert.equal(h.rendered.status, 'idle'); assert.equal(f.exchanges.length, 1); assert.equal(f.attempt(), null);
  await unmountHook(tree); await tick();
  const idle = h.controller.getSnapshot();
  const browserResult = await h.controller.complete(CALLBACK);
  assert.equal(browserResult.user, session.user);
  assert.equal(h.controller.getSnapshot(), idle);
  assert.deepEqual(f.exchanges, ['fictitious-pkce-code']);
  assert.deepEqual(f.owners, [['cliente', OWNER]]);
});

test('warm native callback wins over a delayed stale initial error; foreign links are ignored', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const h = hookFixture(f), tree = await mountHook();
  try {
    await act(async () => {
      h.emit('urbanfix-preview://proyectos/nuevo'); h.emit('https://example.invalid/auth/callback?code=private');
      h.emit('otherapp://auth/callback?code=private'); await tick();
    });
    assert.deepEqual(h.received, []);
    await act(async () => { h.emit(CALLBACK); h.emit(CALLBACK); h.initial.resolve(`${REDIRECT}?error=old_error`); await tick(); });
    assert.deepEqual(h.received, [CALLBACK, CALLBACK]); assert.equal(f.exchanges.length, 1);
    assert.deepEqual(f.owners, [['cliente', OWNER]]); assert.equal(h.rendered.status, 'idle');
  } finally { await unmountHook(tree); }
});

test('foreign warm links do not suppress the legitimate cold callback', async () => {
  const f = fixture(); await f.controller().begin('tecnico', REDIRECT);
  const h = hookFixture(f), tree = await mountHook();
  try {
    await act(async () => { h.emit('urbanfix://perfil'); h.initial.resolve(CALLBACK); await tick(); });
    assert.deepEqual(h.received, [CALLBACK]); assert.equal(f.exchanges.length, 1);
  } finally { await unmountHook(tree); }
});

test('hook unmount before initial URL never clears the durable attempt or handles a late launch result', async () => {
  const f = fixture(), { id } = await f.controller().begin('cliente', REDIRECT);
  const h = hookFixture(f), tree = await mountHook(); await unmountHook(tree);
  h.initial.resolve(CALLBACK); h.emit(CALLBACK); await tick();
  assert.deepEqual(h.received, []); assert.equal(f.attempt().id, id);
  assert.deepEqual(f.exchanges, []); assert.deepEqual(f.removals, []);
  assert.deepEqual(await f.controller().complete(CALLBACK), { user: f.session().user });
});

test('unmount during exchange preserves processing and the eventual auth result for main', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const h = hookFixture(f), pending = deferred(), entered = deferred();
  f.reply = () => { entered.resolve(); return pending.promise; };
  const tree = await mountHook();
  await act(async () => { h.emit(CALLBACK); await entered.promise; });
  const result = h.controller.complete(CALLBACK);
  await unmountHook(tree);
  assert.equal(f.attempt().consumed, true); assert.equal(f.intent, 'cliente');
  pending.resolve({ data: { session: f.session() }, error: null });
  assert.deepEqual(await result, { user: f.session().user });
  assert.deepEqual(f.owners, [['cliente', OWNER]]);
});

test('web hook never reads/registers Linking or consumes a native auth callback', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const h = hookFixture(f, 'web'), tree = await mountHook();
  try {
    h.initial.resolve(CALLBACK); h.emit(CALLBACK); await tick();
    assert.equal(h.initialReads, 0); assert.equal(h.registrations, 0);
    assert.deepEqual(h.received, []); assert.deepEqual(f.exchanges, []);
    assert.equal(f.attempt().consumed, false);
  } finally { await unmountHook(tree); }
});

test('initial Linking failure stays generic and leaves the attempt available to warm native callbacks', async () => {
  const f = fixture(); await f.controller().begin('cliente', REDIRECT);
  const h = hookFixture(f), tree = await mountHook();
  try {
    await act(async () => { h.initial.reject(Error('raw-private-initial-url')); await tick(); });
    assert.equal(f.attempt().consumed, false); assert.doesNotMatch(h.rendered.message, /raw-private/);
    await act(async () => { h.emit(CALLBACK); await tick(); });
    assert.deepEqual(f.owners, [['cliente', OWNER]]);
  } finally { await unmountHook(tree); }
});
