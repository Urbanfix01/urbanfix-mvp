import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const { createRegistrationMedia } = await loadMobile('src/services/registrationMedia.ts', {
  '@react-native-async-storage/async-storage': `export default {};`, '../lib/supabase': `export const supabase={};`, './StorageService': `export async function uploadImageToSupabase(){throw Error('No real upload')};`,
});
function fixture() {
  const f = { user: { id: 'owner-A', email: 'qa@example.invalid' }, data: new Map(), uploads: [], writes: [], time: 1000 };
  const storage = { getItem: async k => f.data.get(k) || null, setItem: async(k,v)=>{f.data.set(k,v)},removeItem:async k=>{f.data.delete(k)} };
  const client = { auth: { getUser: async()=>({data:{user:f.user},error:null}) }, from:()=>{const q={update:fields=>{f.writes.push(fields);return q},eq:(_,owner)=>{f.bound=owner;return q},select:()=>q,maybeSingle:async()=>({data:f.refused?null:{id:f.user.id},error:null})};return q} };
  f.service = createRegistrationMedia({ storage, client, now:()=>f.time, upload:async(uri,owner)=>{f.uploads.push({uri,owner});return'https://example.invalid/image.png'} }); return f;
}
test('null picker values do not erase saved registration images, and only the confirmed owner receives them', async () => {
  const f=fixture(); await f.service.save(f.user.email,f.user.id,{avatar:'file:///qa.png',logo:null,banner:null});
  await f.service.apply(f.user.id,f.user.email,{avatar:null,logo:null,banner:null});
  assert.deepEqual(f.uploads,[{uri:'file:///qa.png',owner:'owner-A'}]);assert.equal(f.bound,'owner-A');assert.deepEqual(f.writes,[{avatar_url:'https://example.invalid/image.png'}]);assert.equal(f.data.size,0);
});
test('a different account or expired pending record never receives registration images', async () => {
  for(const mode of ['other','expired','legacy']){
    const f=fixture();await f.service.save(f.user.email,f.user.id,{avatar:'file:///qa.png',logo:null,banner:null});
    if(mode==='other')f.user={...f.user,id:'owner-B'};
    if(mode==='expired')f.time+=8*24*3600_000;
    if(mode==='legacy'){f.data.clear();f.data.set('urbanfix.mobile.pendingTechnicianMedia',JSON.stringify({email:f.user.email,media:{avatar:'file:///old.png'}}));}
    await f.service.apply(f.user.id,f.user.email);assert.equal(f.uploads.length,0);assert.equal(f.writes.length,0);
  }
});
test('a lost identity or refused profile confirmation retains the pending record and never reports it as applied', async () => {
  for(const mode of ['owner','refusal']){
    const f=fixture();await f.service.save(f.user.email,f.user.id,{avatar:'file:///qa.png',logo:null,banner:null});
    if(mode==='owner')f.user={...f.user,id:'owner-B'};else f.refused=true;
    await assert.rejects(f.service.apply('owner-A','qa@example.invalid'));
    assert.ok(f.data.size);if(mode==='owner')assert.equal(f.uploads.length,0);
  }
});
