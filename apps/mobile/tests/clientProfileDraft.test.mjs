import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const owner = '11111111-1111-4111-8111-111111111111';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fixture() {
  const f = globalThis.__clientProfileDraft = { user: { id: owner, email: 'qa@example.invalid' }, profile: { full_name: 'Cliente QA', phone: '123', city: 'Salta' }, writes: [], notifications: 0 };
  f.writeResult = { data: { id: owner }, error: null };
  f.query = () => {
    const call = { owner: null, fields: null };
    const query = { select: () => query, eq: (key, id) => { assert.equal(key, 'id'); call.owner = id; return query; },
      upsert: fields => { f.writes.push({ fields, upsert: true }); return Promise.resolve({ error: Error('Protected columns cannot be updated') }); },
      update: fields => { call.fields = fields; f.writes.push(call); return query; },
      maybeSingle: async () => call.fields ? f.pendingWrite?.promise || f.writeResult : f.pendingRead?.promise || { data: f.profile, error: null },
    }; return query;
  };
  return f;
}
after(() => { delete globalThis.__clientProfileDraft; });
const { default: Profile } = await loadMobile('src/screens/client/ClientProfileScreen.tsx', {
  'react-native': `export const ActivityIndicator='Spinner',Image='Image',RefreshControl='Refresh',ScrollView='ScrollView',Text='Text',TextInput='Input',TouchableOpacity='Button',View='View';export const Platform={OS:'android'},Alert={alert(){}},StyleSheet={create:x=>x},useWindowDimensions=()=>({width:360,height:780,fontScale:1});`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  '@react-navigation/native': `import React from 'react';export const useNavigation=()=>({navigate(){}});export function useFocusEffect(callback){React.useEffect(()=>{const f=globalThis.__clientProfileDraft;f.focus=callback;const cleanup=callback();f.blur=cleanup;return cleanup},[callback])};`,
  'expo-web-browser': `export async function openBrowserAsync(){throw Error('No browser in this fixture')};`,
  '../../utils/config': `export const getWebApiUrl=path=>'https://example.invalid'+path;`,
  '../../services/clientOperations': `export const clientOperations={activity:async()=>({total:0,completed:0})};`,
  '../../lib/supabase': `const f=()=>globalThis.__clientProfileDraft;export const supabase={auth:{getUser:async()=>({data:{user:f().user},error:null})},from:table=>{if(table!=='profiles')throw Error('Unexpected table');return f().query()}};`,
  '../../utils/audience': `export async function setStoredAudience(){};`,
  '../../components/molecules/ScreenHeader': `export const ScreenHeader='Header';`,
  '../../components/molecules/ProfilePhoto': `export default 'ProfilePhoto';`,
  '../../services/accountDeletion': `export async function deleteCurrentAccount(){throw Error('No account changes in this fixture')};export const DELETION_WARNING='',DELETION_SUCCESS='';`,
  '../../projects/ProjectSession': `export const useProjectOwner=()=> '${owner}';`,
  '../../services/sessionDevices': `export const sessionDevices={signOut:async()=>{throw Error('No real signout in draft tests')}};`,
});
const settle = async () => { for (let i = 0; i < 3; i++) await act(async () => { await new Promise(resolve => setImmediate(resolve)); }); };
const render = async () => { let tree; await act(async () => { tree = create(React.createElement(Profile, { onProfileUpdated: () => globalThis.__clientProfileDraft.notifications++ })); }); await settle(); return tree; };
const field = (tree, placeholder) => tree.root.findAllByType('Input').find(node => node.props.placeholder === placeholder);
const type = async (tree, placeholder, value) => { await act(async () => field(tree, placeholder).props.onChangeText(value)); };
const save = async tree => { const button = tree.root.findAllByType('Button').find(node => node.findAllByType('Text').some(text => text.props.children === 'Guardar perfil')); await act(async () => { void button.props.onPress(); }); await settle(); };
const refocus = async f => { await act(async () => { f.blur?.(); f.blur = f.focus(); }); await settle(); };
const close = async tree => { await act(async () => tree.unmount()); };

test('returning to the client profile refreshes untouched fields and preserves unsaved phone and city', async () => {
  const f = fixture(), tree = await render();
  try {
    await type(tree, 'Tu telefono', '999'); await type(tree, 'Tu ciudad', 'Jujuy');
    f.profile = { full_name: 'Nombre actualizado', phone: '456', city: 'Otra ciudad' };
    await refocus(f);
    assert.equal(field(tree, 'Tu telefono').props.value, '999');
    assert.equal(field(tree, 'Tu ciudad').props.value, 'Jujuy');
    assert.equal(field(tree, 'Nombre completo').props.value, 'Nombre actualizado');
    assert.equal(f.writes.length, 0);
  } finally { await close(tree); }
});

test('client profile save updates only editable fields for its owner and requires the server row confirmation', async () => {
  const f = fixture(), tree = await render();
  try {
    await type(tree, 'Tu telefono', '999'); await save(tree);
    assert.equal(f.notifications, 1); assert.equal(f.writes[0].owner, owner);
    assert.deepEqual(f.writes[0].fields, { full_name: 'Cliente QA', phone: '999', city: 'Salta' });
    f.writeResult = { data: null, error: null };
    await type(tree, 'Tu ciudad', 'Jujuy'); await save(tree);
    assert.equal(f.notifications, 1, 'No updated row must not count as a confirmed save.');
    assert.ok(!tree.root.findAllByType('Text').some(node => node.props.children === 'Perfil actualizado.'));
    assert.ok(tree.root.findAllByType('Icon').some(node => node.props.name === 'warning-outline'), 'An unconfirmed save must show an error, not a success checkmark.');
    f.profile.phone = '999'; await refocus(f);
    assert.equal(field(tree, 'Tu ciudad').props.value, 'Jujuy');
  } finally { await close(tree); }
});

test('edits made while a profile save is in flight survive the confirmation and the next focus', async () => {
  const f = fixture(), tree = await render(); f.pendingWrite = deferred();
  try {
    await type(tree, 'Tu telefono', '999'); await save(tree);
    await type(tree, 'Tu telefono', '777');
    await act(async () => f.pendingWrite.resolve({ data: { id: owner }, error: null })); await settle();
    f.profile.phone = '999'; await refocus(f);
    assert.equal(field(tree, 'Tu telefono').props.value, '777'); assert.equal(f.notifications, 1);
  } finally { await close(tree); }
});

test('a changed authenticated owner cannot save an old client form', async () => {
  const f = fixture(), tree = await render();
  try {
    await type(tree, 'Tu telefono', '999');
    f.user = { ...f.user, id: '22222222-2222-4222-8222-222222222222' };
    await save(tree);
    assert.equal(f.writes.length, 0); assert.equal(f.notifications, 0);
  } finally { await close(tree); }
});

test('a read started before a confirmed profile save cannot replace its new value', async () => {
  const f = fixture(), tree = await render(); f.pendingRead = deferred();
  try {
    await refocus(f);
    await type(tree, 'Tu telefono', '999'); await save(tree);
    assert.equal(f.notifications, 1);
    await act(async () => f.pendingRead.resolve({ data: { ...f.profile, phone: '123' }, error: null })); await settle();
    assert.equal(field(tree, 'Tu telefono').props.value, '999');
  } finally { await close(tree); }
});
