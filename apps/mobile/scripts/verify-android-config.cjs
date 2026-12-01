// Expo introspection only. Synthetic client files/keys never contact Google or EAS.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {inspectAndroidDelivery}=require('../config/nativeDelivery.cjs');
const results=[];
for(const variant of ['preview','production']) {
  const packageName=variant==='preview'?'com.urbanfix.app.preview':'com.urbanfix.app';
  const directory=path.resolve('dist/android-introspection-fixtures',variant);
  fs.mkdirSync(directory,{recursive:true});
  const file=path.join(directory,'google-services.json');
  fs.writeFileSync(file,JSON.stringify({project_info:{project_id:'synthetic-local-only',project_number:'123456789'},client:[{client_info:{mobilesdk_app_id:'1:123456789:android:abc',android_client_info:{package_name:packageName}},api_key:[{current_key:'synthetic-firebase-key'}]}]}));
  const env={...process.env,APP_VARIANT:variant,FIREBASE_PROJECT_ID:'synthetic-local-only',GOOGLE_SERVICES_JSON:file,
    GOOGLE_SERVICES_JSON_PREVIEW:file,GOOGLE_SERVICES_JSON_PRODUCTION:file,EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY:'synthetic-android-maps-key'};
  const result=spawnSync(process.execPath,['node_modules/expo/bin/cli','config','--type','introspect','--json'],{env,encoding:'utf8',maxBuffer:8*1024*1024});
  assert.equal(result.status,0,'Expo introspection did not complete.');
  const config=JSON.parse(result.stdout);
  assert.equal(config.android.package,packageName);
  const candidate=config._internal?.modResults?.android?.manifest || config.mods?.android?.manifest;
  const manifest=candidate?.manifest||candidate?.modResults?.manifest;
  assert.ok(manifest,'Expo did not return its Android manifest.');
  const application=manifest.application?.[0];
  const metadata=application?.['meta-data']||[];
  assert.equal(metadata.find(row=>row.$?.['android:name']==='com.google.android.geo.API_KEY')?.$?.['android:value'],'synthetic-android-maps-key');
  assert.ok(metadata.some(row=>row.$?.['android:name']?.includes('default_notification_channel')&&row.$?.['android:value']==='default'),'Missing notification channel');
  const permissions=(manifest['uses-permission']||[]).map(row=>row.$?.['android:name']);
  assert.ok(permissions.includes('android.permission.ACCESS_FINE_LOCATION'));
  assert.ok(!permissions.includes('android.permission.ACCESS_BACKGROUND_LOCATION'));
  assert.equal(inspectAndroidDelivery(config,process.cwd()).readyForAndroidBuild,true);
  results.push({variant,package:packageName,mapsManifest:true,defaultNotificationChannel:true,foregroundLocation:true,backgroundLocation:false,firebaseClientMatches:true,synthetic:true});
}
const report={checkedAt:new Date().toISOString(),signedBuild:false,cloudCalls:false,results};
fs.writeFileSync('dist/android-native-config-verification-2026-11-25.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
