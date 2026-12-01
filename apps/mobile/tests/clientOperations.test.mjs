import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const owner='11111111-1111-4111-8111-111111111111',request='22222222-2222-4222-8222-222222222222',tech='33333333-3333-4333-8333-333333333333',conversation='44444444-4444-4444-8444-444444444444',message='55555555-5555-4555-8555-555555555555';
const mocks={'expo-crypto':`export const randomUUID=()=>{throw Error('Inject ID')};`,'../api/workflows':`export async function workflowRequest(){throw Error('Inject transport')};`,'../lib/supabase':`export const publicSupabaseUrl='https://fake.supabase.co',supabase={};`,'./StorageService':`export async function readDeviceImage(){throw Error('No real files')};`};
const mod=await loadMobile('src/services/clientOperations.ts',mocks);
const {createRequestMessages}=await loadMobile('src/services/requestMessages.ts',mocks);
const photos=await loadMobile('src/services/clientOperations.ts',{
 ...mocks,
 'expo-crypto':`export const randomUUID=()=> '90000000-0000-4000-8000-'+String(++globalThis.__clientPhotos.serial).padStart(12,'0');`,
 '../lib/supabase':`const f=()=>globalThis.__clientPhotos;export const publicSupabaseUrl='https://fake.supabase.co',supabase={auth:{getUser:async()=>({data:{user:{id:f().owner}},error:null})},storage:{from:bucket=>({upload:async(path,body,options)=>{f().uploads.push({bucket,path,body,options});return{error:f().error}}})}};`,
 './StorageService':`export async function readDeviceImage(){const f=globalThis.__clientPhotos;if(f.wait)await f.wait;return{buffer:new Uint8Array([255,216,255,0,1]).buffer,type:{ext:'jpg',mime:'image/jpeg'}}};`,
});
after(()=>{delete globalThis.__clientPhotos});
const row=()=>({id:request,client_id:owner,title:'Pedido QA',status:'published',version:1});
const convo=()=>({id:conversation,client_id:owner,request_id:request,technician_user_id:tech});
function fixture(){const f={calls:[],result:null};f.api=mod.createClientOperations(async(scope,name,body)=>{f.calls.push({scope,name,body});return typeof f.result==='function'?f.result(body):f.result});return f;}
test('client requests use the current workflow, preserve pagination and reject foreign identities',async()=>{
  const f=fixture();f.result={ok:true,supabase_user_id:owner,page:2,page_size:20,total:21,filter:'activas',requests:[row()]};
  assert.equal((await f.api.requests(owner,'activas',2)).total,21);assert.equal(f.calls[0].name,'supabase-client-data');assert.deepEqual(f.calls[0].scope,{owner});
  f.result.requests=[{...row(),client_id:tech}];await assert.rejects(f.api.requests(owner,'activas',2));
  f.result.requests=[row()];f.result.supabase_user_id=tech;await assert.rejects(f.api.requests(owner,'activas',2));
});
test('malformed pages, duplicate records and an unexpected request state fail closed',async()=>{
  for(const change of [{page:2},{page_size:999},{total:-1},{requests:[row(),row()]},{requests:[{...row(),status:'invented'}]}]){
    const f=fixture();f.result={ok:true,supabase_user_id:owner,page:1,page_size:20,total:2,filter:'todas',requests:[row()],...change};await assert.rejects(f.api.requests(owner,'todas'));
  }
});
test('profile activity uses confirmed full counts for the current account', async () => {
  const f = fixture();
  f.result = { ok: true, supabase_user_id: owner, requests: [row()], summary: { complete: true, total: 180, completed: 92 } };
  assert.deepEqual(await f.api.activity(owner), { total: 180, completed: 92 });
  assert.deepEqual(f.calls[0].body, { op: 'dashboard' });
  f.result.summary.complete = false;
  await assert.rejects(f.api.activity(owner), /validar/);
});
test('request details reject unrelated history and proposals',async()=>{
  const f=fixture();f.result={ok:true,supabase_user_id:owner,request_id:request,request:row(),matches:[],events:[],appointments:[],quotes:[],reviews:[],events_total:0};
  assert.equal((await f.api.detail(owner,request)).request.id,request);
  f.result.events=[{id:message,request_id:tech}];await assert.rejects(f.api.detail(owner,request));
});
test('choosing a proposal passes the current version and never writes a payment',async()=>{
  const f=fixture();f.result={ok:true,request:{...row(),status:'selected',version:2}};
  await f.api.mutate(owner,row(),'select_match',{match_id:message});const call=f.calls[0];assert.equal(call.name,'request-workflow');assert.equal(call.body.data.expected_version,1);assert.equal(call.body.data.match_id,message);assert.doesNotMatch(JSON.stringify(call),/paid_amount|payment|mark_paid/);
  await assert.rejects(f.api.mutate(owner,row(),'edit_title',{title:'Unapproved edit'}));await assert.rejects(f.api.mutate(tech,row(),'cancel'));
  await assert.rejects(f.api.mutate(owner,{...row(),status:'scheduled'},'start_work'),/habilitada/);
  assert.equal(f.calls.length,1);
});
test('creation requires private photo references for this account and confirms the exact creation ID',async()=>{
  const f=fixture(),data={creation_id:request,title:'Pedido',description:'Reparar instalación',category:mod.CLIENT_CATEGORIES[0],address:'Calle 123',city:'Salta',province:'Salta',photo_consent:true,photos:[1,2,3].map(i=>({file_uri:`urbanfix-private/${owner}/photo-${i}.jpg`}))};
  f.result={ok:true,request:row()};await f.api.create(owner,data);assert.equal(f.calls[0].body.data.creation_id,request);
  await assert.rejects(f.api.create(owner,{...data,photos:data.photos.map(photo=>({...photo,file_uri:photo.file_uri.replace(owner,tech)}))}));
  f.result.request={...row(),id:message};await assert.rejects(f.api.create(owner,data));
});
test('conversation pages and message history must belong to the requested client and thread',async()=>{
  const f=fixture();f.result={ok:true,supabase_user_id:owner,page:1,page_size:20,total:1,conversations:[convo()]};assert.equal((await f.api.conversations(owner)).conversations.length,1);
  f.result={ok:true,supabase_user_id:owner,conversation:convo(),messages:[{id:message,conversation_id:conversation,sender_id:tech,body:'Respuesta QA'}],next_cursor:null};assert.equal((await f.api.messages(owner,conversation)).messages.length,1);
  f.result.messages[0].conversation_id=request;await assert.rejects(f.api.messages(owner,conversation));
  f.result.messages=[];f.result.conversation.client_id=tech;await assert.rejects(f.api.messages(owner,conversation));
});
test('send confirmation verifies sender, content and the idempotent message ID',async()=>{
  const f=fixture();f.result={ok:true,conversation:convo(),message:{id:message,conversation_id:conversation,sender_id:owner,body:'Mensaje QA'}};
  await f.api.send(owner,convo(),{message_id:message,body:' Mensaje QA '});assert.equal(f.calls[0].body.data.message_id,message);assert.equal(f.calls[0].body.data.body,'Mensaje QA');
  f.result.message.sender_id=tech;await assert.rejects(f.api.send(owner,convo(),{message_id:message,body:'Mensaje QA'}));
});
test('the professional inbox and delivery are scoped to the verified technician',async()=>{
  const calls=[];
  let result={ok:true,supabase_user_id:tech,page:1,page_size:20,total:1,conversations:[convo()]};
  const api=createRequestMessages('professional',async(scope,name,body)=>{
    calls.push({scope,name,body});
    return result;
  });
  assert.equal((await api.conversations(tech)).conversations[0].client_id,owner);
  assert.equal(calls[0].name,'supabase-technician-data');
  result.conversations=[{...convo(),technician_user_id:owner}];
  await assert.rejects(api.conversations(tech),/cuenta/);
  result={ok:true,conversation:convo(),message:{id:message,conversation_id:conversation,sender_id:tech,body:'Confirmo la visita'}};
  await api.send(tech,{request_id:request},{message_id:message,body:'Confirmo la visita'});
  assert.deepEqual(calls.at(-1),{scope:{owner:tech},name:'message-workflow',body:{action:'send_message',
    data:{message_id:message,body:'Confirmo la visita',request_id:request,technician_user_id:tech}}});
  result.message.sender_id=owner;
  await assert.rejects(api.send(tech,convo(),{message_id:message,body:'Confirmo la visita'}),/cuenta/);
});
test('signed file URLs must use the configured Storage origin, private bucket and expected owner',()=>{
  const valid=`https://fake.supabase.co/storage/v1/object/sign/urbanfix-private/${tech}/photo.jpg?token=synthetic`;
  assert.equal(mod.authorizedClientFile(valid,tech),valid);
  for(const url of [valid.replace('fake.supabase.co','other.supabase.co'),valid.replace(tech,owner),valid.replace('/sign/','/public/'),'javascript:alert(1)',valid.replace('?token=synthetic','')])assert.equal(mod.authorizedClientFile(url,tech),'');
});
test('received quote detail exposes only client-visible attachments with validated private URLs',async()=>{
  const f=fixture();f.result={ok:true,supabase_user_id:owner,page:1,page_size:50,total:0,quote:{id:request,client_id:owner,technician_user_id:tech,status:'presented'},items:[],attachments:[{id:message,quote_id:request,client_visible:true,file_name:'Documento',signed_url:'https://evil.invalid/file',internal_notes:'SECRET'}]};
  const value=await f.api.quote(owner,request);assert.equal(value.attachments[0].signed_url,'');assert.doesNotMatch(JSON.stringify(value.attachments),/SECRET/);
  f.result.attachments[0].client_visible=false;await assert.rejects(f.api.quote(owner,request));
});
test('expired folders never return their contents and private folder fields are projected out',async()=>{
  const f=fixture();f.result={ok:true,collection:{id:request,title:'Carpeta',status:'sent',expires_at:'2000-01-01',bank_alias:'SECRET'},quotes:[]};await assert.rejects(f.api.folder(owner,request),/venció/);
  f.result.collection.expires_at=null;assert.doesNotMatch(JSON.stringify(await f.api.folder(owner,request)),/SECRET/);
});
test('unknown prices remain unknown and quote responses cannot approve expired documents',async()=>{
  assert.equal(mod.clientMoney(null),'Importe no informado');assert.equal(mod.clientMoney(undefined),'Importe no informado');assert.notEqual(mod.clientMoney(0),'Importe no informado');
  const f=fixture();await assert.rejects(f.api.decide(owner,{id:request,client_id:owner,status:'presented',valid_until:'2000-01-01'},'approve'));assert.equal(f.calls.length,0);
});
test('visit dates reject nonexistent days and invalid times; direct links accept only UrbanFix profiles',()=>{
  assert.match(mod.clientVisitStart('2099-02-28 12:00'),/^2099-/);
  for(const value of ['2099-02-31 12:00','2099-01-01 99:00','2000-01-01 12:00'])assert.throws(()=>mod.clientVisitStart(value));
  assert.equal(mod.clientTechnicianKey('https://urbanfix.com.ar/tecnico/tecnico-qa'),'tecnico-qa');
  for(const value of ['https://evil.invalid/tecnico/qa','https://user:pass@urbanfix.com.ar/tecnico/qa','../../secret'])assert.throws(()=>mod.clientTechnicianKey(value));
});

test('request photos upload bytes only to their private owner path without public links or overwrites',async()=>{
 const f=globalThis.__clientPhotos={owner,serial:0,uploads:[]};
 const first=await photos.uploadClientRequestPhoto(owner,'file:///qa.jpg','qa.png'),second=await photos.uploadClientRequestPhoto(owner,'file:///qa.jpg','qa.png');assert.notEqual(first.file_uri,second.file_uri);
 for(const value of f.uploads){assert.equal(value.bucket,'urbanfix-private');assert.ok(value.path.startsWith(owner+'/client-requests/'));assert.match(value.path,/\.jpg$/);assert.ok(value.body instanceof ArrayBuffer);assert.deepEqual(value.options,{contentType:'image/jpeg',upsert:false})}
 assert.equal(first.mime_type,'image/jpeg');assert.equal(first.size_bytes,5);assert.ok(first.file_uri.startsWith('urbanfix-private/'+owner+'/'));assert.equal(first.url,undefined);
 f.error={message:'Synthetic refusal'};await assert.rejects(photos.uploadClientRequestPhoto(owner,'file:///qa.jpg','qa.jpg'),/No pudimos subir/);
});

test('changing account while reading a request photo prevents the private upload',async()=>{
 let resolve;const f=globalThis.__clientPhotos={owner,serial:0,uploads:[],wait:new Promise(r=>{resolve=r})};const task=photos.uploadClientRequestPhoto(owner,'file:///qa.jpg','qa.jpg');await new Promise(r=>setImmediate(r));f.owner=tech;resolve();await assert.rejects(task,/sesión cambió/);assert.equal(f.uploads.length,0);
});
