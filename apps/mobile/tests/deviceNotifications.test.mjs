import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {create,act} from 'react-test-renderer';
import {loadMobile} from './helpers/loadMobile.mjs';
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',id='33333333-3333-4333-8333-333333333333';
const {default:useDeviceNotifications}=await loadMobile('src/navigation/useDeviceNotifications.ts',{
 'react-native':`export const Platform={OS:'android'},AppState={};`,
 '../utils/runtime':`export const isExpoGoRuntime=()=>false;`,
 '../lib/authLifecycle':`export const observeAppResume=(_,callback)=>{const f=globalThis.__deviceNotice;f.resume=callback;return()=>f.removed++};`,
 '../services/sessionDevices':`export const sessionDevices={register:async(...args)=>globalThis.__deviceNotice.registrations.push(args)};`,
 '../utils/notifications':`const f=()=>globalThis.__deviceNotice;export async function registerForPushNotificationsAsync(current,ask){f().requests.push(ask);return current()?'synthetic-token':null;}export async function observePushTokenChanges(fn,current){f().rotate=()=>{if(current())fn()};return()=>f().removed++}export async function observeNotificationResponses(fn,current){f().receive=response=>{if(current())fn(response)};return()=>f().removed++}`,
 '../services/notifications':`export const validNoticeId=id=>typeof id==='string'&&/^[0-9a-f-]{36}$/.test(id);export const activityNotices={get:async(owner,id)=>{const f=globalThis.__deviceNotice;f.reads.push([owner,id]);if(f.wait)await f.wait;return{user_id:owner,id,data:{}}}};export const noticeDestination=row=>({name:'Notificaciones',params:{notificationId:row.id}});`,
});
function fixture(){return globalThis.__deviceNotice={registrations:[],requests:[],navigation:[],reads:[],removed:0};}
const response=(user=owner,responseId='event-1')=>({notification:{request:{identifier:responseId,content:{data:{user_id:user,notification_id:id,href:'https://untrusted.invalid'}}}}});
const flush=async()=>{for(let i=0;i<3;i++)await act(async()=>{await new Promise(resolve=>setImmediate(resolve));});};
function Probe({who=owner,ready=true}){useDeviceNotifications({owner:who,audience:'tecnico',ready,navigate:(...args)=>globalThis.__deviceNotice.navigation.push(args)});return null;}
const render=async props=>{let tree;await act(async()=>{tree=create(React.createElement(Probe,props))});await flush();return tree;};
test('device registration retries on resume and token rotation without repeating the permission prompt',async()=>{
 const f=fixture(),tree=await render();await act(async()=>f.resume());await flush();await act(async()=>f.rotate());await flush();
 assert.deepEqual(f.requests,[true,false,false]);assert.equal(f.registrations.length,3);await act(async()=>tree.unmount());assert.equal(f.removed,3);
});
test('a tapped notification waits for ready navigation, reloads an owned notice and is consumed once',async()=>{
 const f=fixture(),tree=await render({ready:false});await act(async()=>f.receive(response()));await flush();assert.equal(f.reads.length,0);
 await act(async()=>tree.update(React.createElement(Probe,{ready:true})));await flush();assert.deepEqual(f.reads,[[owner,id]]);assert.equal(f.navigation.length,1);
 await act(async()=>f.receive(response()));await flush();assert.equal(f.navigation.length,1);await act(async()=>tree.unmount());
});
test('shared-device and late responses cannot open a previous account or execute arbitrary URLs',async()=>{
 const f=fixture(),tree=await render();await act(async()=>f.receive(response(other)));await flush();assert.equal(f.reads.length,0);
 let resolve;f.wait=new Promise(r=>resolve=r);await act(async()=>f.receive(response()));await flush();
 await act(async()=>tree.update(React.createElement(Probe,{who:other})));resolve();await flush();assert.equal(f.navigation.length,0);
 await act(async()=>f.receive(response(owner,'event-old')));await flush();assert.equal(f.navigation.length,0);await act(async()=>tree.unmount());
});
