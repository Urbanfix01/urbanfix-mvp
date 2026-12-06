import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { create, act } from 'react-test-renderer';
import { StackRouter, StackActions, CommonActions } from '@react-navigation/routers';
import { loadMobile } from './helpers/loadMobile.mjs';
import { brandAccessibilityMock } from './helpers/brandNativeMock.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const previousError = console.error;
console.error = (...args) => { if (!String(args[0]).includes('react-test-renderer is deprecated')) previousError(...args); };
after(() => { console.error = previousError; delete globalThis.__shellQA; });
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const ownerA = '11111111-1111-4111-8111-111111111111', ownerB = '22222222-2222-4222-8222-222222222222';
const session = (owner, audience = 'tecnico') => ({ expires_at: Math.floor(Date.now() / 1000) + 3600, user: { id: owner, email: 'synthetic@example.invalid', user_metadata: { app_audience: audience } } });
const complete = { email: 'synthetic@example.invalid', phone: '123', city: 'Salta', business_name: 'Taller QA' };

function fixture(current = session(ownerA)) {
  const f = globalThis.__shellQA = { current, cache: new Map([['private-project', ownerA]]), clears: 0, requests: [], links: [], storage: new Map(),
    initialURL: null, fonts: [true, null], splash: 0, platform: 'android', appState: 'active', appListeners: new Set(), listeners: new Set(), urlListeners: new Set(), profile: () => Promise.resolve({ data: complete, error: null }) };
  f.getSession = async () => ({ data: { session: f.current }, error: null });
  f.subscribe = listener => { f.listeners.add(listener); return { data: { subscription: { unsubscribe: () => f.listeners.delete(listener) } } }; };
  f.emit = (event, next) => { f.current = next; for (const listener of f.listeners) listener(event, next); };
  f.url = url => { for (const listener of f.urlListeners) listener({ url }); };
  f.changeState = state => { f.appState = state; for (const listener of [...f.appListeners]) listener(state); };
  f.navigation = { current: null, isReady: () => f.ready, navigate: (name, params) => f.links.push({ name, params }) };
  f.navigation.dispatch = action => { f.links.push({ name: action.payload.name, params: action.payload.params }); f.dispatch?.(action); };
  f.stackActions = StackActions;
  f.queryClient = { clear: () => { f.clears++; f.cache.clear(); } };
  f.from = table => {
    assert.equal(table, 'profiles'); let columns, owner, signal;
    const query = { select: value => { columns = value; return query; }, eq: (_, value) => { owner = value; return query; }, abortSignal: value => { signal = value; return query; },
      update: () => query, maybeSingle: () => { f.requests.push({ owner, columns, signal }); return f.profile(owner, columns); }, then: resolve => Promise.resolve({ error: null }).then(resolve) };
    return query;
  };
  return f;
}

const native = `import React from 'react';const f=()=>globalThis.__shellQA;export const View=({onLayout,...p})=>{React.useEffect(()=>{onLayout?.({nativeEvent:{layout:{}}})},[]);return React.createElement('View',p)};export const StatusBar='StatusBar';export const Text='Text',Image='Image',Pressable='Pressable',ScrollView='ScrollView',ActivityIndicator='ActivityIndicator',TouchableOpacity='TouchableOpacity',TextInput='TextInput';export const AppState={get currentState(){return f().appState},addEventListener:(event,listener)=>{f().appListeners.add(listener);return{remove:()=>f().appListeners.delete(listener)}}};export const Platform={OS:'android'},StyleSheet={create:x=>x},useWindowDimensions=()=>({width:390,height:844,fontScale:1});export const Linking={getInitialURL:async()=>f().initialURL,addEventListener:(name,listener)=>{f().urlListeners.add(listener);return {remove:()=>f().urlListeners.delete(listener)}}};export const Easing={quad:x=>x,cubic:x=>x,inOut:x=>x,out:x=>x};export const Animated={Value:class{interpolate(){return '18%'}},loop:()=>({start(){},stop(){}}),sequence:x=>x,timing:()=>({start(){},stop(){}}),View};${brandAccessibilityMock}`;
const navigation = `import React from 'react';const f=()=>globalThis.__shellQA;export const DefaultTheme={colors:{}};export const useNavigationContainerRef=()=>React.useRef(f().navigation).current;export const useNavigation=()=>({navigate:(...args)=>f().links.push(args)});export const useIsFocused=()=>true;export const NavigationContainer=React.forwardRef(function Container({children,onReady},ref){React.useEffect(()=>{f().ready=true;onReady();return()=>{f().ready=false}},[]);return React.createElement('Navigation',null,children)});export const factory=()=>({Navigator:({children})=>React.createElement('Navigator',null,children),Screen:({name,component:Component})=>React.createElement('Route',{name},name==='Main'||name==='ClientMain'?React.createElement(Component):null)});`;
const mocks = {
  'react-native': native + `export const PanResponder={create:()=>({panHandlers:{}})};export const Modal=({visible,children})=>visible?React.createElement('Modal',null,children):null;export const KeyboardAvoidingView='KeyboardAvoidingView';export const Keyboard={isVisible:()=>false,addListener:()=>({remove(){}}),dismiss(){}};`,
  '@react-navigation/native': navigation + `export const StackActions={push:(...args)=>globalThis.__shellQA.stackActions.push(...args)};`,
  '@react-navigation/bottom-tabs': `import{factory}from'@react-navigation/native';export const createBottomTabNavigator=factory;`,
  '@react-navigation/native-stack': `import{factory}from'@react-navigation/native';export const createNativeStackNavigator=factory;`,
  'react-native-safe-area-context': `export const SafeAreaView='SafeAreaView';export const useSafeAreaInsets=()=>({top:44,bottom:34,left:0,right:0});`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  'expo-linear-gradient': `export {View as LinearGradient} from 'react-native';`,
  'expo-splash-screen': `export async function hideAsync(){globalThis.__shellQA.splash++}`,
  'expo-constants': `export default {expoConfig:{scheme:'urbanfix'}};`,
  '@tanstack/react-query': `export const useQueryClient=()=>globalThis.__shellQA.queryClient;`,
  '../lib/supabase': `const f=()=>globalThis.__shellQA;const channel={on(){return channel},subscribe(){return channel}};export const supabase={auth:{getSession:()=>f().getSession(),onAuthStateChange:c=>f().subscribe(c)},from:t=>f().from(t),channel:()=>channel,removeChannel:()=>{}};`,
  './useDeviceNotifications': `export default function useDeviceNotifications(){}`,
  '../screens/operations/MessageWorkspace': `export const ClientMessagesScreen=()=>null,ProfessionalMessagesScreen=()=>null;`,
  '../screens/flow/CommunityProfileScreen': `export default function CommunityProfileScreen(){return null} export const CommunityScreen=()=>null;`,
  '../screens/flow/CommunityChatsScreen': `export default function CommunityChatsScreen(){return null}`,
  '../utils/notifications': `export async function registerForPushNotificationsAsync(){return null}export function showLocalNotification(){}`, 
  '@react-native-async-storage/async-storage': `export default {getItem:async k=>globalThis.__shellQA.readStorage?globalThis.__shellQA.readStorage(k):globalThis.__shellQA.storage.get(k)||null,setItem:async(k,v)=>{globalThis.__shellQA.storage.set(k,v)},removeItem:async k=>{globalThis.__shellQA.storage.delete(k)},getAllKeys:async()=>[...globalThis.__shellQA.storage.keys()]};`,
  './SwipeableTabScreen': `export default function Swipe({children}){return children}`,
  './ProfessionalTabBar': `export const ProfessionalTabBar=()=>null;export const ProfessionalTabBarProvider=({children})=>children;export const useProfessionalTabBarHidden=()=>false;`,
  './useMobileOAuth': `export default function useMobileOAuth(){return globalThis.__shellQA.oauth||{status:'idle',message:'',dismiss(){}}}`,
};
const screenStub = ({ path }) => /^\.\.\/(screens|projects|design)\/.+Screen$/.test(path)
  ? { path: 'data:text/javascript,export default function Screen(){return null}', external: true } : null;
const { default: Root } = await loadMobile('src/navigation/RootNavigator.tsx', mocks, screenStub);
const settle = async () => { for (let i = 0; i < 3; i++) await act(async () => { await new Promise(resolve => setImmediate(resolve)); }); };
const render = async Component => { let tree; await act(async () => { tree = create(React.createElement(Component)); }); await settle(); return tree; };
const routes = tree => tree.root.findAllByType('Route').map(node => node.props.name);
const unmount = async tree => { await act(async () => tree.unmount()); };

test('real root registers the five professional tabs and four client tabs separately', async () => {
  for (const audience of ['tecnico', 'cliente']) {
    fixture(session(audience === 'tecnico' ? ownerA : ownerB, audience));
    const tree = await render(Root), names = routes(tree);
    if (audience === 'tecnico') {
      for (const name of ['Main', 'Proyectos', 'Panel', 'Agenda', 'Operativo', 'Más', 'ProjectLink', 'RequestMessages', 'Community', 'CommunityProfile', 'CommunityPublish', 'CommunityChats']) assert.ok(names.includes(name), name);
      assert.ok(!names.includes('ClientMain'));
    } else {
      for (const name of ['ClientMain', 'Solicitudes', 'Publicar', 'Mapa', 'MiPerfil', 'RequestMessages', 'Community', 'CommunityProfile', 'CommunityPublish']) assert.ok(names.includes(name), name);
      assert.ok(!names.includes('Main')); assert.ok(!names.includes('ProjectLink'));
    }
    await unmount(tree); assert.equal(globalThis.__shellQA.listeners.size, 0); assert.equal(globalThis.__shellQA.urlListeners.size, 0);
  }
});

test('an old account profile response cannot unlock or replace the new account shell', async () => {
  const f = fixture(), pending = deferred();
  f.profile = (owner, columns) => owner === ownerA && columns.startsWith('phone,') ? pending.promise : Promise.resolve({ data: complete, error: null });
  const tree = await render(Root); assert.ok(!routes(tree).includes('Main'));
  await act(async () => f.emit('SIGNED_IN', session(ownerB, 'cliente'))); await settle();
  assert.ok(routes(tree).includes('ClientMain')); assert.equal(f.cache.size, 0); assert.equal(f.clears, 1);
  await act(async () => pending.resolve({ data: complete, error: null })); await settle();
  assert.ok(routes(tree).includes('ClientMain')); assert.ok(!routes(tree).includes('Main')); await unmount(tree);
});

test('failed profile lookup offers retry rather than falsely requiring profile edits', async () => {
  const f = fixture(); f.profile = () => Promise.resolve({ data: null, error: Error('private diagnostic must stay hidden') });
  const tree = await render(Root); assert.ok(!routes(tree).includes('TechProfileRequired'));
  assert.ok(JSON.stringify(tree.toJSON()).includes('No pudimos cargar tu cuenta'));
  assert.ok(!JSON.stringify(tree.toJSON()).includes('private diagnostic'));
  f.profile = () => Promise.resolve({ data: complete, error: null });
  const retry = tree.root.findAllByType('Pressable').find(node => node.findAllByType('Text').some(text => text.props.children === 'Volver a intentar'));
  await act(async () => retry.props.onPress()); await settle(); assert.ok(routes(tree).includes('Main')); await unmount(tree);
});

test('offline boot opens only the current account saved shell and retry preserves navigation', async () => {
  const f = fixture();
  let tree = await render(Root);
  assert.ok([...f.storage.values()].some(value => value.includes('account-shell')));
  await unmount(tree);
  f.profile = () => Promise.resolve({ data: null, error: new TypeError('Network request failed') });
  tree = await render(Root);
  assert.ok(routes(tree).includes('Main'));
  assert.match(JSON.stringify(tree.toJSON()), /Mostrando datos guardados/);
  const mountedNavigation = tree.root.findByType('Navigation');
  f.profile = () => Promise.resolve({ data: complete, error: null });
  const retry = tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Reintentar conexión de la cuenta');
  await act(async () => retry.props.onPress()); await settle();
  assert.equal(tree.root.findByType('Navigation'), mountedNavigation);
  assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Mostrando datos guardados/);
  await act(async () => f.emit('SIGNED_OUT', null)); await settle();
  assert.deepEqual(routes(tree), ['Auth']);
  assert.ok(![...f.storage.keys()].some(key => key.startsWith('urbanfix:owned-read:')));
  await unmount(tree);
});

test('permission refusal and an expired session never fall back to a saved shell', async () => {
  for (const refusal of ['permission', 'expired', 'another-owner', 'incomplete']) {
    const f = fixture();
    if (refusal === 'incomplete') f.profile = () => Promise.resolve({ data: { phone: '123' }, error: null });
    let tree = await render(Root); await unmount(tree);
    f.profile = () => Promise.resolve({ data: null, error: refusal === 'permission' ? { status: 403, code: '42501', message: 'Network request failed' } : new TypeError('Network request failed') });
    if (refusal === 'expired') f.current = { ...f.current, expires_at: 1 };
    if (refusal === 'another-owner') f.current = session(ownerB);
    tree = await render(Root);
    assert.ok(!routes(tree).includes('Main'), refusal);
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos cargar tu cuenta/);
    await unmount(tree);
  }
});

test('Android resumes interrupted profile startup without resetting a healthy navigator', async () => {
  const f = fixture(); f.profile = () => Promise.resolve({ data: null, error: Error('synthetic lookup failure') });
  const tree = await render(Root);
  try {
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos cargar tu cuenta/);
    f.profile = () => Promise.resolve({ data: complete, error: null });
    await act(async () => { f.changeState('background'); f.changeState('active'); }); await settle();
    assert.ok(routes(tree).includes('Main'));
    const navigation = tree.root.findByType('Navigation'), requests = f.requests.length;
    await act(async () => { f.changeState('background'); f.changeState('active'); f.changeState('active'); }); await settle();
    assert.equal(tree.root.findByType('Navigation'), navigation);
    assert.equal(f.requests.length, requests, 'Healthy resume must preserve forms and avoid a fresh profile gate.');
  } finally { await unmount(tree); }
  assert.equal(f.appListeners.size, 0);
});

test('Android resumes a failed session lookup and restores saved mode after connection returns', async () => {
  const f = fixture(); f.getSession = async () => { throw Error('synthetic storage unavailable'); };
  let tree = await render(Root);
  try {
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos cargar tu cuenta/);
    f.getSession = async () => ({ data: { session: f.current }, error: null });
    await act(async () => { f.changeState('background'); f.changeState('active'); }); await settle();
    assert.ok(routes(tree).includes('Main'));
  } finally { await unmount(tree); }
  f.profile = () => Promise.resolve({ data: null, error: new TypeError('Network request failed') });
  tree = await render(Root);
  try {
    assert.match(JSON.stringify(tree.toJSON()), /Mostrando datos guardados/);
    const navigation = tree.root.findByType('Navigation');
    f.profile = () => Promise.resolve({ data: complete, error: null });
    await act(async () => { f.changeState('background'); f.changeState('active'); }); await settle();
    assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Mostrando datos guardados/);
    assert.equal(tree.root.findByType('Navigation'), navigation);
  } finally { await unmount(tree); }
});

test('a stalled Android saved-shell read also has a recovery deadline', async context => {
  const f = fixture(); let tree = await render(Root); await unmount(tree);
  f.profile = () => Promise.resolve({ data: null, error: new TypeError('Network request failed') });
  f.readStorage = key => key.startsWith('urbanfix:owned-read:') ? new Promise(() => {}) : f.storage.get(key) || null;
  context.mock.timers.enable({ apis: ['setTimeout'] });
  try {
    tree = await render(Root);
    await act(async () => context.mock.timers.tick(12001)); await settle();
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos cargar tu cuenta/);
    assert.ok(tree.root.findAllByType('Pressable').some(node => node.findAllByType('Text').some(text => text.props.children === 'Volver a intentar')));
  } finally { await unmount(tree); context.mock.timers.reset(); }
});

test('a first-render Android failure dismisses the native splash so recovery is visible', async () => {
  const f = fixture();
  const { default: Boundary } = await loadMobile('src/navigation/AppBoundary.tsx', mocks);
  const Fault = () => { throw Error('synthetic first render failure'); };
  const log = console.error; let tree;
  console.error = () => {};
  try {
    tree = await render(() => React.createElement(Boundary, { onRetry() {} }, React.createElement(Fault)));
    assert.match(JSON.stringify(tree.toJSON()), /No pudimos abrir esta pantalla/);
    assert.ok(f.splash > 0, 'The native splash must not hide the recovery controls.');
  } finally { if (tree) await unmount(tree); console.error = log; }
});

test('cold and warm links use the real root dispatch only after account initialization', async () => {
  const f = fixture(); f.initialURL = 'urbanfix://catalogo?tipo=material';
  const tree = await render(Root);
  assert.deepEqual(f.links, [{ name: 'Catalogo', params: { initialTab: 'material' } }]);
  await act(async () => f.url('urbanfix://agenda')); await settle();
  assert.deepEqual(f.links.at(-1), { name: 'Main', params: { screen: 'Agenda' } });
  await act(async () => f.emit('SIGNED_OUT', null)); await settle();
  assert.deepEqual(routes(tree), ['Auth']); assert.equal(f.cache.size, 0); await unmount(tree);
});

test('font errors render a working retry action and never reveal a blank screen', async () => {
  const f = fixture(); f.fonts = [false, Error('font diagnostic')]; let retries = 0;
  const { default: FontGate } = await loadMobile('src/navigation/AppFontGate.tsx', { ...mocks,
    'expo-font': `export const useFonts=()=>globalThis.__shellQA.fonts;`, 'expo-splash-screen': `export async function hideAsync(){globalThis.__shellQA.splash++}`,
    '@expo-google-fonts/montserrat': `export const Montserrat_700Bold=1;`, '@expo-google-fonts/raleway': `export const Raleway_400Regular=2,Raleway_600SemiBold=3;`,
  });
  const tree = await render(() => React.createElement(FontGate, { onRetry: () => retries++ }, React.createElement('ReadyScreen')));
  assert.ok(JSON.stringify(tree.toJSON()).includes('No pudimos preparar el inicio')); assert.ok(f.splash > 0);
  await act(async () => tree.root.findByType('Pressable').props.onPress()); assert.equal(retries, 1);
  f.fonts = [true, null]; await act(async () => tree.update(React.createElement(FontGate, { onRetry: () => retries++ }, React.createElement('ReadyScreen'))));
  assert.equal(tree.root.findAllByType('ReadyScreen').length, 1); await unmount(tree);
});

test('a rendering failure can return to a fresh app tree without erasing saved projects', async () => {
  fixture(); let fail = true, retries = 0;
  const { default: Boundary } = await loadMobile('src/navigation/AppBoundary.tsx', mocks);
  const Child = () => { if (fail) throw Error('synthetic-render-error'); return React.createElement('RecoveredScreen'); };
  const currentError = console.error;
  console.error = (...args) => { if (args[0]?.message !== 'synthetic-render-error') currentError(...args); };
  let tree;
  try { tree = await render(() => React.createElement(Boundary, { onRetry: () => { retries++; fail = false; } }, React.createElement(Child))); }
  finally { console.error = currentError; }
  assert.ok(JSON.stringify(tree.toJSON()).includes('No pudimos abrir esta pantalla'));
  await act(async () => tree.root.findByType('Pressable').props.onPress());
  assert.equal(retries, 1); assert.equal(tree.root.findAllByType('RecoveredScreen').length, 1); await unmount(tree);
});

test('More opens each web tool once, keeps the native context and recovers from browser failure', async () => {
  const f = fixture(); f.browser = deferred(); f.urls = [];
  const { default: More } = await loadMobile('src/projects/MoreScreen.tsx', { ...mocks,
    'expo-web-browser': `export function openBrowserAsync(url){const f=globalThis.__shellQA;f.urls.push(url);return f.browser.promise}`,
    '../utils/config': `export const PUBLIC_WEB_URL='https://urbanfix.com.ar';`,
  });
  const tree = await render(More);
  const buttons = () => tree.root.findAllByType('Pressable').filter(node => /· web$/.test(node.props.accessibilityLabel || ''));
  const labels = buttons().map(node => node.props.accessibilityLabel);
  await act(async () => { buttons()[0].props.onPress(); buttons()[1].props.onPress(); });
  assert.equal(f.urls.length, 1, 'Repeated presses do not stack browsers.');
  await act(async () => f.browser.resolve({ type: 'dismiss' }));
  for (const label of labels.slice(1)) {
    f.browser = deferred();
    await act(async () => buttons().find(node => node.props.accessibilityLabel === label).props.onPress());
    await act(async () => f.browser.resolve({ type: 'dismiss' }));
  }
  assert.equal(f.urls.length, labels.length);
  assert.ok(f.urls.every(url => new URL(url).origin === 'https://urbanfix.com.ar' && !/token|authorization/i.test(url)));
  assert.equal(f.current.user.id, ownerA); assert.equal(f.cache.get('private-project'), ownerA);
  f.browser = Promise.reject(Error('Browser unavailable')); f.browser = { promise: f.browser };
  await act(async () => buttons()[0].props.onPress());
  assert.ok(JSON.stringify(tree.toJSON()).includes('No se pudo abrir UrbanFix Web'));
  assert.ok(buttons().every(node => !node.props.disabled)); await unmount(tree);
});

test('Android More waits for the actual return from a web tool, including a return before the launch promise resolves', async () => {
  const f = fixture(); f.browser = deferred(); f.urls = [];
  const { default: More } = await loadMobile('src/projects/MoreScreen.tsx', { ...mocks,
    'expo-web-browser': `export function openBrowserAsync(url){const f=globalThis.__shellQA;f.urls.push(url);return f.browser.promise}`,
    '../utils/config': `export const PUBLIC_WEB_URL='https://urbanfix.com.ar';`,
  });
  const tree = await render(More);
  const buttons = () => tree.root.findAllByType('Pressable').filter(node => /· web$/.test(node.props.accessibilityLabel || ''));
  try {
    await act(async () => buttons()[0].props.onPress());
    await act(async () => f.browser.resolve({ type: 'opened' }));
    assert.ok(buttons().every(node => node.props.disabled), 'Android opened confirms launch, not return.');
    await act(async () => { f.changeState('active'); buttons()[1].props.onPress(); });
    assert.equal(f.urls.length, 1, 'An initial/repeated active event must not unlock the browser.');
    await act(async () => { f.changeState('background'); f.changeState('active'); });
    assert.ok(buttons().every(node => !node.props.disabled));
    assert.equal(f.current.user.id, ownerA); assert.equal(f.cache.get('private-project'), ownerA);
    f.browser = deferred();
    await act(async () => buttons()[1].props.onPress());
    await act(async () => { f.changeState('background'); f.changeState('active'); });
    await act(async () => f.browser.resolve({ type: 'opened' }));
    assert.ok(buttons().every(node => !node.props.disabled), 'A quick return must not leave the tools blocked.');
  } finally { await unmount(tree); }
  assert.equal(f.appListeners.size, 0);
});

test('incoming project and catalog links open a separate route and preserve an existing form and its country', async () => {
  for (const [name, oldParams, url, newParams] of [
    ['NewProject', { countryCode: 'AR' }, 'urbanfix://proyectos/nuevo?pais=UY', { countryCode: 'UY' }],
    ['Catalogo', { initialTab: 'material' }, 'urbanfix://catalogo?tipo=material', { initialTab: 'material' }],
  ]) {
    const f = fixture();
    const router = StackRouter({ initialRouteName: 'Main' }), options = { routeNames: ['Main', 'NewProject', 'Catalogo'], routeParamList: {}, routeGetIdList: {} };
    let state = router.getInitialState(options);
    state = router.getStateForAction(state, CommonActions.navigate(name, oldParams), options);
    const oldRoute = state.routes.at(-1);
    f.dispatch = action => { state = router.getStateForAction(state, action, options); };
    f.navigation.navigate = (route, params) => f.dispatch(CommonActions.navigate(route, params));
    const tree = await render(Root);
    try {
      await act(async () => f.url(url)); await settle();
      assert.equal(state.routes.length, 3, 'The incoming link must not reuse the open route.');
      assert.equal(state.routes[1].key, oldRoute.key); assert.deepEqual(state.routes[1].params, oldParams);
      assert.notEqual(state.routes[2].key, oldRoute.key); assert.deepEqual(state.routes[2].params, newParams);
      state = router.getStateForAction(state, CommonActions.goBack(), options);
      assert.equal(state.routes.at(-1).key, oldRoute.key, 'Back returns to the original form and context.');
    } finally { await unmount(tree); }
  }
});

test('the other-workspace link notice and its dismiss button are inside the top safe area', async () => {
  const f = fixture(session(ownerB, 'cliente')), tree = await render(Root);
  try {
    await act(async () => f.url('urbanfix://panel')); await settle();
    const notice = tree.root.findAllByType('Text').find(node => String(node.props.children).includes('otro espacio de UrbanFix'));
    assert.ok(notice);
    let ancestor = notice.parent;
    while (ancestor && !(ancestor.type === 'SafeAreaView' && ancestor.props.edges?.includes('top'))) ancestor = ancestor.parent;
    assert.ok(ancestor, 'The notice must not be hidden under the status bar or notch.');
    const dismiss = tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === 'Cerrar aviso del enlace');
    await act(async () => dismiss.props.onPress());
    assert.doesNotMatch(JSON.stringify(tree.toJSON()), /otro espacio de UrbanFix/);
    assert.equal(f.links.length, 0, 'A link for another workspace must not navigate.');
  } finally { await unmount(tree); }
});

test('iOS More waits for Safari dismissal and removes its observers when leaving', async () => {
  const f = fixture(); f.browser = deferred(); f.urls = [];
  const { default: More } = await loadMobile('src/projects/MoreScreen.tsx', { ...mocks,
    'react-native': native.replace("OS:'android'", "OS:'ios'"),
    'expo-web-browser': `export function openBrowserAsync(url){const f=globalThis.__shellQA;f.urls.push(url);return f.browser.promise}`,
    '../utils/config': `export const PUBLIC_WEB_URL='https://urbanfix.com.ar';`,
  });
  const tree = await render(More);
  const buttons = () => tree.root.findAllByType('Pressable').filter(node => /· web$/.test(node.props.accessibilityLabel || ''));
  try {
    await act(async () => buttons()[0].props.onPress());
    await act(async () => { f.changeState('inactive'); f.changeState('active'); });
    assert.ok(buttons().every(node => node.props.disabled));
    await act(async () => f.browser.resolve({ type: 'cancel' }));
    assert.ok(buttons().every(node => !node.props.disabled));
  } finally { await unmount(tree); }
  assert.equal(f.appListeners.size, 0);
});

test('expiry of an ordinary account rechecks the SDK and hides private navigation until a valid renewal', async context=>{
  const f=fixture();f.current={...f.current,expires_at:Math.floor(Date.now()/1000)+2};
  context.mock.timers.enable({apis:['setTimeout']});
  const tree=await render(Root);
  try{
    assert.ok(routes(tree).includes('Main'));
    f.current={...f.current,expires_at:1};
    await act(async()=>context.mock.timers.tick(3000));await settle();
    assert.ok(!routes(tree).includes('Main'));assert.match(JSON.stringify(tree.toJSON()),/No pudimos cargar tu cuenta/);
    await act(async()=>f.emit('TOKEN_REFRESHED',session(ownerA)));await settle();
    assert.ok(routes(tree).includes('Main'));
  }finally{await unmount(tree);context.mock.timers.reset()}
});
