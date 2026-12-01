import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const owner = '11111111-1111-4111-8111-111111111111';
const mocks = {
  '../navigation/BrandScreenScroll': `export const useBrandScrollProps=()=>props=>props;export const useBrandBottomClearance=()=>0;`,
  'react-native': `import React from 'react';export const ActivityIndicator='Spinner',Modal='Modal',Pressable='Button',ScrollView='ScrollView',Text='Text',TextInput='Input',View='View';export const StyleSheet={create:x=>x};export const FlatList=({data,renderItem,ListHeaderComponent,ListEmptyComponent})=>React.createElement('List',null,ListHeaderComponent,data.length?data.map(item=>React.createElement(React.Fragment,{key:item.id},renderItem({item}))):ListEmptyComponent);`,
  'react-native-safe-area-context': `export const SafeAreaView='SafeAreaView';`,
  '@react-navigation/native': `export const useNavigation=()=>({navigate:(...args)=>globalThis.__projectScreen.actions.push(args)});`,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  '../components/molecules/ScreenHeader': `export const ScreenHeader='Header';`,
  './ProjectSession': `export const useProjectOwner=()=>globalThis.__projectScreen.owner;`,
  './useProjects': `export const useProjects=scope=>{const f=globalThis.__projectScreen;return {...f.result,error:f.countryErrors?.[scope.countryCode] ?? f.result.error,rows:f.result.rows.filter(row=>row.owner===scope.owner&&row.countryCode===scope.countryCode)}};`,
  './useProjectListState': `import {useState} from 'react';export function useProjectListState(){const f=globalThis.__projectScreen;const[entries,setEntries]=useState([]);return {entries,hasSnapshot:true,canManage:true,refresh:async()=>{},change:async(action,selected)=>{f.changes.push([action,selected]);setEntries(previous=>[...previous.filter(row=>!selected.some(item=>item.project_key===row.project_key)),...selected.map(row=>({...row,archived:action==='archive'||(action==='trash'||row.trashed)&&row.archived,trashed:action==='trash'}))]);},...f.management};}`,
};
const { default: Projects } = await loadMobile('src/projects/ProjectsScreen.tsx', mocks);
function fixture() {
  return globalThis.__projectScreen = { owner, actions: [], changes: [], result: {
    rows: [
      { id: 'plan', owner, countryCode: 'AR', name: 'Vivienda Belén', tool: 'plano', projectKey: 'p', synced: false, capturedAt: '2026-11-24T12:00:00Z' },
      { id: 'wall', owner, countryCode: 'AR', name: 'Casa QA', tool: 'casa', projectKey: 'w', synced: true, capturedAt: '2026-11-24T12:00:00Z' },
      { id: 'uy', owner, countryCode: 'UY', name: 'Proyecto Uruguay', tool: 'plano', projectKey: 'uy', synced: true, capturedAt: '2026-11-24T12:00:00Z' },
    ], loading: false, refreshing: false, message: '', error: '', refresh: async () => {},
  } };
}
const render = async () => { let tree; await act(async () => { tree = create(React.createElement(Projects)); }); return tree; };
const close = async tree => { await act(async () => tree.unmount()); };
const button = (tree, title) => tree.root.findAllByType('Button').find(node => node.props.accessibilityLabel === title);
const press = async (tree, title) => { await act(async () => button(tree, title).props.onPress()); };
const content = tree => tree.root.findAllByType('Text').map(node => React.Children.toArray(node.props.children).filter(value => typeof value === 'string' || typeof value === 'number').join('')).join(' ');
const visibleNames = tree => tree.root.findAllByType('Button').map(node=>node.props.accessibilityLabel).filter(label=>label?.startsWith('Abrir proyecto '));
after(() => { delete globalThis.__projectScreen; });

test('projects combine accent-insensitive search and applied filters, with one action to clear both', async () => {
  fixture(); const tree = await render();
  try {
    assert.equal(visibleNames(tree).length, 3);
    await act(async () => tree.root.findByType('Input').props.onChangeText('libre  belen'));
    assert.deepEqual(visibleNames(tree), ['Abrir proyecto Vivienda Belén']);
    await press(tree, 'Filtros de proyectos');
    const wall = tree.root.findAllByType('Button').find(node => node.props.accessibilityRole === 'radio' && node.findAllByType('Text').some(text => text.props.children === 'Casa modelo'));
    assert.ok(wall, 'the existing wall editor must be available');
    await act(async () => wall.props.onPress());
    assert.deepEqual(visibleNames(tree), ['Abrir proyecto Vivienda Belén']);
    await press(tree, 'Ver proyectos');
    assert.deepEqual(visibleNames(tree), []);
    assert.match(content(tree), /Sin proyectos para estos filtros/);
    await press(tree, 'Limpiar filtros'); assert.equal(visibleNames(tree).length, 3);
    assert.equal(tree.root.findByType('Input').props.value, ''); assert.equal(button(tree, 'Limpiar filtros'), undefined);
  } finally { await close(tree); }
});

test('backup filters and sorting keep each project and its history independently accessible', async () => {
  const f = fixture();
  const tree = await render();
  try {
    await press(tree, 'Filtros de proyectos');
    await press(tree, 'Nombre A–Z');
    await press(tree, 'Ver proyectos');
    assert.deepEqual(visibleNames(tree), ['Abrir proyecto Casa QA', 'Abrir proyecto Proyecto Uruguay', 'Abrir proyecto Vivienda Belén']);
    await press(tree, 'Filtros de proyectos');
    await press(tree, 'Respaldo pendiente');
    await press(tree, 'Ver proyectos');
    assert.deepEqual(visibleNames(tree), ['Abrir proyecto Vivienda Belén']);
    await press(tree, 'Abrir proyecto Vivienda Belén');
    await press(tree, 'Historial de Vivienda Belén');
    assert.deepEqual(f.actions, [
      ['ProjectDetail', { row: f.result.rows[0], showVersions: false }],
      ['ProjectDetail', { row: f.result.rows[0], showVersions: true }],
    ]);
  } finally { await close(tree); }
});

test('the list includes both countries, preserves each project scope and opens forms without a country filter', async () => {
  const f = fixture(), tree = await render();
  try {
    assert.equal(button(tree, 'Argentina, ARS'), undefined);
    assert.equal(button(tree, 'Uruguay, UYU'), undefined);
    assert.equal(visibleNames(tree).length, 3);
    await press(tree, 'Abrir proyecto Proyecto Uruguay');
    await press(tree, 'Nuevo proyecto');
    await press(tree, 'Importar copia de proyecto');
    assert.deepEqual(f.actions, [
      ['ProjectDetail', { row: f.result.rows[2], showVersions: false }], ['NewProject'], ['ImportProject'],
    ]);
    f.owner = '22222222-2222-4222-8222-222222222222';
    await act(async () => tree.update(React.createElement(Projects)));
    assert.deepEqual(visibleNames(tree), []);
    assert.match(content(tree), /Todavía no hay proyectos disponibles/);
  } finally { await close(tree); }
});

test('a failed country read leaves available projects visible with an incomplete-history notice', async () => {
  const f = fixture();
  f.result.rows = f.result.rows.filter(row => row.countryCode === 'AR');
  f.countryErrors = { UY: 'Consulta incompleta' };
  const tree = await render();
  try {
    assert.equal(visibleNames(tree).length, 2);
    assert.match(content(tree), /Consulta incompleta/);
  } finally { await close(tree); }
});

test('a failed history read is distinct from an empty account and never claims a successful backup', async () => {
  const f = fixture(); f.result.rows = []; f.result.error = 'Consulta incompleta'; const tree = await render();
  try {
    const output = content(tree); assert.match(output, /No se confirmó el historial completo/);
    assert.doesNotMatch(output, /Todavía no hay proyectos disponibles/); assert.ok(button(tree, 'Reintentar'));
  } finally { await close(tree); }
});

test('projects support confirmed batch archive and trash with recovery to the previous list', async () => {
  const f = fixture(), tree = await render();
  try {
    assert.doesNotMatch(content(tree), /Mis proyectos/);
    await press(tree, 'Seleccionar proyectos');
    await press(tree, 'Seleccionar Vivienda Belén');
    await press(tree, 'Seleccionar Proyecto Uruguay');
    assert.equal(button(tree, 'Seleccionar Vivienda Belén').props.accessibilityState.checked, true);
    await press(tree, 'Archivar');
    await press(tree, 'Cancelar');
    assert.equal(f.changes.length, 0);
    await press(tree, 'Archivar');
    await press(tree, 'Confirmar');
    assert.deepEqual(f.changes[0][1].map(row => row.country_code).sort(), ['AR', 'UY']);
    assert.deepEqual(visibleNames(tree), ['Abrir proyecto Casa QA']);
    await press(tree, 'Archivados');
    assert.equal(visibleNames(tree).length, 2);
    await press(tree, 'Seleccionar proyectos');
    await press(tree, 'Seleccionar Proyecto Uruguay');
    await press(tree, 'Mover a papelera');
    await press(tree, 'Confirmar');
    await press(tree, 'Papelera');
    await press(tree, 'Seleccionar Proyecto Uruguay');
    await press(tree, 'Restaurar');
    await press(tree, 'Confirmar');
    assert.match(content(tree), /La papelera está vacía/);
    await press(tree, 'Archivados');
    assert.equal(visibleNames(tree).length, 2);
    assert.deepEqual(f.actions, []);
  } finally { await close(tree); }
});

test('selection works while project states load or are unavailable, with writes disabled', async () => {
  const f = fixture();
  f.management = { canManage: false, loading: true, hasSnapshot: false };
  const tree = await render();
  try {
    assert.equal(button(tree, 'Seleccionar proyectos').props.disabled, false);
    await press(tree, 'Seleccionar proyectos');
    await press(tree, 'Seleccionar Vivienda Belén');
    assert.equal(button(tree, 'Seleccionar Vivienda Belén').props.accessibilityState.checked, true);
    assert.equal(button(tree, 'Archivar').props.disabled, true);

    f.management = { ...f.management, loading: false, actionNotice: 'Archivo y Papelera todavía no están disponibles en esta vista.' };
    await act(async () => tree.update(React.createElement(Projects)));
    await press(tree, 'Seleccionar Proyecto Uruguay');
    assert.match(content(tree), /2 seleccionados/);
    assert.match(content(tree), /Archivo y Papelera todavía no están disponibles/);
    assert.equal(button(tree, 'Mover a papelera').props.disabled, true);
    await press(tree, 'Salir de la selección');

    await act(async () => button(tree, 'Abrir proyecto Casa QA').props.onLongPress());
    assert.equal(button(tree, 'Seleccionar Casa QA').props.accessibilityState.checked, true);
    assert.deepEqual(f.actions, []);
    assert.deepEqual(f.changes, []);
  } finally { await close(tree); }
});
