import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const request='22222222-2222-4222-8222-222222222222',tech='33333333-3333-4333-8333-333333333333',conversation='44444444-4444-4444-8444-444444444444',offer='55555555-5555-4555-8555-555555555555';
let fixtureId=0;
const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return{promise,resolve}};
const tick=()=>new Promise(r=>setImmediate(r));
function fixture(){
  const f=globalThis.__clientScreens={owner:`10000000-0000-4000-8000-${String(++fixtureId).padStart(12,'0')}`,serial:0,alerts:[],calls:[],uploads:[],links:[],messages:[]};
  f.row={id:request,client_id:f.owner,title:'Pedido QA',status:'published',version:1,category:'Plomería',description:'Reparar cañería',address:'Calle 123',city:'Salta',province:'Salta'};
  f.conversation={id:conversation,client_id:f.owner,request_id:request,technician_user_id:tech,subject:'Pedido QA'};
  f.photoPicker=async()=>({canceled:false,assets:[1,2,3].map(i=>({uri:`file:///qa-${i}.jpg`,fileName:`qa-${i}.jpg`}))});
  f.permission=async()=>({status:'granted'});
  f.api={requests:async()=>({requests:[f.row],total:1}),detail:async()=>({request:f.row,matches:[],events:[],events_total:0,appointments:[],quotes:[],reviews:[]}),requestFiles:async()=>[],proposals:async()=>({matches:[{id:offer,client_id:f.owner,request_id:request,technician_id:tech,technician_name:'Profesional QA',quote_status:'submitted',price_ars:null,visit_eta_hours:null,eta_hours:null}],total:1}),mutate:async(...args)=>{f.calls.push(['mutate',...args]);if(f.mutation)await f.mutation.promise;return{request:{...f.row,status:'selected',version:2}}},create:async(owner,data)=>{f.calls.push(['create',owner,data]);if(f.createError)throw Error('Respuesta perdida');return{ok:true,request:{...f.row,id:data.creation_id,client_id:owner}}},resolve:async()=>({id:tech,business_name:'Profesional QA'}),conversations:async()=>({conversations:[f.conversation],total:1}),messages:async()=>({conversation:f.conversation,messages:f.messages,next_cursor:null}),send:async(owner,convo,data)=>{f.calls.push(['send',owner,convo,data]);if(f.sendError)throw Error('Envío sin confirmar');const message={id:data.message_id,conversation_id:conversation,sender_id:owner,body:data.body};f.messages=[message];return{conversation:f.conversation,message}},quotes:async()=>({quotes:[{id:request,title:'Presupuesto QA',total_amount:100,status:'presented'}],total:1}),folders:async()=>[],quote:async()=>({quote:{id:request,client_id:f.owner,title:'Presupuesto QA',total_amount:100,technician_name:'Profesional QA',status:'presented'},items:[],total:0,attachments:[{id:offer,file_name:'Archivo autorizado',signed_url:f.fileURL??'https://fake.supabase.co/storage/v1/object/sign/urbanfix-private/tech/file?token=qa'}]}),folder:async()=>({collection:{id:request,title:'Carpeta QA'},quotes:[]}),decide:async()=>({})};
  return f;
}
const mocks={
 '../operations/AgendaDateTimeFields':`export const AgendaDateTimeFields='AgendaDateTimeFields';`,
 '../../services/requestMessages':`export const professionalMessages={};`,
 'react-native':`const f=()=>globalThis.__clientScreens;export const View='View',Text='Text',TextInput='Input',Pressable='Button',KeyboardAvoidingView='Keyboard',TouchableOpacity='Button',ScrollView='ScrollView',Image='Image',ActivityIndicator='Spinner',Switch='Switch',RefreshControl='Refresh',Modal='Modal';export const Platform={OS:'android',select:x=>x.android||x.default},StyleSheet={create:x=>x},Alert={alert:(...args)=>f().alerts.push(args)},Linking={openURL:async url=>f().links.push(url)},useWindowDimensions=()=>({width:360,height:780});`,
 '@react-navigation/native':`import React from'react';export const useFocusEffect=fn=>React.useEffect(fn,[fn]);export const useNavigation=()=>({navigate:()=>{}}),useRoute=()=>({});`,
 '@expo/vector-icons':`export const Ionicons='Icon';`,
 'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,
 'expo-crypto':`export const randomUUID=()=> '90000000-0000-4000-8000-'+String(++globalThis.__clientScreens.serial).padStart(12,'0');`,
 'expo-image-picker':`const f=()=>globalThis.__clientScreens;export const MediaTypeOptions={Images:'images'},requestMediaLibraryPermissionsAsync=()=>f().permission(),launchImageLibraryAsync=()=>f().photoPicker();`,
 '../../projects/ProjectSession':`export const useProjectOwner=()=>globalThis.__clientScreens.owner;`,
 '../../projects/ProjectUI':`export const Action='Action',Field='Field',Notice='Notice',IconButton='IconButton',ProjectHeader='Header',ui={};`,
 '../../components/molecules/ScreenHeader':`export const ScreenHeader='Header';`,
 '../../components/molecules/TechnicianLocationPicker':`export default 'Location';`,
 '../../services/clientOperations':`const f=()=>globalThis.__clientScreens;export const CLIENT_CATEGORIES=['Plomería'],CLIENT_STATES={published:'Publicada'},clientMoney=v=>v==null?'Importe no informado':String(v),clientExpired=value=>Boolean(value&&Date.parse(value)<Date.now()),clientVisitStart=value=>value;export const clientOperations=new Proxy({},{get:(_,name)=>(...args)=>f().api[name](...args)});export async function uploadClientRequestPhoto(owner,uri,name){f().uploads.push({owner,uri,name});return{file_uri:'urbanfix-private/'+owner+'/photo-'+f().uploads.length+'.jpg',file_name:name,mime_type:'image/jpeg',size_bytes:42}};`,
};
const {default:Publish}=await loadMobile('src/screens/client/ClientPublishScreen.tsx',mocks);
const {default:Workspace}=await loadMobile('src/screens/client/ClientWorkspaceScreen.tsx',mocks);
const {ClientRequestDetail,ClientMessages,ClientDocuments}=await loadMobile('src/screens/client/ClientWorkspacePanels.tsx',mocks);
const render=async(Component,props={})=>{let tree;await act(async()=>{tree=create(React.createElement(Component,props))});return tree};
const close=async tree=>{await act(async()=>tree.unmount())};
const button=(tree,title)=>tree.root.findAll(node=>['Button','Action'].includes(node.type)).find(node=>node.props.title===title||node.props.accessibilityLabel===title||node.findAllByType('Text').some(t=>t.props.children===title));
const input=(tree,placeholder)=>tree.root.findAllByType('Input').find(node=>node.props.placeholder===placeholder);
const text=tree=>tree.root.findAllByType('Text').flatMap(node=>[node.props.children].flat(Infinity)).filter(v=>typeof v==='string').join(' ');
async function fill(tree){await act(async()=>{input(tree,'Titulo (ej: Perdida en bano)').props.onChangeText('Arreglo QA');input(tree,'Rubro').props.onChangeText('Plomería');input(tree,'Ciudad de la obra').props.onChangeText('Salta');input(tree,'Describe el trabajo a resolver').props.onChangeText('Reparar una cañería de la cocina');tree.root.findByType('Location').props.onChange({displayName:'Calle QA 123',lat:-24.7,lng:-65.4,isValid:true,city:'Salta',province:'Salta',precision:'exact'})});
  await act(async()=>button(tree,'Agregar fotos').props.onPress());
}
const confirm=f=>f.alerts.at(-1)[2].find(item=>/Confirmar publicación|Reintentar publicación/.test(item.text));
after(()=>{delete globalThis.__clientScreens});

test('publication requires explicit review and consent before sending private photos or creating the request',async()=>{
 const f=fixture(),tree=await render(Publish);
 try{await fill(tree);assert.equal(f.uploads.length,0);await act(async()=>button(tree,'Revisar y publicar solicitud').props.onPress());assert.equal(f.calls.length,0);await act(async()=>confirm(f).onPress());assert.equal(f.uploads.length,0);assert.match(text(tree),/permiso/);
   await act(async()=>tree.root.findAllByType('Switch').find(n=>n.props.accessibilityLabel==='Autorizo las fotos del pedido').props.onValueChange(true));
   await act(async()=>{button(tree,'Revisar y publicar solicitud').props.onPress();button(tree,'Revisar y publicar solicitud').props.onPress()});
   const accepted=confirm(f);await act(async()=>{await Promise.all([accepted.onPress(),accepted.onPress()])});assert.equal(f.calls.filter(c=>c[0]==='create').length,1);assert.equal(f.uploads.length,3);assert.equal(input(tree,'Titulo (ej: Perdida en bano)').props.value,'');
   assert.ok(f.calls[0][2].photos.every(photo=>photo.file_uri.startsWith('urbanfix-private/'+f.owner+'/')));
 }finally{await close(tree)}
});
test('an uncertain publication retries its original ID without uploading the same private photos again',async()=>{
 const f=fixture(),tree=await render(Publish);f.createError=true;
 try{await fill(tree);await act(async()=>tree.root.findAllByType('Switch').find(n=>n.props.accessibilityLabel==='Autorizo las fotos del pedido').props.onValueChange(true));
   await act(async()=>button(tree,'Revisar y publicar solicitud').props.onPress());await act(async()=>confirm(f).onPress());assert.equal(f.uploads.length,3);assert.equal(input(tree,'Titulo (ej: Perdida en bano)').props.editable,false);const id=f.calls[0][2].creation_id;
   f.createError=false;await act(async()=>button(tree,'Reintentar publicación').props.onPress());await act(async()=>confirm(f).onPress());assert.equal(f.uploads.length,3);assert.equal(f.calls[1][2].creation_id,id);
 }finally{await close(tree)}
});
test('a denied photo permission keeps the written request and never sends files',async()=>{
 const f=fixture(),tree=await render(Publish);f.permission=async()=>({status:'denied'});
 try{await act(async()=>input(tree,'Titulo (ej: Perdida en bano)').props.onChangeText('Borrador conservado'));await act(async()=>button(tree,'Agregar fotos').props.onPress());assert.equal(input(tree,'Titulo (ej: Perdida en bano)').props.value,'Borrador conservado');assert.equal(f.uploads.length,0);assert.match(f.alerts.at(-1)[1],/permiso/);}finally{await close(tree)}
});

test('an approximate address stays visibly approximate and is never sent as exact coordinates',async()=>{
 const f=fixture(),tree=await render(Publish);
 try{await fill(tree);await act(async()=>tree.root.findByType('Location').props.onChange({displayName:'Zona QA',lat:-24.7,lng:-65.4,isValid:true,city:'Salta',province:'Salta',precision:'approx'}));assert.match(text(tree),/Aproximada/);assert.doesNotMatch(text(tree),/Ubicacion exacta confirmada/);
   await act(async()=>tree.root.findAllByType('Switch').find(n=>n.props.accessibilityLabel==='Autorizo las fotos del pedido').props.onValueChange(true));await act(async()=>button(tree,'Revisar y publicar solicitud').props.onPress());await act(async()=>confirm(f).onPress());const payload=f.calls.find(c=>c[0]==='create')[2];assert.equal(payload.address,'Zona QA');assert.equal(payload.location_lat,undefined);assert.equal(payload.location_lng,undefined);
 }finally{await close(tree)}
});

test('manual address resolution keeps the city and province already entered', async () => {
 const f=fixture(),tree=await render(Publish);
 try {
   await fill(tree);
   await act(async()=>tree.root.findByType('Location').props.onChange({
     displayName:'Calle 123',lat:0,lng:0,isValid:false,precision:'approx',
   }));
   assert.equal(input(tree,'Ciudad de la obra').props.value,'Salta');
   assert.equal(tree.root.findAllByType('Input').find(node=>node.props.accessibilityLabel==='Provincia de la obra').props.value,'Salta');
 } finally { await close(tree); }
});
test('changing the city after confirming a pin clears coordinates from the earlier address', async () => {
 const f=fixture(),tree=await render(Publish);
 try {
   await fill(tree);
   await act(async()=>input(tree,'Ciudad de la obra').props.onChangeText('La Caldera'));
   assert.equal(tree.root.findByType('Location').props.value,null);
   await act(async()=>tree.root.findAllByType('Switch').find(node=>node.props.accessibilityLabel==='Autorizo las fotos del pedido').props.onValueChange(true));
   await act(async()=>button(tree,'Revisar y publicar solicitud').props.onPress());
   await act(async()=>confirm(f).onPress());
   const payload=f.calls.find(call=>call[0]==='create')[2];
   assert.equal(payload.city,'La Caldera');
   assert.equal(payload.location_lat,undefined);
   assert.equal(payload.location_lng,undefined);
 } finally { await close(tree); }
});
test('a delayed requests response for A cannot appear after switching to B',async()=>{
 const f=fixture(),pending=deferred();f.api.requests=()=>pending.promise;const tree=await render(Workspace);
 try{f.owner='77777777-7777-4777-8777-777777777777';f.api.requests=async()=>({requests:[{...f.row,client_id:f.owner,title:'Pedido B'}],total:1});await act(async()=>tree.update(React.createElement(Workspace)));await act(async()=>{pending.resolve({requests:[{...f.row,title:'PRIVATE A'}],total:1});await tick()});assert.match(text(tree),/Pedido B/);assert.doesNotMatch(text(tree),/PRIVATE A/);}finally{await close(tree)}
});
test('choosing a proposal requires confirmation and repeated presses trigger only one mutation',async()=>{
 const f=fixture(),tree=await render(ClientRequestDetail,{owner:f.owner,id:request,close:()=>{}});f.mutation=deferred();
 try{await act(async()=>button(tree,'Elegir esta propuesta').props.onPress());assert.equal(f.calls.length,0);assert.match(f.alerts.at(-1)[1],/no registra ningún pago/);const choose=f.alerts.at(-1)[2].find(x=>x.text==='Confirmar elección');let first;await act(async()=>{first=choose.onPress();void choose.onPress()});assert.equal(f.calls.length,1);await act(async()=>{f.mutation.resolve();await first});assert.equal(f.calls[0][3],'select_match');}finally{await close(tree)}
});
test('reopening an interrupted conversation preserves the same pending message and delivery ID',async()=>{
 const f=fixture();f.sendError=true;let tree=await render(ClientMessages,{owner:f.owner,initial:f.conversation});
 await act(async()=>tree.root.findByType('Field').props.onChangeText('Mensaje QA'));await act(async()=>button(tree,'Enviar mensaje').props.onPress());const first=f.calls[0][3].message_id;await close(tree);
 f.sendError=false;tree=await render(ClientMessages,{owner:f.owner,initial:f.conversation});
 try{assert.equal(tree.root.findByType('Field').props.value,'Mensaje QA');await act(async()=>button(tree,'Reintentar el mismo mensaje').props.onPress());assert.equal(f.calls[1][3].message_id,first);assert.equal(tree.root.findByType('Field').props.value,'');assert.match(text(tree),/Mensaje QA/);}finally{await close(tree)}
});
test('a document attachment is reauthorized immediately before opening and an unavailable file never opens',async()=>{
 const f=fixture(),tree=await render(ClientDocuments,{owner:f.owner});
 try{await act(async()=>button(tree,'Ver documento recibido').props.onPress());f.fileURL='';await act(async()=>button(tree,'Archivo autorizado').props.onPress());assert.equal(f.links.length,0);f.fileURL='https://fake.supabase.co/storage/v1/object/sign/urbanfix-private/tech/fresh?token=new';await act(async()=>button(tree,'Archivo autorizado').props.onPress());assert.deepEqual(f.links,[f.fileURL]);}finally{await close(tree)}
});
