import { test,after } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
import { createHash,randomUUID } from 'node:crypto';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222';
const scope={owner,countryCode:'AR'},uid=n=>`30000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
const data=await loadMobile('src/projects/projectServices.ts',{
 '@react-native-async-storage/async-storage':`export default{};`,
 'expo-crypto':`export const randomUUID=()=>{throw Error('No real creation')},CryptoDigestAlgorithm={SHA256:'sha256'},digestStringAsync=()=>{throw Error('No real digest')};`,
 '../lib/supabase':`export const supabase={auth:{getSession:async()=>({data:{session:{user:{id:globalThis.__projectData.owner}}},error:null})},from:table=>globalThis.__projectData.from(table)};`,
});
const core=await loadMobile('src/projects/projectWorkspace.ts');
const { readProjectQuoteReceipts } = await loadMobile('src/projects/projectQuoteLinks.ts', {
 '../lib/supabase': `export const supabase={from:table=>globalThis.__projectData.from(table)};`,
 '../offline/quoteReads': `export async function assertQuoteOwner(owner){if(globalThis.__projectData.owner!==owner)throw Error('La sesión cambió.')};`,
});
const raw=(n=1)=>({id:uid(n),owner_user_id:owner,country_code:'AR',tool:'plano',project_key:'plan-qa',name:'Proyecto QA',captured_at:'2026-11-24T12:00:00Z',label:'QA',digest:'a'.repeat(64),document:{version:1,draft:{projectInfo:{countryCode:'AR'}},auxiliary:{}}});
function fixture(){
 const f=globalThis.__projectData={owner,calls:[],rows:[raw()],cap:100};
 f.answer=call=>{if(call.insert)return{data:call.insert,error:null};const all=f.rows.filter(row=>call.filters.every(([key,value])=>row[key]===value));return{data:call.single?all[0]||null:all.slice(call.range?.[0]||0,Math.min((call.range?.[1]??Infinity)+1,(call.range?.[0]||0)+f.cap)),count:all.length,error:null}};
 f.from=table=>{const call={table,filters:[]};f.calls.push(call);const q={select:(columns,options)=>{call.columns=columns;call.options=options;return q},eq:(key,value)=>{call.filters.push([key,value]);return q},order:()=>q,range:(start,end)=>{call.range=[start,end];return q},abortSignal:()=>q,single:()=>{call.single=true;return q},insert:row=>{call.insert=row;return q},then:(resolve,reject)=>Promise.resolve().then(()=>f.answer(call)).then(resolve,reject)};return q};
 return f;
}
after(()=>delete globalThis.__projectData);
test('project history collects every row under a lower server limit with exact account and country filters',async()=>{
 const f=fixture();f.rows=Array.from({length:65},(_,i)=>raw(i+1));f.cap=25;const rows=await data.createProjectCloud().list(scope);assert.equal(rows.length,65);assert.deepEqual(f.calls.map(call=>call.range[0]),[0,25,50]);for(const call of f.calls){assert.equal(call.options.count,'exact');assert.ok(call.filters.some(([key,value])=>key==='owner_user_id'&&value===owner));assert.ok(call.filters.some(([key,value])=>key==='country_code'&&value==='AR'))}
});
test('project version pages fill the requested fifty entries even when the server caps each response',async()=>{
 const f=fixture();f.rows=Array.from({length:53},(_,i)=>raw(i+1));f.cap=20;const cloud=data.createProjectCloud(),meta={id:uid(1),owner,countryCode:'AR',tool:'plano',projectKey:'plan-qa',name:'QA',capturedAt:'2026-11-24T12:00:00Z',label:'QA',digest:'a'.repeat(64),synced:true};
 assert.equal((await cloud.versions(scope,meta,0)).length,50);assert.equal((await cloud.versions(scope,meta,1)).length,3);assert.deepEqual(f.calls.map(call=>call.range[0]),[0,20,40,50]);
});
test('foreign countries, repeated rows and incomplete counts cannot become confirmed project history',async()=>{
 const f=fixture(),cloud=data.createProjectCloud();for(const row of [{...raw(),owner_user_id:other},{...raw(),country_code:'UY'}]){f.answer=()=>({data:[row],count:1,error:null});await assert.rejects(cloud.list(scope))}
 f.answer=()=>({data:[raw()],count:2,error:null});await assert.rejects(cloud.list(scope),/repetidas/);f.answer=()=>({data:[],count:1,error:null});await assert.rejects(cloud.list(scope),/incompleta/);
});
test('a project response arriving after account change cannot be returned as a valid cloud copy',async()=>{
 const f=fixture();f.answer=()=>{f.owner=other;return{data:[raw()],count:1,error:null}};await assert.rejects(data.createProjectCloud().list(scope),/sesión cambió/);
});
test('cloud upload requires an acknowledgement of the whole identity, including duplicate retry confirmation',async()=>{
 const f=fixture(),cloud=data.createProjectCloud(),record={owner,countryCode:'AR',id:uid(1),projectKey:'plan-qa',tool:'plano',name:'Proyecto QA',capturedAt:'2026-11-24T12:00:00Z',label:'QA',digest:'a'.repeat(64),synced:false,document:raw().document};await cloud.insert(scope,record);
 f.answer=()=>({data:null,error:null});await assert.rejects(cloud.insert(scope,record),/pendiente/);
 f.answer=call=>call.insert?{data:null,error:{code:'23505'}}:{data:raw(),error:null};await cloud.insert(scope,record);assert.ok(f.calls.at(-1).filters.some(([key,value])=>key==='country_code'&&value==='AR'));
 f.answer=call=>call.insert?{data:null,error:{code:'23505'}}:{data:{...raw(),project_key:'different'},error:null};await assert.rejects(cloud.insert(scope,record),/pendiente/);
});
test('the client picker reads beyond the old cap and rejects other owners or a changed session',async()=>{
 const f=fixture();f.rows=Array.from({length:540},(_,i)=>({id:uid(i+1),technician_user_id:owner,name:'Cliente '+i,address:'Contacto QA'}));f.cap=80;assert.equal((await data.loadProjectClients(scope)).length,540);assert.equal(f.calls.length,7);
 f.answer=()=>({data:[{id:uid(1),technician_user_id:other,name:'PRIVATE'}],count:1,error:null});await assert.rejects(data.loadProjectClients(scope));
 f.answer=()=>{f.owner=other;return{data:[],count:0,error:null}};await assert.rejects(data.loadProjectClients(scope),/sesión cambió/);
});
test('project dimensions reject alternative numeric syntaxes and use the same decimal parser for validation and storage',()=>{
 const form={...core.EMPTY_PROJECT_FORM,name:'QA',width:'12,5',depth:'20',height:'2,6'};assert.equal(core.validateProjectForm(form,scope).length,0);const draft=core.createProjectDraft(form,scope,uid(1),'2026-11-24T12:00:00Z');assert.equal(draft.settings.lotWidth,12.5);assert.equal(draft.settings.height,2.6);
 for(const width of ['0x10','1e1','Infinity','101','0',''])assert.ok(core.validateProjectForm({...form,width},scope).some(error=>error.field==='width'));
});
test('a document cannot conceal a different country or client owner inside otherwise matching project metadata',()=>{
 const record={owner,countryCode:'AR',id:uid(1),projectKey:'plan-qa',tool:'plano',name:'QA',capturedAt:'2026-11-24T12:00:00Z',label:'QA',digest:'a'.repeat(64),synced:false,document:raw().document};
 assert.throws(()=>core.validateRecord({...record,document:{...record.document,draft:{projectInfo:{countryCode:'UY'}}}},scope),/otra cuenta o país/);
 assert.throws(()=>core.validateRecord({...record,document:{...record.document,draft:{projectInfo:{clientReference:{owner:other}}}}},scope));
});
test('changing session while the new document is hashed prevents a late local project creation',async()=>{
 let session=owner;const storage=new Map();const repo=core.createProjectRepository({storage:{getItem:async key=>storage.get(key)||null,getAllKeys:async()=>[...storage.keys()],setItem:async(key,value)=>storage.set(key,value)},cloud:{currentOwner:async()=>session},randomUUID,digest:async value=>{session=other;return createHash('sha256').update(value).digest('hex')},now:()=>new Date().toISOString()});
 await assert.rejects(repo.create(scope,{...core.EMPTY_PROJECT_FORM,name:'QA',width:'10',depth:'20'}),/sesión cambió/);assert.equal(storage.size,0);
});
test('quote receipts are scoped by owner and quote and support pages below the server limit', async () => {
 const f=fixture(), quoteId=uid(100), signal=new AbortController().signal;
 f.rows=Array.from({length:23},(_,index)=>({
   id:uid(index+1),quote_id:quoteId,user_id:owner,received_on:'2026-11-25',amount:10.25,total_paid:20.25+index*10.25,
   revision:0,voided:false,baseline_amount:null,
 }));
 f.cap=10;
 const first=await readProjectQuoteReceipts(owner,quoteId,0,signal);
 assert.equal(first.nextOffset,10);
 assert.equal(first.canAdjust,true);
 assert.deepEqual(first.receipts[0],{id:uid(1),date:'2026-11-25',amount:1025,accumulated:2025,revision:0,voided:false,baseline:null});
 const last=await readProjectQuoteReceipts(owner,quoteId,20,signal);
 assert.equal(last.receipts.length,3);
 assert.equal(last.nextOffset,undefined);
 assert.deepEqual(f.calls[0].filters,[['user_id',owner],['quote_id',quoteId]]);
 assert.equal(f.calls[0].table,'professional_cash_effective_receipts');
});
test('receipt history rejects foreign rows, unconfirmed dates, and a changed session', async () => {
 const f=fixture(), quoteId=uid(100), signal=new AbortController().signal;
 const receipt={id:uid(1),quote_id:quoteId,user_id:owner,received_on:'2026-11-25',amount:1,total_paid:1,revision:0,voided:false,baseline_amount:null};
 for(const patch of [{user_id:other},{quote_id:uid(200)},{received_on:'2026-02-30'},{amount:0},{voided:true},{revision:1}]) {
   f.answer=()=>({data:[{...receipt,...patch}],count:1,error:null});
   await assert.rejects(readProjectQuoteReceipts(owner,quoteId,0,signal),/confirmar los cobros/);
 }
 f.answer=()=>{f.owner=other;return{data:[receipt],count:1,error:null};};
 await assert.rejects(readProjectQuoteReceipts(owner,quoteId,0,signal),/sesión cambió/);
});
test('receipt history remains readable while an older server lacks the adjustments view', async () => {
 const f=fixture(), quoteId=uid(100), signal=new AbortController().signal;
 const answer=f.answer;
 f.rows=[{id:uid(1),quote_id:quoteId,user_id:owner,received_on:'2026-11-25',amount:1,total_paid:1}];
 f.answer=call=>call.table==='professional_cash_effective_receipts' ? {error:{code:'PGRST205'}} : answer(call);
 const page=await readProjectQuoteReceipts(owner,quoteId,0,signal);
 assert.equal(page.canAdjust,false);
 assert.equal(page.receipts[0].amount,100);
 f.calls.length=0;
 f.answer=()=>({error:{code:'42501'}});
 await assert.rejects(readProjectQuoteReceipts(owner,quoteId,0,signal),/cargar el historial/);
 assert.equal(f.calls.length,1);
});
