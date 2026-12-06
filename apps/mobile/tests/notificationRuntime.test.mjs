import test from 'node:test';
import assert from 'node:assert/strict';
import {loadMobile} from './helpers/loadMobile.mjs';
const f=globalThis.__noticeRuntime={calls:[],active:true,permission:{status:'denied',canAskAgain:false},env:'bare',platform:'android',appState:'active'};
const api=await loadMobile('src/utils/notifications.ts',{
 'react-native':`export const Platform={get OS(){return globalThis.__noticeRuntime.platform}};export const AppState={get currentState(){return globalThis.__noticeRuntime.appState}};`,
 'expo-constants':`export default{executionEnvironment:'bare',expoConfig:{extra:{eas:{projectId:'synthetic-project'}}}};`,
 'expo-notifications':`const f=()=>globalThis.__noticeRuntime;export const AndroidImportance={DEFAULT:3,HIGH:4};export const AndroidNotificationVisibility={PRIVATE:0};export const IosAuthorizationStatus={AUTHORIZED:2,PROVISIONAL:3,EPHEMERAL:4};export const setNotificationHandler=handler=>{f().handler=handler};export const setNotificationChannelAsync=async id=>f().calls.push(id);export const getPermissionsAsync=async()=>{if(f().latePermission){await f().latePermission;}return f().permission};export const requestPermissionsAsync=async()=>{f().calls.push('permission');return{status:'granted'}};export const getExpoPushTokenAsync=async()=>{f().calls.push('token');return{data:f().invalidToken?'invalid-token':'ExpoPushToken[syntheticTokenValue]'}};export const addPushTokenListener=callback=>{f().tokenChange=callback;return{remove:()=>f().calls.push('removed-token')}};export const addNotificationResponseReceivedListener=callback=>{f().response=callback;return{remove:()=>f().calls.push('removed-response')}};export const getLastNotificationResponseAsync=async()=>f().last;export const scheduleNotificationAsync=async data=>f().calls.push(data);`,
});
test('permanent rejection and resume never reprompt; granted registration follows channel creation',async()=>{
 const channels=['default','community-chats'];
 assert.equal(await api.registerForPushNotificationsAsync(),null);assert.deepEqual(f.calls,channels);
 f.calls=[];f.permission={status:'undetermined',canAskAgain:true};assert.equal(await api.registerForPushNotificationsAsync(()=>true,false),null);assert.deepEqual(f.calls,channels);
 f.calls=[];assert.equal(await api.registerForPushNotificationsAsync(),'ExpoPushToken[syntheticTokenValue]');assert.deepEqual(f.calls,[...channels,'permission','token']);
});
test('late permission does not request a token after the account goes away',async()=>{
 f.calls=[];f.permission={status:'granted'};let resolve;f.latePermission=new Promise(r=>resolve=r);let current=true;
 const pending=api.registerForPushNotificationsAsync(()=>current);await new Promise(r=>setImmediate(r));current=false;resolve();assert.equal(await pending,null);assert.ok(!f.calls.includes('token'));f.latePermission=null;
});
test('response and token subscriptions dispose without late callbacks',async()=>{
 let changes=0,responses=0,current=true;f.last={id:'synthetic'};
 const stopToken=await api.observePushTokenChanges(()=>changes++,()=>current);const stopResponse=await api.observeNotificationResponses(()=>responses++,()=>current);await new Promise(r=>setImmediate(r));
 f.tokenChange();assert.equal(changes,1);assert.equal(responses,1);current=false;f.tokenChange();f.response({});assert.equal(changes,1);assert.equal(responses,1);stopToken();stopResponse();
});

test('foreground duplicates share one banner while separate owners remain separate',async()=>{
 const notice=user=>({request:{content:{data:{user_id:user,notification_id:'synthetic-activity'}}}});
 const first=await f.handler.handleNotification(notice('owner-A'));const duplicate=await f.handler.handleNotification(notice('owner-A'));const other=await f.handler.handleNotification(notice('owner-B'));
 assert.equal(first.shouldShowBanner,true);assert.equal(duplicate.shouldShowBanner,false);assert.equal(other.shouldShowBanner,true);
});

test('iPhone provisional authorization registers quietly without an extra prompt or Android channel',async()=>{
 f.calls=[];f.platform='ios';f.permission={status:'undetermined',canAskAgain:true,ios:{status:3}};
 try {assert.equal(await api.registerForPushNotificationsAsync(),'ExpoPushToken[syntheticTokenValue]');assert.deepEqual(f.calls,['token']);}
 finally {f.platform='android';f.permission={status:'granted'};}
});

test('a malformed provider token fails without being treated as a permission revocation',async()=>{
 f.calls=[];f.invalidToken=true;f.permission={status:'granted'};
 try {await assert.rejects(api.registerForPushNotificationsAsync(),/No pudimos comprobar/);}
 finally {f.invalidToken=false;}
});

test('realtime local echoes are foreground-only, leaving background delivery to FCM and APNs',async()=>{
 f.calls=[];f.appState='background';await api.showLocalNotification('UrbanFix','Novedad');assert.equal(f.calls.length,0);
 f.appState='active';await api.showLocalNotification('UrbanFix','Novedad');assert.equal(f.calls.length,1);
 f.calls=[];let current=true;const pending=api.showLocalNotification('UrbanFix','Novedad',()=>current);current=false;await pending;assert.equal(f.calls.length,0);
});

test('a colleague message uses the chat channel and sounds once across push and realtime',async()=>{
 f.calls=[];f.appState='active';
 const data={user_id:'owner-A',notification_id:'colleague-notice',notification_type:'community_message_received'};
 await api.showLocalNotification('Mensaje de un colega','Abrí UrbanFix para ver la conversación.',()=>true,data);
 assert.deepEqual(f.calls[0].trigger,{channelId:'community-chats'});
 const event={request:{content:{data}}};
 assert.equal((await f.handler.handleNotification(event)).shouldPlaySound,true);
 assert.equal((await f.handler.handleNotification(event)).shouldPlaySound,false);
});
