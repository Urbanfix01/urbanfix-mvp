import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const {default:MapScreen}=await loadMobile('src/screens/tabs/MapScreen.tsx',{
 'react-native':`export const View='View',Text='Text',TextInput='Input',TouchableOpacity='Button',Pressable='Button',Modal='Modal',ScrollView='ScrollView';export const Platform={OS:'ios'},StyleSheet={create:x=>x},Keyboard={dismiss(){}},Linking={openURL:async url=>globalThis.__mobileMapQA.links.push(url)};`,
 'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,
 '@react-navigation/native':`export const useNavigation=()=>({navigate:(...args)=>globalThis.__mobileMapQA.actions.push(args)});`,
 '@expo/vector-icons':`export const Ionicons='Icon';`,
 '../../offline/useQuoteReads':`export const useQuoteReads=()=>globalThis.__mobileMapQA.reads;`,
 '../../offline/SavedReadNotice':`export default 'SavedNotice';`,'../../components/molecules/ScreenHeader':`export const ScreenHeader='Header',HeaderIconButton='HeaderAction';`,
 '../../projects/ProjectUI':`import React from 'react'; export const ui={}; export const Action=props=>React.createElement('Button',{...props,accessibilityLabel:props.title});export const Notice=({text})=>text?React.createElement('Text',null,text):null;`,
 '../../components/molecules/SkeletonBlock':`export const SkeletonBlock='Skeleton';`,'../../components/molecules/MapCanvas':`export default 'Map';`,
});
const quote=(id,name,amount=150)=>({id,client_name:name,created_at:new Date().toISOString(),status:'approved',location_lat:-34.6,location_lng:-58.38,location_address:'Obra QA',client_address:'Dirección particular',total_amount:amount});
function fixture(){const f=globalThis.__mobileMapQA={actions:[],links:[],refreshes:0,reads:{owner:'account-a',rows:[quote('q-a','Cliente A')],isLoading:false,error:null,saved:false}};f.reads.refetch=async()=>f.refreshes++;return f}
const render=async()=>{let tree;await act(async()=>{tree=create(React.createElement(MapScreen))});return tree};
const close=async tree=>act(async()=>tree.unmount());
const content=tree=>tree.root.findAllByType('Text').flatMap(x=>React.Children.toArray(x.props.children).filter(c=>typeof c==='string'||typeof c==='number')).join(' ');
const action=(tree,label)=>tree.root.findAllByProps({accessibilityLabel:label}).at(-1);
after(()=>delete globalThis.__mobileMapQA);
test('refresh removes stale work selections and a late marker callback cannot expose a previous account',async()=>{
 const f=fixture(),tree=await render();try{
  const oldMap=tree.root.findByType('Map').props;await act(async()=>oldMap.onSelect(oldMap.points[0]));assert.match(content(tree),/Cliente A/);
  f.reads.rows=[];await act(async()=>tree.update(React.createElement(MapScreen)));assert.equal(tree.root.findAllByType('Modal').filter(node=>node.props.visible).length,0);
  f.reads.owner='account-b';f.reads.rows=[quote('q-b','Cliente B')];await act(async()=>tree.update(React.createElement(MapScreen)));
  await act(async()=>oldMap.onSelect(oldMap.points[0]));assert.doesNotMatch(content(tree),/Cliente A/);assert.equal(tree.root.findAllByType('Modal').filter(node=>node.props.visible).length,0);
  const next=tree.root.findByType('Map').props;await act(async()=>next.onSelect(next.points[0]));
  const detail=action(tree,'Ver presupuesto');
  await act(async()=>detail.props.onPress());assert.deepEqual(f.actions,[['JobDetail',{jobId:'q-b'}]]);
 }finally{await close(tree)}
});
test('unknown amounts, absent locations and failed reads remain distinct in the work map',async()=>{
 const f=fixture();f.reads.rows=[quote('unknown','Sin importe',null),{...quote('missing','Sin punto'),location_lat:null,location_lng:null}];const tree=await render();try{
  const map=tree.root.findByType('Map').props;assert.equal(map.points.length,1);assert.equal(map.points[0].amountLabel,'Importe sin confirmar');
  await act(async()=>map.onSelect(map.points[0]));assert.match(content(tree),/Importe sin confirmar/);assert.doesNotMatch(content(tree),/Dirección particular/);
  await act(async()=>action(tree,'Cómo llegar').props.onPress());
  assert.match(f.links[0],/query=-34.6,-58.38$/);
  await act(async()=>action(tree,'Cerrar detalle del mapa').props.onPress());
  await act(async()=>action(tree,'Sin ubicación, 1').props.onPress());
  assert.equal(tree.root.findAllByType('Map').length,0);
  await act(async()=>action(tree,'Ver trabajo Sin punto').props.onPress());
  assert.match(content(tree),/Sin ubicación de obra válida/);
  assert.equal(tree.root.findAllByProps({accessibilityLabel:'Cómo llegar'}).length,0);
  const refresh=tree.root.findByType('Header').props.rightAction;await act(async()=>refresh.props.onPress());assert.equal(f.refreshes,1);
  f.reads.error=Error('Sin red');await act(async()=>tree.update(React.createElement(MapScreen)));assert.equal(tree.root.findAllByType('Map').length,0);assert.equal(tree.root.findAllByType('Modal').length,0);assert.match(content(tree),/No pudimos cargar/);
 }finally{await close(tree)}
});

test('title and address search, work state and period filter the actual points', async () => {
 const f=fixture(), earlier=new Date(); earlier.setMonth(earlier.getMonth()-6);
 f.reads.rows=[
  {...quote('scheduled','Lucía'),title:'Instalación eléctrica',status:'scheduled',location_address:'Av. Belgrano 250'},
  {...quote('started','Diego'),title:'Reparación de terraza',status:'in_progress'},
  {...quote('old','Sofía'),title:'Reparación exterior',created_at:earlier.toISOString()},
 ];
 const tree=await render();
 try {
  const markerIds=()=>tree.root.findByType('Map').props.points.map(point=>point.id);
  assert.deepEqual(markerIds(),['scheduled','started']);
  const input=()=>action(tree,'Buscar en el mapa');
  await act(async()=>input().props.onChangeText('electrica belgrano'));
  assert.deepEqual(markerIds(),['scheduled']);
  await act(async()=>input().props.onChangeText(''));
  await act(async()=>action(tree,'Filtrar por estado: Todos').props.onPress());
  await act(async()=>action(tree,'En curso').props.onPress());
  assert.deepEqual(markerIds(),['started']);
  await act(async()=>action(tree,'Filtrar por estado: En curso').props.onPress());
  await act(async()=>action(tree,'Todos').props.onPress());
  await act(async()=>action(tree,'Período: Últimos 3 meses').props.onPress());
  assert.deepEqual(markerIds(),['scheduled','started','old']);
 } finally {await close(tree)}
});
