import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const {createClientReceipt,clientReceipt}=await loadMobile('src/services/clientReceipts.ts',{'expo-crypto':`let serial=0;export const randomUUID=()=>String(++serial);`});
test('simultaneous taps share one send and an interrupted retry uses exactly the original ID and payload',async()=>{
  const receipt=createClientReceipt(()=> 'one-id');let finish,calls=[];const pending=new Promise(resolve=>{finish=resolve});
  const deliver=async(id,payload)=>{calls.push({id,payload});await pending;throw Error('response lost')};
  const first=receipt.send({body:'QA'},deliver),second=receipt.send({body:'QA'},deliver);assert.equal(first,second);
  const failed=assert.rejects(first);finish();await failed;assert.equal(calls.length,1);assert.equal(receipt.get().id,'one-id');
  await assert.rejects(receipt.send({body:'Changed'},async()=>{}),/pendiente/);
  await receipt.send({body:'QA'},async(id,payload)=>{assert.equal(id,'one-id');assert.equal(payload.body,'QA');return{ok:true}});assert.equal(receipt.get(),null);
});
test('reopening a pending view retains its receipt in memory and another account cannot inherit it',async()=>{
  const a=clientReceipt('A','conversation');await assert.rejects(a.send({body:'PRIVATE A'},async()=>{throw Error('offline')}));
  assert.equal(clientReceipt('A','conversation').get().payload.body,'PRIVATE A');assert.equal(clientReceipt('B','conversation').get(),null);
});
