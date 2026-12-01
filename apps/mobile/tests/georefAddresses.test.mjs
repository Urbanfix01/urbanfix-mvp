import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const { searchArgentineAddresses } = await loadMobile('src/services/georefAddresses.ts');
const fixtureRows = [
  { nomenclatura: 'Calle 12 456, La Plata, Buenos Aires', localidad: { nombre: 'La Plata' }, provincia: { nombre: 'Buenos Aires' }, ubicacion: { lat: -34.92, lon: -57.95 } },
  { nomenclatura: 'Calle 12 456, Berisso, Buenos Aires', localidad_censal: { nombre: 'Berisso' }, provincia: { nombre: 'Buenos Aires' }, ubicacion: { lat: null, lon: null } },
  { nomenclatura: 'Sin coordenadas utilizables', ubicacion: { lat: 0, lon: 0 } },
];

test('uses official locality/province filters and separates ambiguous results from missing coordinates', async () => {
  const signal = new AbortController().signal;
  const rows = await searchArgentineAddresses(' Calle 12 456 ', { locality: 'La Plata', province: 'Buenos Aires' }, signal, async input => {
    const url = new URL(input);
    assert.equal(url.href.split('?')[0], 'https://apis.datos.gob.ar/georef/api/v2.0/direcciones');
    assert.deepEqual(Object.fromEntries(url.searchParams), { direccion: 'Calle 12 456', max: '5', localidad: 'La Plata', provincia: 'Buenos Aires' });
    return Response.json({ direcciones: [...fixtureRows, fixtureRows[0], { ubicacion: { lat: -34, lon: -58 } }] });
  });
  assert.deepEqual(rows.map(row => [row.city, row.point]), [
    ['La Plata', { lat: -34.92, lng: -57.95 }], ['Berisso', null], ['', null],
  ]);
  await assert.rejects(searchArgentineAddresses('Calle 12 456', {}, signal, async () => new Response(null, { status: 429 })), /Georef/);
});

const { LocationAutocomplete } = await loadMobile('src/components/molecules/LocationAutocomplete.tsx', {
  'react-native': `export const View='View', Text='Text', TextInput='Input', TouchableOpacity='Button', ActivityIndicator='Spinner', StyleSheet={create:styles=>styles};`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  '../../utils/theme': `export const COLORS={brand:'#a54b00',text:'#21002f',textLight:'#6e6670'};`,
  '../../services/georefAddresses': `export const searchArgentineAddresses=(...args)=>globalThis.__georefSearch(...args);`,
});

test('waits for a search and selection, ignores a late result after editing, and keeps typed addresses usable', async () => {
  let finish;
  const calls = [], selected = [];
  globalThis.__georefSearch = (query, scope, signal) => {
    calls.push({ query, scope, signal });
    return new Promise(resolve => { finish = resolve; });
  };
  let tree;
  await act(async () => { tree = create(React.createElement(LocationAutocomplete, { locality: 'La Plata', province: 'Buenos Aires', onLocationSelect: row => selected.push(row) })); });
  const input = () => tree.root.findByType('Input');
  const button = name => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === name || node.findAllByType('Text').some(text => text.props.children === name));
  const row = { id: '1', address: fixtureRows[0].nomenclatura, city: 'La Plata', province: 'Buenos Aires', point: { lat: -34.92, lng: -57.95 } };
  try {
    await act(async () => input().props.onChangeText('Calle 12 456'));
    assert.equal(calls.length, 0);
    assert.equal(input().props.onBlur, undefined);
    await act(async () => button('Buscar dirección').props.onPress());
    await act(async () => input().props.onChangeText('Calle 19 456'));
    assert.equal(calls[0].signal.aborted, true);
    await act(async () => finish([row]));
    assert.equal(button(row.address), undefined);
    await act(async () => input().props.onSubmitEditing());
    await act(async () => finish([row]));
    assert.equal(selected.length, 0);
    await act(async () => button(row.address).props.onPress());
    assert.equal(selected[0].precision, 'approx');
    assert.equal(selected[0].city, 'La Plata');
    await act(async () => input().props.onChangeText('Vieja calle de la obra'));
    await act(async () => button('Usar dirección escrita').props.onPress());
    assert.equal(selected[1].address, 'Vieja calle de la obra');
    assert.equal(selected[1].source, 'manual');
    assert.equal(selected[1].lat, 0);
  } finally {
    await act(async () => tree.unmount());
    delete globalThis.__georefSearch;
  }
});
