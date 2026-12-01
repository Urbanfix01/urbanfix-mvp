import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
import { brandAnimationMock } from './helpers/brandNativeMock.mjs';

const previousAct = globalThis.IS_REACT_ACT_ENVIRONMENT;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const email = 'recovery@example.invalid';
const otherEmail = 'other@example.invalid';
const password = 'Test Only 123!';
const user = (address = email, id = 'recovery-owner') => ({ id, email: address, is_anonymous: false });
const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};

function fixture() {
  const f = globalThis.__passwordRecovery = {
    now: Date.now(), clients: [], requests: [], verifications: [], updates: [], primaryAccesses: 0,
    diskWrites: 0, signouts: 0, closures: 0, urls: [], controller: null,
    primary: Object.freeze({ user: Object.freeze(user('principal@example.invalid', 'principal-owner')), access_token: 'synthetic-principal' }),
  };
  f.valid = () => ({ data: { user: user(), session: { user: user(), access_token: 'synthetic-recovery-access', refresh_token: 'synthetic-recovery-refresh', token_type: 'bearer', expires_at: f.now / 1000 + 3600 } }, error: null });
  f.onRequest = async () => ({ data: {}, error: null });
  f.onVerify = async () => f.valid();
  f.onUpdate = async () => ({ data: { user: user() }, error: null });
  f.makeAuth = () => {
    const handle = {
      session: null, disposed: 0, aborted: false,
      dispose() { handle.disposed++; handle.aborted = true; handle.session = null; },
      auth: {
        async resetPasswordForEmail(...args) { f.requests.push(args); return f.onRequest(...args); },
        async verifyOtp(...args) {
          f.verifications.push(args);
          const result = await f.onVerify(...args);
          // Match the factory contract even for a transport that resolves after abort.
          if (!handle.aborted) handle.session = result.data?.session ?? null;
          return result;
        },
        async updateUser(...args) { f.updates.push(args); return f.onUpdate(...args); },
        async getSession() { return { data: { session: handle.session }, error: null }; },
        async signOut() { f.signouts++; throw Error('Recovery must not revoke sessions'); },
        async setSession() { throw Error('Recovery cannot import sessions'); },
      },
    };
    f.clients.push(handle);
    return handle;
  };
  f.start = () => recoveryModule.createPasswordRecovery({ createRecoveryAuth: f.makeAuth, now: () => f.now });
  return f;
}

const recoveryModule = await loadMobile('src/services/passwordRecovery.ts', {
  '../lib/supabase': `export const supabase=new Proxy({},{get(){globalThis.__passwordRecovery.primaryAccesses++;throw Error('Principal auth is forbidden')}});export const createRecoveryAuth=()=>globalThis.__passwordRecovery.makeAuth();`,
  '@react-native-async-storage/async-storage': `export default {setItem(){globalThis.__passwordRecovery.diskWrites++;throw Error('No recovery storage')}};`,
  '../utils/config': `export const getWebApiUrl=path=>'https://web.example.invalid'+path;`,
});
globalThis.__passwordRecoveryModule = recoveryModule;

const { default: Dialog } = await loadMobile('src/screens/auth/PasswordRecoveryDialog.tsx', {
  'react-native': `import React from 'react';export const Modal='Modal',View='View',Text='Text',Pressable='Button',ActivityIndicator='Spinner',KeyboardAvoidingView='KeyboardAvoidingView',ScrollView='ScrollView';export const TextInput=React.forwardRef((props,ref)=>{React.useImperativeHandle(ref,()=>({focus(){}}));return React.createElement('Input',props)});export const Platform={OS:'android'},StyleSheet={create:x=>x},Linking={openURL:async url=>{const f=globalThis.__passwordRecovery;f.urls.push(url);if(f.webFailure)throw Error('Browser unavailable')}};;export const Image='Image';${brandAnimationMock}`,
  'react-native-safe-area-context': `export const SafeAreaView='SafeAreaView';`,
  '@react-navigation/native': `export const useNavigation=()=>({});`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  '../components/molecules/ScreenHeader': `export const ScreenHeader='ScreenHeader';`,
  '../../services/passwordRecovery': `const m=globalThis.__passwordRecoveryModule;export const RECOVERY_PASSWORD_HINT=m.RECOVERY_PASSWORD_HINT;export const createPasswordRecovery=()=>{const f=globalThis.__passwordRecovery;f.controller=m.createPasswordRecovery({createRecoveryAuth:f.makeAuth,now:()=>f.now});return f.controller};`,
  '../../utils/config': `export const getWebApiUrl=path=>'https://web.example.invalid'+path;`,
});
const render = async f => {
  let tree;
  await act(async () => { tree = create(React.createElement(Dialog, { email, onClose: () => f.closures++ })); });
  return tree;
};
const button = (tree, label) => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === label);
const field = (tree, label) => tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === label);
const press = async (tree, label) => { await act(async () => { await button(tree, label).props.onPress(); }); };
const type = async (tree, label, value) => { await act(async () => { field(tree, label).props.onChangeText(value); }); };
const closeTree = async tree => { await act(async () => { tree.unmount(); }); };
const uiReady = async (f, tree) => {
  await press(tree, 'Solicitar recuperación');
  await type(tree, 'Código de recuperación', '12345678');
  await press(tree, 'Verificar código');
  await type(tree, 'Nueva contraseña', password);
  await type(tree, 'Confirmar nueva contraseña', password);
};

const ready = async (f, controller = f.start()) => {
  assert.equal(await controller.request(email), true);
  assert.equal(await controller.verify('12345678'), true);
  return controller;
};
const untouched = f => {
  assert.equal(f.primaryAccesses, 0);
  assert.equal(f.diskWrites, 0);
  assert.equal(f.signouts, 0);
  assert.deepEqual(f.primary, { user: user('principal@example.invalid', 'principal-owner'), access_token: 'synthetic-principal' });
};

after(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = previousAct;
  delete globalThis.__passwordRecovery;
  delete globalThis.__passwordRecoveryModule;
});

test('default factory is lazy; successful recovery uses exact SDK parameters and never touches principal auth', async () => {
  const f = fixture();
  const controller = recoveryModule.createPasswordRecovery({ now: () => f.now });
  assert.equal(f.clients.length, 0);
  assert.equal(await controller.request(` ${email.toUpperCase()} `), true);
  assert.deepEqual(f.requests, [[email, { redirectTo: 'https://web.example.invalid/reset-password' }]]);
  assert.equal(controller.getSnapshot().message, recoveryModule.RECOVERY_REQUEST_FEEDBACK);
  assert.match(controller.getSnapshot().message, /Si existe/);
  assert.equal(await controller.verify(' 12345678 '), true);
  assert.deepEqual(f.verifications, [[{ email, token: '12345678', type: 'recovery' }]]);
  assert.equal(await controller.update(password, password), true);
  assert.deepEqual(f.updates, [[{ password }]]);
  assert.equal(controller.getSnapshot().step, 'confirmed');
  assert.equal(controller.getSnapshot().verifiedUntil, null);
  assert.equal(f.clients[0].disposed, 1);
  assert.equal(f.clients[0].session, null);
  assert.equal(await controller.update(password, password), false);
  assert.doesNotMatch(JSON.stringify(controller.getSnapshot()), /synthetic|Test Only|12345678/);
  controller.dispose(); controller.dispose();
  untouched(f);
});

test('request validation and own successful request are mandatory before verify or update', async () => {
  const f = fixture(), controller = f.start();
  for (const value of ['', 'missing-at', 'a b@example.invalid', 'a@host', `${'a'.repeat(321)}@example.invalid`]) {
    assert.equal(await controller.request(value), false);
  }
  assert.equal(await controller.verify('12345678'), false);
  assert.equal(await controller.update(password, password), false);
  assert.equal(f.clients.length, 0);
  f.onRequest = async () => ({ error: { status: 500, message: `private account ${email}` } });
  assert.equal(await controller.request(email), false);
  assert.equal(await controller.verify('12345678'), false);
  assert.equal(await controller.update(password, password), false);
  assert.doesNotMatch(controller.getSnapshot().error.message, /private|recovery@example/);
  assert.equal(f.requests.length, 1); assert.equal(f.verifications.length, 0); assert.equal(f.updates.length, 0);
  controller.dispose(); untouched(f);
});

test('request feedback never distinguishes a missing account or claims that mail was delivered', async () => {
  const accepted = fixture(), normal = accepted.start();
  await normal.request(email);
  const expected = normal.getSnapshot();
  normal.dispose();
  for (const code of ['user_not_found', 'email_not_found']) {
    for (const thrown of [false, true]) {
      const f = fixture(), controller = f.start();
      f.onRequest = async () => {
        const error = { code, status: 404, message: 'This private account does not exist' };
        if (thrown) throw error;
        return { error };
      };
      assert.equal(await controller.request(email), true);
      const snapshot = controller.getSnapshot();
      assert.equal(snapshot.step, expected.step);
      assert.equal(snapshot.message, expected.message);
      assert.equal(snapshot.error, expected.error);
      assert.equal(await controller.update(password, password), false);
      assert.equal(f.updates.length, 0);
      controller.dispose(); untouched(f);
    }
  }
});

test('request cooldown is 60 seconds, survives cancellation, and double submits do not send twice', async () => {
  const f = fixture(), controller = f.start(), pending = deferred();
  f.onRequest = () => pending.promise;
  const first = controller.request(email);
  assert.equal(await controller.request(email), false);
  assert.equal(f.requests.length, 1);
  assert.equal(controller.cancel(), true);
  assert.equal(await controller.request(otherEmail), false);
  f.now += 59_999;
  assert.equal(await controller.request(email), false);
  f.now++;
  f.onRequest = async () => ({ data: {}, error: null });
  assert.equal(await controller.request(otherEmail), true);
  pending.resolve({ data: {}, error: null });
  assert.equal(await first, false);
  assert.equal(controller.getSnapshot().email, otherEmail);
  assert.equal(controller.getSnapshot().step, 'code');
  assert.equal(f.clients[0].disposed, 1);
  controller.dispose(); untouched(f);
});

test('cancelled late requests and verifications never restore authorization or notify subscribers', async () => {
  for (const phase of ['request', 'verify']) {
    for (const rejected of [false, true]) {
      const f = fixture(), controller = f.start(), pending = deferred();
      let operation;
      if (phase === 'request') { f.onRequest = () => pending.promise; operation = controller.request(email); }
      else { await controller.request(email); f.onVerify = () => pending.promise; operation = controller.verify('12345678'); }
      assert.equal(controller.cancel(), true);
      let notifications = 0;
      controller.subscribe(() => notifications++);
      const snapshot = controller.getSnapshot();
      rejected ? pending.reject(new TypeError('network private detail')) : pending.resolve(phase === 'verify' ? f.valid() : { error: null });
      assert.equal(await operation, false);
      assert.equal(controller.getSnapshot(), snapshot);
      assert.equal(notifications, 0);
      assert.equal(await controller.update(password, password), false);
      assert.equal(f.clients[0].session, null);
      assert.equal(f.clients[0].disposed, 1);
      controller.dispose(); untouched(f);
    }
  }
});

test('resending during a late verify disposes its client and only the new request can authorize', async () => {
  const f = fixture(), controller = f.start(), pending = deferred();
  await controller.request(email);
  f.onVerify = () => pending.promise;
  const first = controller.verify('12345678');
  assert.equal(await controller.verify('87654321'), false);
  f.now += 60_000;
  assert.equal(await controller.request(otherEmail), true);
  pending.resolve(f.valid());
  assert.equal(await first, false);
  assert.equal(f.clients[0].disposed, 1);
  assert.equal(controller.getSnapshot().email, otherEmail);
  assert.equal(controller.getSnapshot().step, 'code');
  assert.equal(await controller.update(password, password), false);
  f.onVerify = async () => { const result = f.valid(); result.data.user = user(otherEmail); result.data.session.user = user(otherEmail); return result; };
  assert.equal(await controller.verify('87654321'), true);
  assert.equal(controller.getSnapshot().step, 'password');
  controller.dispose(); untouched(f);
});

test('6 through 10 numeric digits are supported; invalid local formats never reach the SDK', async () => {
  for (let length = 6; length <= 10; length++) {
    const f = fixture(), controller = f.start();
    await controller.request(email);
    assert.equal(await controller.verify('1'.repeat(length)), true);
    assert.equal(f.verifications[0][0].token.length, length);
    controller.dispose();
  }
  const f = fixture(), controller = f.start();
  await controller.request(email);
  for (const token of ['12345', '12345678901', '1234a678', '１２３４５６', '1234 5678', '']) assert.equal(await controller.verify(token), false);
  assert.equal(f.verifications.length, 0);
  controller.dispose(); untouched(f);
});

test('invalid or expired server codes do not authorize and manual verification uses a clean client', async () => {
  for (const code of ['otp_expired', 'otp_disabled', 'validation_failed']) {
    const f = fixture(), controller = f.start();
    await controller.request(email);
    f.onVerify = async () => ({ data: { user: null, session: null }, error: { code, status: 403 } });
    assert.equal(await controller.verify('12345678'), false);
    assert.equal(controller.getSnapshot().error.kind, 'code');
    assert.equal(await controller.update(password, password), false);
    assert.equal(f.clients[0].disposed, 1);
    f.onVerify = async () => f.valid();
    assert.equal(await controller.verify('87654321'), true);
    assert.equal(f.clients.length, 2);
    controller.dispose(); untouched(f);
  }
});

test('verify rejects absent sessions/users, anonymous users, mismatched identities/emails and missing tokens', async () => {
  const cases = [
    data => { data.session = null; }, data => { data.user = null; },
    data => { data.user.email = otherEmail; }, data => { data.session.user.email = otherEmail; },
    data => { data.session.user.id = 'different-owner'; }, data => { data.user.id = ''; },
    data => { data.user.is_anonymous = true; }, data => { data.session.access_token = ''; },
    data => { data.session.refresh_token = ''; }, data => { data.session.user = null; },
  ];
  for (const mutate of cases) {
    const f = fixture(), controller = f.start(); await controller.request(email);
    f.onVerify = async () => { const value = f.valid(); mutate(value.data); return value; };
    assert.equal(await controller.verify('12345678'), false);
    assert.equal(controller.getSnapshot().step, 'email');
    assert.equal(controller.getSnapshot().error.kind, 'identity');
    assert.equal(f.clients[0].disposed, 1);
    assert.equal(await controller.update(password, password), false);
    assert.equal(f.updates.length, 0);
    controller.dispose(); untouched(f);
  }
});

test('missing, nonnumeric, nonfinite and elapsed expiry cannot establish authorization', async () => {
  for (const expiry of [undefined, null, '9999999999', NaN, Infinity, -1, 0, 'boundary']) {
    const f = fixture(), controller = f.start(); await controller.request(email);
    f.onVerify = async () => { const value = f.valid(); value.data.session.expires_at = expiry === 'boundary' ? f.now / 1000 : expiry; return value; };
    assert.equal(await controller.verify('12345678'), false);
    assert.equal(controller.getSnapshot().error.kind, 'expired');
    assert.equal(await controller.update(password, password), false);
    controller.dispose(); untouched(f);
  }
});

test('verified authorization expires before update and can be proactively purged after backgrounding', async () => {
  for (const tick of [false, true]) {
    const f = fixture(), controller = await ready(f);
    f.now = controller.getSnapshot().verifiedUntil;
    if (tick) controller.checkExpiry();
    assert.equal(await controller.update(password, password), false);
    assert.equal(controller.getSnapshot().step, 'email');
    assert.equal(controller.getSnapshot().error.kind, 'expired');
    assert.equal(controller.getSnapshot().verifiedUntil, null);
    assert.equal(f.clients[0].session, null);
    assert.equal(f.clients[0].disposed, 1);
    assert.equal(f.updates.length, 0);
    controller.dispose(); untouched(f);
  }
});

test('password policy matches the web and preserves exact valid characters', async () => {
  const f = fixture(), controller = await ready(f);
  for (const [value, confirmation] of [['Short1', 'Short1'], ['alllower1', 'alllower1'], ['ALLUPPER1', 'ALLUPPER1'], ['NoNumbers', 'NoNumbers'], [password, `${password} `]]) {
    assert.equal(await controller.update(value, confirmation), false);
    assert.equal(controller.getSnapshot().error.kind, 'validation');
  }
  assert.equal(f.updates.length, 0);
  assert.equal(await controller.update(` ${password} `, ` ${password} `), true);
  assert.deepEqual(f.updates, [[{ password: ` ${password} ` }]]);
  controller.dispose(); untouched(f);
});

test('update blocks double submit, request, verify, cancel and expiry cleanup until its response', async () => {
  const f = fixture(), controller = await ready(f), pending = deferred();
  f.onUpdate = () => pending.promise;
  const first = controller.update(password, password);
  assert.equal(controller.getSnapshot().busy, 'update');
  assert.equal(await controller.update(password, password), false);
  assert.equal(await controller.request(otherEmail), false);
  assert.equal(await controller.verify('12345678'), false);
  assert.equal(controller.cancel(), false);
  f.now += 3_600_000; controller.checkExpiry();
  assert.equal(controller.getSnapshot().busy, 'update');
  assert.equal(f.clients[0].disposed, 0);
  pending.resolve({ data: { user: user() }, error: null });
  assert.equal(await first, true);
  assert.equal(f.updates.length, 1);
  assert.equal(controller.getSnapshot().step, 'confirmed');
  controller.dispose(); untouched(f);
});

test('update requires the expected confirmed user, including its email; empty success fails closed', async () => {
  for (const result of [{ error: null }, { data: {}, error: null }, { data: { user: null }, error: null }, { data: { user: user(otherEmail) }, error: null }, { data: { user: user(email, 'other-owner') }, error: null }]) {
    const f = fixture(), controller = await ready(f);
    f.onUpdate = async () => result;
    assert.equal(await controller.update(password, password), false);
    assert.equal(controller.getSnapshot().step, 'email');
    assert.equal(controller.getSnapshot().error.kind, 'unconfirmed');
    assert.equal(controller.getSnapshot().verifiedUntil, null);
    assert.equal(f.clients[0].disposed, 1);
    assert.equal(await controller.update(password, password), false);
    assert.equal(f.updates.length, 1);
    controller.dispose(); untouched(f);
  }
});

test('429 errors are explained in every phase, request cooldown extends from the response, with no automatic retry', async () => {
  for (const phase of ['request', 'verify', 'update']) {
    const f = fixture(), controller = f.start();
    const rateLimit = async () => { f.now += 90_000; return { error: { status: 429, message: 'private backend message' } }; };
    if (phase === 'request') f.onRequest = rateLimit;
    else { await controller.request(email); if (phase === 'update') await controller.verify('12345678'); }
    if (phase === 'verify') f.onVerify = rateLimit;
    if (phase === 'update') f.onUpdate = rateLimit;
    assert.equal(await (phase === 'request' ? controller.request(email) : phase === 'verify' ? controller.verify('12345678') : controller.update(password, password)), false);
    assert.equal(controller.getSnapshot().error.kind, 'rate-limit');
    assert.match(controller.getSnapshot().error.message, /Esperá unos minutos/);
    assert.equal(f.requests.length, 1);
    if (phase === 'request') {
      assert.equal(controller.getSnapshot().resendAvailableAt, f.now + 60_000);
      assert.equal(await controller.request(email), false);
    }
    assert.equal(f.verifications.length, phase === 'request' ? 0 : 1);
    assert.equal(f.updates.length, phase === 'update' ? 1 : 0);
    controller.dispose(); untouched(f);
  }
});

test('network failures release locks, do not retry mutations and invalidate ambiguous updates', async () => {
  for (const phase of ['request', 'verify', 'update']) {
    const f = fixture(), controller = f.start();
    const failure = async () => { throw new TypeError('synthetic secret network detail'); };
    if (phase !== 'request') await controller.request(email);
    if (phase === 'update') await controller.verify('12345678');
    f[phase === 'request' ? 'onRequest' : phase === 'verify' ? 'onVerify' : 'onUpdate'] = failure;
    assert.equal(await (phase === 'request' ? controller.request(email) : phase === 'verify' ? controller.verify('12345678') : controller.update(password, password)), false);
    assert.equal(controller.getSnapshot().busy, null);
    assert.equal(controller.getSnapshot().error.kind, 'connection');
    assert.doesNotMatch(controller.getSnapshot().error.message, /synthetic secret/);
    if (phase === 'update') {
      assert.match(controller.getSnapshot().error.message, /No pudimos confirmar/);
      assert.equal(await controller.update(password, password), false);
      assert.equal(f.updates.length, 1);
    }
    assert.equal(f.requests.length, 1);
    assert.equal(f.clients[0].disposed, 1);
    controller.dispose(); untouched(f);
  }
});

test('an explicit password validation error allows a manual correction only while authorized', async () => {
  for (const code of ['same_password', 'weak_password']) {
    const f = fixture(), controller = await ready(f);
    f.onUpdate = async () => ({ data: { user: null }, error: { code, status: 422 } });
    assert.equal(await controller.update(password, password), false);
    assert.equal(controller.getSnapshot().step, 'password');
    assert.equal(controller.getSnapshot().error.kind, 'validation');
    f.onUpdate = async () => ({ data: { user: user() }, error: null });
    assert.equal(await controller.update('Another Test 123!', 'Another Test 123!'), true);
    assert.equal(f.updates.length, 2);
    controller.dispose(); untouched(f);
  }
});

test('dispose is terminal and discards late update responses, all authorization and subscribers', async () => {
  const f = fixture(), controller = await ready(f), pending = deferred();
  let notifications = 0;
  controller.subscribe(() => notifications++);
  f.onUpdate = () => pending.promise;
  const operation = controller.update(password, password);
  controller.dispose(); controller.dispose();
  const count = notifications;
  pending.resolve({ data: { user: user() }, error: null });
  assert.equal(await operation, false);
  assert.equal(notifications, count);
  assert.equal(await controller.update(password, password), false);
  assert.equal(await controller.request(email), false);
  assert.equal(await controller.verify('12345678'), false);
  assert.equal(controller.cancel(), false);
  assert.equal(f.clients[0].disposed, 1);
  assert.equal(f.clients[0].session, null);
  assert.deepEqual(controller.getSnapshot(), { step: 'email', email: '', busy: null, error: null, message: '', resendAvailableAt: 0, verifiedUntil: null });
  untouched(f);
});

test('dialog uses accessible native controls, safe areas, keyboard handling and an editable prefilled email', async () => {
  const f = fixture(), tree = await render(f);
  try {
    assert.equal(field(tree, 'Correo electrónico').props.value, email);
    assert.equal(field(tree, 'Correo electrónico').props.keyboardType, 'email-address');
    assert.equal(field(tree, 'Correo electrónico').props.autoCapitalize, 'none');
    assert.equal(tree.root.findByType('KeyboardAvoidingView').props.behavior, 'height');
    assert.equal(tree.root.findByType('ScrollView').props.keyboardShouldPersistTaps, 'handled');
    const safeEdges = tree.root.findAllByType('SafeAreaView').flatMap(node => node.props.edges);
    assert.deepEqual(safeEdges.sort(), ['bottom', 'left', 'right', 'top']);
    assert.equal(tree.root.findByType('Modal').props.allowSwipeDismissal, false);
    await type(tree, 'Correo electrónico', ` ${otherEmail} `);
    await press(tree, 'Solicitar recuperación');
    assert.equal(f.requests[0][0], otherEmail);
    assert.equal(field(tree, 'Código de recuperación').props.keyboardType, 'number-pad');
    assert.equal(field(tree, 'Código de recuperación').props.maxLength, 10);
    assert.equal(field(tree, 'Código de recuperación').props.autoComplete, 'one-time-code');
    assert.ok(tree.root.findAllByType('Button').some(node => /Reenviar código/.test(node.props.accessibilityLabel) && node.props.disabled));
  } finally { await closeTree(tree); untouched(f); }
});

test('Strict Mode effect cleanup creates a fresh usable dialog service', async () => {
  const f = fixture(); let tree;
  await act(async () => { tree = create(React.createElement(React.StrictMode, null, React.createElement(Dialog, { email, onClose: () => f.closures++ }))); });
  try {
    await press(tree, 'Solicitar recuperación');
    assert.equal(f.requests.length, 1);
    assert.equal(f.controller.getSnapshot().step, 'code');
    await press(tree, 'Cancelar recuperación');
    assert.equal(f.closures, 1);
  } finally { await closeTree(tree); untouched(f); }
});

test('dialog hides both passwords, preserves their characters when toggling and shows only confirmed success', async () => {
  const f = fixture(), tree = await render(f);
  try {
    await uiReady(f, tree);
    assert.equal(field(tree, 'Nueva contraseña').props.secureTextEntry, true);
    assert.equal(field(tree, 'Confirmar nueva contraseña').props.secureTextEntry, true);
    await press(tree, 'Mostrar contraseñas');
    assert.equal(field(tree, 'Nueva contraseña').props.secureTextEntry, false);
    assert.equal(field(tree, 'Confirmar nueva contraseña').props.secureTextEntry, false);
    assert.equal(field(tree, 'Nueva contraseña').props.value, password);
    await press(tree, 'Ocultar contraseñas');
    await press(tree, 'Guardar nueva contraseña');
    assert.ok(button(tree, 'Volver al ingreso'));
    assert.equal(tree.root.findAllByType('Input').length, 0);
    assert.match(JSON.stringify(tree.toJSON()), /servidor confirmó/);
    await press(tree, 'Volver al ingreso');
    assert.equal(f.closures, 1);
    assert.equal(f.clients[0].disposed, 1);
  } finally { await closeTree(tree); untouched(f); }
});

test('dialog guards stale double-submit and every close path while update is in flight', async () => {
  const f = fixture(), tree = await render(f), pending = deferred();
  try {
    await uiReady(f, tree);
    f.onUpdate = () => pending.promise;
    const save = button(tree, 'Guardar nueva contraseña').props.onPress;
    await act(async () => { save(); save(); });
    assert.equal(f.updates.length, 1);
    assert.equal(button(tree, 'Cerrar recuperación').props.disabled, true);
    assert.equal(button(tree, 'Cancelar recuperación').props.disabled, true);
    await press(tree, 'Cancelar recuperación');
    await act(async () => { tree.root.findByType('Modal').props.onRequestClose(); });
    assert.equal(f.closures, 0);
    assert.equal(f.clients[0].disposed, 0);
    await act(async () => { pending.resolve({ data: { user: user() }, error: null }); });
    assert.ok(button(tree, 'Volver al ingreso'));
  } finally { await closeTree(tree); untouched(f); }
});

test('dialog cancellation and unmount abort a pending request and ignore its late result', async () => {
  for (const cancel of [true, false]) {
    const f = fixture(), pending = deferred(); f.onRequest = () => pending.promise;
    const tree = await render(f);
    await press(tree, 'Solicitar recuperación');
    if (cancel) { await press(tree, 'Cancelar recuperación'); assert.equal(f.closures, 1); }
    await closeTree(tree);
    await act(async () => { pending.resolve({ data: {}, error: null }); });
    assert.equal(f.clients[0].disposed, 1);
    assert.equal(f.controller.getSnapshot().step, 'email');
    assert.equal(f.controller.getSnapshot().email, '');
    untouched(f);
  }
});

test('dialog removes password fields on expiry and on unconfirmed update without a success screen', async () => {
  for (const expire of [true, false]) {
    const f = fixture(), tree = await render(f);
    try {
      await uiReady(f, tree);
      if (expire) {
        f.now = f.controller.getSnapshot().verifiedUntil;
        await act(async () => { f.controller.checkExpiry(); });
        assert.match(JSON.stringify(tree.toJSON()), /recuperación venció/);
      } else {
        f.onUpdate = async () => ({ data: { user: null }, error: null });
        await press(tree, 'Guardar nueva contraseña');
        assert.match(JSON.stringify(tree.toJSON()), /No pudimos confirmar/);
      }
      assert.equal(field(tree, 'Nueva contraseña'), undefined);
      assert.equal(button(tree, 'Volver al ingreso'), undefined);
      assert.ok(field(tree, 'Correo electrónico'));
      assert.equal(f.clients[0].disposed, 1);
    } finally { await closeTree(tree); untouched(f); }
  }
});

test('web fallback opens a plain recovery URL only on demand and reports browser failures', async () => {
  const f = fixture(), tree = await render(f);
  try {
    assert.equal(f.urls.length, 0);
    await uiReady(f, tree);
    f.webFailure = true;
    await press(tree, 'Continuar en la web');
    assert.deepEqual(f.urls, ['https://web.example.invalid/reset-password']);
    assert.equal(f.clients[0].disposed, 1);
    assert.equal(f.controller.getSnapshot().verifiedUntil, null);
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos abrir/);
    assert.ok(field(tree, 'Correo electrónico'));
  } finally { await closeTree(tree); untouched(f); }
});
