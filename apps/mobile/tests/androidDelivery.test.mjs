import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const {firebaseConfigPath,inspectAndroidDelivery}=require('../config/nativeDelivery.cjs');
const project={project_id:'synthetic-firebase',project_number:'123456789'};
const config=(name='com.urbanfix.app.preview')=>({android:{package:name,config:{googleMaps:{apiKey:'synthetic-nonsecret-maps-key'}},googleServicesFile:'synthetic-client.json'}});
const client=name=>JSON.stringify({project_info:project,client:[{client_info:{mobilesdk_app_id:'1:123456789:android:abc',android_client_info:{package_name:name}}}]});
test('Firebase uses the selected variant file and preserves a base file; it never silently substitutes production for preview',()=>{
 const env={GOOGLE_SERVICES_JSON_PREVIEW:'preview.json',GOOGLE_SERVICES_JSON_PRODUCTION:'production.json',GOOGLE_SERVICES_JSON:'fallback.json'};
 assert.equal(firebaseConfigPath(env,true),'preview.json');assert.equal(firebaseConfigPath(env,false),'production.json');assert.equal(firebaseConfigPath({},true,'base.json'),'base.json');
});
test('Android delivery rejects missing or mismatched Firebase and never accepts a private service account file',()=>{
 for(const read of [()=>{throw Error('private path')},()=>client('another.package'),()=>JSON.stringify({type:'service_account',private_key:'synthetic-private-do-not-emit'})]){
  const report=inspectAndroidDelivery(config(),'.',read);assert.equal(report.readyForAndroidBuild,false);assert.ok(report.issues.length);assert.ok(!JSON.stringify(report).includes('synthetic-private-do-not-emit'));
 }
});
test('Android delivery passes only the matching client config and maps key, without printing its value',()=>{
 const report=inspectAndroidDelivery(config(),'.',()=>client('com.urbanfix.app.preview'));assert.equal(report.readyForAndroidBuild,true);assert.equal(report.firebase.projectId,project.project_id);assert.ok(!JSON.stringify(report).includes('synthetic-nonsecret-maps-key'));
 const missing=config();missing.android.config.googleMaps.apiKey='';assert.equal(inspectAndroidDelivery(missing,'.',()=>client(missing.android.package)).readyForAndroidBuild,false);
 assert.ok(report.externalChecks.some(value=>value.includes('FCM')));
 const wrongProject=config();wrongProject.extra={firebaseProjectId:'another-project'};assert.equal(inspectAndroidDelivery(wrongProject,'.',()=>client(wrongProject.android.package)).readyForAndroidBuild,false);
});
