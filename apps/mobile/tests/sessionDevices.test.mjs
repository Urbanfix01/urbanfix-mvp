import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadMobile } from './helpers/loadMobile.mjs';
const { createSessionDevices } = await loadMobile('src/services/sessionDevices.ts', {
  '@react-native-async-storage/async-storage': `export default {};`, '../lib/supabase': `export const supabase={};`,
});
const {createAuthTransitions}=await loadMobile('src/lib/authTransitions.ts');
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function fixture() {
  const f = { owner: 'owner-A', rows: new Map(), storage: new Map(), calls: [], refusal: null };
  f.client = { auth: {
    getSession: async () => ({ data: { session: f.owner ? { user: { id: f.owner } } : null }, error: null }),
    signOut: async options => { f.calls.push(['signOut', options]); if(f.logoutDelay)await f.logoutDelay.promise;if (!f.refusal) f.owner = null; return { error: f.refusal }; },
  }, from(table) {
    assert.equal(table, 'device_tokens');
    return { upsert: row => { const result=(async()=>{f.calls.push(['register', row.user_id]); if (f.insert) await f.insert.promise; f.rows.set(row.expo_push_token, row.user_id); return { error: f.registrationError || null };})();result.abortSignal=()=>result;return result; },
      delete() { const filter = {}; const query = { eq: (key, value) => { filter[key] = value; return query; },abortSignal:()=>query, then: (resolve, reject) => Promise.resolve().then(async () => {
        f.calls.push(['detach', filter]);if(f.removal)await f.removal.promise;if (!f.detachError && f.rows.get(filter.expo_push_token) === filter.user_id) f.rows.delete(filter.expo_push_token); return { error: f.detachError || null };
      }).then(resolve, reject) }; return query; },
    };
  } };
  f.transition=createAuthTransitions();
  f.service = createSessionDevices({ client: f.client,transition:f.transition,timeoutMs:50, storage: { getItem: async k => f.storage.get(k) || null, setItem: async (k,v) => { if(f.storageWrite)await f.storageWrite.promise;f.storage.set(k,v); }, removeItem: async k => { f.storage.delete(k); } } });
  return f;
}
test('A signs out only after its exact device is detached; B can register the same device without inheriting A', async () => {
  const f = fixture(); await f.service.register('owner-A', 'synthetic-token', 'android');
  await f.service.signOut('owner-A'); assert.equal(f.rows.size, 0); assert.equal(f.owner, null); assert.equal(f.storage.size, 0);
  assert.equal(f.calls[1][0], 'detach'); assert.deepEqual(f.calls[2], ['signOut', { scope: 'local' }]);
  f.owner = 'owner-B'; await f.service.register('owner-B', 'synthetic-token', 'android');
  assert.equal(f.rows.get('synthetic-token'), 'owner-B');
  assert.equal(await f.service.register('owner-A', 'late-token', 'android'), false); assert.equal(f.rows.size, 1);
});

test('rotating a token detaches only the previous device, and a failed renewal preserves the logout record',async()=>{
 const f=fixture();await f.service.register('owner-A','old-token','android');
 f.detachError=Error('Synthetic unavailable');await assert.rejects(f.service.register('owner-A','new-token','android'),/renovar/);assert.equal(f.rows.get('old-token'),'owner-A');assert.ok([...f.storage.values()].some(raw=>JSON.parse(raw).token==='old-token'));
 f.detachError=null;await f.service.register('owner-A','new-token','android');assert.equal(f.rows.has('old-token'),false);assert.equal(f.rows.get('new-token'),'owner-A');
});

test('revoking permission detaches this device while preserving the account and other devices',async()=>{
 const f=fixture();await f.service.register('owner-A','this-device','android');f.rows.set('another-device','owner-A');
 await f.service.disable('owner-A');assert.equal(f.owner,'owner-A');assert.equal(f.rows.has('this-device'),false);assert.equal(f.rows.get('another-device'),'owner-A');assert.equal(f.storage.size,0);
});
test('logout waits for an earlier registration so a late A response cannot recreate its association after exit', async () => {
  const f = fixture(); f.insert = deferred(); const register = f.service.register('owner-A', 'synthetic-token', 'ios');
  await new Promise(r => setImmediate(r)); const exit = f.service.signOut('owner-A');
  assert.equal(f.calls.length, 1); f.insert.resolve(); await register; await exit;
  assert.equal(f.rows.size, 0); assert.equal(f.owner, null);
});
test('registration, detachment and signout errors never report a completed exit or silently reassign another account', async () => {
  for (const failure of ['registration', 'detach', 'signOut', 'otherOwner']) {
    const f = fixture();
    if (failure === 'registration') { f.registrationError = Error('fixture'); await assert.rejects(f.service.register('owner-A','token','android'), /activar/); continue; }
    await f.service.register('owner-A','token','android');
    if (failure === 'detach') f.detachError = Error('fixture');
    if (failure === 'signOut') f.refusal = Error('fixture');
    if (failure === 'otherOwner') f.owner = 'owner-B';
    await assert.rejects(f.service.signOut('owner-A'));
    assert.ok(f.owner); assert.ok(f.storage.size > 0);
    if (failure !== 'signOut') assert.equal(f.calls.filter(c => c[0] === 'signOut').length, 0);
  }
});

test('A changing to B during device detachment never invokes a signout against B',async()=>{
  const f=fixture();await f.service.register('owner-A','token','android');f.removal=deferred();
  const exit=f.service.signOut('owner-A');const refused=assert.rejects(exit,/sesión cambió/);
  await new Promise(r=>setImmediate(r));f.owner='owner-B';f.removal.resolve();await refused;
  assert.equal(f.owner,'owner-B');assert.equal(f.calls.filter(c=>c[0]==='signOut').length,0);
});
test('stalled device storage times out, releases the queue and cannot start a late registration after exit',async()=>{
  const f=fixture();f.storageWrite=deferred();
  const registered=f.service.register('owner-A','token','android');const refused=assert.rejects(registered,{code:'STARTUP_TIMEOUT'});
  await new Promise(r=>setImmediate(r));const exit=f.service.signOut('owner-A');
  await refused;await exit;assert.equal(f.owner,null);
  f.storageWrite.resolve();await new Promise(r=>setImmediate(r));
  assert.equal(f.rows.size,0);assert.equal(f.calls.filter(c=>c[0]==='register').length,0);
});
test('a new sign-in waits until the SDK signout mutation and its confirmation have finished',async()=>{
  const f=fixture();f.logoutDelay=deferred();const exit=f.service.signOut('owner-A');
  await new Promise(r=>setImmediate(r));
  const enter=f.transition(async()=>{f.owner='owner-B'});assert.equal(f.owner,'owner-A');
  f.logoutDelay.resolve();await exit;await enter;assert.equal(f.owner,'owner-B');
});
