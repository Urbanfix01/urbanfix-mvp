import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { createHash } from 'node:crypto';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const owner='11111111-1111-4111-8111-111111111111';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
const native=`export const ActivityIndicator='Spinner',Modal='Modal',Pressable='Button',TouchableOpacity='Button',ScrollView='ScrollView',TextInput='Input',Text='Text',View='View';export const Platform={OS:'ios'},StyleSheet={create:x=>x};export const Alert={alert:(...args)=>globalThis.__mobileDetailQA.alerts.push(args)};`;
const {default:Detail}=await loadMobile('src/projects/ProjectDetailScreen.tsx',{
 'react-native':native,'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,'@expo/vector-icons':`export const Ionicons='Icon';`,
 '../components/molecules/ScreenHeader':`import React from 'react';export const ScreenHeader=({rightAction})=>React.createElement('Header',null,rightAction);`, './ProjectPlanPreview':`export default 'Plan';`,
 './ProjectSession':`export const useProjectOwner=()=>globalThis.__mobileDetailQA.owner;`,
 './ProjectTradeWorkspace':`export default 'TradeWorkspace';`,
 './ProjectLinkedQuotes':`export default 'LinkedQuotes';`,
 'expo-crypto':`export const randomUUID=()=> 'synthetic-export',CryptoDigestAlgorithm={SHA256:'sha256'};export const digestStringAsync=async(_,value)=>globalThis.__mobileDetailQA.hash(value);`,
 'expo-sharing':`export const isAvailableAsync=()=>{const f=globalThis.__mobileDetailQA;return f.availability?f.availability.promise:Promise.resolve(true)};export const shareAsync=async(...args)=>globalThis.__mobileDetailQA.shares.push(args);`,
 'expo-file-system/legacy':`export const cacheDirectory='cache://qa/',EncodingType={UTF8:'utf8'};export const writeAsStringAsync=async(...args)=>globalThis.__mobileDetailQA.writes.push(args);export const deleteAsync=async(...args)=>globalThis.__mobileDetailQA.deletes.push(args);`,
 './projectServices':`const f=()=>globalThis.__mobileDetailQA;export const projectRepository={get:async(scope,id)=>f().records.get(id),local:async()=>[...f().records.values()],assertCurrent:async scope=>{if(scope.owner!==f().owner)throw Error('La sesión cambió')},versions:(...args)=>f().versions(...args),restore:async(...args)=>{f().restores.push(args);f().records.set(f().restored.id,f().restored);return f().restored},sync:async()=>{if(f().syncError)throw Error('Sin red')}};`,
});
const makeRow=(id,name='Proyecto QA',projectKey='project-qa')=>({owner,countryCode:'AR',id,projectKey,name,tool:'plano',label:name,digest:'a'.repeat(64),capturedAt:'2026-11-24T12:00:00Z',synced:false,document:{version:1,draft:{kind:'house-drawing',id:projectKey,name,projectInfo:{clientName:'Cliente QA',location:'Obra QA',countryCode:'AR'},settings:{lotWidth:10,lotDepth:20},walls:[],elements:[]},auxiliary:{}}});
function fixture(){const row=makeRow('22222222-2222-4222-8222-222222222222');return globalThis.__mobileDetailQA={owner,row,hash:value=>createHash('sha256').update(value).digest('hex'),records:new Map([[row.id,row]]),restored:makeRow('33333333-3333-4333-8333-333333333333','Restaurado QA'),alerts:[],restores:[],writes:[],shares:[],deletes:[],versions:async()=>({local:[],remote:[row],hasMore:false})}}
const props=f=>({navigation:{goBack(){},navigate(){}},route:{params:{row:f.row}}});
const render=async f=>{let tree;await act(async()=>{tree=create(React.createElement(Detail,props(f)))});return tree};
const close=async tree=>act(async()=>tree.unmount());
const button=(tree,label)=>tree.root.findAllByType('Button').find(x=>x.props.accessibilityLabel===label);
const press=async(tree,label)=>act(async()=>button(tree,label).props.onPress());
const text=tree=>tree.root.findAllByType('Text').flatMap(x=>React.Children.toArray(x.props.children).filter(c=>typeof c==='string'||typeof c==='number')).join(' ');
after(()=>delete globalThis.__mobileDetailQA);
test('restoring requires confirmation, cancellation keeps the project and repeated taps create only one version',async()=>{
 const f=fixture(),tree=await render(f);try{
  await press(tree,'Restaurar esta versión');assert.equal(f.restores.length,0);await act(async()=>f.alerts[0][2][0].onPress());assert.equal(f.restores.length,0);
  await press(tree,'Restaurar esta versión');const yes=f.alerts.at(-1)[2][1];f.syncError=true;
  await act(async()=>{yes.onPress();yes.onPress()});assert.equal(f.restores.length,1);assert.ok(f.records.has(f.row.id));assert.match(text(tree),/nueva versión restaurada.*respaldo pendiente/);
 }finally{await close(tree)}
});
test('private export requests consent and removes its temporary copy after sharing',async()=>{
 const f=fixture(),tree=await render(f);try{
  await press(tree,'Exportar copia editable');assert.equal(f.writes.length,0);assert.match(f.alerts[0][1],/datos privados.*ubicación/);
  await act(async()=>f.alerts[0][2][0].onPress());assert.equal(f.shares.length,0);
  await press(tree,'Exportar copia editable');await act(async()=>f.alerts.at(-1)[2][1].onPress());
  assert.equal(f.writes.length,1);assert.equal(f.shares.length,1);assert.equal(f.deletes.length,1);
  const doc=JSON.parse(f.writes[0][1]);assert.equal(doc.format,'urbanfix-project-history');assert.equal(doc.owner,owner);assert.equal(f.deletes[0][0],f.writes[0][0]);
 }finally{await close(tree)}
});
test('an export waiting for the share provider cannot write or share after an account switch',async()=>{
 const f=fixture();f.availability=deferred();const tree=await render(f);try{
  await press(tree,'Exportar copia editable');await act(async()=>f.alerts.at(-1)[2][1].onPress());
  f.owner='44444444-4444-4444-8444-444444444444';await act(async()=>tree.update(React.createElement(Detail,props(f))));
  await act(async()=>f.availability.resolve(true));assert.equal(f.writes.length,0);assert.equal(f.shares.length,0);assert.doesNotMatch(text(tree),/Cliente QA|Obra QA/);
 }finally{await close(tree)}
});
test('late history from another project cannot replace the current project and failed later pages retain earlier versions',async()=>{
 const f=fixture(),pending=deferred();f.versions=()=>pending.promise;const tree=await render(f);try{
  await press(tree,'Ver versiones');const next=makeRow('55555555-5555-4555-8555-555555555555','Obra B','project-b');f.records.set(next.id,next);f.row=next;
  f.versions=async(_scope,_row,page)=>{if(page)throw Error('Consulta incompleta');return {local:[],remote:[next],hasMore:true}};
  await act(async()=>tree.update(React.createElement(Detail,props(f))));await press(tree,'Ver versiones');
  await act(async()=>pending.resolve({local:[],remote:[makeRow('66666666-6666-4666-8666-666666666666','Historial anterior privado')],hasMore:false}));
  assert.doesNotMatch(text(tree),/Historial anterior privado/);
  await press(tree,'Cargar versiones anteriores');assert.match(text(tree),/Consulta incompleta/);assert.match(text(tree),/Obra B/);assert.ok(button(tree,'Cargar versiones anteriores'));
 }finally{await close(tree)}
});
