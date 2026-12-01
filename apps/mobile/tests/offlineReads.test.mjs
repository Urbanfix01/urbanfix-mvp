import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const A = '11111111-1111-4111-8111-111111111111', B = '22222222-2222-4222-8222-222222222222';
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const row = (owner = A, id = 'q-1') => ({ id, user_id: owner, created_at: '2026-11-24T12:00:00Z', scheduled_date: null });
function fixture() {
  const f = globalThis.__offlineQA = { owner: A, storage: new Map(), calls: [], response: () => ({ data: [row()], error: null }), expiry: Math.floor(Date.now() / 1000) + 3600 };
  f.getSession = async () => ({ data: { session: f.owner ? { user: { id: f.owner }, expires_at: f.expiry } : null }, error: null });
  f.from = table => {
    const call = { table, filters: [] }; f.calls.push(call);
    const query = {
      select: (columns,options) => { call.columns = columns; call.selectOptions=options; return query; },
      eq: (column, value) => { call.filters.push([column, value]); return query; },
      is: (column, value) => { call.filters.push([column, value]); return query; },
      order: () => query, range: (from, to) => { call.range = [from, to]; return query; },
      abortSignal: signal => { call.signal = signal; return query; },
      update: values => { call.update = values; return query; }, single: () => query,
      then: (resolve, reject) => Promise.resolve().then(() => f.response(call)).then(value=>({count:f.total??(Array.isArray(value.data)?value.data.length:null),...value})).then(resolve, reject),
    }; return query;
  };
  return f;
}
const mobile = await loadMobile('tests/helpers/offlineHarness.ts', {
  '@react-native-async-storage/async-storage': `const f=()=>globalThis.__offlineQA;export default{getItem:async k=>f().storage.get(k)||null,setItem:async(k,v)=>{f().storage.set(k,v)},removeItem:async k=>{f().storage.delete(k)},getAllKeys:async()=>[...f().storage.keys()]};`,
  '../lib/supabase': `const f=()=>globalThis.__offlineQA;export const supabase={auth:{getSession:()=>f().getSession()},from:table=>f().from(table)};`,
  '../projects/ProjectSession': `export const useProjectOwner=()=>globalThis.__offlineQA.owner;`,
}, ({ path }) => path === '@tanstack/react-query' ? { path: import.meta.resolve(path), external: true } : null);
const { createOwnedReadCache, ownedReadCache, isConnectionFailure, sessionAllowsSavedRead, readOwnedResource, validQuotes, assertQuoteOwner, fetchOwnedQuotes, fetchOwnedQuote, saveQuoteSchedule, READ_CACHE_MAX_AGE, useQuoteReads, SavedAccountContext } = mobile;
const resource = (overrides = {}) => ({ owner: A, resource: 'quotes-active', valid: validQuotes(A), assertCurrent: () => assertQuoteOwner(A), load: async () => [row()], ...overrides });
after(() => { delete globalThis.__offlineQA; });

test('cached reads retain the confirmed timestamp and never replace success with failure or a fake empty list', async () => {
  fixture();
  const original = await readOwnedResource(resource());
  const fallback = await readOwnedResource(resource({ load: async () => { throw new TypeError('Network request failed'); } }));
  assert.equal(fallback.saved, true); assert.equal(fallback.savedAt, original.savedAt); assert.deepEqual(fallback.data, [row()]);
  const offline = await readOwnedResource(resource({ cachedOnly: true, load: () => { throw Error('Must not contact server'); } }));
  assert.equal(offline.savedAt, original.savedAt);
  await assert.rejects(readOwnedResource(resource({ owner: B, valid: validQuotes(B), assertCurrent: async () => {}, cachedOnly: true })), /No hay una copia/);
});

test('fresh reads replace a saved snapshot, while permission and schema failures remove it', async () => {
  const f = fixture();
  await readOwnedResource(resource());
  const updated = await readOwnedResource(resource({ load: async () => [row(A, 'q-2')] }));
  assert.equal(updated.saved, false); assert.equal(updated.data[0].id, 'q-2');
  for (const error of [{ status: 403, code: '42501', message: 'Network request failed' }, { code: '42703', message: 'missing column' }]) {
    await readOwnedResource(resource());
    await assert.rejects(readOwnedResource(resource({ load: async () => { throw error; } })), value => value === error);
    assert.equal(await ownedReadCache.read(A, 'quotes-active', validQuotes(A)), null);
  }
  assert.equal(f.calls.length, 0);
});

test('session expiry, account changes and cancellation cannot return or persist another account data', async () => {
  const f = fixture();
  await readOwnedResource(resource());
  f.expiry = 1;
  await assert.rejects(readOwnedResource(resource({ cachedOnly: true })), /iniciar sesión/);
  f.expiry = Math.floor(Date.now() / 1000) + 3600;
  const pending = deferred(); const request = readOwnedResource(resource({ resource: 'late', load: () => pending.promise }));
  await new Promise(resolve => setImmediate(resolve)); f.owner = B; pending.resolve([row()]);
  await assert.rejects(request, /iniciar sesión/);
  assert.equal(await ownedReadCache.read(A, 'late', validQuotes(A)), null);
  f.owner = A;
  const controller = new AbortController(); controller.abort();
  await assert.rejects(readOwnedResource(resource({ signal: controller.signal })), { name: 'AbortError' });
});

test('invalid backend ownership is never accepted as a saved read', async () => {
  fixture();
  await assert.rejects(readOwnedResource(resource({ load: async () => [row(B)] })), /respuesta/);
  assert.equal(await ownedReadCache.read(A, 'quotes-active', validQuotes(A)), null);
});

test('cache validates identity, version, expiry, future dates and damaged data', async () => {
  const f = fixture(), clock = 1000000000;
  const cache = createOwnedReadCache({ getItem: async k => f.storage.get(k) || null, setItem: async (k,v) => f.storage.set(k,v), removeItem: async k => f.storage.delete(k), getAllKeys: async () => [...f.storage.keys()] }, () => clock);
  const snapshot = { owner: A, resource: 'test', savedAt: clock, data: [row()] };
  await cache.write(snapshot);
  const [key] = f.storage.keys(), baseline = JSON.parse(f.storage.get(key));
  for (const change of [{ owner: B }, { resource: 'other' }, { version: 0 }, { savedAt: clock + 1 }, { savedAt: clock - READ_CACHE_MAX_AGE - 1 }, { data: [row(B)] }]) {
    f.storage.set(key, JSON.stringify({ ...baseline, ...change }));
    assert.equal(await cache.read(A, 'test', validQuotes(A)), null, JSON.stringify(change));
  }
  f.storage.set(key, '{broken'); assert.equal(await cache.read(A, 'test', validQuotes(A)), null);
});

test('older writes cannot replace a newer read and logout clears pending cache writes without deleting projects', async () => {
  const f = fixture(), cache = ownedReadCache;
  f.storage.set('urbanfix:project:private-copy', 'keep');
  const now = Date.now();
  await cache.write({ owner: A, resource: 'test', savedAt: now, data: [row(A, 'new')] });
  await cache.write({ owner: A, resource: 'test', savedAt: now - 1, data: [row(A, 'old')] });
  assert.equal((await cache.read(A, 'test', validQuotes(A))).data[0].id, 'new');
  const writing = cache.write({ owner: A, resource: 'late', savedAt: now, data: [row()] });
  await cache.clear(A); await writing;
  assert.equal(await cache.read(A, 'late', validQuotes(A)), null);
  assert.equal(f.storage.get('urbanfix:project:private-copy'), 'keep');
});

test('only network and bounded startup timeouts allow fallback, never HTTP or permission refusals', () => {
  assert.equal(isConnectionFailure(new TypeError('Failed to fetch')), true);
  assert.equal(isConnectionFailure({ code: 'STARTUP_TIMEOUT' }), true);
  for (const failure of [{ status: 401, message: 'Failed to fetch' }, { status: 403 }, { code: '42501', message: 'Failed to fetch' }, Error('private error'), { name: 'AbortError' }]) assert.equal(isConnectionFailure(failure), false);
  assert.equal(sessionAllowsSavedRead({ user: { id: A }, expires_at: Date.now() / 1000 + 30 }, A), true);
  assert.equal(sessionAllowsSavedRead({ user: { id: B }, expires_at: Date.now() / 1000 + 30 }, A), false);
  assert.equal(sessionAllowsSavedRead({ user: { id: A } }, A), false);
});

test('quote pages always filter the owner, trash and archive; pagination retains all rows', async () => {
  const f = fixture();
  f.total = 401;
  f.response = call => ({ data: Array.from({ length: call.range[0] < 400 ? 200 : 1 }, (_, i) => row(A, String(call.range[0]+i))), error: null });
  assert.equal((await fetchOwnedQuotes(A)).length, 401);
  assert.deepEqual(f.calls.map(c => c.range), [[0,199],[200,399],[400,599]]);
  for (const call of f.calls) for (const filter of [['user_id',A],['deleted_at',null],['archived_at',null]]) assert.ok(call.filters.some(value => JSON.stringify(value) === JSON.stringify(filter)));
});

test('a lower server page limit cannot silently truncate the dashboard or skip history rows',async()=>{
 const f=fixture();f.total=65;f.response=call=>({data:Array.from({length:Math.min(30,65-call.range[0])},(_,i)=>row(A,String(call.range[0]+i))),error:null});
 const result=await fetchOwnedQuotes(A);assert.equal(result.length,65);assert.deepEqual(f.calls.map(call=>call.range[0]),[0,30,60]);assert.ok(f.calls.every(call=>call.selectOptions.count==='exact'));
});

test('changing counts and repeated page rows cannot be presented as a complete account total',async()=>{
 const f=fixture();f.total=2;f.response=()=>({data:[row()],error:null});await assert.rejects(fetchOwnedQuotes(A),/duplicados/);
 f.calls=[];f.response=call=>({data:[row(A,String(call.range[0]))],count:call.range[0]===0?2:3,error:null});await assert.rejects(fetchOwnedQuotes(A),/incompleto/);
});

test('compatibility retry removes only an absent optional column and never weakens trash or owner filters', async () => {
  const f = fixture();
  f.response = call => call.columns.split(',').includes('archived_at') ? { error: { code: '42703', message: 'column archived_at does not exist' } } : { data: [row()], error: null };
  assert.equal((await fetchOwnedQuotes(A)).length, 1); assert.equal(f.calls.length, 2);
  assert.ok(f.calls[1].filters.some(([key,value]) => key === 'deleted_at' && value === null));
  f.calls = []; f.response = () => ({ error: { code: '42501', message: 'archived_at permission denied' } });
  await assert.rejects(fetchOwnedQuotes(A), error => error.code === '42501'); assert.equal(f.calls.length, 1);
});

test('quote detail remains owner bound and excludes trashed work', async () => {
  const f = fixture(); f.response = () => ({ data: { ...row(), quote_items: [] }, error: null });
  assert.equal((await fetchOwnedQuote(A, 'q-1')).id, 'q-1');
  assert.deepEqual(f.calls[0].filters, [['id','q-1'],['user_id',A],['deleted_at',null]]);
});

test('schedule saves require an owner bound server confirmation; errors and missing rows reject', async () => {
  const f = fixture(); f.response = () => ({ data: { id: 'q-1' }, error: null });
  await saveQuoteSchedule(A, 'q-1', '2026-11-25');
  assert.deepEqual(f.calls[0].update, { scheduled_date: '2026-11-25' });
  assert.ok(f.calls[0].filters.some(([column,value]) => column === 'user_id' && value === A));
  f.response = () => ({ error: new TypeError('Network request failed') });
  await assert.rejects(saveQuoteSchedule(A, 'q-1', '2026-11-25'));
  f.response = () => ({ data: null, error: null });
  await assert.rejects(saveQuoteSchedule(A, 'q-1', '2026-11-25'), /confirmó/);
  f.owner = B; await assert.rejects(saveQuoteSchedule(A, 'q-1', '2026-11-25'), /iniciar sesión/);
});

test('real React Query restores a saved read on cold offline access and isolates the next account', async () => {
  const f = fixture(); const snapshot = await readOwnedResource(resource());
  onlineManager.setOnline(false);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  let last;
  function Probe() { last = useQuoteReads(); return React.createElement('Probe', { ids: last.rows.map(value => value.id), saved: last.saved }); }
  const app = () => React.createElement(QueryClientProvider, { client }, React.createElement(SavedAccountContext.Provider, { value: true }, React.createElement(Probe)));
  let tree;
  try {
    await act(async () => { tree = create(app()); });
    for (let i = 0; i < 5; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    assert.deepEqual(last.rows, [row()]); assert.equal(last.saved, true); assert.equal(last.savedAt, snapshot.savedAt); assert.equal(f.calls.length, 0);
    f.owner = B;
    await act(async () => tree.update(app()));
    for (let i = 0; i < 5; i++) await act(async () => { await new Promise(resolve => setTimeout(resolve, 10)); });
    assert.deepEqual(last.rows, []); assert.ok(last.error); assert.equal(last.savedAt, null);
  } finally { if (tree) await act(async () => tree.unmount()); client.clear(); onlineManager.setOnline(true); }
});
