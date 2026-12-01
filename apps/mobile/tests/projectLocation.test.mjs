import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const { locateProject, manualProjectPoint }=await loadMobile('src/projects/projectLocation.ts',{'expo-location':`export const Accuracy={Balanced:1};`});
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return {promise,resolve}};
const fixture=()=>({hasServicesEnabledAsync:async()=>true,getForegroundPermissionsAsync:async()=>({status:'granted',canAskAgain:true}),requestForegroundPermissionsAsync:async()=>({status:'denied'}),getCurrentPositionAsync:async()=>({coords:{latitude:-34.6,longitude:-58.38,accuracy:null}})});
test('manual location accepts signed decimal commas and rejects missing, exotic or ocean-origin coordinates',()=>{
 assert.deepEqual(manualProjectPoint('-34,6','-58.38'),{lat:-34.6,lng:-58.38,source:'manual',accuracy:null});
 for(const [lat,lng] of [['','0'],['0','0'],['91','0'],['0','181'],['-0x22','-58'],['1e1','-58'],['Infinity','-58']])assert.throws(()=>manualProjectPoint(lat,lng));
});
test('a disabled location service does not trigger permissions or a position query',async()=>{
 const api=fixture();api.hasServicesEnabledAsync=async()=>false;api.getForegroundPermissionsAsync=async()=>{throw Error('Unexpected permission request')};
 await assert.rejects(locateProject(()=>true,api),/apagada.*manuales/);
});
test('permanently denied location does not repeatedly prompt and still explains manual entry',async()=>{
 const api=fixture();api.getForegroundPermissionsAsync=async()=>({status:'denied',canAskAgain:false});api.requestForegroundPermissionsAsync=async()=>{throw Error('Unexpected prompt')};
 await assert.rejects(locateProject(()=>true,api),/Ajustes.*manuales/);
});
test('granting the initial permission returns a real point without inventing accuracy',async()=>{
 const api=fixture();let prompts=0;api.getForegroundPermissionsAsync=async()=>({status:'undetermined',canAskAgain:true});api.requestForegroundPermissionsAsync=async()=>{prompts++;return {status:'granted'}};
 assert.deepEqual(await locateProject(()=>true,api),{lat:-34.6,lng:-58.38,source:'gps',accuracy:null});assert.equal(prompts,1);
});
test('a changed form or account cancels a late permission result before asking for coordinates',async()=>{
 const api=fixture(),pending=deferred();let current=true,positions=0;api.getForegroundPermissionsAsync=()=>pending.promise;api.getCurrentPositionAsync=async()=>{positions++;return {}};
 const result=locateProject(()=>current,api);await new Promise(r=>setImmediate(r));current=false;pending.resolve({status:'granted'});
 await assert.rejects(result,error=>error.code==='LOCATION_CANCELLED');assert.equal(positions,0);
});
test('a stalled location query times out and a late result cannot become a success',async()=>{
 const api=fixture(),pending=deferred();api.getCurrentPositionAsync=()=>pending.promise;
 await assert.rejects(locateProject(()=>true,api,15),/tardando.*manualmente/);pending.resolve({coords:{latitude:0,longitude:0,accuracy:0}});
 await assert.rejects(locateProject(()=>true,{...fixture(),getCurrentPositionAsync:async()=>({coords:{latitude:0,longitude:0,accuracy:0}})}),/inválidas/);
});
