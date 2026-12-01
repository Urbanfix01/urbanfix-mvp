import React from 'react';
import { act, create } from 'react-test-renderer';
import { readFile } from 'node:fs/promises';
import { transform } from 'esbuild';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
export const requestId='22222222-2222-4222-8222-222222222222',quoteId='33333333-3333-4333-8333-333333333333',appointmentId='44444444-4444-4444-8444-444444444444';
let serial=0;
export function fixture(){
 const f=globalThis.__operationsQA={owner:`10000000-0000-4000-8000-${String(++serial).padStart(12,'0')}`,calls:[],resources:[],alerts:[],links:[],navigation:[],storage:new Map(),quotes:{rows:[],refetch:async()=>{}},saved:false};
 f.request={id:requestId,title:'Pedido QA',description:'Alcance QA',city:'Salta',province:'Salta',category:'Plomería',mode:'marketplace',status:'published',can_offer:true,files_allowed:false,photo_count:3,version:1,proposal:null};
 f.job={id:requestId,assigned_technician_id:f.owner,title:'Trabajo QA',status:'scheduled',version:3,description:'Obra QA',client_name:'Cliente QA',address:'Dirección obra QA'};
 f.api={opportunity:async owner=>({owner,request:f.request}),opportunities:async(owner,state)=>({owner,...state,requests:[f.request],profile_ready:true,total:1}),jobs:async owner=>({owner,jobs:[f.job],total:1}),job:async owner=>({owner,job:f.job,quote:null,appointment:null}),history:async owner=>({owner,events:[],total:0}),offer:async(...args)=>{f.calls.push(['offer',...args]);if(f.offerFailure)throw Error('Sin confirmar');return{ok:true}},transition:async(...args)=>{f.calls.push(['transition',...args]);if(f.transitionFailure)throw Error('El estado cambió');return{}},files:async()=>[],agenda:async(owner,state)=>({owner,...state,total:0,month_total:0,pending_total:0,task_total:0,undated_tasks:0,days:[],events:[],pending:[],tasks:[]}),target:async(owner,kind,id)=>({owner,id,kind,owner_id:owner,title:'Turno QA',version:3,can_schedule:true,starts_at:null,ends_at:null,notes:''}),schedule:async(...args)=>{f.calls.push(['schedule',...args]);if(f.scheduleFailure)throw Error('No se guardó el horario');return{}}};return f;
}
const fields=(await transform(await readFile(new URL('../../src/services/professionalOperationFields.ts',import.meta.url),'utf8'),{loader:'ts',format:'esm'})).code;
export const mocks={
 'react-native':`export const View='View',Text='Text',Pressable='Pressable',ScrollView='ScrollView',TouchableOpacity='TouchableOpacity',ActivityIndicator='Spinner',Modal='Modal',TextInput='Input';export const Platform={OS:'ios',select:x=>x.ios??x.default},StyleSheet={create:x=>x},Alert={alert:(...args)=>globalThis.__operationsQA.alerts.push(args)},Linking={openURL:async url=>globalThis.__operationsQA.links.push(url)},AppState={addEventListener:(_event,callback)=>{globalThis.__operationsQA.resume=callback;return{remove(){}}}};`,
 '@expo/vector-icons':`export const Ionicons='Icon';`,
 '@react-navigation/native':`import React from'react';export const useFocusEffect=fn=>React.useEffect(fn,[fn]);export const useNavigation=()=>({goBack:()=>globalThis.__operationsQA.navigation.push('back'),navigate:(...args)=>globalThis.__operationsQA.navigation.push(args)}),useRoute=()=>({params:{}});`,
 'react-native-safe-area-context':`export const SafeAreaView='SafeAreaView';`,
 'react-native-calendars':`export const Calendar='Calendar',LocaleConfig={locales:{}};`,
 '@react-native-community/datetimepicker':`export default 'DatePicker';`,
 'expo-crypto':`export const randomUUID=()=>String(Math.random());`,
 '../../projects/ProjectUI':`export const Action='Action',Field='Field',IconButton='IconButton',Notice='Notice',ProjectHeader='Header',ui={};`,
 '../../projects/ProjectSession':`export const useProjectOwner=()=>globalThis.__operationsQA.owner;`,
 '../../offline/SavedAccountContext':`export const useSavedAccount=()=>globalThis.__operationsQA.saved;`,
 '../../offline/quoteReads':`export const assertQuoteOwner=async()=>{};`,
 '../../offline/readOwnedResource':`export async function readOwnedResource(options){const f=globalThis.__operationsQA;f.resources.push(options);if(f.resourceFailure)throw Error('Synthetic unavailable');return{data:await options.load(),saved:f.saved}};`,
 '../../offline/useQuoteReads':`export const useQuoteReads=()=>globalThis.__operationsQA.quotes;`,
 './NewAgendaVisit':`export const NewAgendaVisit='NewAgendaVisit';`,
 './MessageWorkspace':`export const MessageSheet='MessageSheet';`,
 '../../components/molecules/MapCanvas':`export default 'Map';`,
 '../../services/professionalOperations':`${fields};export const professionalOperations=new Proxy({},{get:(_,name)=>(...args)=>globalThis.__operationsQA.api[name](...args)});`,
 '../../services/professionalDrafts':`export const emptyOfferDraft=()=>({message:'',price_ars:'',visit_eta_hours:'',eta_hours:'',priced:false}),offerDrafts={read:async(owner,id)=>globalThis.__operationsQA.storage.get(owner+':'+id)||null,save:async(owner,id,data)=>{globalThis.__operationsQA.storage.set(owner+':'+id,data)},remove:async(owner,id)=>globalThis.__operationsQA.storage.delete(owner+':'+id)};`,
};
export async function render(Component,props={}){let tree;await act(async()=>{tree=create(React.createElement(Component,props))});return tree}
export const close=tree=>act(async()=>tree.unmount());
export const action=(tree,title)=>tree.root.findAllByType('Action').find(node=>node.props.title===title);
export const field=(tree,label)=>tree.root.findAllByType('Field').find(node=>node.props.label===label);
export const words=tree=>{const seen=new WeakSet();return JSON.stringify(tree.toJSON(),(key,value)=>{if(key==='_owner'||key==='ref')return undefined;if(value&&typeof value==='object'){if(seen.has(value))return undefined;seen.add(value)}return value})};
export const confirm=f=>f.alerts.at(-1)[2].find(item=>item.text==='Confirmar');
export const deferred=()=>{let resolve;const promise=new Promise(r=>{resolve=r});return{promise,resolve}};
