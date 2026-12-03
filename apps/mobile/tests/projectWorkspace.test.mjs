import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import path from 'node:path';
import { loadMobile } from './helpers/loadMobile.mjs';

const core = await loadMobile('src/projects/projectWorkspace.ts');
const { projectTradeOptions, matchesProjectTrade } = await loadMobile('src/projects/projectWorkType.ts');
const owner = '11111111-1111-4111-8111-111111111111', other = '22222222-2222-4222-8222-222222222222';
const scope = { owner, countryCode: 'AR' }, form = { ...core.EMPTY_PROJECT_FORM, name: 'Casa de prueba', width: '22', depth: '33' };
const digest = async (value) => createHash('sha256').update(value).digest('hex');
function fixture() {
  const storage = new Map(), remote = new Map(); let session = owner, offline = false, inserts = 0, failIndex = false;
  const ports = {
    storage: { getItem: async (key) => storage.get(key) ?? null, getAllKeys: async () => [...storage.keys()], setItem: async (key, value) => { if (failIndex && key.includes(':meta:')) throw new Error('Disk full'); storage.set(key, value); } },
    cloud: { currentOwner: async () => session, list: async () => [...remote.values()].map(core.metadata), versions: async () => [...remote.values()].map(core.metadata), get: async (_, id) => structuredClone(remote.get(id)), insert: async (_, row) => { inserts++; if (offline) throw new Error('offline'); remote.set(row.id, { ...structuredClone(row), synced: true }); } },
    randomUUID, digest, now: () => new Date().toISOString(),
  };
  return { ports, repo: core.createProjectRepository(ports), storage, remote, setSession: (value) => { session = value; }, setOffline: (value) => { offline = value; }, setIndexFailure: (value) => { failIndex = value; }, inserts: () => inserts };
}
test('creates a web-compatible empty plan in meters, without invented prices', async () => {
  const f = fixture(), row = await f.repo.create(scope, form), draft = row.document.draft;
  assert.equal(draft.kind, 'house-drawing'); assert.equal(draft.version, 1); assert.equal(draft.unit, 'm');
  assert.deepEqual(draft.walls, []); assert.deepEqual(draft.prices, {}); assert.equal(draft.settings.lotDepth, 33);
  assert.equal(draft.projectInfo.countryCode, 'AR'); assert.equal(row.projectKey, draft.id);
  assert.equal(row.digest, await digest(JSON.stringify(row.document))); assert.equal((await f.repo.local(scope)).length, 1);
});
test('invalid dimensions and another account client are rejected', async () => {
  const f = fixture();
  await assert.rejects(f.repo.create(scope, { ...form, width: '0' }));
  await assert.rejects(f.repo.create(scope, { ...form, clientReference: { contactId: randomUUID(), owner: other } }));
  assert.equal(f.storage.size, 0);
});
test('the project picker groups plumbing specialties under one labor trade', () => {
  const options = projectTradeOptions([
    { type: 'labor', name: 'Colocación de artefacto', rubro: 'SANITARIOS' },
    { type: 'labor', name: 'Tendido de cañería', rubro: 'GAS' },
    { type: 'labor', name: 'Colocación de boca', rubro: 'ELECTRICIDAD' },
    { type: 'labor', name: 'Bajada pluvial exterior', rubro: 'CLOACA, PLUVIAL, VENTILACION' },
    { type: 'labor', name: 'Parquización (césped)', rubro: 'VARIOS' },
    { type: 'material', name: 'Tarro de pintura', rubro: 'PINTURAS' },
  ]);
  assert.deepEqual(options.slice(0, 4).map(option => option.label), ['Plomería', 'Gas', 'Electricidad', 'Jardinería y poda']);
  assert.ok(!options.some(option => ['sanitarios', 'pluvial', 'agua y cloaca'].includes(option.key)));
  assert.ok(!options.some(option => option.key === 'pintura'));
  assert.ok(!projectTradeOptions([]).some(option => option.key === 'pluvial'));
});
test('saving a trade preserves its label and does not persist unmeasured terrain', async () => {
  const { repo } = fixture();
  const workType = { kind: 'trade', key: 'pluvial', label: 'Pluvial' };
  const row = await repo.create(scope, { ...form, workType, width: '', depth: '' });
  await repo.sync(scope);
  const { draft } = (await repo.get(scope, row.id)).document;
  assert.deepEqual(draft.projectInfo.workType, workType);
  assert.ok(!Object.hasOwn(draft.settings, 'lotWidth'));
  assert.ok(!Object.hasOwn(draft.settings, 'lotDepth'));
  await assert.rejects(repo.create(scope, { ...form, workType: { ...workType, key: '../../' } }), /tipo o rubro válido/);
});
test('pluvial combines matching labor across rubros without including unrelated devices or material prices', () => {
  const rows = [
    { type: 'labor', name: 'Bajada pluvial exterior', rubro: 'SANITARIOS' },
    { type: 'labor', name: 'Destranque de pluviales', rubro: 'VARIOS' },
    { type: 'labor', name: 'Cámara de inspección', category: 'Cloaca, Pluvial, Ventilación', rubro: 'SANITARIOS' },
    { type: 'material', name: 'Caño pluvial' },
  ];
  assert.deepEqual(rows.filter(item => matchesProjectTrade(item, 'pluvial')), rows.slice(0, 2));
  assert.deepEqual(rows.filter(item => matchesProjectTrade(item, 'sanitarios')), [rows[0], rows[2]]);
  assert.deepEqual(rows.filter(item => matchesProjectTrade(item, 'plomeria')), rows.slice(0, 3));
});
test('GPS and manual coordinates retain their source and precision, without inferring cadastral data', () => {
  assert.deepEqual(core.normalizePoint({ lat: -34.12345678, lng: -58.3, source: 'gps', accuracy: 12 }), { lat: -34.123457, lng: -58.3, source: 'gps', accuracy: 12 });
  assert.throws(() => core.normalizePoint({ lat: '0', lng: 0, source: 'gps', accuracy: 0 }));
  assert.throws(() => core.normalizePoint({ lat: 91, lng: 0, source: 'manual', accuracy: null }));
});
test('offline sync retains the immutable local document and can retry', async () => {
  const f = fixture(), row = await f.repo.create(scope, form), key = [...f.storage.keys()].find((key) => key.includes(':document:')), raw = f.storage.get(key);
  f.setOffline(true); await assert.rejects(f.repo.sync(scope)); assert.equal((await f.repo.get(scope, row.id)).synced, false);
  f.setOffline(false); await f.repo.sync(scope); assert.equal((await f.repo.get(scope, row.id)).synced, true);
  assert.equal(f.storage.get(key), raw); assert.equal(f.remote.size, 1);
});
test('concurrent sync requests coalesce and do not insert twice', async () => {
  const f = fixture(); await f.repo.create(scope, form);
  await Promise.all([f.repo.sync(scope), f.repo.sync(scope), f.repo.sync(scope)]); assert.equal(f.inserts(), 1);
});
test('interrupted metadata writes recover from the durable document', async () => {
  const f = fixture(); f.setIndexFailure(true); const saved = await f.repo.create(scope, form);
  f.setIndexFailure(false); assert.equal((await f.repo.local(scope))[0].id, saved.id); await f.repo.sync(scope);
  assert.equal((await f.repo.get(scope, saved.id)).synced, true);
});
test('account and country namespaces never share local documents', async () => {
  const f = fixture(); await f.repo.create(scope, form);
  assert.deepEqual(await f.repo.local({ owner: other, countryCode: 'AR' }), []);
  assert.deepEqual(await f.repo.local({ owner, countryCode: 'UY' }), []);
});
test('a changed session cannot upload or mark another account version synced', async () => {
  const f = fixture(); const saved = await f.repo.create(scope, form); f.setSession(other);
  await assert.rejects(f.repo.sync(scope)); assert.equal(f.remote.size, 0); assert.equal((await f.repo.get(scope, saved.id)).synced, false);
});
test('tampered document is preserved but not synchronized', async () => {
  const f = fixture(); await f.repo.create(scope, form); const key = [...f.storage.keys()].find((key) => key.includes(':document:'));
  const row = JSON.parse(f.storage.get(key)); row.document.draft.name = 'Alterado'; const raw = JSON.stringify(row); f.storage.set(key, raw);
  await assert.rejects(f.repo.sync(scope)); assert.equal(f.storage.get(key), raw); assert.equal(f.remote.size, 0);
});
test('opened cloud versions are verified and cached for offline access', async () => {
  const f = fixture(), row = await f.repo.create(scope, form); await f.repo.sync(scope); f.storage.clear();
  assert.equal((await f.repo.get(scope, row.id)).synced, true); f.remote.clear();
  assert.equal((await f.repo.get(scope, row.id)).id, row.id);
});
test('a cloud document from another account cannot be cached', async () => {
  const f = fixture(), row = await f.repo.create(scope, form); await f.repo.sync(scope); f.storage.clear(); f.remote.get(row.id).owner = other;
  await assert.rejects(f.repo.get(scope, row.id)); assert.equal(f.storage.size, 0);
});
test('JSONB key reordering preserves web version identity and establishes an independent device checksum', async () => {
  const f = fixture(), row = await f.repo.create(scope, form); await f.repo.sync(scope); f.storage.clear();
  const remote = f.remote.get(row.id), doc = remote.document;
  remote.document = { auxiliary: doc.auxiliary, draft: doc.draft, version: 1 };
  assert.notEqual(await digest(JSON.stringify(remote.document)), remote.digest);
  const cached = await f.repo.get(scope, row.id); assert.equal(cached.digest, row.digest);
  assert.equal((await f.repo.get(scope, row.id)).id, row.id);
  const key = [...f.storage.keys()].find((key) => key.includes(':document:')), raw = JSON.parse(f.storage.get(key));
  raw.document.draft.name = 'Alterado'; f.storage.set(key, JSON.stringify(raw));
  await assert.rejects(f.repo.get(scope, row.id));
});
test('the web destination is project-filtered, HTTPS, allowlisted and contains no session token', async () => {
  const f = fixture(), row = await f.repo.create(scope, form), url = new URL(core.projectWebUrl(row));
  assert.equal(url.searchParams.get('proyecto'), row.projectKey); assert.equal(url.searchParams.get('editor'), 'plano');
  assert.equal(url.searchParams.get('pais'), 'AR'); assert.equal(url.searchParams.has('access_token'), false);
  assert.throws(() => core.projectWebUrl(row, 'https://evil.example'));
  assert.throws(() => core.projectWebUrl(row, 'http://www.urbanfix.com.ar'));
});
test('grouping retains latest snapshots and cloud sync confirmation', async () => {
  const f = fixture(), row = core.metadata(await f.repo.create(scope, form));
  assert.equal(core.mergeProjects([row], [{ ...row, synced: true }])[0].synced, true);
  assert.equal(core.mergeProjects([{ ...row, id: randomUUID(), capturedAt: '2027-01-01T00:00:00.000Z' }], [row]).length, 1);
});

test('editing appends a recoverable version without changing the original snapshot', async () => {
  const f = fixture(), original = await f.repo.create(scope, form);
  const raw = f.storage.get([...f.storage.keys()].find((key) => key.endsWith(`document:${original.id}`)));
  const document = structuredClone(original.document); document.draft.name = 'Casa editada';
  document.auxiliary[`:${original.projectKey}:material-selections`] = JSON.stringify({ version: 1, values: {} });
  const next = await f.repo.revise(scope, original, document);
  assert.notEqual(next.id, original.id); assert.equal(next.projectKey, original.projectKey);
  assert.equal(next.synced, false); assert.equal(next.digest, await digest(JSON.stringify(document)));
  assert.equal(f.storage.get([...f.storage.keys()].find((key) => key.endsWith(`document:${original.id}`))), raw);
  f.setOffline(true); await assert.rejects(f.repo.sync(scope)); assert.equal((await f.repo.local(scope)).length, 2);
  f.setOffline(false); await f.repo.sync(scope); assert.equal(f.remote.size, 2);
});

test('editing rejects another project, country, account or unrelated auxiliary data', async () => {
  const f = fixture(), original = await f.repo.create(scope, form);
  const otherProject = structuredClone(original.document); otherProject.draft.id = randomUUID();
  await assert.rejects(f.repo.revise(scope, original, otherProject));
  const country = structuredClone(original.document); country.draft.projectInfo.countryCode = 'UY';
  await assert.rejects(f.repo.revise(scope, original, country));
  const auxiliary = structuredClone(original.document); auxiliary.auxiliary[':auth-session'] = 'not allowed';
  await assert.rejects(f.repo.revise(scope, original, auxiliary));
  f.setSession(other); await assert.rejects(f.repo.revise(scope, original, original.document));
  assert.equal((await f.repo.local(scope)).length, 1);
});
test('web edits preserve the native project type and trade when the app reopens the saved version', { skip: !process.env.URBANFIX_WEB_ROOT }, async () => {
  const root = process.env.URBANFIX_WEB_ROOT;
  const { normalizeHistoryDraft } = await import(pathToFileURL(path.join(root, 'src/lib/projectHistoryRecovery.js')));
  const { restoreProjectStorage, projectDocument, projectStorageKey } = await import(pathToFileURL(path.join(root, 'src/lib/projectHistory.js')));
  const { addDrawingWalls, normalizeHouseDrawing } = await import(pathToFileURL(path.join(root, 'src/lib/houseDrawing.js')));
  const { protectDrawingSave } = await import(pathToFileURL(path.join(root, 'src/lib/projectDrawingSave.js')));

  for (const workType of [core.EMPTY_PROJECT_FORM.workType, { kind: 'trade', key: 'jardineria y poda', label: 'Jardinería y poda' }, undefined]) {
    const f = fixture(), browserStorage = new Map();
    const storage = {
      get length() { return browserStorage.size; },
      key: (index) => [...browserStorage.keys()][index],
      getItem: (key) => browserStorage.get(key) ?? null,
      setItem: (key, value) => browserStorage.set(key, value),
      removeItem: (key) => browserStorage.delete(key),
    };
    const fields = workType?.kind === 'trade' ? { width: '', depth: '' } : {};
    const original = await f.repo.create(scope, {
      ...form, ...fields, workType, clientName: 'Prueba', location: 'Pilar',
      siteLocation: { lat: -34.6, lng: -58.38, source: 'manual', accuracy: null },
      clientReference: { contactId: randomUUID(), owner },
    });
    await f.repo.sync(scope);
    const draft = await normalizeHistoryDraft(f.remote.get(original.id), scope);
    assert.deepEqual(draft.projectInfo, original.document.draft.projectInfo);
    assert.equal(draft.settings.lotDepth, workType?.kind === 'trade' ? 10 : 33);
    if (workType) {
      const invalid = { ...draft, projectInfo: { ...draft.projectInfo, workType: { kind: 'trade', key: '../gas', label: 'Gas' } } };
      assert.throws(() => normalizeHouseDrawing(invalid), /Tipo o rubro de proyecto inválido/);
    }
    const storageKey = projectStorageKey('plano', scope);
    restoreProjectStorage(storage, original, scope, draft, null);
    const opened = storage.getItem(storageKey);
    const edited = addDrawingWalls(JSON.parse(opened), [[[0, 0], [4, 0]]]);
    const saved = protectDrawingSave(edited, opened, opened);
    const document = projectDocument(storage, storageKey, saved);
    const webVersion = { ...original, id: randomUUID(), capturedAt: new Date(Date.parse(original.capturedAt) + 1000).toISOString(),
      document, digest: await digest(JSON.stringify(document)), synced: true };
    f.remote.set(webVersion.id, webVersion);

    const latest = core.mergeProjects(await f.repo.local(scope), await f.repo.remote(scope));
    assert.equal(latest[0].id, webVersion.id);
    const reopened = await f.repo.get(scope, latest[0].id);
    assert.deepEqual(reopened.document.draft.projectInfo, original.document.draft.projectInfo);
    assert.equal(reopened.document.draft.walls.length, 1);
    assert.equal(f.remote.get(original.id).document.draft.walls.length, 0);
  }
});

test('restoring a historical version appends a private recoverable copy and keeps every previous snapshot intact', async () => {
  const f = fixture(), first = await f.repo.create(scope, form);
  const document = structuredClone(first.document); document.draft.name = 'Trabajo más reciente';
  const second = await f.repo.revise(scope, first, document), before = new Map(f.storage);
  const restored = await f.repo.restore(scope, core.metadata(first));
  assert.notEqual(restored.id, first.id); assert.notEqual(restored.id, second.id); assert.equal(restored.projectKey, first.projectKey);
  assert.deepEqual(restored.document, first.document); assert.equal(restored.synced, false); assert.match(restored.label, /Restaurado desde/);
  for (const [key,value] of before) assert.equal(f.storage.get(key),value);
  assert.equal((await f.repo.local(scope)).length,3); f.setOffline(true); await assert.rejects(f.repo.sync(scope));
  assert.equal((await f.repo.get(scope,restored.id)).name,first.name);
});

test('restore rejects a mismatched project and a session that changes while copying the document',async()=>{
 const f=fixture(), first=await f.repo.create(scope,form), count=f.storage.size;
 await assert.rejects(f.repo.restore(scope,{...core.metadata(first),projectKey:'another-project'}));assert.equal(f.storage.size,count);
 const originalDigest=f.ports.digest;f.ports.digest=async value=>{const result=await originalDigest(value);f.setSession(other);return result};
 await assert.rejects(f.repo.restore(scope,core.metadata(first)),/sesión cambió/);assert.equal(f.storage.size,count);
});

test('an exported editable copy can be reopened as a new unsynced version without overwriting the original',async()=>{
 const f=fixture(),first=await f.repo.create(scope,form),raw=await core.encodeProjectCopy(first,digest),before=new Map(f.storage);
 const copy=await core.decodeProjectCopy(scope,raw,digest);assert.deepEqual(copy.document,first.document);assert.equal(copy.synced,false);
 const imported=await f.repo.importCopy(scope,raw);assert.notEqual(imported.id,first.id);assert.equal(imported.projectKey,first.projectKey);assert.match(imported.label,/Importado desde copia/);assert.equal(imported.synced,false);
 for(const [key,value] of before)assert.equal(f.storage.get(key),value);
 assert.equal((await f.repo.local(scope)).length,2);
});
test('copy import rejects corruption, other accounts and countries, incompatible versions and conflicting embedded country data',async()=>{
 const f=fixture(),first=await f.repo.create(scope,form),raw=await core.encodeProjectCopy(first,digest),count=f.storage.size;
 const altered=JSON.parse(raw);altered.document.draft.name='Alterado';await assert.rejects(f.repo.importCopy(scope,JSON.stringify(altered)),/cambió|incompleto/);
 await assert.rejects(f.repo.importCopy({owner:other,countryCode:'AR'},raw));
 await assert.rejects(core.decodeProjectCopy({owner,countryCode:'UY'},raw,digest));
 await assert.rejects(f.repo.importCopy(scope,JSON.stringify({...JSON.parse(raw),exportVersion:9})));
 const conflicting=JSON.parse(raw);conflicting.document.draft.countryCode='UY';conflicting.documentDigest=await digest(JSON.stringify(conflicting.document));await assert.rejects(f.repo.importCopy(scope,JSON.stringify(conflicting)),/otra cuenta o país/);
 await assert.rejects(f.repo.importCopy(scope,JSON.stringify({...JSON.parse(raw),projectKey:'another-project'})),/identificador/);
 const unrelated=JSON.parse(raw);unrelated.document.auxiliary={':private-session':'unexpected'};unrelated.documentDigest=await digest(JSON.stringify(unrelated.document));await assert.rejects(f.repo.importCopy(scope,JSON.stringify(unrelated)),/selecciones/);
 await assert.rejects(f.repo.importCopy(scope,'x'.repeat(4_500_001)));assert.equal(f.storage.size,count);
});
test('a cloud copy with reordered JSON keys exports an independent integrity digest that can be imported',async()=>{
 const f=fixture(),first=await f.repo.create(scope,form);await f.repo.sync(scope);f.storage.clear();const remote=f.remote.get(first.id),doc=remote.document;
 remote.document={auxiliary:doc.auxiliary,draft:doc.draft,version:1};const cloud=await f.repo.get(scope,first.id);
 const copy=await core.encodeProjectCopy(cloud,digest);assert.notEqual(JSON.parse(copy).documentDigest,cloud.digest);
 const imported=await f.repo.importCopy(scope,copy);assert.deepEqual(imported.document,cloud.document);assert.equal(imported.synced,false);
});

test('project quote locations use only the worksite and require a matching server acknowledgement',()=>{
 const info={location:' Obra QA ',client_address_lat:-10,client_address_lng:-11,siteLocation:{lat:-34.6,lng:-58.38,source:'manual',accuracy:null}};
 const location=core.projectWorkLocation(info);assert.deepEqual(location,{location_address:'Obra QA',location_lat:-34.6,location_lng:-58.38});
 assert.equal(core.confirmedQuoteLocation({...location},location),true);assert.equal(core.confirmedQuoteLocation({client_address:'Obra QA'},location),false);
 assert.equal(core.confirmedQuoteLocation({...location,location_lat:0},location),false);
 assert.deepEqual(core.projectWorkLocation({location:'Obra sin GPS',client_lat:-10,client_lng:-11}),{location_address:'Obra sin GPS',location_lat:null,location_lng:null});
});
