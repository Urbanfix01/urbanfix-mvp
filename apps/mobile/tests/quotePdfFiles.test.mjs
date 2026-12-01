import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const file = { filename: 'UrbanFix-Presupuesto-UF-0001.pdf', base64: Buffer.from('%PDF-1.3\nlocal').toString('base64') };
const { fetchQuotePdf, exportQuotePdf } = await loadMobile('src/services/quotePdfFiles.ts', {
  'react-native': `export const Platform={get OS(){return globalThis.__quotePdf.os}};`,
  '../api/workflows': `export async function workflowRequest(...args){const f=globalThis.__quotePdf;f.calls.push(['request',...args]);return f.response};`,
  'expo-crypto': `export const randomUUID=()=>'fixture';`,
  'expo-sharing': `export const isAvailableAsync=async()=>true,shareAsync=async (...args)=>globalThis.__quotePdf.calls.push(['share',...args]);`,
  'expo-file-system/legacy': `
    const f=()=>globalThis.__quotePdf;
    export const EncodingType={Base64:'base64'},cacheDirectory='file:///cache/';
    export const makeDirectoryAsync=async uri=>f().calls.push(['mkdir',uri]),deleteAsync=async uri=>f().calls.push(['delete',uri]);
    export const writeAsStringAsync=async (...args)=>f().calls.push(['write',...args]);
    export const StorageAccessFramework={
      requestDirectoryPermissionsAsync:async()=>({granted:f().granted,directoryUri:'content://folder'}),
      createFileAsync:async (...args)=>{f().calls.push(['create',...args]);return 'content://saved-pdf'},
      writeAsStringAsync:async (...args)=>{f().calls.push(['save',...args]);if(f().failWrite)throw Error('No se guardó')},
    };
  `,
});

const setup = os => globalThis.__quotePdf = { os, calls: [], granted: true, response: { ...file, quote_id: 'quote', mime_type: 'application/pdf' } };
const current = async () => {};

test('requests the saved PDF for the active quote and validates the server reply', async () => {
  const fixture = setup('ios');
  assert.deepEqual(await fetchQuotePdf('owner', 'quote'), file);
  assert.deepEqual(fixture.calls[0], ['request', { owner: 'owner' }, 'quote-workflow', { action: 'download_quote_pdf', data: { quote_id: 'quote' } }]);
  fixture.response.quote_id = 'other';
  await assert.rejects(fetchQuotePdf('owner', 'quote'), /comprobar/);
  fixture.response.quote_id = 'quote';
  fixture.response.filename = '../quote.pdf';
  await assert.rejects(fetchQuotePdf('owner', 'quote'), /comprobar/);
});

test('opens the native chooser with a PDF file on Android and iPhone', async () => {
  for (const os of ['android', 'ios']) {
    const fixture = setup(os);
    assert.equal(await exportQuotePdf(file, 'share', current), 'options-opened');
    const uri = 'file:///cache/urbanfix-quote-fixture/' + file.filename;
    assert.deepEqual(fixture.calls[1], ['write', uri, file.base64, { encoding: 'base64' }]);
    assert.deepEqual(fixture.calls[2], ['share', uri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: 'Compartir PDF del presupuesto' }]);
  }
  const fixture = setup('ios');
  await exportQuotePdf(file, 'download', current);
  assert.equal(fixture.calls[2][2].dialogTitle, 'Guardar PDF');
});

test('Android saves in the selected folder and removes an incomplete file after an error', async () => {
  const fixture = setup('android');
  fixture.granted = false;
  assert.equal(await exportQuotePdf(file, 'download', current), 'cancelled');
  assert.deepEqual(fixture.calls, []);
  fixture.granted = true;
  assert.equal(await exportQuotePdf(file, 'download', current), 'downloaded');
  assert.deepEqual(fixture.calls[0], ['create', 'content://folder', 'UrbanFix-Presupuesto-UF-0001', 'application/pdf']);
  fixture.failWrite = true;
  await assert.rejects(exportQuotePdf(file, 'download', current), /No se guardó/);
  assert.deepEqual(fixture.calls.at(-1), ['delete', 'content://saved-pdf']);
});

test('an account change before opening the chooser prevents the attachment from being shared', async () => {
  const fixture = setup('ios');
  let checks = 0;
  await assert.rejects(exportQuotePdf(file, 'share', async () => {
    if (++checks === 3) throw new Error('Cambió la cuenta');
  }), /Cambió la cuenta/);
  assert.ok(!fixture.calls.some(([name]) => name === 'share'));
  assert.equal(fixture.calls.at(-1)[0], 'delete');
});
