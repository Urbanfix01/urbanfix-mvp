import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const owner='11111111-1111-4111-8111-111111111111';
const { uploadImageToSupabase }=await loadMobile('src/services/StorageService.ts',{
  'react-native':`export const Platform={OS:'android'};`,
  'expo-crypto':`export const randomUUID=()=>String(++globalThis.__profileImage.serial);`,
  'expo-file-system':`const f=()=>globalThis.__profileImage;export class File{constructor(uri){f().reads.push(uri)}get size(){return f().size??f().bytes.byteLength}async arrayBuffer(){if(f().wait)await f().wait;return f().bytes.buffer}};`,
  '../lib/supabase':`const f=()=>globalThis.__profileImage;export const supabase={auth:{getUser:async()=>({data:{user:{id:f().owner}},error:null})},storage:{from:bucket=>({upload:async(path,body,options)=>{f().uploads.push({bucket,path,body,options});return{error:f().error}},getPublicUrl:path=>({data:{publicUrl:'https://assets.example.invalid/'+path}})})}};`,
});
const fixture=()=>globalThis.__profileImage={owner,bytes:new Uint8Array([255,216,255,0,1,2,3]),serial:0,uploads:[],reads:[]};
after(()=>{delete globalThis.__profileImage});
test('native profile images upload bytes with their real type and unique names without overwriting existing files',async()=>{
  const f=fixture();const first=await uploadImageToSupabase('file:///synthetic.jpg',owner,'avatar.png');const second=await uploadImageToSupabase('file:///synthetic.jpg',owner,'avatar.png');
  assert.notEqual(first,second);for(const upload of f.uploads){assert.ok(upload.body instanceof ArrayBuffer);assert.equal(upload.options.contentType,'image/jpeg');assert.equal(upload.options.upsert,false);assert.match(upload.path,/\.jpg$/);assert.ok(upload.path.startsWith(owner+'/'));}
});
test('empty, oversized and unsupported image contents never reach Storage',async()=>{
  for(const mode of ['empty','oversized','unsupported']){
    const f=fixture();if(mode==='empty')f.bytes=new Uint8Array();if(mode==='oversized')f.size=9*1024*1024;if(mode==='unsupported')f.bytes=new Uint8Array([1,2,3,4]);
    await assert.rejects(uploadImageToSupabase('file:///synthetic.png',owner,'avatar.png'));assert.equal(f.uploads.length,0);
  }
});
test('a session change while reading a local image prevents a Storage upload under another account',async()=>{
  const f=fixture();let finish;f.wait=new Promise(resolve=>{finish=resolve});const task=uploadImageToSupabase('file:///synthetic.jpg',owner,'avatar.jpg');
  await new Promise(resolve=>setImmediate(resolve));f.owner='another-owner';finish();await assert.rejects(task,/sesión cambió/);assert.equal(f.uploads.length,0);
});
test('path traversal, remote downloads and a rejected upload never return a completed image',async()=>{
  const f=fixture();await assert.rejects(uploadImageToSupabase('file:///synthetic.jpg',owner,'../secret.jpg'));await assert.rejects(uploadImageToSupabase('https://private.example.invalid/file',owner,'image.jpg'));
  assert.equal(f.uploads.length,0);f.error={message:'synthetic Storage refusal'};await assert.rejects(uploadImageToSupabase('file:///synthetic.jpg',owner,'image.jpg'),/No pudimos subir/);
});
