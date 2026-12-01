import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const { materialReferences, matchesCatalogRubro, matchesPipeType } = await loadMobile('src/materials/materialReferences.ts');
const { formatPipeMeasure, pipeMeasureFields, pipeTypeOptions } = await loadMobile('src/materials/plumbingMaterials.ts');
const findMaterial = name => {
  const material = materialReferences.find(item => item.name === name);
  assert.ok(material, name);
  return material;
};
const fieldsFor = name => {
  const { pipeType, variants } = findMaterial(name).materialReference;
  assert.ok(pipeType, name);
  return pipeMeasureFields(pipeType, name, variants);
};

test('pipe filters distinguish pipe systems and also find priced rows with explicit material bindings', () => {
  for (const { key } of pipeTypeOptions) {
    assert.ok(materialReferences.some(item => matchesPipeType(item, key)), key);
  }
  const pressure = findMaterial('Codo de PVC a presión');
  const drainage = findMaterial('Codo sanitario PVC de 90 grados');
  assert.ok(matchesPipeType(pressure, 'pressure'));
  assert.ok(matchesPipeType(drainage, 'glued'));
  assert.equal(matchesPipeType(drainage, 'pressure'), false);
  assert.equal(matchesPipeType(findMaterial('Codo sanitario con junta de 45 grados'), 'glued'), false);
  assert.equal(matchesPipeType(findMaterial('Llave de paso para gas'), 'valves'), false);
  const priced = { type: 'material', source_ref: 'cifras-367-2026-10:material:valve-13' };
  assert.ok(matchesPipeType(priced, 'valves'));
  assert.ok(matchesCatalogRubro(priced, 'plomeria'));
  assert.equal(matchesPipeType({ ...priced, source_ref: 'unknown' }, 'valves'), false);
});

test('the selector preserves the order, units and number of connector measurements', () => {
  const equalTee = fieldsFor('Tee PP-R');
  assert.equal(equalTee.length, 1);
  assert.ok(equalTee[0].options.includes('25 mm'));
  assert.equal(formatPipeMeasure(equalTee, ['25 mm']), '25 mm');

  const tee = fieldsFor('Tee reducida PP-R');
  assert.deepEqual(tee.map(field => field.label), ['Boca 1', 'Derivación', 'Boca 2']);
  assert.equal(formatPipeMeasure(tee, ['32 mm', '25 mm', '32 mm']), '32 × 25 × 32 mm');
  assert.equal(formatPipeMeasure(tee, ['32 mm', '25 mm']), '');
  assert.equal(fieldsFor('Tee para PEX o multicapa').length, 3);

  const adapter = fieldsFor('Adaptador PP-R con rosca macho');
  assert.ok(adapter[0].options.includes('20 mm'));
  assert.ok(adapter[1].options.includes('1/2″'));
  assert.equal(formatPipeMeasure(adapter, ['20 mm', '1/2″']), '20 mm × 1/2″');
  assert.equal(formatPipeMeasure(fieldsFor('Llave de paso'), ['DN 50']), 'DN 50');
  assert.equal(formatPipeMeasure(fieldsFor('Llave de paso'), ['50']), '');
});
