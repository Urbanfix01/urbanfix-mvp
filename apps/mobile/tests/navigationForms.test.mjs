import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
import { brandAnimationMock } from './helpers/brandNativeMock.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const owner = '11111111-1111-4111-8111-111111111111';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fixture() {
  const f = globalThis.__navigationForms = { owner, actions: [], alerts: [], guards: [], saved: [], guard: null };
  f.record = { owner, countryCode: 'AR', id: '22222222-2222-4222-8222-222222222222', projectKey: 'test-project', name: 'Proyecto QA', tool: 'plano', capturedAt: '2026-11-24T12:00:00Z', label: 'QA', digest: 'fixture', synced: false, document: { version: 1, draft: { kind: 'house-drawing' }, auxiliary: {} } };
  f.remove = action => { if (f.guard?.prevent) f.guard.callback({ data: { action } }); else f.actions.push(action); };
  f.navigation = { goBack: () => f.remove({ type: 'GO_BACK' }), dispatch: action => f.actions.push(action),
    push: (name, params) => f.actions.push({ type: 'PUSH', payload: { name, params } }),
    replace: (name, params) => f.remove({ type: 'REPLACE', payload: { name, params } }),
    popTo: (name, params) => f.remove({ type: 'POP_TO', payload: { name, params } }), addListener: () => () => {} };
  return f;
}
after(() => { delete globalThis.__navigationForms; });
const mocks = {
  'react-native': `export const ActivityIndicator='Spinner',KeyboardAvoidingView='KeyboardAvoidingView',Modal='Modal',Pressable='Button',ScrollView='ScrollView',Text='Text',View='View',TextInput='Input',TouchableOpacity='Button';export const Platform={OS:'android'},StyleSheet={create:x=>x},Alert={alert:(...args)=>globalThis.__navigationForms.alerts.push(args)};;export const Image='Image';${brandAnimationMock}`,
  'react-native-safe-area-context': `export const SafeAreaView='SafeAreaView';`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  '@react-navigation/native': `export const useNavigation=()=>globalThis.__navigationForms.navigation;export function usePreventRemove(prevent,callback){globalThis.__navigationForms.guard={prevent,callback}};`,
  'expo-location': `const f=()=>globalThis.__navigationForms.location||{};export const Accuracy={Balanced:1};export const hasServicesEnabledAsync=async()=>f().services!==false;export const getForegroundPermissionsAsync=async()=>f().permission||{status:'granted',canAskAgain:true};export const requestForegroundPermissionsAsync=async()=>f().permission||{status:'granted',canAskAgain:true};export const getCurrentPositionAsync=()=>f().position();`,
  'expo-crypto': `export const randomUUID=()=> 'fixture-nonce', CryptoDigestAlgorithm={SHA256:'SHA-256'};
    export async function digestStringAsync(_algorithm,input){globalThis.__navigationForms.collectorIdentity=JSON.parse(input);return 'fixture-digest';}`,
  '@react-native-async-storage/async-storage': `export default {getItem:async()=>globalThis.__navigationForms.countryPreference ?? null,setItem:async(_,country)=>{globalThis.__navigationForms.countryPreference=country}};`,
  './ProjectSession': `export const useProjectOwner=()=> globalThis.__navigationForms.owner;`,
  '../projects/ProjectSession': `export const useProjectOwner=()=> globalThis.__navigationForms.owner;`,
  './projectServices': `const f=()=>globalThis.__navigationForms;export async function loadProjectClients(scope){return f().clientsLoad?f().clientsLoad(scope):[]};export const projectRepository={async create(scope,form){f().saved.push({scope,form});return f().saving?f().saving.promise:f().record},async sync(){if(f().syncError)throw Error(f().syncError)},async get(){return f().record}};`,
  '../projects/projectServices': `export const projectRepository={async get(){return globalThis.__navigationForms.record},async sync(){}};`,
  './ProjectPlanPreview': `export default 'PlanPreview';`,
  './ProjectRubroPicker': `import React from 'react';export default ({onSelect})=>React.createElement('Button',{accessibilityLabel:'Electricidad',onPress:()=>onSelect({kind:'trade',key:'electricidad',label:'Electricidad'})});`,
  '../lib/supabase': `export const supabase={auth:{getSession:async()=>({data:{session:{user:{id:'${owner}'}}}})}};`,
  './DesignSurface': `export default 'DesignSurface';`,
  './designBundle': `export default '<html></html>';`,
  './designServices': `export async function designRequest(...args){const f=globalThis.__navigationForms;(f.designCalls??=[]).push(args);return f.designResponse};export async function loadCatalogPricePage(scope,data){return designRequest(scope,'pricing-workflow-v2',{action:'list_quote_catalog',data})};export async function loadDesignPrices(){return[]};export async function loadMaterialRenders(){return[]};`,
};
const { default: NewProject } = await loadMobile('src/projects/NewProjectScreen.tsx', mocks);
const { default: Design } = await loadMobile('src/design/DesignWorkspaceScreen.tsx', mocks);
const { prepareConstructionQuote } = await loadMobile('src/design/constructionQuote.ts');
const render = async (Component, props) => { let tree; await act(async () => { tree = create(React.createElement(Component, props)); }); return tree; };
const close = async tree => { await act(async () => tree.unmount()); };
const button = (tree, title) => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === title);
const field = (tree, label) => tree.root.findAllByType('Input').find(node => node.props.accessibilityLabel === label);
const press = async (tree, label) => { await act(async () => button(tree, label).props.onPress()); };
const type = async (tree, label, value) => { await act(async () => field(tree, label).props.onChangeText(value)); };
const step = tree => tree.root.findAllByType('Text').map(node => React.Children.toArray(node.props.children).join('')).find(text => text.startsWith('PASO '));

test('system Back follows each project step and preserves the first-step draft', async () => {
  const f = fixture(), tree = await render(NewProject, { navigation: f.navigation, route: { params: { countryCode: 'AR' } } });
  try {
    await type(tree, 'Nombre del proyecto', 'Casa QA'); await press(tree, 'Continuar');
    assert.equal(step(tree), 'PASO 2 DE 4');
    await act(async () => f.navigation.goBack());
    assert.equal(step(tree), 'PASO 1 DE 4'); assert.equal(field(tree, 'Nombre del proyecto').props.value, 'Casa QA');
    await press(tree, 'Continuar'); await press(tree, 'Continuar');
    await type(tree, 'Frente del terreno (m)', '10'); await type(tree, 'Fondo del terreno (m)', '20');
    await press(tree, 'Continuar'); assert.equal(step(tree), 'PASO 4 DE 4');
    await act(async () => f.navigation.goBack()); assert.equal(step(tree), 'PASO 3 DE 4');
    assert.equal(field(tree, 'Frente del terreno (m)').props.value, '10');
    await act(async () => f.navigation.goBack()); assert.equal(step(tree), 'PASO 2 DE 4');
    assert.equal(f.actions.length, 0); assert.equal(f.alerts.length, 0); assert.equal(f.saved.length, 0);
  } finally { await close(tree); }
});

test('a catalog trade survives going back and creates a project without requiring terrain', async () => {
  const f = fixture(), tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await press(tree, 'Elegir rubro del proyecto');
    await press(tree, 'Electricidad');
    assert.equal(step(tree), 'PASO 1 DE 3');
    await type(tree, 'Nombre del proyecto', 'Instalación eléctrica QA');
    await press(tree, 'Continuar');
    await act(async () => f.navigation.goBack());
    assert.equal(button(tree, 'Elegir rubro del proyecto').props.accessibilityState.selected, true);
    await press(tree, 'Continuar');
    await press(tree, 'Continuar');
    assert.equal(step(tree), 'PASO 3 DE 3');
    assert.ok(!field(tree, 'Frente del terreno (m)'));
    await press(tree, 'Crear proyecto');
    assert.deepEqual(f.saved[0].form.workType, { kind: 'trade', key: 'electricidad', label: 'Electricidad' });
    assert.equal(f.actions.at(-1).payload.name, 'ProjectDetail');
  } finally { await close(tree); }
});

test('leaving a modified project asks once, cancellation preserves data and confirmation forwards the original action', async () => {
  const f = fixture(), tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await type(tree, 'Nombre del proyecto', 'Sin guardar');
    await act(async () => { f.navigation.goBack(); f.navigation.goBack(); });
    assert.equal(f.actions.length, 0); assert.equal(f.alerts.length, 1);
    await act(async () => f.alerts.at(-1)[2].find(button => button.style === 'cancel').onPress?.());
    assert.equal(field(tree, 'Nombre del proyecto').props.value, 'Sin guardar');
    await press(tree, 'Volver'); assert.equal(f.alerts.length, 2);
    await act(async () => f.alerts.at(-1)[2].find(button => button.style === 'destructive').onPress());
    assert.deepEqual(f.actions, [{ type: 'GO_BACK' }]); assert.equal(f.saved.length, 0);
  } finally { await close(tree); }
});

test('the project scope stays fixed even if a caller changes route parameters while editing', async () => {
  const f = fixture(), tree = await render(NewProject, { navigation: f.navigation, route: { params: { countryCode: 'AR' } } });
  try {
    await type(tree, 'Nombre del proyecto', 'Proyecto AR');
    await act(async () => tree.update(React.createElement(NewProject, { navigation: f.navigation, route: { params: { countryCode: 'UY' } } })));
    assert.equal(field(tree, 'Nombre del proyecto').props.value, 'Proyecto AR');
    assert.match(JSON.stringify(tree.toJSON()), /AR · ARS/); assert.doesNotMatch(JSON.stringify(tree.toJSON()), /UY · UYU/);
  } finally { await close(tree); }
});

test('new projects start with the stored country and the location step can change it', async () => {
  const f = fixture();
  f.countryPreference = 'UY';
  const tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    assert.match(JSON.stringify(tree.toJSON()), /UY · UYU/);
    await type(tree, 'Nombre del proyecto', 'Obra QA');
    await press(tree, 'Continuar');
    await press(tree, 'Argentina');
    await press(tree, 'Continuar');
    await type(tree, 'Frente del terreno (m)', '10');
    await type(tree, 'Fondo del terreno (m)', '20');
    await press(tree, 'Continuar');
    await press(tree, 'Crear proyecto');
    assert.equal(f.countryPreference, 'AR');
    assert.equal(f.saved[0].scope.countryCode, 'AR');
    assert.equal(f.saved[0].form.name, 'Obra QA');
  } finally { await close(tree); }
});

test('Back cannot interrupt project creation and a confirmed saved project can open its detail', async () => {
  const f = fixture(); f.saving = deferred();
  const tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await type(tree, 'Nombre del proyecto', 'Casa QA'); await press(tree, 'Continuar'); await press(tree, 'Continuar');
    await type(tree, 'Frente del terreno (m)', '10'); await type(tree, 'Fondo del terreno (m)', '20'); await press(tree, 'Continuar');
    await press(tree, 'Crear proyecto');
    await act(async () => f.navigation.goBack());
    assert.equal(f.actions.length, 0); assert.equal(step(tree), 'PASO 4 DE 4');
    await act(async () => f.saving.resolve(f.record));
    assert.equal(f.saved.length, 1); assert.equal(f.actions.at(-1).payload.name, 'ProjectDetail');
    assert.equal(f.alerts.length, 0);
  } finally { await close(tree); }
});

test('the editor protects a dirty design with native removal prevention and supports cancel or discard', async () => {
  const f = fixture(), tree = await render(Design, { navigation: f.navigation, route: { params: { row: f.record } } });
  try {
    await act(async () => tree.root.findByType('DesignSurface').props.onMessage(JSON.stringify({ version: 1, nonce: 'fixture-nonce', type: 'dirty', value: true })));
    await act(async () => f.navigation.goBack());
    assert.equal(f.actions.length, 0); assert.equal(f.alerts.length, 1);
    await act(async () => f.alerts[0][2].find(button => button.style === 'cancel').onPress?.());
    assert.equal(f.actions.length, 0); assert.ok(f.guard.prevent);
    await act(async () => f.navigation.goBack());
    await act(async () => f.alerts.at(-1)[2].find(button => button.style === 'destructive').onPress());
    assert.deepEqual(f.actions, [{ type: 'GO_BACK' }]);
  } finally { await close(tree); }
});

test('project calculators can open without a draft and cannot run editor operations', async () => {
  for (const mode of ['collector', 'walls']) {
    const f = fixture(), tree = await render(Design, { navigation: f.navigation, route: { params: { mode } } });
    try {
      const send = tree.root.findByType('DesignSurface').props.onMessage;
      await act(async () => {
        send(JSON.stringify({ version: 1, nonce: 'fixture-nonce', type: 'dirty', value: true }));
        send(JSON.stringify({ version: 1, nonce: 'fixture-nonce', id: '1', method: 'references' }));
      });
      assert.equal(f.designCalls, undefined);
      assert.equal(f.guard.prevent, false);
      await act(async () => f.navigation.goBack());
      assert.deepEqual(f.actions, [{ type: 'GO_BACK' }]);
    } finally { await close(tree); }
  }
});

test('a construction calculation keeps its units and leaves unpublished prices pending in the native draft', () => {
  const input = { countryCode: 'AR', form: { title: 'Paño', notes: 'Descuento de aberturas incluido.' },
    items: [{ description: 'Arena', quantity: .25, unit: 'm³', unit_price: '', item_type: 'material' },
      { description: 'Colocación', quantity: 10, unit: 'm²', unit_price: 3000, item_type: 'labor' }] };
  const quote = prepareConstructionQuote(owner, input);
  assert.equal(quote.owner, owner);
  assert.deepEqual(quote.items.map(({ quantity, unit, unit_price }) => [quantity, unit, unit_price]), [
    [.25, 'm³', null], [10, 'm²', 3000],
  ]);
  assert.throws(() => prepareConstructionQuote(owner, { ...input, countryCode: 'UY' }), /ARS/);
  assert.throws(() => prepareConstructionQuote(owner, { ...input, items: [{ ...input.items[0], quantity: 0 }] }), /cantidades/);
});

test('the collector routes its takeoff into an isolated draft and retains the project context', async () => {
  const f = fixture();
  const projectQuote = { owner, countryCode: 'AR', tool: 'plano', projectKey: 'test-project' };
  const params = { form: { title: 'Colector de tanque' }, items: [
    { description: 'Caño de termofusión · 32 mm', quantity: .75, unit: 'm', item_type: 'material', unit_price: null },
  ] };
  const tree = await render(Design, { navigation: f.navigation, route: { params: { mode: 'collector', projectQuote } } });
  try {
    const send = tree.root.findByType('DesignSurface').props.onMessage;
    await act(async () => send(JSON.stringify({ version: 1, nonce: 'fixture-nonce', id: '1', method: 'collector-quote', params })));
    assert.equal(f.actions.length, 1);
    assert.equal(f.actions[0].payload.name, 'JobConfig');
    const draft = f.actions[0].payload.params;
    assert.deepEqual(draft.projectQuote, projectQuote);
    assert.equal(draft.constructionQuote.draftScope, 'collector:fixture-digest');
    assert.deepEqual(f.collectorIdentity.slice(0, 2), ['plano', 'test-project']);
    assert.equal(draft.constructionQuote.items[0].quantity, .75);
    assert.equal(draft.constructionQuote.items[0].unit_price, null);
    await act(async () => send(JSON.stringify({ version: 1, nonce: 'fixture-nonce', id: '1', method: 'collector-quote', params })));
    assert.equal(f.actions.length, 1);
    assert.equal(f.designCalls, undefined);
  } finally { await close(tree); }
});

const fillProject = async tree => {
  await type(tree, 'Nombre del proyecto', 'Casa QA'); await press(tree, 'Continuar'); await press(tree, 'Continuar');
  await type(tree, 'Frente del terreno (m)', '10'); await type(tree, 'Fondo del terreno (m)', '20'); await press(tree, 'Continuar');
};

test('retrying navigation after a durable save opens the same project instead of creating a duplicate', async () => {
  const f = fixture(); let attempts = 0;
  f.navigation.replace = (name, params) => { if (++attempts === 1) throw Error('No se pudo abrir la pantalla'); f.actions.push({ name, params }); };
  const tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await fillProject(tree); await press(tree, 'Crear proyecto');
    assert.equal(f.saved.length, 1); assert.match(JSON.stringify(tree.toJSON()), /No se pudo abrir la pantalla/);
    assert.ok(button(tree, 'Abrir proyecto guardado'));
    assert.equal(button(tree, 'Paso anterior').props.disabled, true);
    await press(tree, 'Abrir proyecto guardado');
    assert.equal(f.saved.length, 1); assert.equal(attempts, 2); assert.equal(f.actions[0].params.row.id, f.record.id);
  } finally { await close(tree); }
});

test('an account switch resets the project form and a late save cannot open the previous account project', async () => {
  const f = fixture(); f.saving = deferred(); const clients = deferred(); f.clientsLoad = () => clients.promise;
  const props = { navigation: f.navigation, route: {} }, tree = await render(NewProject, props);
  try {
    await fillProject(tree); await press(tree, 'Crear proyecto');
    f.owner = '33333333-3333-4333-8333-333333333333'; f.clientsLoad = async () => [];
    await act(async () => tree.update(React.createElement(NewProject, props)));
    assert.equal(step(tree), 'PASO 1 DE 4'); assert.equal(field(tree, 'Nombre del proyecto').props.value, '');
    await act(async () => { clients.resolve([{ id: 'old', name: 'Contacto anterior' }]); f.saving.resolve(f.record); });
    assert.equal(f.actions.length, 0); assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Contacto anterior|Casa QA/);
    assert.equal(f.saved.length, 1); assert.equal(f.saved[0].scope.owner, owner);
  } finally { await close(tree); }
});

test('client retry keeps the draft and reuses the selected contact without copying its address to the worksite', async () => {
  const f = fixture(); let attempts = 0;
  const contactId = '44444444-4444-4444-8444-444444444444';
  f.clientsLoad = async () => { if (++attempts === 1) throw Error('Consulta incompleta'); return [{ id: contactId, name: 'Ana QA', email: 'qa@example.invalid', phone: '', address: 'Dirección particular' }]; };
  const tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await type(tree, 'Nombre del proyecto', 'Casa QA'); await type(tree, 'Cliente (opcional)', 'Nombre manual');
    await press(tree, 'Reintentar consulta de clientes'); assert.equal(field(tree, 'Cliente (opcional)').props.value, 'Nombre manual');
    await press(tree, 'Elegir de mis clientes');
    const choice = tree.root.findAllByType('Button').find(node => node.props.accessibilityRole === 'button' && node.findAllByType('Text').some(text => text.props.children === 'Ana QA'));
    await act(async () => choice.props.onPress()); assert.equal(field(tree, 'Cliente (opcional)').props.value, 'Ana QA');
    await press(tree, 'Continuar'); assert.equal(field(tree, 'Dirección de la obra (opcional)').props.value, '');
    await type(tree, 'Dirección de la obra (opcional)', 'Obra QA'); await press(tree, 'Continuar');
    await type(tree, 'Frente del terreno (m)', '10'); await type(tree, 'Fondo del terreno (m)', '20'); await press(tree, 'Continuar'); await press(tree, 'Crear proyecto');
    assert.equal(f.saved.length, 1); assert.deepEqual(f.saved[0].form.clientReference, { contactId, owner });
    assert.equal(f.saved[0].form.location, 'Obra QA'); assert.equal(attempts, 2);
  } finally { await close(tree); }
});

test('a failed cloud backup still opens the durable local project with an explicit pending message', async () => {
  const f = fixture(); f.syncError = 'Sin conexión';
  const tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await fillProject(tree); await press(tree, 'Crear proyecto');
    assert.equal(f.saved.length, 1); assert.match(f.actions[0].payload.params.initialMessage, /guardado en este teléfono.*sigue pendiente/);
    assert.equal(f.actions[0].payload.params.row.synced, false);
  } finally { await close(tree); }
});

test('a late GPS position cannot replace manually applied worksite coordinates', async () => {
  const f = fixture(), position = deferred(); f.location = { position: () => position.promise };
  const tree = await render(NewProject, { navigation: f.navigation, route: {} });
  try {
    await type(tree, 'Nombre del proyecto', 'Casa QA'); await press(tree, 'Continuar');
    await press(tree, 'Usar ubicación actual'); await press(tree, 'Cargar coordenadas manuales');
    await type(tree, 'Latitud', '-31,4'); await type(tree, 'Longitud', '-64,2'); await press(tree, 'Aplicar coordenadas');
    await act(async () => position.resolve({ coords: { latitude: -34.6, longitude: -58.38, accuracy: null } }));
    const text = JSON.stringify(tree.toJSON()); assert.match(text, /-31.4/); assert.match(text, /-64.2/); assert.doesNotMatch(text, /-34.6/);
    await press(tree, 'Quitar coordenadas'); assert.doesNotMatch(JSON.stringify(tree.toJSON()), /-31.4/);
    await press(tree, 'Continuar'); assert.equal(step(tree), 'PASO 3 DE 4');
  } finally { await close(tree); }
});

test('a quote from the integrated editor sends the project worksite and keeps a saved quote when the older service does not acknowledge it',async()=>{
 const f=fixture();f.record.document.draft.projectInfo={clientName:'Cliente QA',location:'Obra QA',siteLocation:{lat:-34.6,lng:-58.38,source:'manual',accuracy:null}};
 f.designResponse={quote:{id:'quote-qa',quote_number:'QA'}};const tree=await render(Design,{navigation:f.navigation,route:{params:{row:f.record}}});
 try{
  const message={version:1,nonce:'fixture-nonce',id:'1',method:'quote',params:{payload:{form:{title:'Trabajo QA'},items:[{description:'Servicio',quantity:1,unit_price:100}]}}};
  await act(async()=>tree.root.findByType('DesignSurface').props.onMessage(JSON.stringify(message)));
  assert.equal(f.designCalls.length,1);const [scope,endpoint,body]=f.designCalls[0];assert.equal(scope.owner,owner);assert.equal(endpoint,'quote-workflow');
  assert.equal(body.data.location_address,'Obra QA');assert.equal(body.data.location_lat,-34.6);assert.equal(body.data.location_lng,-58.38);
  assert.match(JSON.stringify(tree.toJSON()),/Presupuesto guardado.*ubicación.*sin confirmar/);
 }finally{await close(tree)}
});
