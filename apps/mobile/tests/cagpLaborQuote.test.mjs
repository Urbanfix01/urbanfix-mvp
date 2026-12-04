import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

const { CAGP_LABOR_ITEMS, cagpLaborBudgetLine } = await loadMobile('src/services/cagpLaborReference.ts');
const CAGP_GAS_ITEMS = CAGP_LABOR_ITEMS.filter(item => item.cagpReference.group === 'gas');
const { useJobCalculator } = await loadMobile('src/hooks/useJobCalculator.ts');
const { createMasterItemSearch } = await loadMobile('src/utils/masterItems.ts');
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test('the CAGP plan is searchable as gas labor and keeps its 47 exact amounts', () => {
  assert.equal(CAGP_GAS_ITEMS.length, 47);
  assert.equal(new Set(CAGP_GAS_ITEMS.map(item => item.id)).size, 47);
  assert.equal(CAGP_GAS_ITEMS.reduce((sum, item) => sum + Math.round(item.suggested_price * 100), 0), 778502627);
  const find = createMasterItemSearch(CAGP_GAS_ITEMS);
  assert.equal(find('cagp').length, 47);
  assert.equal(find('caneria epoxi zanjeado')[0].suggested_price, 64020.37);
  const jornales = find('jornal gasista');
  assert.deepEqual(jornales.map(item => item.suggested_price), [118920.46, 82070.71]);
  assert.ok(jornales.every(item => item.unit === 'jornal'));
});

test('the two additional CAGP rubrics keep their rates, units and source pages', () => {
  assert.equal(new Set(CAGP_LABOR_ITEMS.map(item => item.id)).size, 142);
  for (const [group, count, cents, pages] of [
    ['agua-y-cloaca', 52, 1064349117, [2, 3]],
    ['calefaccion', 43, 911163077, [3, 4]],
  ]) {
    const rows = CAGP_LABOR_ITEMS.filter(item => item.cagpReference.group === group);
    assert.equal(rows.length, count);
    assert.equal(rows.reduce((sum, item) => sum + Math.round(item.suggested_price * 100), 0), cents);
    assert.deepEqual([...new Set(rows.map(item => item.cagpReference.page))], pages);
  }
  const find = createMasterItemSearch(CAGP_LABOR_ITEMS);
  const [drain] = find('desobstruccion desagues horizontales');
  const [floor] = find('piso radiante malla sima');
  assert.deepEqual([drain.suggested_price, drain.unit], [96050.89, 'm']);
  assert.deepEqual([floor.suggested_price, floor.unit], [42687, 'm²']);
  assert.equal(cagpLaborBudgetLine(drain).metadata.cagp_reference.rubro, 'Agua y cloaca');
  assert.equal(cagpLaborBudgetLine(floor).metadata.cagp_reference.rubro, 'Calefacción');
});

test('a selected tariff becomes a priced quote line with provenance and no master item ID', async () => {
  let state;
  function Fixture() {
    state = useJobCalculator();
    return null;
  }
  let tree;
  await act(() => { tree = create(React.createElement(Fixture)); });
  try {
    const [reference] = CAGP_GAS_ITEMS;
    await act(() => state.addItem(cagpLaborBudgetLine(reference)));
    let [line] = state.items;
    assert.equal(line.price, 64020.37);
    assert.equal(line.quantity, 1);
    assert.equal(line.unit, 'metro');
    assert.equal(line.masterItemId, null);
    assert.equal(line.metadata.price_kind, 'reference');
    assert.equal(line.metadata.cagp_reference.original_price, 64020.37);
    assert.match(line.sourceRef, /Noviembre 2026/);
    await act(() => state.addItem(cagpLaborBudgetLine(reference)));
    assert.equal(state.items.length, 1);
    [line] = state.items;
    assert.equal(line.quantity, 2);
    await act(() => state.updateItemPrice(line.id, 70000));
    [line] = state.items;
    assert.equal(line.price, 70000);
    assert.equal(line.metadata.price_kind, 'own');
    assert.equal(line.metadata.cagp_reference.original_price, 64020.37);
    const unspecified = CAGP_GAS_ITEMS.find(item => item.name === 'Instalación de leño');
    const service = cagpLaborBudgetLine(unspecified);
    assert.equal(service.unit, 'servicio');
    assert.equal(service.metadata.cagp_reference.original_unit, null);
  } finally {
    await act(() => tree?.unmount());
  }
});
