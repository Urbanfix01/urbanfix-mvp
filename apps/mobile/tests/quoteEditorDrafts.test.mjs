import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const { createQuoteEditorDraftRepository } = await loadMobile('src/services/quoteEditorDrafts.ts', {
  '@react-native-async-storage/async-storage': 'export default {};',
});
const owner = '11111111-1111-4111-8111-111111111111';
const other = '22222222-2222-4222-8222-222222222222';
const example = {
  baseline: 'revision-1',
  savedAt: '2026-11-26T16:00:00Z',
  form: {
    clientName: 'Cliente de prueba', clientAddress: 'Obra 123', workTitle: 'Pintura',
    location: { lat: 0, lng: 0 }, items: [{ id: 'partida', name: 'Pintura', price: 120, quantity: 2, type: 'labor', isActive: true }],
    priceDrafts: { partida: '120,' }, discount: 5, applyTax: false, offerEtaHours: '',
    commercial: { validity: '2', payment: '', advance: '30 %', duration: '', scope: 'Protección', existingTerms: '' },
  },
};

const memoryStorage = () => {
  const values = new Map();
  return {
    getItem: async key => values.get(key) ?? null,
    setItem: async (key, value) => { values.set(key, value); },
    removeItem: async key => { values.delete(key); },
  };
};

test('unsaved quote data survives a reopen and is isolated by account and quote', async () => {
  const storage = memoryStorage();
  const drafts = createQuoteEditorDraftRepository(storage);
  await drafts.write(owner, 'new', example);
  assert.deepEqual(await createQuoteEditorDraftRepository(storage).read(owner, 'new'), example);
  assert.equal(await drafts.read(owner, 'quote:123'), null);
  assert.equal(await drafts.read(other, 'new'), null);
  await drafts.remove(other, 'new');
  assert.deepEqual(await drafts.read(owner, 'new'), example);
});

test('an explicit save clears even a draft write still in progress', async () => {
  const storage = memoryStorage();
  let finish;
  const waitForWrite = new Promise(resolve => { finish = resolve; });
  const drafts = createQuoteEditorDraftRepository({
    ...storage,
    setItem: async (key, value) => { await waitForWrite; await storage.setItem(key, value); },
  });
  const writing = drafts.write(owner, 'new', example);
  const clearing = drafts.remove(owner, 'new');
  const reading = drafts.read(owner, 'new');
  finish();
  await Promise.all([writing, clearing]);
  assert.equal(await reading, null);
});
