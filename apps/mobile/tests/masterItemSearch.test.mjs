import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const { createMasterItemSearch, formatMasterItemTechnicalNotes } = await loadMobile('src/utils/masterItems.ts');
const { catalogRubros, resolveMasterRubro, buildMasterRubroOptions, matchesMasterRubro, matchesRubroOption, plumbingSubrubro } = await loadMobile('src/utils/rubros.ts');
const fixture = JSON.parse(await readFile(new URL('./fixtures/master-labor-2026-10-20.json', import.meta.url), 'utf8'));
const refrigeration = fixture.filter(item => item.source_ref === 'mo_rubro_refrigeracion');

test('air conditioning searches include the whole refrigeration rubric and prioritize a direct title match', () => {
  const exact = { name: 'Instalación de aire acondicionado de ventana' };
  const split = { name: 'Montaje de equipo split' };
  const serverRubric = { name: 'Cambio de compresor', rubro: 'REFRIGERACION' };
  const unrelated = { name: 'Pintura exterior en Buenos Aires', rubro: 'PINTURAS' };
  const find = createMasterItemSearch([unrelated, ...refrigeration, split, serverRubric, exact]);

  for (const query of ['aire acondicionado', 'A. Acond.', 'aires acondicionados', 'refrigeración y aire acondicionado', 'climatizacion', 'precio de aire acondicionado']) {
    const results = find(query);
    assert.equal(results.length, refrigeration.length + 3, query);
    assert.ok(refrigeration.every(item => results.includes(item)), query);
    assert.ok(!results.includes(unrelated), query);
  }
  assert.equal(find('aire acondicionado')[0], exact);
});

test('search retains distinguishing words when expanding a rubric', () => {
  const unrelated = { name: 'Recambio de capacitor de motor', source_ref: 'electricidad' };
  const find = createMasterItemSearch([unrelated, ...refrigeration]);

  assert.deepEqual(find('capacitor de aire acondicionado').map(item => item.name), ['Recambio de capacitor']);
  assert.deepEqual(find('aire acondicionado carga R410A').map(item => item.name), ['Reparación fuga + carga R410a']);
  assert.deepEqual(find('mantenimiento con desinst aire acondicionado').map(item => item.name), ['Mantenimiento split (con desinst.)']);
  assert.ok(find('instalar aire acondicionado').some(item => item.name.startsWith('Instalación estándar')));
  assert.ok(find('instalar aire acondicionado').every(item => !item.name.startsWith('Desinstalación')));
});

test('the shared search handles common rubric names, technical terms and accents', () => {
  const plumbing = { name: 'Colocación de canilla', source_ref: 'mo_rubro_sanitarios' };
  const electrical = { name: 'Recambio de tablero', category: 'Instalaciones eléctricas' };
  const drywall = { name: 'Colocación de tabique drywall', unit: 'm2' };
  const corrosion = { name: 'Esmalte de terminación', technical_notes: 'Aplicar sobre imprimación anticorrosiva.' };
  const items = [plumbing, electrical, drywall, corrosion];
  const find = createMasterItemSearch(items);

  assert.deepEqual(find(''), items);
  assert.deepEqual(find('fontanero'), [plumbing]);
  assert.deepEqual(find('electricista'), [electrical]);
  assert.deepEqual(find('colocar placas de yeso'), [drywall]);
  assert.deepEqual(find('imprimacion anticorrosiva'), [corrosion]);
  assert.deepEqual(find('baldosa'), []);
});

test('all catalog rubrics can find items by their rubric even with unrelated item names', () => {
  const items = catalogRubros.map(rubro => ({ name: 'Partida de prueba', rubro: rubro.label }));
  const find = createMasterItemSearch(items);
  for (const item of items) {
    assert.ok(find(item.rubro).includes(item), item.rubro);
  }
  for (const item of fixture.filter(row => row.source_ref.startsWith('mo_rubro_') && row.source_ref !== 'mo_rubro_varios')) {
    assert.notEqual(resolveMasterRubro(item), 'general', item.source_ref);
  }
});

test('common trades match without exposing the corresponding source codes', () => {
  const painting = { name: 'Terminación interior de muros', source_ref: 'mo_rubro_pinturas' };
  const electrical = { name: 'Colocación de boca', source_ref: 'aaieric_electricidad_2026_07' };
  const plumbing = { name: 'Colocación de monocomando', rubro: 'SANITARIOS' };
  const items = [painting, electrical, plumbing];
  const find = createMasterItemSearch(items);
  assert.deepEqual(find('pintor'), [painting]);
  assert.deepEqual(find('electricista'), [electrical]);
  assert.deepEqual(find('plomero'), [plumbing]);
  assert.deepEqual(find('aaieric'), []);
  assert.deepEqual(buildMasterRubroOptions(items).map(rubro => rubro.label), ['Electricidad', 'Plomería', 'Pintura']);
  const drainage = { name: 'Desagüe de obra', source_ref: 'mo_rubro_cloaca_pluvial_ventilacion' };
  assert.deepEqual([...items, drainage].filter(item => matchesMasterRubro(item, 'plomeria')), [plumbing, drainage]);
  assert.deepEqual(items.filter(item => matchesMasterRubro(item, 'sanitarios')), [plumbing]);
});

test('grouped plumbing covers all catalog specialties while retaining their search terms and saved filters', () => {
  const relevant = fixture.filter(item => ['mo_rubro_sanitarios', 'mo_rubro_cloaca_pluvial_ventilacion'].includes(item.source_ref));
  const stormwater = { name: 'Bajada al patio', rubro: 'Pluviales' };
  const fire = { name: 'Boca de incendio', rubro: 'AGUA/INCENDIO' };
  const ventilation = { name: 'Montaje de extractor', rubro: 'VENTILACION' };
  const items = [...relevant, stormwater, fire, ventilation];
  assert.deepEqual(buildMasterRubroOptions(items).map(option => option.label), ['Plomería', 'Agua e incendio', 'Ventilación']);
  assert.deepEqual(items.filter(item => matchesMasterRubro(item, 'plomeria')), [...relevant, stormwater]);
  assert.ok(matchesMasterRubro(stormwater, 'pluvial'));
  assert.ok(createMasterItemSearch(items)('pluvial').includes(stormwater));
  for (const alias of ['agua y cloaca', 'sanitarios', 'pluviales', 'fontanería']) {
    assert.ok(matchesRubroOption('plomeria', alias), alias);
  }
  assert.ok(!matchesRubroOption('plomeria', 'incendio'));
});

test('General and Varios share a visible option and both keep their labor references', () => {
  const generic = { name: 'Tarea de apoyo', category: 'Varios', rubro: 'VARIOS' };
  const other = { name: 'Movimiento de mobiliario', category: 'General' };
  assert.deepEqual(buildMasterRubroOptions([generic, other]), [{ key: 'general', label: 'General' }]);
  assert.ok(matchesRubroOption('general', 'varios'));
  assert.ok(matchesMasterRubro(generic, 'general'));
  assert.ok(matchesMasterRubro(other, 'general'));
});

test('plumbing subrubrics distinguish fixtures, water and sewer work, and explicitly pluvial tasks', () => {
  const cases = [
    [{ name: 'Instalación de bañera', category: 'Cloacas', rubro: 'SANITARIOS' }, 'sanitarios'],
    [{ name: 'Cambio cartucho monocomando', category: 'Griferías', rubro: 'SANITARIOS' }, 'sanitarios'],
    [{ name: 'Cámara de Inspección H°A° 60x60 cm', category: 'CLOACA, PLUVIAL, VENTILACION' }, 'agua y cloaca'],
    [{ name: 'Instalación agua fría/caliente (baño+cocina+lavadero)', category: 'Agua (Termofusión)' }, 'agua y cloaca'],
    [{ name: 'Bajada pluvial exterior Ø 110', category: 'Desagües', rubro: 'SANITARIOS' }, 'pluvial'],
    [{ name: 'Destranque de pluviales', category: 'Destapaciones', rubro: 'VARIOS' }, 'pluvial'],
    [{ name: 'Montaje de rejilla', category: 'Instalación pluvial' }, 'pluvial'],
  ];
  for (const [item, expected] of cases) assert.equal(plumbingSubrubro(item), expected, item.name);
});

test('a specific coating search keeps the requested product instead of every item in its rubric', () => {
  const latex = { name: 'Terminación con látex', rubro: 'PINTURAS' };
  const enamel = { name: 'Aplicación de esmalte', rubro: 'PINTURAS' };
  const find = createMasterItemSearch([enamel, latex]);
  assert.deepEqual(find('pintura latex'), [latex]);
});

test('the mobile filters keep the official web rubrics and include the Medianeras cross-catalog selection', () => {
  const foundation = { name: 'Zapata corrida', rubro: 'ESTRUCTURAS', isMedianera: true };
  const ventilation = { name: 'Montaje de extractor', rubro: 'VENTILACION', category: 'Electricidad' };
  const tiles = { name: 'Baldosas de cemento', rubro: 'PISOS' };
  const coating = { name: 'Revestimiento cerámico', rubro: 'REVESTIMIENTOS' };
  const items = [foundation, ventilation, tiles, coating];
  const filter = key => items.filter(item => matchesMasterRubro(item, key));
  const find = createMasterItemSearch(items);

  assert.deepEqual(filter('estructuras de hormigon'), [foundation]);
  assert.deepEqual(filter('medianeras'), [foundation]);
  assert.deepEqual(filter('ventilacion'), [ventilation]);
  assert.deepEqual(filter('electricidad'), []);
  assert.deepEqual(filter('pisos'), [tiles]);
  assert.deepEqual(filter('revestimientos'), [coating]);
  assert.deepEqual(filter('pisos y revestimientos'), [tiles, coating]);
  assert.deepEqual(buildMasterRubroOptions(items).map(option => option.label),
    ['Pisos y revestimientos', 'Estructuras de hormigón', 'Medianeras', 'Ventilación']);
  assert.deepEqual(find('medianeras zapata'), [foundation]);
  assert.ok(buildMasterRubroOptions(items).some(({ label }) => label === 'Medianeras'));
});

test('specifications preserve technical conditions and omit source lines', () => {
  const technical = 'Incluye fijación.\nNo incluye materiales.\nIVA excluido.';
  const raw = 'CIFRAS 367 - Octubre 2026, página PDF 52 / impresa 61.\n'
    + technical + '\nFuente del precio: publicación de ejemplo\nhttps://example.invalid/documento';
  assert.equal(formatMasterItemTechnicalNotes(raw), technical);
  assert.equal(formatMasterItemTechnicalNotes('Fuente: tabla de ejemplo'), '');
});
