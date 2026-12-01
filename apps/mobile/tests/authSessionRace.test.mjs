import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GoTrueClient, processLock } from '@supabase/auth-js';
import { loadMobile } from './helpers/loadMobile.mjs';

const { createSessionDevices } = await loadMobile('src/services/sessionDevices.ts', {
  '@react-native-async-storage/async-storage': 'export default {};',
  '../lib/supabase': 'export const supabase = {};',
});
const { createAuthTransitions } = await loadMobile('src/lib/authTransitions.ts');

const deferred = () => {
  let resolve;
  const promise = new Promise(yes => { resolve = yes; });
  return { promise, resolve };
};
const tick = () => new Promise(resolve => setImmediate(resolve));

test('a timed-out device session read cannot renew A over B after a queued sign-in', { timeout: 5000 }, async () => {
  const ownerA = '11111111-1111-4111-8111-111111111111';
  const ownerB = '22222222-2222-4222-8222-222222222222';
  const storageKey = 'urbanfix:auth-session-race:isolated';
  const values = new Map(), writes = [], requests = [], unexpected = [];
  const refreshStarted = deferred(), releaseRefresh = deferred();
  const transition = createAuthTransitions();
  const expiresAt = Math.floor(Date.now() / 1000) + 3600;
  const session = (owner, expiry = expiresAt) => ({
    user: { id: owner, email: `${owner}@example.invalid`, aud: 'authenticated', role: 'authenticated', user_metadata: {} },
    access_token: `synthetic-access-${owner}`, refresh_token: `synthetic-refresh-${owner}`,
    expires_in: 3600, expires_at: expiry, token_type: 'bearer',
  });
  values.set(storageKey, JSON.stringify(session(ownerA, 1)));
  const storage = {
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
      if (key === storageKey) writes.push(JSON.parse(value).user.id);
    },
    removeItem: async key => { values.delete(key); },
  };
  const json = data => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });

  // The installed SDK performs the renewal and persists both sessions. Every
  // request stays in this fake transport; no account or real service is used.
  const sdk = new GoTrueClient({
    url: 'https://auth-session-race.example.invalid/auth/v1',
    storageKey, storage, persistSession: true, autoRefreshToken: false,
    detectSessionInUrl: false, skipAutoInitialize: true,
    lock: processLock, lockAcquireTimeout: -1,
    fetch: async (input, init) => {
      const url = new URL(String(input));
      const body = JSON.parse(init?.body ?? '{}');
      if (url.origin === 'https://auth-session-race.example.invalid' && url.pathname === '/auth/v1/token' && init?.method === 'POST') {
        const grant = url.searchParams.get('grant_type');
        if (grant === 'refresh_token' && body.refresh_token === session(ownerA).refresh_token) {
          requests.push('refresh-A');
          refreshStarted.resolve();
          await releaseRefresh.promise;
          return json(session(ownerA));
        }
        if (grant === 'password' && body.email === session(ownerB).user.email) {
          requests.push('sign-in-B');
          return json(session(ownerB));
        }
      }
      unexpected.push(`${init?.method} ${url.pathname}`);
      throw new Error('Unexpected request to the isolated auth transport');
    },
  });
  const devices = createSessionDevices({
    client: { auth: sdk, from: () => { unexpected.push('device RPC'); throw new Error('Timed-out reads must not start device RPCs'); } },
    storage, timeoutMs: 50, transition,
  });
  let signIn;
  try {
    const exit = devices.signOut(ownerA);
    const timedOut = assert.rejects(exit, { code: 'STARTUP_TIMEOUT' });
    await refreshStarted.promise;
    await timedOut;

    signIn = transition(() => sdk.signInWithPassword({
      email: session(ownerB).user.email, password: 'Synthetic test only 123!',
    }));
    await tick();
    const signInStartedBeforeRefreshFinished = requests.includes('sign-in-B');

    releaseRefresh.resolve();
    const result = await signIn;
    assert.equal(result.error, null);
    assert.equal(result.data.session.user.id, ownerB);
    // Wait for the original SDK read as well: its caller timing out does not
    // mean that its renewal has finished or stopped writing authentication.
    const final = await sdk.getSession();
    assert.equal(final.error, null);
    assert.equal(final.data.session.user.id, ownerB, 'The late renewal of A must not replace the signed-in account B');
    assert.equal(JSON.parse(values.get(storageKey)).user.id, ownerB);
    assert.equal(signInStartedBeforeRefreshFinished, false, 'The auth barrier must outlive the caller deadline');
    assert.deepEqual(requests, ['refresh-A', 'sign-in-B']);
    assert.deepEqual(writes, [ownerA, ownerB], 'A must finish persisting before B starts signing in');
    assert.deepEqual(unexpected, [], 'A timed-out read must not continue into device RPCs or sign-out');
  } finally {
    releaseRefresh.resolve();
    await Promise.allSettled([signIn, sdk.getSession()]);
    await sdk.stopAutoRefresh();
    values.clear();
  }
});
