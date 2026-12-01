import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const { applyQuoteTemplate, quoteEditorItems, quoteTaxRate, quoteTemplateFromBlueprint, quoteTemplateFromQuote, readQuoteTemplate } =
  await loadMobile('src/utils/quoteReuse.ts');
const measurements = [
  { id: 1, kind: 'surface', length: '2', width: '3', directArea: '', useDirectArea: false },
];
const quote = {
  client_name: 'Cliente anterior', client_address: 'Domicilio anterior', valid_until: '2026-12-31',
  subtotal_amount: 6000, discount_percent: 10, discount_amount: 600, tax_rate: 21, tax_amount: 1134, total_amount: 6534,
  terms: 'Nota anterior\n\nCondiciones comerciales\nAnticipo: 30 %',
  quote_items: [{
    id: 'original', description: 'Pintura', item_type: 'material', unit_price: 1000, quantity: 6,
    unit: 'm2', technical_notes: 'Dos manos', metadata: { surfaceMeasurements: measurements, private: 'Archivo anterior' },
  }],
};

test('a template retains measurable work and pricing without the former client, validity or private metadata', () => {
  const content = quoteTemplateFromQuote(quote);
  assert.deepEqual(content.items[0].surfaceMeasurements, measurements);
  assert.equal(content.items[0].type, 'material');
  assert.equal(content.items[0].technicalNotes, 'Dos manos');
  assert.equal(content.taxRate, 0.21);
  assert.equal(content.commercial.advance, '30 %');
  assert.doesNotMatch(JSON.stringify(content), /anterior|2026-12-31|original/);
  const current = { clientName: 'Cliente nuevo', clientAddress: 'Obra nueva',
    commercial: { validity: '20/12/2026', existingTerms: '' }, items: quoteEditorItems(quote.quote_items) };
  const next = applyQuoteTemplate(current, { id: 'test', name: 'Pintura de interiores', content: readQuoteTemplate(content) });
  assert.equal(next.clientName, current.clientName);
  assert.equal(next.clientAddress, current.clientAddress);
  assert.equal(next.commercial.validity, current.commercial.validity);
  assert.equal(next.workTitle, 'Pintura de interiores');
  assert.notEqual(next.items[0].id, quote.quote_items[0].id);
});

test('quote copies preserve percent and fractional rates from existing quotes', () => {
  assert.equal(quoteTaxRate(quote), 0.21);
  assert.equal(quoteTaxRate({ ...quote, tax_rate: 0.21 }), 0.21);
  assert.equal(quoteTaxRate({ subtotal_amount: 100, tax_rate: 0.5, tax_amount: 0.5 }), 0.005);
});

test('an incomplete catalog model does not turn unavailable parts into free or missing lines', () => {
  const model = quoteTemplateFromBlueprint({ id: 'model', name: 'Modelo', blueprint_components: [
    { quantity: 2, master_items: { id: 'part', name: 'Repuesto disponible', suggested_price: 1200 } },
    { quantity: 1, master_items: { id: 'pending', name: 'Repuesto sin precio', suggested_price: null } },
  ] });
  assert.equal(model.content.items.length, 0);
});
