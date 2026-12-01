import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { createHash } from 'node:crypto';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222';
const hash=value=>createHash('sha256').update(value).digest('hex');
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
const {default:Import}=await loadMobile('src/projects/ImportProjectScreen.tsx',{
 'react-native':`export const View='View',Text='Text',TextInput='Input',ScrollView='ScrollView',Pressable='Button',ActivityIndicator='Spinner';export const Platform={OS:'ios'},StyleSheet={create:x=>x};`,
 'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,'@expo/vector-icons':`export const Ionicons='Icon';`,
 '../components/molecules/ScreenHeader':`export const ScreenHeader='Header';`, './ProjectSession':`export const useProjectOwner=()=>globalThis.__importQA.owner;`,
 'expo-document-picker':`export const getDocumentAsync=async options=>{const f=globalThis.__importQA;f.pickOptions.push(options);return f.picking?f.picking.promise:f.pick};`,
 'expo-crypto':`export const CryptoDigestAlgorithm={SHA256:'sha256'};export const digestStringAsync=async(_,value)=>globalThis.__importQA.hash(value);`,
 'expo-file-system/legacy':`const f=()=>globalThis.__importQA;export const cacheDirectory='file:///qa/cache/',EncodingType={UTF8:'utf8'};export const getInfoAsync=async()=>({exists:true,isDirectory:false,size:f().raw.length});export const readAsStringAsync=async()=>{f().reads++;return f().raw};export const deleteAsync=async uri=>f().deletes.push(uri);`,
 './projectServices':`const f=()=>globalThis.__importQA;export const projectRepository={assertCurrent:async scope=>{if(scope.owner!==f().owner)throw Error('La sesión cambió')},importCopy:async(...args)=>{f().imports.push(args);return f().record},sync:async()=>{if(f().syncError)throw Error('Sin red')}};`,
});
function fixture(){const document={version:1,draft:{kind:'house-drawing',id:'qa-project',projectInfo:{countryCode:'AR',clientName:'Cliente QA'},settings:{lotWidth:10,lotDepth:20}},auxiliary:{}};
 const record={id,owner,countryCode:'AR',tool:'plano',projectKey:'qa-project',name:'Copia QA',label:'QA',capturedAt:'2026-11-24T12:00:00Z',digest:hash(JSON.stringify(document)),synced:true,document};
 const raw=JSON.stringify({...record,format:'urbanfix-project-history',exportVersion:1,documentDigest:hash(JSON.stringify(document))});
 const f=globalThis.__importQA={owner,record,raw,hash,reads:0,deletes:[],pickOptions:[],imports:[],actions:[],pick:{canceled:false,assets:[{name:'copia.json',uri:'file:///qa/cache/DocumentPicker/copia.json',size:raw.length}]}};
 f.navigation={goBack(){},replace:(...args)=>{if(f.navigationError){f.navigationError=false;throw Error('No se pudo abrir la ficha')}f.actions.push(args)}};return f;
}
const props=f=>({navigation:f.navigation,route:{params:f.params ?? {countryCode:'AR'}}});
const render=async f=>{let tree;await act(async()=>{tree=create(React.createElement(Import,props(f)))});return tree};
const close=async tree=>act(async()=>tree.unmount());
const button=(tree,label)=>tree.root.findAllByType('Button').find(x=>x.props.accessibilityLabel===label);
const press=async(tree,label)=>act(async()=>button(tree,label).props.onPress());
const text=tree=>tree.root.findAllByType('Text').flatMap(x=>React.Children.toArray(x.props.children).filter(c=>typeof c==='string'||typeof c==='number')).join(' ');
after(()=>delete globalThis.__importQA);
test('choosing a valid copy only previews it, cancellation retains the preview, and confirmed import can retry navigation without a duplicate',async()=>{
 const f=fixture(),tree=await render(f);try{
  await press(tree,'Elegir archivo JSON');assert.equal(f.imports.length,0);assert.match(text(tree),/Copia QA/);assert.equal(f.deletes.length,1);assert.equal(f.pickOptions[0].copyToCacheDirectory,true);
  f.pick={canceled:true,assets:null};await press(tree,'Elegir archivo JSON');assert.match(text(tree),/Copia QA/);assert.equal(f.imports.length,0);
  f.navigationError=true;f.syncError=true;const save=button(tree,'Importar como nueva versión');await act(async()=>{save.props.onPress();save.props.onPress()});assert.equal(f.imports.length,1);
  await press(tree,'Abrir proyecto importado');assert.equal(f.imports.length,1);assert.match(f.actions[0][1].initialMessage,/respaldo pendiente/);
 }finally{await close(tree)}
});
test('corrupt, oversized and non-cache native files never become importable and original file URIs are never deleted',async()=>{
 const f=fixture(),tree=await render(f);try{
  f.raw='{broken';await press(tree,'Elegir archivo JSON');assert.match(text(tree),/JSON válida/);assert.equal(button(tree,'Importar como nueva versión'),undefined);
  f.pick.assets[0].size=6_000_001;f.reads=0;await press(tree,'Elegir archivo JSON');assert.equal(f.reads,0);assert.match(text(tree),/6 MB/);
  f.pick.assets[0]={name:'copia.json',uri:'file:///private/original.json',size:50};const deletes=f.deletes.length;
  await press(tree,'Elegir archivo JSON');assert.equal(f.deletes.length,deletes);assert.equal(f.imports.length,0);
 }finally{await close(tree)}
});
test('switching account during the document picker discards the late selection and cleans only its temporary copy',async()=>{
 const f=fixture();f.picking=deferred();const selected=f.pick,tree=await render(f);try{
  await press(tree,'Elegir archivo JSON');f.owner='33333333-3333-4333-8333-333333333333';await act(async()=>tree.update(React.createElement(Import,props(f))));
  await act(async()=>f.picking.resolve(selected));assert.equal(f.reads,0);assert.equal(f.imports.length,0);assert.equal(f.deletes.length,1);assert.doesNotMatch(text(tree),/Copia QA/);
 }finally{await close(tree)}
});
test('importing from the unified list uses the country of the verified copy', async () => {
  const f = fixture();
  f.params = {};
  f.record.countryCode = 'UY';
  f.record.document.draft.projectInfo.countryCode = 'UY';
  f.record.digest = hash(JSON.stringify(f.record.document));
  f.raw = JSON.stringify({ ...f.record, format: 'urbanfix-project-history', exportVersion: 1, documentDigest: f.record.digest });
  const tree = await render(f);
  try {
    await press(tree, 'Elegir archivo JSON');
    assert.match(text(tree), /Copia QA/);
    await press(tree, 'Importar como nueva versión');
    assert.equal(f.imports[0][0].countryCode, 'UY');
  } finally { await close(tree); }
});
