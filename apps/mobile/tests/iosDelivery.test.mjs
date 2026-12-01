import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {inspectIosDelivery}=createRequire(import.meta.url)('../config/nativeDelivery.cjs');
const base={ios:{bundleIdentifier:'com.urbanfix.urbanfix'},extra:{eas:{projectId:'834bb60b-4d87-4372-9495-7d3b48b30b4b'}},plugins:[['expo-notifications',{enableBackgroundRemoteNotifications:false}]]};
test('iPhone preflight accepts the TestFlight bundle while keeping Apple signing and physical delivery as external checks',()=>{
 const result=inspectIosDelivery(base);assert.equal(result.readyForIosBuild,true);assert.equal(result.bundleIdentifier,'com.urbanfix.urbanfix');assert.equal(result.externalChecks.length,3);
});
test('iPhone preflight blocks a missing native push plugin, another Expo project and unplanned silent notifications',()=>{
 assert.equal(inspectIosDelivery({...base,plugins:[]}).readyForIosBuild,false);
 assert.equal(inspectIosDelivery({...base,extra:{eas:{projectId:'another-project'}}}).readyForIosBuild,false);
 assert.equal(inspectIosDelivery({...base,plugins:[['expo-notifications',{enableBackgroundRemoteNotifications:true}]]}).readyForIosBuild,false);
});
