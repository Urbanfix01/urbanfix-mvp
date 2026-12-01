import { test,after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';
import { fixture,mocks,render,close,words,confirm,quoteId,requestId } from './helpers/operationScreenHarness.mjs';
const {default:Detail}=await loadMobile('src/screens/flow/JobDetailScreen.tsx',{
 ...mocks,
 'react-native':`${mocks['react-native']};export const StatusBar='StatusBar',KeyboardAvoidingView='KeyboardAvoidingView',Keyboard={dismiss(){}},Share={share:async data=>globalThis.__operationsQA.shares.push(data)};`,
 '@react-navigation/native':`export const useNavigation=()=>({goBack:()=>{},navigate:(...args)=>globalThis.__operationsQA.navigation.push(args)}),useRoute=()=>({params:{jobId:globalThis.__operationsQA.quote.id,client_address:'FORGED ROUTE ADDRESS'}});`,
 '@expo/vector-icons':`export const Ionicons='Icon';`,
 '@tanstack/react-query':`export const useQueryClient=()=>({invalidateQueries:async()=>{globalThis.__operationsQA.invalidations++}}),useQuery=options=>{const f=globalThis.__operationsQA;return options.queryKey[0]==='quote'?{data:{data:f.quote,saved:f.saved},refetch:async()=>({isError:false})}:options.queryKey[0]==='quote-history'?{data:{rows:f.statusHistory,total:f.statusHistory.length}}:{data:[]}};`,
 '../../components/molecules/ScreenHeader':`export const ScreenHeader='Header',HeaderIconButton='HeaderButton';`,
 '../molecules/ScreenHeader':`export const ScreenHeader='Header',HeaderIconButton='HeaderButton';`,
 '../../components/organisms/QuotePdfActions':`export const QuotePdfActions='QuotePdfActions';`,
 '../../components/organisms/QuoteReuseActions':`export const QuoteReuseActions='QuoteReuseActions';`,
 '../../lib/supabase':`export const supabase={auth:{getUser:()=>{throw Error('No real account')}},from:()=>{globalThis.__operationsQA.rawWrites++;throw Error('No raw reads or writes')}};`,
 '../../api/marketplace':`export const fetchQuoteFeedbackLink=()=>{throw Error('No real feedback link')};`,
 '../../offline/quoteReads':`export const assertQuoteOwner=async()=>{},fetchOwnedQuote=()=>{throw Error('Fake query only')},fetchQuoteHistory=()=>({rows:[],total:0});`,
 '../offline/quoteReads':`export const assertQuoteOwner=async()=>{},fetchOwnedQuote=async()=>globalThis.__operationsQA.quote;`,
 '../lib/supabase':`export const supabase={rpc:(name, args)=>({abortSignal:()=>({single:async()=>{const f=globalThis.__operationsQA;f.calls.push([name,args]);if(f.quoteFailure)return{error:Error('Failed')};f.statusHistory.unshift({id:'synthetic-history',from_status:f.quote.status,to_status:args.next_status,note:args.note,created_at:'2026-11-26T12:00:00Z'});f.quote={...f.quote,status:args.next_status};return{data:f.quote};}})})};`,
});
function setup(status='draft'){
 const f=fixture();f.quote={id:quoteId,user_id:f.owner,title:'Presupuesto QA',status,total_amount:155,client_name:'Cliente QA',client_address:'',created_at:'2026-11-24T12:00:00Z',tax_rate:0.21,quote_items:[{id:requestId,quote_id:quoteId,description:'Partida QA',unit_price:100,quantity:2}]};f.rawWrites=0;f.invalidations=0;f.shares=[];f.statusHistory=[];f.api.quoteAction=async(...args)=>{f.calls.push(['quoteAction',...args]);if(f.quoteFailure)throw Error('No se confirmó la presentación');return{}};return f;
}
const press=(tree,label)=>tree.root.findAllByType('TouchableOpacity').find(node=>node.findAllByType('Text').some(text=>text.props.children===label));
after(()=>delete globalThis.__operationsQA);
test('quote presentation requires confirmation and a failed workflow cannot fall back to a raw write',async()=>{
 const f=setup();f.quoteFailure=true;const tree=await render(Detail);
 try{await act(async()=>press(tree,'Presentar').props.onPress());assert.equal(f.calls.length,0);await act(async()=>confirm(f).onPress());assert.equal(f.calls.length,1);assert.deepEqual(f.calls[0],['quoteAction',f.owner,quoteId,'present_quote']);assert.equal(f.rawWrites,0);assert.equal(f.invalidations,0);assert.match(words(tree),/No se confirmó la presentación/);}finally{await close(tree)}
});
test('quote detail uses the stored total, shows unknown items honestly and ignores address data from navigation params',async()=>{
 const f=setup('approved');f.quote.quote_items[0].unit_price=null;f.quote.total_amount=null;f.quote.client_address='Domicilio QA';f.quote.location_address='Obra QA';const tree=await render(Detail);
 try {
   assert.match(words(tree),/Importe no informado/);
   assert.doesNotMatch(words(tree),/FORGED ROUTE ADDRESS/);
   assert.match(words(tree),/Total del presupuesto/);
   const addressRow = label => tree.root.findAllByType('Text').find(node => node.props.children === label).parent
     .findAllByType('Text').map(node => node.props.children);
   assert.deepEqual(addressRow('Dirección del cliente'), ['Dirección del cliente', 'Domicilio QA']);
   assert.deepEqual(addressRow('Ubicación de la obra'), ['Ubicación de la obra', 'Obra QA']);
 } finally { await close(tree); }
});
test('measured lines open their own editor and saved copies only offer the breakdown', async () => {
 const f = setup();
 const item = f.quote.quote_items[0];
 item.metadata = { surfaceMeasurements: [
   { id: 0, kind: 'surface', length: '3', width: '1', directArea: '', useDirectArea: false },
   { id: 1, kind: 'door', length: '2', width: '0,5', directArea: '', useDirectArea: false },
 ] };
 const tree = await render(Detail);
 const measureButton = label => tree.root.findAllByType('Pressable').find(node => node.props.accessibilityLabel === label);
 try {
   await act(async () => measureButton('Ver medidas de la partida 1').props.onPress());
   assert.match(words(tree), /Superficie neta/);
   await act(async () => measureButton('Editar medidas de la partida 1').props.onPress());
   assert.deepEqual(f.navigation.at(-1), ['JobConfig', {
     quote: { ...f.quote, location_lat: undefined, location_lng: undefined }, measurementItemId: item.id,
   }]);
   f.saved = true;
   await act(async () => tree.update(React.createElement(Detail)));
   assert.equal(measureButton('Editar medidas de la partida 1'), undefined);
 } finally { await close(tree); }
});
test('sharing an owned quote includes its existing client token', async () => {
 const f = setup('presented');
 f.quote.public_token = 'test+private&quote';
 const tree = await render(Detail);
 try {
   await act(async () => press(tree, 'Compartir').props.onPress());
   assert.match(f.shares[0].message, /\?token=test%2Bprivate%26quote&share=/);
 } finally { await close(tree); }
});
test('linked work keeps its lifecycle in Mis trabajos and a stale confirmation cannot operate on a different account',async()=>{
 const f=setup('approved');f.quote.request_id=requestId;let tree=await render(Detail);
 try{assert.equal(press(tree,'Finalizar'),undefined);assert.equal(press(tree,'Cambiar estado'),undefined);assert.match(words(tree),/Ver estado coordinado en Mis trabajos/);}finally{await close(tree)}
 f.quote.status='draft';tree=await render(Detail);
 try{await act(async()=>press(tree,'Presentar').props.onPress());const stale=confirm(f);f.owner='77777777-7777-4777-8777-777777777777';f.quote={...f.quote,user_id:f.owner,id:requestId};await act(async()=>tree.update(React.createElement(Detail)));await act(async()=>stale.onPress());assert.equal(f.calls.length,0);}finally{await close(tree)}
});
test('saving a manual status uses the audited operation and opens the history', async () => {
 const f = setup('approved');
 const tree = await render(Detail);
 try {
   await act(async () => press(tree, 'Cambiar estado').props.onPress());
   assert.equal(press(tree, 'Guardar estado').props.disabled, true);
   await act(async () => press(tree, 'EN CURSO').props.onPress());
   assert.equal(f.calls.length, 0);
   await act(async () => press(tree, 'Guardar estado').props.onPress());
   assert.deepEqual(f.calls, [['update_quote_status', {
     quote_id: quoteId, next_status: 'in_progress', mode: 'manual', note: 'Cambio manual desde la app.',
   }]]);
   assert.ok(tree.root.findAllByType('Text').some(node =>
     Array.isArray(node.props.children) && node.props.children.join('') === 'APROBADO → EN CURSO'));
   assert.match(words(tree), /Cambio registrado en el historial/);
   assert.ok(f.invalidations > 0);
 } finally { await close(tree); }
});
test('a failed status change neither claims success nor falls back to updating the quote', async () => {
 const f = setup('approved');
 f.quoteFailure = true;
 const tree = await render(Detail);
 try {
   await act(async () => press(tree, 'Cambiar estado').props.onPress());
   await act(async () => press(tree, 'EN CURSO').props.onPress());
   await act(async () => press(tree, 'Guardar estado').props.onPress());
   assert.match(words(tree), /No se confirmó el cambio de estado/);
   assert.doesNotMatch(words(tree), /Cambio registrado en el historial/);
   assert.equal(f.quote.status, 'approved');
   assert.equal(f.rawWrites, 0);
   assert.equal(f.statusHistory.length, 0);
   assert.equal(press(tree, 'Guardar estado').props.disabled, true);
 } finally { await close(tree); }
});
