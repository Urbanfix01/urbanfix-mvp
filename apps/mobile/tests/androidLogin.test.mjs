import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
import { brandAnimationMock } from './helpers/brandNativeMock.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const previousDev = globalThis.__DEV__; globalThis.__DEV__ = false;
const owner = '11111111-1111-4111-8111-111111111111';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const validSession = () => ({ user: { id: owner, email: 'qa@example.invalid', user_metadata: { full_name: 'Persona QA' } }, expires_at: Date.now()/1000+3600 });
function fixture() {
  const f = globalThis.__androidLogin = { storage: new Map(), alerts: [], oauth: [], browser: [], passwords: [], signups: [], verifications: [], resends: [], media: [], profileUpdates: [], metadata: [], audience: [], cancelled: 0, focus: [], session: null, upserts: 0, exchanges: 0, platform: 'android', applePrompts: [], appleExchanges: [], appOwnership: 'standalone', executionEnvironment: 'bare' };
  f.windowHeight = 780;
  f.screenHeight = 800;
  f.browserResult = async () => ({ type: 'success', url: 'urbanfix-preview://auth/callback?code=synthetic-code' });
  f.oauthResult = async () => ({ data: { url: 'https://accounts.example.invalid/oauth' }, error: null });
  f.passwordResult = async credentials => { f.passwords.push(credentials); f.session = validSession(); return { data: { session: f.session }, error: null }; };
  f.signupResult = async () => ({ data: { user: validSession().user, session: null }, error: null });
  f.verifyResult = async credentials => { f.verifications.push(credentials); f.session = validSession(); return { data: { session: f.session }, error: null }; };
  f.resendResult = async credentials => { f.resends.push(credentials); return { error: null }; };
  f.appleAvailability = async () => true;
  f.appleResult = async () => ({ identityToken: 'synthetic-apple-identity', email: 'qa@example.invalid', fullName: { givenName: 'Persona', familyName: 'QA' } });
  f.appleExchange = async credentials => { f.appleExchanges.push(credentials); f.session = validSession(); return { data: { session: f.session }, error: null }; };
  f.from = table => {
    assert.equal(table, 'profiles'); const call = { owner: null };
    const query = {
      update: fields => { call.fields = fields; f.profileUpdates.push(call); return query; },
      upsert: () => { f.upserts++; return Promise.resolve({ error: Error('Protected profile columns cannot be updated') }); },
      eq: (column, value) => { assert.equal(column, 'id'); call.owner = value; return query; },
      then: (resolve, reject) => Promise.resolve({ data: { id: owner }, error: null }).then(resolve, reject),
    }; return query;
  };
  return f;
}
const { default: Login } = await loadMobile('src/screens/auth/LoginScreen.tsx', {
  './PasswordRecoveryDialog': `export default 'RecoveryDialog';`,
  '../../lib/mobileOAuth': `const f=()=>globalThis.__androidLogin;export const mobileOAuth={begin:async()=>({id:'fixture-attempt'}),cancel:async()=>{},getSnapshot:()=>({status:'idle'}),complete:async()=>{f().exchanges++;f().session={user:{id:'${owner}',email:'qa@example.invalid',user_metadata:{full_name:'Persona QA'}},expires_at:Date.now()/1000+3600};return{user:f().session.user}}};`,
  '../../services/registrationMedia': `const f=()=>globalThis.__androidLogin;export const registrationMedia={apply:async(owner,email)=>{f().media.push({owner,email})},save:async()=>{}};`,
  'react-native': `import React from 'react';const f=()=>globalThis.__androidLogin;export const View='View',Text='Text',TouchableOpacity='Button',KeyboardAvoidingView='KeyboardAvoidingView',ScrollView='ScrollView',Image='Image',ActivityIndicator='Spinner';export const TextInput=React.forwardRef((props,ref)=>{React.useImperativeHandle(ref,()=>({focus:()=>f().focus.push(props.accessibilityLabel||props.placeholder)}));return React.createElement('Input',props)});export const Platform={get OS(){return f().platform}},StyleSheet={create:x=>x},Alert={alert:(...args)=>f().alerts.push(args)},Dimensions={get:name=>({height:name==='screen'?f().screenHeight:f().windowHeight})},useWindowDimensions=()=>({width:360,height:f().windowHeight,fontScale:1.3});export const StatusBar='StatusBar',Keyboard={dismiss:()=>{f().keyboardDismissed=true}};${brandAnimationMock}`,
  '@react-native-async-storage/async-storage': `const f=()=>globalThis.__androidLogin;export default{getItem:async k=>f().storage.get(k)||null,setItem:async(k,v)=>f().storage.set(k,v),removeItem:async k=>f().storage.delete(k)};`,
  'react-native-safe-area-context': `export const SafeAreaView='SafeAreaView';export const useSafeAreaInsets=()=>({top:32,bottom:24,left:0,right:0});`,
  'expo-linear-gradient': `export const LinearGradient='Gradient';`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  'expo-web-browser': `const f=()=>globalThis.__androidLogin;export function maybeCompleteAuthSession(){};export async function openAuthSessionAsync(...args){f().browser.push(args);return f().browserResult()};export async function openBrowserAsync(){throw Error('A second browser is not an auth fallback')};`,
  'expo-auth-session': `export const makeRedirectUri=()=> 'exp://localhost/auth/callback';`,
  'expo-apple-authentication': `const f=()=>globalThis.__androidLogin;export const AppleAuthenticationScope={FULL_NAME:1,EMAIL:2};export const isAvailableAsync=()=>f().appleAvailability();export const signInAsync=options=>{f().applePrompts.push(options);return f().appleResult()};`,
  'expo-image-picker': `export const MediaTypeOptions={Images:'images'};`,
  'expo-constants': `const f=()=>globalThis.__androidLogin;export default{get appOwnership(){return f().appOwnership},get executionEnvironment(){return f().executionEnvironment},expoConfig:{scheme:'urbanfix-preview'}};`,
  '../../lib/supabase': `const f=()=>globalThis.__androidLogin;export function assertSupabaseConfig(){};export const supabase={auth:{signInWithIdToken:value=>f().appleExchange(value),signInWithOAuth:async value=>{f().oauth.push(value);return f().oauthResult(value)},getSession:async()=>({data:{session:f().session},error:null}),updateUser:async value=>{f().metadata.push(value);return{error:null}},signInWithPassword:value=>f().passwordResult(value),signUp:async value=>{f().signups.push(value);return f().signupResult(value)},verifyOtp:value=>f().verifyResult(value),resend:value=>f().resendResult(value),resetPasswordForEmail:async()=>{throw Error('Recovery uses an isolated client')}} ,from:t=>f().from(t)};`,
  '../../services/StorageService': `export async function uploadImageToSupabase(){throw Error('No real uploads in a login test')}`,
  '../../utils/audience': `const f=()=>globalThis.__androidLogin;export async function beginAudienceSignIn(value){f().audience.push(value);f().intent=value};export function cancelAudienceSignIn(){f().cancelled++;f().intent=null};export async function setStoredAudience(){}`,
  '../../utils/argentinaGeo': `export async function getArgentinaProvinces(){return[{label:'Salta',value:'Salta'}]};export async function getArgentinaCitiesByProvince(){return[{label:'Salta',value:'Salta'}]};`,
  '../../components/molecules/OptionSelectModal': `export const OptionSelectModal='OptionSelect';`,
});
const button = (tree, text) => tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(child => child.props.children === text));
const render = async ({ register = false, audience = 'Profesional' } = {}) => { let tree; await act(async () => { tree = create(React.createElement(Login)); }); await act(async () => button(tree, register ? 'Crear cuenta' : 'Iniciar sesión').props.onPress()); await act(async () => button(tree, audience).props.onPress()); return tree; };
const close = async tree => { await act(async () => tree.unmount()); };
const input = (tree, placeholder) => tree.root.findAllByType('Input').find(node => node.props.placeholder === placeholder);
after(() => { globalThis.__DEV__ = previousDev; delete globalThis.__androidLogin; });

test('the onboarding form switches between access and registration for the same profile', async () => {
  const f = fixture(), tree = await render({ audience: 'Vecino' });
  try {
    await act(async () => {
      input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid');
      input(tree, 'Contraseña').props.onChangeText('Existing password');
      button(tree, 'Quiero crear una cuenta').props.onPress();
    });
    assert.ok(button(tree, 'Crear cuenta'));
    assert.ok(input(tree, 'Nombre completo'));
    assert.equal(input(tree, 'Correo electrónico').props.value, 'qa@example.invalid');
    assert.equal(input(tree, 'Contraseña').props.value, '');
    assert.equal(input(tree, 'Contraseña').props.autoComplete, 'new-password');
    assert.match(JSON.stringify(tree.toJSON()), /Vecino/);

    await act(async () => button(tree, 'Ya tengo cuenta. Iniciar sesión').props.onPress());
    assert.ok(button(tree, 'Ingresar'));
    assert.equal(input(tree, 'Nombre completo'), undefined);
    assert.equal(input(tree, 'Contraseña').props.autoComplete, 'current-password');
    assert.equal(f.passwords.length + f.signups.length + f.oauth.length, 0);
  } finally { await close(tree); }
});

test('Android password entry preserves exact characters, supports focus and never auto-capitalizes', async () => {
  const f = fixture(), tree = await render();
  try {
    const password = input(tree, 'Contraseña');
    assert.equal(password.props.autoCapitalize, 'none');
    assert.equal(password.props.autoComplete, 'current-password');
    assert.ok(password.props.style.minHeight >= 44);
    await act(async () => input(tree, 'Correo electrónico').props.onChangeText(' qa@example.invalid '));
    await act(async () => password.props.onChangeText('smallCase! 123'));
    await act(async () => input(tree, 'Correo electrónico').props.onSubmitEditing());
    assert.deepEqual(f.focus, ['Contraseña']);
    const toggle = tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === 'Mostrar contraseña');
    await act(async () => toggle.props.onPress());
    assert.equal(input(tree, 'Contraseña').props.secureTextEntry, false);
    assert.equal(input(tree, 'Contraseña').props.value, 'smallCase! 123');
    await act(async () => button(tree, 'Ingresar').props.onPress());
    assert.deepEqual(f.passwords, [{ email: 'qa@example.invalid', password: 'smallCase! 123' }]);
  } finally { await close(tree); }
});

test('Android keeps the credentials form and keyboard stable while switching from email to password', async () => {
  const f = fixture();
  f.screenHeight = 920;
  f.windowHeight = 900;
  const tree = await render();
  try {
    const scroll = () => tree.root.findByType('ScrollView').props;
    const email = () => input(tree, 'Correo electrónico').props;
    assert.equal(tree.root.findByType('KeyboardAvoidingView').props.behavior, 'padding');
    assert.equal(scroll().keyboardDismissMode, 'none');
    assert.equal(scroll().removeClippedSubviews, false);
    assert.equal(email().submitBehavior, 'submit');
    const original = scroll().contentContainerStyle;
    await act(async () => {
      email().onSubmitEditing();
      input(tree, 'Contraseña').props.onFocus();
      input(tree, 'Contraseña').props.onChangeText('Teclado de prueba 3!');
    });
    await act(async () => {
      f.windowHeight = 540;
      tree.update(React.createElement(Login));
    });
    assert.deepEqual(scroll().contentContainerStyle, original);
    assert.deepEqual(f.focus, ['Contraseña']);
    const password = input(tree, 'Contraseña');
    assert.equal(password.props.value, 'Teclado de prueba 3!');
    assert.equal(password.props.secureTextEntry, true);
    const focusedStyle = password.parent.parent.props.style.filter(Boolean).at(-1);
    assert.deepEqual(Object.keys(focusedStyle), ['borderColor']);
  } finally { await close(tree); }
});

test('Google uses the preview callback once and updates only the signed-in owner allowed profile fields', async () => {
  const f = fixture(), pending = deferred(); f.browserResult = () => pending.promise;
  const tree = await render(); let first, second;
  try {
    const google = button(tree, 'Acceder con Google');
    await act(async () => { first = google.props.onPress(); second = google.props.onPress(); });
    assert.equal(f.oauth.length, 1); assert.equal(f.browser.length, 1);
    assert.equal(f.oauth[0].options.redirectTo, 'urbanfix-preview://auth/callback');
    assert.equal(f.oauth[0].options.skipBrowserRedirect, true);
    await act(async () => { pending.resolve({ type: 'success', url: 'urbanfix-preview://auth/callback?code=synthetic-code' }); await first; await second; });
    assert.equal(f.upserts, 0);
    assert.equal(f.profileUpdates.length, 1);
    assert.deepEqual(f.profileUpdates[0], { owner, fields: { email: 'qa@example.invalid', full_name: 'Persona QA' } });
    assert.equal(f.alerts.length, 0);
    assert.equal(button(tree, 'Acceder con Google').props.disabled, false);
  } finally { await close(tree); }
});

test('a cancelled Google attempt releases the Android form so password entry remains usable', async () => {
  const f = fixture(); f.browserResult = async () => ({ type: 'dismiss' });
  const tree = await render();
  try {
    await act(async () => button(tree, 'Acceder con Google').props.onPress());
    assert.equal(button(tree, 'Acceder con Google').props.disabled, false);
    await act(async () => { input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid'); input(tree, 'Contraseña').props.onChangeText('Test only 123!'); });
    await act(async () => button(tree, 'Ingresar').props.onPress());
    assert.equal(f.passwords.length, 1); assert.equal(f.intent, null);
  } finally { await close(tree); }
});

test('repeated password submits cannot start concurrent logins and a rejection preserves the form', async () => {
  const f = fixture(), pending = deferred();
  f.passwordResult = credentials => { f.passwords.push(credentials); return pending.promise; };
  const tree = await render(); let first, second;
  try {
    await act(async () => { input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid'); input(tree, 'Contraseña').props.onChangeText('Exact Password'); });
    const submit = button(tree, 'Ingresar');
    await act(async () => { first = submit.props.onPress(); second = submit.props.onPress(); });
    assert.equal(f.passwords.length, 1);
    await act(async () => { pending.resolve({ data: { session: null }, error: { message: 'Invalid login credentials' } }); await first; await second; });
    assert.equal(input(tree, 'Contraseña').props.value, 'Exact Password');
    assert.equal(button(tree, 'Ingresar').props.disabled, false);
    assert.equal(f.alerts[0][0], 'Error');
  } finally { await close(tree); }
});

test('Google cannot consume a callback from another app, host or prefixed path', async () => {
  for (const url of ['urbanfix://auth/callback?code=synthetic', 'urbanfix-preview://other/callback?code=synthetic', 'urbanfix-preview://auth/callback-other?code=synthetic', 'urbanfix-preview://user@auth/callback?code=synthetic']) {
    const f = fixture(); f.browserResult = async () => ({ type: 'success', url });
    const tree = await render();
    try {
      await act(async () => button(tree, 'Acceder con Google').props.onPress());
      assert.equal(f.exchanges, 0); assert.equal(f.session, null); assert.equal(f.alerts[0][0], 'Error');
      assert.equal(button(tree, 'Acceder con Google').props.disabled, false);
    } finally { await close(tree); }
  }
});

test('an unsupported browser result never opens another browser or leaves the form locked', async () => {
  const f = fixture(); f.browserResult = async () => ({ type: 'locked' });
  const tree = await render();
  try {
    await act(async () => button(tree, 'Acceder con Google').props.onPress());
    assert.equal(f.browser.length, 1); assert.equal(f.exchanges, 0);
    assert.match(f.alerts[0][1], /no confirmó/);
    assert.equal(button(tree, 'Acceder con Google').props.disabled, false);
  } finally { await close(tree); }
});

test('Expo Go explains Google limitations without starting OAuth and still accepts password login', async () => {
  for (const runtime of [{ appOwnership: 'expo', executionEnvironment: 'storeClient' }, { appOwnership: null, executionEnvironment: 'storeClient' }]) {
    const f = Object.assign(fixture(), runtime), tree = await render();
    try {
      const google = button(tree, 'Acceder con Google');
      assert.equal(google.props.disabled, true);
      assert.match(JSON.stringify(tree.toJSON()), /En Expo Go usá correo y contraseña/);
      // Even a stale callback cannot start an unsupported OAuth attempt.
      await act(async () => google.props.onPress());
      assert.equal(f.oauth.length, 0); assert.equal(f.browser.length, 0); assert.equal(f.audience.length, 0);
      await act(async () => { input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid'); input(tree, 'Contraseña').props.onChangeText('Expo Test Only 123!'); });
      await act(async () => button(tree, 'Ingresar').props.onPress());
      assert.equal(f.passwords.length, 1);
      assert.equal(f.session.user.id, owner);
    } finally { await close(tree); }
  }
});

const fillRegistration = async tree => {
  await act(async () => {
    input(tree, 'Nombre completo').props.onChangeText('Persona QA');
    input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid');
    input(tree, 'Contraseña').props.onChangeText('Registro QA 123!');
  });
};
test('professional and client registration send only their selected workspace and never promise an unconfirmed email delivery', async () => {
  for (const audience of ['Profesional', 'Vecino']) {
    const f=fixture(), tree=await render({register:true,audience});
    try {
      await fillRegistration(tree);
      await act(async()=>button(tree,'Crear cuenta').props.onPress());
      assert.equal(f.signups.length,1);assert.equal(f.signups[0].options.data.app_audience,audience==='Profesional'?'tecnico':'cliente');
      assert.equal(f.signups[0].options.data.mobile_onboarding_version, 1);
      if(audience==='Vecino')assert.ok(!Object.hasOwn(f.signups[0].options.data,'business_name'));
      assert.equal(f.session,null);assert.equal(f.profileUpdates.length,0);assert.equal(f.intent,null);
      assert.match(JSON.stringify(tree.toJSON()), /Confirmá tu correo/);
      assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Te enviamos|fue creada/);
      assert.equal(f.alerts.length,0);
      assert.ok(!Object.hasOwn(f.signups[0].options.data,'phone'));
    } finally {await close(tree);}
  }
});

test('registration rejects an invalid email or weak new password before contacting auth and preserves entered fields', async () => {
  const f=fixture(), tree=await render({register:true});
  try {
    await fillRegistration(tree);
    await act(async()=>input(tree,'Correo electrónico').props.onChangeText('bad-address'));
    await act(async()=>button(tree,'Crear cuenta').props.onPress());assert.equal(f.signups.length,0);
    assert.match(JSON.stringify(tree.toJSON()), /Ingresá un correo válido/);
    assert.equal(f.focus.at(-1), 'Correo electrónico');
    await act(async()=>{input(tree,'Correo electrónico').props.onChangeText('qa@example.invalid');input(tree,'Contraseña').props.onChangeText('weak');});
    await act(async()=>button(tree,'Crear cuenta').props.onPress());assert.equal(f.signups.length,0);
    assert.equal(f.focus.at(-1), 'Contraseña');
    assert.equal(input(tree,'Contraseña').props.value,'weak');assert.equal(input(tree,'Nombre completo').props.value,'Persona QA');
  } finally {await close(tree);}
});

test('a registration email delivery failure keeps the form and leaves Google available', async () => {
  const f = fixture(), tree = await render({ register: true, audience: 'Vecino' });
  try {
    f.signupResult = async () => ({ data: null, error: { status: 500, code: 'unexpected_failure', message: 'Error sending confirmation email: SMTP 535 private detail' } });
    await fillRegistration(tree);
    await act(async () => button(tree, 'Crear cuenta').props.onPress());
    const screen = JSON.stringify(tree.toJSON());
    assert.match(screen, /UrbanFix no pudo enviar el código/);
    assert.doesNotMatch(screen, /private detail|SMTP 535|Confirmá tu correo/);
    assert.equal(button(tree, 'Crear cuenta con Google').props.disabled, false);
    assert.equal(input(tree, 'Nombre completo').props.value, 'Persona QA');
    assert.equal(input(tree, 'Correo electrónico').props.value, 'qa@example.invalid');
  } finally { await close(tree); }
});

test('signup confirms with the latest pasted code, handles an expired code and removes the password field', async () => {
  const f = fixture(), tree = await render({ register: true, audience: 'Vecino' });
  const getCode = () => tree.root.findAllByType('Input').find(input => input.props.accessibilityLabel === 'Código de verificación');
  try {
    await fillRegistration(tree);
    await act(async () => button(tree, 'Crear cuenta').props.onPress());
    assert.equal(input(tree, 'Contraseña'), undefined);
    assert.equal(f.keyboardDismissed, true);
    assert.ok(tree.root.findAllByType('Button').some(node => node.props.disabled &&
      node.findAllByType('Text').some(text => String(text.props.children).startsWith('Reenviar en'))));
    f.verifyResult = async () => ({ data: { session: null }, error: { code: 'otp_expired' } });
    await act(async () => getCode().props.onChangeText('1234 4321'));
    await act(async () => button(tree, 'Verificar y continuar').props.onPress());
    assert.match(JSON.stringify(tree.toJSON()), /incorrecto o venció/);
    assert.equal(f.session, null);
    f.verifyResult = async credentials => { f.verifications.push(credentials); return { data: { session: validSession() }, error: null }; };
    await act(async () => getCode().props.onChangeText('9876-5432'));
    await act(async () => button(tree, 'Verificar y continuar').props.onPress());
    assert.deepEqual(f.verifications, [{ type: 'signup', email: 'qa@example.invalid', token: '98765432' }]);
    assert.equal(f.audience.at(-1), 'cliente');
    assert.match(JSON.stringify(tree.toJSON()), /Correo confirmado/);
  } finally { await close(tree); }
});

test('reopening signup confirmation during the wait does not send another email and offers Google access', async () => {
  const f = fixture(), tree = await render({ register: true, audience: 'Vecino' });
  try {
    await fillRegistration(tree);
    await act(async () => button(tree, 'Crear cuenta').props.onPress());
    await act(async () => button(tree, 'Cambiar correo').props.onPress());
    await act(async () => input(tree, 'Correo electrónico').props.onChangeText('QA@example.invalid'));
    await act(async () => button(tree, 'Crear cuenta').props.onPress());

    assert.equal(f.signups.length, 1);
    assert.equal(f.resends.length, 0);
    assert.match(JSON.stringify(tree.toJSON()), /Confirmá tu correo/);
    assert.match(JSON.stringify(tree.toJSON()), /Correo no deseado/);
    assert.ok(tree.root.findAllByType('Button').some(node => node.props.disabled &&
      node.findAllByType('Text').some(text => String(text.props.children).startsWith('Reenviar en'))));
    await act(async () => button(tree, 'Entrar con Google').props.onPress());
    assert.equal(f.oauth.length, 1);
    assert.equal(f.oauth[0].provider, 'google');
  } finally { await close(tree); }
});

test('the welcome screen accepts an existing signup code without creating an account or sending email', async () => {
  const f = fixture();
  let tree;
  await act(async () => { tree = create(React.createElement(Login)); });
  try {
    await act(async () => button(tree, 'Ya tengo un código').props.onPress());
    await act(async () => button(tree, 'Vecino').props.onPress());
    assert.equal(input(tree, 'Contraseña'), undefined);
    assert.equal(button(tree, 'Reenviar código').props.disabled, true);
    const code = () => tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === 'Código de verificación');
    const email = tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === 'Correo electrónico');
    await act(async () => email.props.onChangeText('qa@example.invalid'));
    await act(async () => code().props.onChangeText('9876 5432'));
    await act(async () => button(tree, 'Verificar y continuar').props.onPress());
    assert.deepEqual(f.verifications, [{ type: 'signup', email: 'qa@example.invalid', token: '98765432' }]);
    assert.equal(f.audience.at(-1), 'cliente');
    assert.equal(f.resends.length + f.signups.length, 0);
  } finally { await close(tree); }
});

test('closing the app preserves only pending confirmation details and resumes with the original profile', async () => {
  const f = fixture();
  const draftKey = 'urbanfix.mobile.pendingSignup';
  let tree = await render({ register: true, audience: 'Vecino' });
  try {
    await fillRegistration(tree);
    await act(async () => button(tree, 'Crear cuenta').props.onPress());
    const draft = JSON.parse(f.storage.get(draftKey));
    assert.deepEqual(Object.keys(draft).sort(), ['audience', 'email', 'expiresAt', 'resendAt']);
    assert.equal(draft.audience, 'cliente');
  } finally { await close(tree); }

  await act(async () => { tree = create(React.createElement(Login)); });
  try {
    await act(async () => button(tree, 'Ya tengo un código').props.onPress());
    const screen = JSON.stringify(tree.toJSON());
    assert.match(screen, /Confirmá tu correo/);
    assert.match(screen, /qa@example.invalid/);
    assert.match(screen, /Reenviar en/);
    await act(async () => tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === 'Código de verificación').props.onChangeText('98765432'));
    await act(async () => button(tree, 'Verificar y continuar').props.onPress());
    assert.equal(f.audience.at(-1), 'cliente');
    assert.equal(f.signups.length, 1);
    assert.equal(f.resends.length, 0);
    assert.equal(f.storage.has(draftKey), false);
  } finally { await close(tree); }
});

test('an unconfirmed account can resume verification from login and resend once per wait', async () => {
  const f = fixture(), tree = await render();
  try {
    f.passwordResult = async () => ({ data: { session: null }, error: { code: 'email_not_confirmed' } });
    await act(async () => {
      input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid');
      input(tree, 'Contraseña').props.onChangeText('Existing password');
    });
    await act(async () => button(tree, 'Ingresar').props.onPress());
    assert.match(JSON.stringify(tree.toJSON()), /Confirmá tu correo/);
    const resend = button(tree, 'Reenviar código').props.onPress;
    await act(async () => { resend(); resend(); });
    assert.deepEqual(f.resends, [{ type: 'signup', email: 'qa@example.invalid' }]);
    await act(async () => button(tree, 'Cambiar correo').props.onPress());
    assert.equal(input(tree, 'Correo electrónico').props.value, 'qa@example.invalid');
    assert.equal(input(tree, 'Contraseña').props.value, '');
  } finally { await close(tree); }
});

test('a missing registration user or an unconfirmed, expired or different-account login never reports success', async () => {
  const f=fixture(), tree=await render({register:true});
  try {
    await fillRegistration(tree); f.signupResult=async()=>({data:{user:null,session:null},error:null});
    await act(async()=>button(tree,'Crear cuenta').props.onPress());
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos completar el registro/);
    assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Confirmá tu correo/);
  } finally {await close(tree);}
  for(const mode of ['missing','expired','otherEmail']){
    const f=fixture(), tree=await render();
    try{
      await act(async()=>{input(tree,'Correo electrónico').props.onChangeText('qa@example.invalid');input(tree,'Contraseña').props.onChangeText('Existing password');});
      f.passwordResult=async()=>({data:{session:mode==='missing'?null:{...validSession(),...(mode==='expired'?{expires_at:1}:{user:{...validSession().user,email:'other@example.invalid'}})}},error:null});
      await act(async()=>button(tree,'Ingresar').props.onPress());assert.equal(f.alerts.at(-1)[0],'Error');assert.equal(f.media.length,0);
    }finally{await close(tree);}
  }
});

test('recovery opens its isolated dialog without sending mail or starting a principal session, and close clears the old password', async()=>{
  const f=fixture(),tree=await render();
  try{
    await act(async()=>input(tree,'Contraseña').props.onChangeText('Private value'));
    await act(async()=>button(tree,'¿Olvidaste tu contraseña?').props.onPress());
    const dialog=tree.root.findByType('RecoveryDialog');assert.equal(f.session,null);assert.equal(f.passwords.length,0);assert.equal(f.signups.length,0);
    await act(async()=>dialog.props.onClose());assert.equal(input(tree,'Contraseña').props.value,'');
  }finally{await close(tree);}
});

test('the company option reports that it is unavailable and never starts an account', async()=>{
  const f=fixture(),tree=await render({audience:'Empresa'});
  try{assert.equal(f.alerts[0][0],'Acceso empresa');assert.match(JSON.stringify(tree.toJSON()),/En preparación/);assert.equal(f.signups.length,0);assert.equal(f.passwords.length,0);assert.equal(f.oauth.length,0);}
  finally{await close(tree);}
});

test('Apple confirms the returned owner on iOS, including subsequent responses without name or email', async () => {
  for (const repeated of [false, true]) {
    const f = fixture(); f.platform = 'ios';
    if (repeated) f.appleResult = async () => ({ identityToken: 'synthetic-apple-identity', email: null, fullName: null });
    const tree = await render();
    try {
      await act(async () => button(tree, 'Iniciar sesión con Apple').props.onPress());
      assert.deepEqual(f.applePrompts, [{ requestedScopes: [1, 2] }]);
      assert.deepEqual(f.appleExchanges, [{ provider: 'apple', token: 'synthetic-apple-identity' }]);
      assert.equal(f.session.user.id, owner); assert.equal(f.alerts.length, 0);
      assert.deepEqual(f.profileUpdates, [{ owner, fields: { email: 'qa@example.invalid', full_name: 'Persona QA' } }]);
      assert.equal(f.metadata.length, 0); assert.equal(f.upserts, 0); assert.equal(f.intent, null);
    } finally { await close(tree); }
  }
});

test('Apple cancellation is quiet, starts only one native prompt and leaves password entry usable', async () => {
  const f = fixture(); f.platform = 'ios'; const pending = deferred(); f.appleResult = () => pending.promise;
  const tree = await render(); let first;
  try {
    await act(async () => { first = button(tree, 'Iniciar sesión con Apple').props.onPress(); await button(tree, 'Iniciar sesión con Apple').props.onPress(); });
    assert.equal(f.applePrompts.length, 1);
    await act(async () => { pending.resolve(Promise.reject({ code: 'ERR_REQUEST_CANCELED' })); await first; });
    assert.equal(f.appleExchanges.length, 0); assert.equal(f.alerts.length, 0);
    assert.equal(button(tree, 'Iniciar sesión con Apple').props.disabled, false);
    await act(async () => { input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid'); input(tree, 'Contraseña').props.onChangeText('Exact password'); });
    await act(async () => button(tree, 'Ingresar').props.onPress());
    assert.equal(f.passwords.length, 1); assert.equal(f.intent, null);
  } finally { await close(tree); }
});

test('Apple failures never confirm access or write a profile without a valid session', async () => {
  for (const mode of ['unavailable', 'missingToken', 'rejected', 'missingSession', 'expired']) {
    const f = fixture(); f.platform = 'ios';
    if (mode === 'unavailable') f.appleAvailability = async () => false;
    if (mode === 'missingToken') f.appleResult = async () => ({ identityToken: null });
    if (['rejected', 'missingSession', 'expired'].includes(mode)) f.appleExchange = async value => {
      f.appleExchanges.push(value);
      return { data: { session: mode === 'expired' ? { ...validSession(), expires_at: 1 } : null }, error: mode === 'rejected' ? { code: 'invalid_credentials', message: 'private SDK diagnostics' } : null };
    };
    const tree = await render();
    try {
      await act(async () => button(tree, 'Iniciar sesión con Apple').props.onPress());
      assert.equal(f.session, null); assert.equal(f.profileUpdates.length, 0); assert.equal(f.media.length, 0);
      assert.equal(f.alerts.length, 1); assert.doesNotMatch(JSON.stringify(f.alerts), /private SDK diagnostics|synthetic-apple-identity/);
      assert.equal(button(tree, 'Iniciar sesión con Apple').props.disabled, false);
      assert.equal(f.intent ?? null, null);
    } finally { await close(tree); }
  }
});

test('Apple is hidden in Expo Go and unavailable platforms without starting a native prompt', async () => {
  for (const runtime of [{ platform: 'android' }, { platform: 'ios', appOwnership: 'expo', executionEnvironment: 'storeClient' }]) {
    const f = Object.assign(fixture(), runtime), tree = await render();
    try { assert.equal(button(tree, 'Iniciar sesión con Apple'), undefined); assert.equal(f.applePrompts.length, 0); }
    finally { await close(tree); }
  }
});

test('a late Apple availability reply cannot open a prompt after the login screen closes', async () => {
  const f = fixture(); f.platform = 'ios'; const pending = deferred(); f.appleAvailability = () => pending.promise;
  const tree = await render(); let first;
  await act(async () => { first = button(tree, 'Iniciar sesión con Apple').props.onPress(); });
  await close(tree); pending.resolve(true); await first;
  assert.equal(f.applePrompts.length, 0); assert.equal(f.appleExchanges.length, 0); assert.equal(f.alerts.length, 0);
});

test('a late Apple credential cannot replace another account after the login screen closes', async () => {
  const f = fixture(); f.platform = 'ios'; const pending = deferred(); f.appleResult = () => pending.promise;
  const tree = await render(); let first;
  await act(async () => { first = button(tree, 'Iniciar sesión con Apple').props.onPress(); });
  await close(tree);
  const other = { ...validSession(), user: { ...validSession().user, id: 'other-owner' } }; f.session = other;
  pending.resolve({ identityToken: 'synthetic-apple-identity' }); await first;
  assert.equal(f.appleExchanges.length, 0); assert.equal(f.session, other); assert.equal(f.alerts.length, 0);
});

test('cancelling an old Apple prompt cannot clear the audience of a new pending password login', async () => {
  const f = fixture(); f.platform = 'ios'; const apple = deferred(), password = deferred();
  f.appleResult = () => apple.promise;
  const oldTree = await render(); let oldAttempt, newAttempt;
  await act(async () => { oldAttempt = button(oldTree, 'Iniciar sesión con Apple').props.onPress(); });
  await close(oldTree);
  f.passwordResult = credentials => { f.passwords.push(credentials); return password.promise; };
  const tree = await render({ audience: 'Vecino' });
  try {
    await act(async () => { input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid'); input(tree, 'Contraseña').props.onChangeText('Existing password'); });
    await act(async () => { newAttempt = button(tree, 'Ingresar').props.onPress(); });
    assert.equal(f.intent, 'cliente');
    apple.resolve(Promise.reject({ code: 'ERR_REQUEST_CANCELED' })); await oldAttempt;
    assert.equal(f.intent, 'cliente');
  } finally {
    await act(async () => { password.resolve({ data: { session: validSession() }, error: null }); await newAttempt; });
    await close(tree);
  }
});

test('a credential operation waiting behind another login is discarded when its own screen closes', async () => {
  const f = fixture(), pending = deferred(); let first, queued;
  f.passwordResult = credentials => { f.passwords.push(credentials); return pending.promise; };
  const a = await render(), b = await render({ audience: 'Vecino' });
  await act(async () => {
    for (const tree of [a, b]) { input(tree, 'Correo electrónico').props.onChangeText('qa@example.invalid'); input(tree, 'Contraseña').props.onChangeText('Existing password'); }
  });
  await act(async () => { first = button(a, 'Ingresar').props.onPress(); });
  await act(async () => { queued = button(b, 'Ingresar').props.onPress(); });
  await close(b);
  await act(async () => { pending.resolve({ data: { session: validSession() }, error: null }); await first; await queued; });
  try { assert.equal(f.passwords.length, 1); }
  finally { await close(a); }
});

test('a late Google preparation response cannot open a browser after its login screen closes', async () => {
  const f = fixture(), pending = deferred(); f.oauthResult = () => pending.promise;
  const tree = await render(); let first;
  await act(async () => { first = button(tree, 'Acceder con Google').props.onPress(); });
  await close(tree); pending.resolve({ data: { url: 'https://accounts.example.invalid/oauth' }, error: null }); await first;
  assert.equal(f.browser.length, 0); assert.equal(f.exchanges, 0); assert.equal(f.alerts.length, 0);
});
