import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
function fixture(values = {}) { return globalThis.__expoGoRuntime = { appOwnership: null, executionEnvironment: 'storeClient', hasKey: false, nativeImports: 0, notificationCalls: [], ...values }; }
const native = `export const View='View',Text='Text',TouchableOpacity='Button',Modal='Modal',ActivityIndicator='Spinner';export const AppState={currentState:'active'};export const Platform={OS:'android'},StyleSheet={create:x=>x};`;
const constants = `const f=()=>globalThis.__expoGoRuntime;export default{get appOwnership(){return f().appOwnership},get executionEnvironment(){return f().executionEnvironment},platform:{},get expoConfig(){return{extra:{hasGoogleMapsAndroidKey:f().hasKey,eas:{projectId:'synthetic-project'}}}}};`;
const mocks = {
  'react-native': native, 'expo-constants': constants,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  'react-native-maps': `export default 'MapView';export const Marker='Marker',Circle='Circle';`,
};
const { isExpoGoRuntime } = await loadMobile('src/utils/runtime.ts', mocks);
const { default: MapCanvas } = await loadMobile('src/components/molecules/MapCanvas.native.tsx', mocks);
const { default: LocationPicker } = await loadMobile('src/components/molecules/TechnicianLocationPicker.native.tsx', {
  ...mocks, './LocationAutocomplete': `export const LocationAutocomplete='LocationAutocomplete';`,
  './ScreenHeader': `export const ScreenHeader='Header',HeaderIconButton='HeaderButton';`,
  'react-native-safe-area-context': `export const SafeAreaView='SafeAreaView';`,
  '../../navigation/BrandScreenScroll': `export const BrandScreenScrollProvider=({children})=>children;`,
  '../../projects/projectLocation': `export const locateProject = (current) => globalThis.__expoGoRuntime.locate(current);`,
});
const notifications = await loadMobile('src/utils/notifications.ts', {
  ...mocks,
  'expo-notifications': `globalThis.__expoGoRuntime.nativeImports++;const f=()=>globalThis.__expoGoRuntime;export function setNotificationHandler(){f().notificationCalls.push('handler')};export const AndroidImportance={DEFAULT:3,HIGH:4};export const AndroidNotificationVisibility={PRIVATE:2};export async function setNotificationChannelAsync(id){f().notificationCalls.push(id)};export async function getPermissionsAsync(){return{status:'granted'}};export async function getExpoPushTokenAsync(){f().notificationCalls.push('token');return{data:'ExpoPushToken[syntheticExpoGoToken]'}};export async function scheduleNotificationAsync(){f().notificationCalls.push('schedule')};`,
});
const render = async (Component, props) => { let tree; await act(async () => { tree = create(React.createElement(Component, props)); }); return tree; };
const close = async tree => { await act(async () => tree.unmount()); };
after(() => { delete globalThis.__expoGoRuntime; });

test('Expo Go is detected with both current execution environment and legacy ownership', () => {
  fixture(); assert.equal(isExpoGoRuntime(), true);
  fixture({ executionEnvironment: 'bare', appOwnership: 'expo' }); assert.equal(isExpoGoRuntime(), true);
  fixture({ executionEnvironment: 'bare', appOwnership: 'standalone' }); assert.equal(isExpoGoRuntime(), false);
});

test('Android maps use Expo Go included native support while standalone builds still require their own key', async () => {
  const props = { points: [], region: { latitude: -34.6, longitude: -58.4, latitudeDelta: .1, longitudeDelta: .1 }, onSelect() {}, formatMoney: String };
  for (const [runtime, expected] of [
    [{ executionEnvironment: 'storeClient' }, 1],
    [{ executionEnvironment: 'bare', appOwnership: 'standalone' }, 0],
    [{ executionEnvironment: 'bare', appOwnership: 'standalone', hasKey: true }, 1],
  ]) {
    fixture(runtime); const tree = await render(MapCanvas, props);
    try { assert.equal(tree.root.findAllByType('MapView').length, expected); }
    finally { await close(tree); }
  }
});

test('the native location picker can open its map in Expo Go without enabling unconfigured standalone maps', async () => {
  const props = { value: { lat: -34.6, lng: -58.4, isValid: true, precision: 'exact', displayName: 'Lugar QA' }, onChange() {} };
  for (const [runtime, disabled] of [[{ executionEnvironment: 'storeClient' }, false], [{ executionEnvironment: 'bare', appOwnership: 'standalone' }, true]]) {
    fixture(runtime); const tree = await render(LocationPicker, props);
    try {
      const open = tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.props.children === 'Volver a abrir mapa'));
      assert.ok(open); assert.equal(open.props.disabled, disabled);
      if (!disabled) {
        await act(async () => open.props.onPress());
        const modal = tree.root.findByType('Modal');
        const header = modal.findByType('Header');
        const title = modal.findAllByType('Text').find(node => node.props.accessibilityRole === 'header');
        assert.equal(modal.props.visible, true);
        assert.equal(header.props.title, undefined);
        assert.equal(title?.props.children, 'Confirmá tu punto exacto');
        await act(async () => header.props.rightAction.props.onPress());
        assert.equal(tree.root.findByType('Modal').props.visible, false);
      }
    } finally { await close(tree); }
  }
});

test('pin changes are local until confirmation; closing and reopening restores the saved point', async () => {
  fixture();
  const changes = [], value = { lat: -34.6, lng: -58.4, isValid: true, precision: 'approx', displayName: 'Lugar QA' };
  const tree = await render(LocationPicker, { value, purpose: 'work', query: value.displayName, onChange: point => changes.push(point) });
  const button = name => tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.props.children === name));
  const tap = (latitude, longitude) => tree.root.findByType('MapView').props.onPress({ nativeEvent: { coordinate: { latitude, longitude } } });
  try {
    await act(async () => button('Elegir punto en el mapa').props.onPress());
    await act(async () => tap(-34.63, -58.43));
    assert.deepEqual(tree.root.findByType('Marker').props.coordinate, { latitude: -34.63, longitude: -58.43 });
    assert.equal(changes.length, 0);
    await act(async () => tree.root.findByType('Modal').props.onRequestClose());
    await act(async () => button('Elegir punto en el mapa').props.onPress());
    assert.deepEqual(tree.root.findByType('Marker').props.coordinate, { latitude: value.lat, longitude: value.lng });
    await act(async () => tap(0, 0));
    assert.equal(changes.length, 0);
    await act(async () => tap(-34.63, -58.43));
    await act(async () => button('Usar este punto').props.onPress());
    assert.deepEqual(changes.map(({ lat, lng, precision }) => ({ lat, lng, precision })), [{ lat: -34.63, lng: -58.43, precision: 'exact' }]);
  } finally { await close(tree); }
});

test('GPS can confirm a point without a configured map and discards a delayed result after closing', async () => {
  let resolve;
  const f = fixture({ executionEnvironment: 'bare', appOwnership: 'standalone', locate: () => new Promise(done => { resolve = done; }) });
  const changes = [], tree = await render(LocationPicker, { value: null, query: 'Calle QA', onChange: point => changes.push(point) });
  const button = name => tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.props.children === name));
  try {
    await act(async () => button('Continuar con GPS').props.onPress());
    await act(async () => button('Usar mi ubicación actual').props.onPress());
    await act(async () => tree.root.findByType('Modal').props.onRequestClose());
    await act(async () => resolve({ lat: -34.60, lng: -58.42 }));
    assert.equal(changes.length, 0);
    f.locate = async () => ({ lat: -34.61, lng: -58.41 });
    await act(async () => button('Continuar con GPS').props.onPress());
    assert.equal(button('Usar este punto').props.disabled, true);
    await act(async () => button('Usar mi ubicación actual').props.onPress());
    assert.equal(button('Usar este punto').props.disabled, false);
    assert.equal(changes.length, 0);
    await act(async () => button('Usar este punto').props.onPress());
    assert.equal(changes[0].lat, -34.61);
    assert.equal(changes[0].precision, 'exact');
  } finally { await close(tree); }
});

test('Expo Go never imports or requests native push, while the installed app keeps its existing notification flow', async () => {
  const f = fixture();
  assert.equal(await notifications.registerForPushNotificationsAsync(), null);
  await notifications.showLocalNotification('Prueba', 'Solo fixture');
  assert.equal(f.nativeImports, 0); assert.deepEqual(f.notificationCalls, []);
  f.executionEnvironment = 'bare'; f.appOwnership = 'standalone';
  assert.equal(await notifications.registerForPushNotificationsAsync(), 'ExpoPushToken[syntheticExpoGoToken]');
  assert.equal(f.nativeImports, 1); assert.deepEqual(f.notificationCalls, ['handler','default','community-chats','token']);
  f.executionEnvironment = 'storeClient';
  await notifications.showLocalNotification('Prueba', 'Solo fixture');
  assert.deepEqual(f.notificationCalls, ['handler','default','community-chats','token']);
});

test('a late native notification loader cannot display a previous account message after disposal', async()=>{
  const f=fixture({executionEnvironment:'bare',appOwnership:'standalone'});let active=true;
  const pending=notifications.showLocalNotification('Mensaje ficticio','Cuenta anterior',()=>active);active=false;await pending;
  assert.ok(!f.notificationCalls.includes('schedule'));
});
