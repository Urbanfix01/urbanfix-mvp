import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { useJobCalculator } = await loadMobile('src/hooks/useJobCalculator.ts');
const { quoteLineCents } = await loadMobile('src/utils/jobItems.ts');
const { catalogQuoteDraft, previewCatalogBatch } = await loadMobile('src/utils/quoteCatalogBatch.ts');
const { CAGP_LABOR_ITEMS } = await loadMobile('src/services/cagpLaborReference.ts');

const first = { id: 'b1111111-1111-4111-8111-111111111111', type: 'labor', name: 'Montaje de calefactor QA', suggested_price: 60000, unit: 'unidad', source_ref: 'Prueba' };
const pick = item => catalogQuoteDraft({ source: 'catalog', item }, 'labor', item.id);
const edit = (entry, quantityText, priceText) => ({ ...entry, quantityText, priceText });

test('batch adds exact edited values and preserves reference provenance and existing rates', async () => {
  const reference = CAGP_LABOR_ITEMS[0];
  const firstPick = edit(pick(first), '2', '71.000,50');
  const secondPick = edit(catalogQuoteDraft({ source: 'cagp', item: reference }, 'labor', reference.id), '1,5', '75000.25');
  let calculator;
  function Fixture() { calculator = useJobCalculator(); return null; }
  let tree;
  await act(() => { tree = create(React.createElement(Fixture)); });
  try {
    const batch = previewCatalogBatch([firstPick, secondPick]);
    assert.deepEqual(batch.rows.map(row => row.cents), [14200100, 11250038]);
    assert.equal(batch.totalCents, 25450138);
    assert.equal(calculator.items.length, 0);
    await act(() => calculator.addItems(batch.lines));
    assert.deepEqual(calculator.items.map(line => [line.quantity, line.price]), [[2, 71000.5], [1.5, 75000.25]]);
    assert.equal(calculator.items[0].masterItemId, first.id);
    assert.equal(calculator.items[0].metadata.price_kind, 'own');
    assert.equal(calculator.items[1].masterItemId, null);
    assert.equal(calculator.items[1].metadata.cagp_reference.original_price, reference.suggested_price);
    assert.equal(calculator.items[1].metadata.price_kind, 'own');

    const extra = previewCatalogBatch([edit(pick(first), '0,25', '71000.50')], calculator.items);
    assert.equal(extra.totalCents, 1775013);
    await act(() => calculator.addItems(extra.lines));
    assert.equal(calculator.items.length, 2);
    assert.equal(calculator.items[0].quantity, 2.25);
    assert.equal(calculator.items.reduce((sum, item) => sum + quoteLineCents(item.price, item.quantity), 0),
      batch.totalCents + extra.totalCents);

    const differentRate = previewCatalogBatch([edit(pick(first), '1', '0')], calculator.items);
    assert.equal(differentRate.totalCents, 0);
    await act(() => calculator.addItems(differentRate.lines));
    assert.deepEqual(calculator.items.map(line => line.price), [71000.5, 75000.25, 0]);
    assert.equal(new Set(calculator.items.map(item => item.id)).size, 3);
  } finally {
    await act(() => tree.unmount());
  }
});

test('invalid or empty inputs keep the total pending until the whole selection is valid', () => {
  for (const [quantity, price] of [['0', '10'], ['1', ''], ['1,001', '20'], ['1', '-1'], ['2', '99999999']]) {
    const batch = previewCatalogBatch([edit(pick(first), quantity, price)]);
    assert.equal(batch.totalCents, null);
    assert.ok(batch.rows[0].error);
  }
  const zero = previewCatalogBatch([edit(pick(first), '1', '0')]);
  assert.equal(zero.totalCents, 0);
  assert.equal(zero.lines[0].price, 0);
});


const ReactNodes = "import React from 'react'; ";
const stub = name => "props => React.createElement('" + name + "', props, props.children)";
const uiMocks = {
  'react-native': ReactNodes + ['View', 'Text', 'Modal', 'TouchableOpacity', 'TextInput', 'ActivityIndicator', 'KeyboardAvoidingView']
    .map(name => 'export const ' + name + ' = ' + stub(name) + ';').join('\n') +
    "export const StyleSheet = { create: x => x }; export const Platform = { OS: 'android' }; export const Keyboard = { dismiss() {} };" +
    "export const FlatList = ({ data, renderItem }) => React.createElement('FlatList', null, data.map(item => React.createElement(React.Fragment, {key: item.id}, renderItem({item}))));",
  'react-native-safe-area-context': ReactNodes + 'export const SafeAreaView = ' + stub('SafeAreaView') + ';',
  '@expo/vector-icons': 'export const Ionicons = () => null;',
  '../molecules/ScreenHeader': 'export const ScreenHeader = () => null; export const HeaderIconButton = () => null;',
  '../molecules/ItemSpecifications': 'export const ItemSpecifications = () => null;',
  '../molecules/CatalogControls': ReactNodes +
    'export const CatalogFilterButton = () => null; export const CatalogFilterChips = () => null; export const CatalogSearchBar = ' + stub('CatalogSearchBar') + ';',
  '../molecules/CagpCatalogFilter': ReactNodes + 'export const CagpCatalogFilter = ' + stub('CagpCatalogFilter') + ';',
  './CatalogFilterSheet': "export const ALL_CATALOG_FILTERS = { rubro: 'all', pipeType: 'all' }; export const CatalogFilterSheet = () => null;",
  '../molecules/PipeMeasurePicker': 'export const PipeMeasurePicker = () => null;',
  '../../navigation/BrandScreenScroll': ReactNodes +
    'export const BrandScreenScrollProvider = ({ children }) => children; export const BrandScrollView = ' + stub('BrandScrollView') + '; export const useBrandScrollProps = () => () => ({});',
  '../../hooks/useCatalog': 'export const useMasterItems = () => ({ data: [' + JSON.stringify(first) + '] });',
  '../../materials/MaterialRenderImage': 'export default () => null;',
  '../../materials/useCatalogRenders': 'export const useCatalogRenders = () => ({ previews: new Map() });',
  '../molecules/ScreenTitle': 'export const ScreenTitle = () => null;',
};
const { default: ItemSelector } = await loadMobile('src/components/organisms/ItemSelector.tsx', uiMocks);

test('Android picker preserves selections across search and reviews edited prices before one batch add', async () => {
  const second = CAGP_LABOR_ITEMS[0];
  const added = [];
  let tree;
  await act(() => { tree = create(React.createElement(ItemSelector, {
    visible: true, filterType: 'labor', onClose: () => {},
    onSelect: () => assert.fail('Catalog items must wait for confirmation'),
    onAddBatch: lines => added.push(lines),
  })); });
  const read = (type, label) => tree.root.findAllByType(type).find(node => node.props.accessibilityLabel === label);
  const press = label => act(() => read('TouchableOpacity', label).props.onPress());
  const click = title => tree.root.findAllByType('TouchableOpacity').find(node =>
    node.findAllByType('Text').some(text => [].concat(text.props.children).join('') === title));
  const text = () => tree.root.findAllByType('Text').map(node => [].concat(node.props.children).join('')).join(' ');
  const change = (label, value) => act(() => read('TextInput', label).props.onChangeText(value));
  try {
    await press('Elegir ' + first.name);
    await act(() => tree.root.findByType('CatalogSearchBar').props.onChange(second.name));
    await press('Elegir ' + second.name);
    assert.equal(added.length, 0);
    await act(() => click('Revisar 2 partidas').props.onPress());
    await change('Cantidad de ' + first.name, '2');
    await change('Precio unitario de ' + first.name, '71000,50');
    await change('Cantidad de ' + second.name, '1,5');
    await change('Precio unitario de ' + second.name, '');
    assert.equal(click('Agregar 2 partidas').props.disabled, true);
    await change('Precio unitario de ' + second.name, '75000,25');
    assert.match(text(), /254\.501,38/);
    await act(() => {
      const confirm = click('Agregar 2 partidas').props.onPress;
      confirm();
      confirm();
    });
    assert.equal(added.length, 1);
    assert.deepEqual(added[0].map(line => [line.name, line.quantity, line.price]), [
      [first.name, 2, 71000.5], [second.name, 1.5, 75000.25],
    ]);
  } finally {
    await act(() => tree.unmount());
  }
});
