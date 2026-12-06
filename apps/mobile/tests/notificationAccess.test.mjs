import test from 'node:test';
import assert from 'node:assert/strict';
import {loadMobile} from './helpers/loadMobile.mjs';
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const {createActivityNotices,noticeDestination}=await loadMobile('src/services/notifications.ts',{'../lib/supabase':`export const supabase={};`});
function fixture(){
 const f={owner,calls:[],row:{id,user_id:owner,type:'quote_approved',data:{quote_id:id,href:'https://malicious.invalid'},title:'Synthetic',body:'Synthetic'}};
 const client={auth:{getSession:async()=>({data:{session:{user:{id:f.owner}}}})},from:table=>{
  const call={table,filter:{}};f.calls.push(call);let single=false;
  const q={select:()=>q,eq:(k,v)=>{call.filter[k]=v;return q},order:()=>q,range:(a,b)=>{call.range=[a,b];return q},abortSignal:()=>q,is:()=>q,update:patch=>{call.patch=patch;return q},maybeSingle:()=>{single=true;return q},then:(yes,no)=>Promise.resolve().then(()=>{
   if(f.changeOwner)f.owner=other;return{data:call.patch?null:(single?f.row:[f.row]),error:null};
  }).then(yes,no)};return q;
 }};
 return Object.assign(f,{api:createActivityNotices(client,200)});
}
test('notifications paginate and mark only the current owner; foreign and late rows cannot be returned',async()=>{
 const f=fixture();assert.equal((await f.api.list(owner,2))[0].id,id);assert.deepEqual(f.calls[0].range,[100,149]);assert.equal(f.calls[0].filter.user_id,owner);
 await f.api.markRead(owner,id);assert.deepEqual(f.calls[1].filter,{user_id:owner,id});
 f.row.user_id=other;await assert.rejects(f.api.list(owner),/cuenta/);f.row.user_id=owner;f.changeOwner=true;await assert.rejects(f.api.get(owner,id),/sesión cambió/);
});
test('notice destinations accept only owned database identifiers; arbitrary payload URLs never become commands',()=>{
 const f=fixture();assert.deepEqual(noticeDestination(f.row,'tecnico'),{name:'JobDetail',params:{jobId:id}});
 assert.equal(noticeDestination(f.row,'cliente').name,'Notificaciones');f.row.data.quote_id='https://malicious.invalid';assert.equal(noticeDestination(f.row,'tecnico').name,'Notificaciones');
});
test('a message notification opens the same verified conversation in either workspace',()=>{
 const {row}=fixture();
 row.type='message_received';
 row.data.conversation_id=id;
 for(const audience of ['cliente','tecnico']) {
  assert.deepEqual(noticeDestination(row,audience),{name:'RequestMessages',params:{conversationId:id}});
 }
 row.data.conversation_id='https://arbitrary.invalid';
 assert.equal(noticeDestination(row,'tecnico').name,'Notificaciones');
});

test('only a professional can open a verified colleague thread from their activity',()=>{
 const {row}=fixture();
 row.type='community_message_received';
 row.data={thread_id:id,href:'/comunidad?vista=chats&hilo=untrusted'};
 assert.deepEqual(noticeDestination(row,'tecnico'),{name:'CommunityChats',params:{threadId:id}});
 assert.equal(noticeDestination(row,'cliente').name,'Notificaciones');
 row.data.thread_id='https://malicious.invalid';
 assert.equal(noticeDestination(row,'tecnico').name,'Notificaciones');
});
