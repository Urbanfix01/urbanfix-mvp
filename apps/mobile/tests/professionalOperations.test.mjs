import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const owner='11111111-1111-4111-8111-111111111111',id='22222222-2222-4222-8222-222222222222',other='33333333-3333-4333-8333-333333333333',event='44444444-4444-4444-8444-444444444444';
const mod=await loadMobile('src/services/professionalOperations.ts',{'../api/workflows':`export const workflowRequest=()=>{throw Error('Inject fake transport')};`,'../lib/supabase':`export const publicSupabaseUrl='https://fake.supabase.co';`});
const opportunity=()=>({id,title:'Pedido QA',description:'Alcance QA',category:'Plomería',city:'Salta',province:'Salta',status:'published',urgency:'media',preferred_window:'Mañana',mode:'marketplace',version:1,photo_count:3,can_offer:true,files_allowed:true,proposal:null});
const proposal=()=>({id:event,request_id:id,technician_id:owner,quote_status:'submitted',response_message:'Mensaje QA',price_ars:null,visit_eta_hours:24,eta_hours:null,quote_id:null});
const job=()=>({id,assigned_technician_id:owner,title:'Trabajo QA',category:'Plomería',city:'Salta',client_name:'Cliente QA',status:'scheduled',version:3});
const fixture=()=>{const f={calls:[],result:null};f.api=mod.createProfessionalOperations(async(scope,name,body)=>{f.calls.push({scope,name,body});return typeof f.result==='function'?f.result(body):f.result});return f};
const envelope=()=>({ok:true,supabase_user_id:owner});

test('professional home rejects foreign identities and cannot claim money when its totals are incomplete',async()=>{
 const f=fixture();f.result={...envelope(),day:'2026-11-24',as_of:'2026-11-24T14:00:00Z',profile:{id:owner},summary:{...Object.fromEntries(['pending','overdue','today','active_jobs','unscheduled','quotes','upcoming','notifications','unread'].map(k=>[k,0])),receivable:null,collected:null,quote_totals_complete:false},tasks:[],jobs:[],quotes:[],appointments:[],notifications:[],opportunities:[]};
 assert.equal((await f.api.home(owner,'2026-11-24')).owner,owner);f.result.summary.collected=0;await assert.rejects(f.api.home(owner,'2026-11-24'));f.result.summary.collected=null;f.result.profile.id=other;await assert.rejects(f.api.home(owner,'2026-11-24'));
});
test('opportunity pages validate the full account, filters, count and unique row IDs',async()=>{
 const f=fixture(),state={page:2,view:'available',kind:'all',search:'Salta'};f.result={...envelope(),...state,page_size:20,total:21,profile_ready:true,requests:[opportunity()]};
 assert.equal((await f.api.opportunities(owner,state)).total,21);assert.equal(f.calls[0].name,'supabase-technician-data');assert.equal(f.calls[0].body.op,'opportunities');
 for(const change of [{supabase_user_id:other},{page:1},{total:-1},{requests:[opportunity(),opportunity()]}]){const previous=f.result;f.result={...previous,...change};await assert.rejects(f.api.opportunities(owner,state));f.result=previous}
});
test('opportunity detail rejects a foreign professional proposal and private files reject other origins',async()=>{
 const f=fixture();f.result={...envelope(),request_id:id,request:{...opportunity(),proposal:proposal()}};await f.api.opportunity(owner,id);f.result.request.proposal.technician_id=other;await assert.rejects(f.api.opportunity(owner,id));
 f.result={...envelope(),request_id:id,attachments:[{id:event,request_id:id,file_name:'Foto',signed_url:`https://evil.invalid/storage/v1/object/sign/urbanfix-private/${other}/file?token=x`}]};assert.equal((await f.api.files(owner,id))[0].signed_url,'');f.result.attachments[0].signed_url=`https://fake.supabase.co/storage/v1/object/sign/urbanfix-private/${other}/file?token=x`;assert.match((await f.api.files(owner,id))[0].signed_url,/fake.supabase.co/);
});
test('a price-free application has no price or execution quote and numeric input is never silently rounded',()=>{
 assert.deepEqual(mod.offerFields({message:' Mensaje QA ',price_ars:'500',eta_hours:'10',visit_eta_hours:'24'},false),{message:'Mensaje QA',price_ars:null,eta_hours:null,visit_eta_hours:24});
 assert.equal(mod.offerFields({message:'Alcance',price_ars:'100,25',eta_hours:'8',visit_eta_hours:''},true).price_ars,100.25);
 for(const value of ['-1','1.333','NaN','1e5'])assert.throws(()=>mod.offerFields({message:'QA',price_ars:value},true));
 for(const value of ['0','1.2','87601'])assert.throws(()=>mod.offerFields({message:'QA',visit_eta_hours:value},false));
});
test('offer delivery checks exact scope and account; a no-price reply cannot become a quote',async()=>{
 const f=fixture(),fields={message:'Mensaje QA',price_ars:null,visit_eta_hours:24,eta_hours:null};f.result={...envelope(),request:{id},match:proposal(),quote:null};await f.api.offer(owner,id,fields);assert.equal(f.calls[0].body.action,'submit_offer');assert.equal(f.calls[0].body.data.request_id,id);
 f.result.quote={id:other};await assert.rejects(f.api.offer(owner,id,fields));f.result.quote=null;f.result.match.response_message='Other content';await assert.rejects(f.api.offer(owner,id,fields));
});
test('assigned jobs, linked quotes and event history reject unrelated records',async()=>{
 const f=fixture();f.result={...envelope(),page:1,page_size:20,total:1,status:'active',search:'',jobs:[job()]};await f.api.jobs(owner,{page:1,status:'active',search:''});f.result.jobs[0].assigned_technician_id=other;await assert.rejects(f.api.jobs(owner,{page:1,status:'active',search:''}));
 f.result={...envelope(),request_id:id,job:job(),quote:{id:other,user_id:owner,request_id:id,total_amount:200,paid_amount:20},appointment:null};await f.api.job(owner,id);f.result.quote.request_id=other;await assert.rejects(f.api.job(owner,id));
 f.result={...envelope(),request_id:id,page:1,page_size:20,total:1,events:[{id:event,request_id:other,label:'PRIVATE'}]};await assert.rejects(f.api.history(owner,id));
});
test('work transitions use a captured version and never create a payment or modify the client payload directly',async()=>{
 const f=fixture();f.result={...envelope(),request:{...job(),status:'in_progress',version:4}};await f.api.transition(owner,job(),'start_work');assert.deepEqual(f.calls[0].body,{action:'professional_job_status',data:{request_id:id,transition:'start_work',expected_version:3}});assert.doesNotMatch(JSON.stringify(f.calls),/paid_amount|mark_paid|payment/);
 await assert.rejects(f.api.transition(owner,job(),'complete_work'));await assert.rejects(f.api.transition(other,job(),'start_work'));
});
test('work locations distinguish a legacy response from missing coordinates and use only assigned jobs', async () => {
 const f=fixture(), state={page:1,status:'active',search:''};
 f.result={...envelope(),...state,page_size:20,total:2,jobs:[job(),{...job(),id:event,work_location:{lat:0,lng:0}}]};
 const result=await f.api.jobs(owner,state);
 assert.equal(f.calls[0].body.include_location,true);
 assert.equal(result.jobs[0].work_location,undefined);
 assert.equal(result.jobs[1].work_location,null);
 f.result={...envelope(),jobs:[{...job(),location_lat:-34.6,location_lng:-58.38},{...job(),id:other,assigned_technician_id:other,location_lat:5,location_lng:7}],requests:[{...job(),id:event,public_lat:5,public_lng:6}]};
 const locations=await f.api.legacyJobLocations(owner);
 assert.deepEqual([...locations],[[id,{version:3,point:{lat:-34.6,lng:-58.38}}]]);
});
test('agenda dates use real local dates and times, reject invalid days and preserve explicit end times',()=>{
 const date=mod.visitFields({starts_at:'2099-01-31T09:30',ends_at:'2099-01-31T11:00',notes:' Visita '});assert.equal(mod.operationLocalTime(date.starts_at),'2099-01-31T09:30');assert.equal(date.notes,'Visita');
 for(const input of [{starts_at:'2099-02-31T09:00',ends_at:'',notes:''},{starts_at:'2099-01-01T09:00',ends_at:'2099-01-01T08:00',notes:''},{starts_at:'2000-01-01T12:00',ends_at:'',notes:''}])assert.throws(()=>mod.visitFields(input));
});
test('agenda validates timezone, selected day, owners, independent pages and schedule confirmation',async()=>{
 const f=fixture(),state={month:'2026-11',day:'2026-11-24',timezone:'America/Argentina/Buenos_Aires',page:1,pending_page:2,task_page:1,filter:'all'};
 f.result={...envelope(),...state,page_size:20,total:0,month_total:0,pending_total:0,task_total:0,undated_tasks:0,days:Array.from({length:42},(_,i)=>({day:mod.operationDay(new Date(2026,9,26+i,12)),events:0,tasks:0})),events:[],pending:[],tasks:[]};await f.api.agenda(owner,state);f.result.timezone='UTC';await assert.rejects(f.api.agenda(owner,state));
 const target={id,kind:'request',owner_id:owner,title:'Turno',version:3,can_schedule:true,appointment_id:event,updated_at:'2026-11-24T10:00:00Z'},dates={starts_at:'2099-01-01T09:00:00Z',ends_at:null,notes:null};f.result={...envelope(),kind:'request',target_id:id,saved:{id:event,starts_at:dates.starts_at,ends_at:null}};await f.api.schedule(owner,target,dates);const data=f.calls.at(-1).body.data;assert.equal(data.expected_version,3);assert.equal(data.expected_updated_at,target.updated_at);assert.equal(data.appointment_id,event);
 f.result.saved.starts_at='2099-01-02T09:00:00Z';await assert.rejects(f.api.schedule(owner,target,dates));
});
test('cash requires the account envelope, valid dates and receipts tied to existing quotes',async()=>{
 const f=fixture();f.result={ok:true,owner_id:owner,quotes:[{id,total_amount:100,paid_amount:40}],receipts:[{id:event,quote_id:id,amount:40,received_on:'2026-11-24'}]};await f.api.cash(owner);f.result.owner_id=other;await assert.rejects(f.api.cash(owner));f.result.owner_id=owner;f.result.receipts[0].quote_id=other;await assert.rejects(f.api.cash(owner));
});
test('recording a project payment uses the Caja receipt contract and verifies the receipt and its accumulated amount', async () => {
 const f=fixture();
 const request={quote_id:id,request_id:event,amount:30.25,expected_paid_amount:10,received_on:'2026-11-24'};
 const receipt={id:event,quote_id:id,user_id:owner,amount:30.25,total_paid:40.25,received_on:request.received_on};
 f.result={ok:true,receipt,quote:{id,user_id:owner,paid_amount:40.25}};
 await f.api.recordReceipt(owner,request);
 assert.deepEqual(f.calls[0].body,{action:'record_receipt',data:request});
 f.result.quote.paid_amount=70.25;
 await f.api.recordReceipt(owner,request); // A retry can arrive after another payment was recorded.
 f.result.receipt={...receipt,user_id:other};
 await assert.rejects(f.api.recordReceipt(owner,request));
 f.result.receipt={...receipt,total_paid:40};
 await assert.rejects(f.api.recordReceipt(owner,request));
 const calls=f.calls.length;
 for(const bad of [{amount:1.001},{amount:0},{received_on:'2026-02-30'},{request_id:'invalid'}]) {
   await assert.rejects(f.api.recordReceipt(owner,{...request,...bad}));
 }
 assert.equal(f.calls.length,calls);
});
test('quote actions recheck ownership and reject a coordinated request lifecycle through a manual quote update',async()=>{
 const f=fixture();f.result=body=>body.action==='get_quote'?{ok:true,quote:{id,user_id:owner,request_id:other}}:{ok:true,quote:{id,user_id:owner,status:'completed'}};await assert.rejects(f.api.quoteAction(owner,id,'complete_quote'),/trabajo vinculado/);assert.equal(f.calls.length,1);
 f.result={ok:true,quote:{id,user_id:other}};await assert.rejects(f.api.quoteAction(owner,id,'trash_quote'));assert.equal(f.calls.length,2);
});
