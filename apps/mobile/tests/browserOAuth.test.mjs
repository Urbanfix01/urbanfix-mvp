import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';

const { signInWithGoogleBrowser, browserOAuthRedirect } = await loadMobile('src/lib/browserOAuth.ts');
const { createAuthTransitions } = await loadMobile('src/lib/authTransitions.ts');
const OWNER = '11111111-1111-4111-8111-111111111111';
const REDIRECT = 'http://localhost:8084/auth/callback';
function fixture() {
  const f = { time: Date.now(), active: true, principal: null, oauth: [], browsers: [], codes: [], arms: [], owners: [], cancelled: 0 };
  const session = () => ({ user: { id: OWNER, email: 'qa@example.invalid' }, expires_at: Date.now()/1000+3600 });
  f.result = async () => ({ type: 'success', url: `${REDIRECT}?code=fictitious-pkce-code` });
  f.exchange = async () => ({ data: { session: session() }, error: null });
  f.ports = {
    origin: 'http://localhost:8084', audience: 'tecnico', now: () => f.time, active: () => f.active,
    transition: createAuthTransitions(),
    auth: {
      signInWithOAuth: async input => { f.oauth.push(input); return { data: { url: 'https://accounts.example.invalid/oauth' }, error: null }; },
      getSession: async () => ({ data: { session: f.principal }, error: null }),
      exchangeCodeForSession: async code => { f.codes.push(code); return f.exchange(); },
    },
    openSession: async (...args) => { f.browsers.push(args); return f.result(); },
    beginAudienceSignIn: async audience => f.arms.push(audience),
    cancelAudienceSignIn: () => f.cancelled++,
    setStoredAudience: async (...args) => f.owners.push(args),
  };
  return f;
}

test('browser Google uses a popup, returns to its exact origin and exchanges PKCE in the opener', async () => {
  const f = fixture();
  const user = await signInWithGoogleBrowser(f.ports);
  assert.equal(user.id, OWNER);
  assert.deepEqual(f.oauth, [{ provider: 'google', options: { redirectTo: REDIRECT, skipBrowserRedirect: true } }]);
  assert.deepEqual(f.browsers, [['https://accounts.example.invalid/oauth', REDIRECT]]);
  assert.deepEqual(f.codes, ['fictitious-pkce-code']);
  assert.deepEqual(f.arms, ['tecnico']);
  assert.deepEqual(f.owners, [['tecnico', OWNER]]);
  assert.equal(f.cancelled, 1);
});

test('customer selection is only stored for the confirmed owner', async () => {
  const f = fixture(); f.ports.audience = 'cliente';
  await signInWithGoogleBrowser(f.ports);
  assert.deepEqual(f.owners, [['cliente', OWNER]]);
});

test('rejects website returns, another local port, forged paths, tokens and ambiguous codes', async () => {
  for (const raw of [
    'https://urbanfixar.com/?code=private', 'http://localhost:5180/auth/callback?code=private',
    'http://127.0.0.1:8084/auth/callback?code=private', 'http://localhost:8084/auth/callback-other?code=private',
    'http://localhost:8084/auth/a/../callback?code=private', 'http://localhost:8084/auth/%63allback?code=private',
    'http://localhost:8084/auth/callback?code=one&code=two', 'http://localhost:8084/auth/callback?code=one&redirect_to=https://example.invalid',
    'http://user@localhost:8084/auth/callback?code=private', `${REDIRECT}#access_token=private`,
    `${REDIRECT}?code=private#`, `${REDIRECT}?code=`, `${REDIRECT}?code=two+words`, `${REDIRECT}?code=%00`,
    `${REDIRECT}?error=access_denied`, `${REDIRECT}?code=%ZZ`,
  ]) {
    const f = fixture(); f.result = async () => ({ type: 'success', url: raw });
    await assert.rejects(signInWithGoogleBrowser(f.ports), e => !e.message.includes('private'));
    assert.deepEqual(f.codes, []); assert.deepEqual(f.owners, []); assert.deepEqual(f.arms, []);
  }
});

test('popup cancellation and unmount do not exchange or claim an audience', async () => {
  for (const type of ['cancel', 'dismiss']) {
    const f = fixture(); f.result = async () => ({ type });
    assert.equal(await signInWithGoogleBrowser(f.ports), null); assert.deepEqual(f.codes, []);
  }
  const f = fixture(); f.result = async () => { f.active = false; return { type: 'success', url: `${REDIRECT}?code=unused` }; };
  assert.equal(await signInWithGoogleBrowser(f.ports), null); assert.deepEqual(f.codes, []);
});

test('a session restored while Google is open cannot be replaced', async () => {
  const f = fixture(); f.principal = { user: { id: 'another-owner' } };
  assert.equal(await signInWithGoogleBrowser(f.ports), null);
  assert.deepEqual(f.codes, []); assert.deepEqual(f.owners, []); assert.deepEqual(f.arms, []);
});

test('rejects expired attempts, failed exchanges and expired sessions without leaking credentials', async () => {
  const expired = fixture(); expired.result = async () => { expired.time += 600000; return { type: 'success', url: `${REDIRECT}?code=expired` }; };
  await assert.rejects(signInWithGoogleBrowser(expired.ports)); assert.deepEqual(expired.codes, []);
  for (const response of [
    { data: { session: null }, error: new Error('private error') },
    { data: { session: { user: { id: OWNER }, expires_at: 1 } }, error: null },
  ]) {
    const f = fixture(); f.exchange = async () => response;
    await assert.rejects(signInWithGoogleBrowser(f.ports), e => !e.message.includes('private'));
    assert.equal(f.cancelled, 1); assert.deepEqual(f.owners, []);
  }
});

test('callback construction permits secure origins and loopback only', () => {
  for (const origin of ['http://localhost:8084','http://127.0.0.1:8084','https://mobile.example.invalid']) assert.equal(browserOAuthRedirect(origin), `${origin}/auth/callback`);
  for (const origin of ['http://example.invalid','https://user@example.invalid','javascript:alert(1)','http://localhost:8084/path','http://localhost:8084/?next=foreign']) assert.throws(() => browserOAuthRedirect(origin));
});
