import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
const native = `import React from 'react';export const View='View',Text='Text',ScrollView='ScrollView',TouchableOpacity='TouchableOpacity',Pressable='Pressable',ActivityIndicator='ActivityIndicator',Modal='Modal';export const Platform={OS:'ios',select:options=>options.ios??options.default},StyleSheet={create:x=>x};export const Alert={alert:(...args)=>globalThis.__offlineScreenQA.alerts.push(args)};export function FlatList({data,renderItem,ListEmptyComponent}){return React.createElement('List',null,data.length?data.map((item,index)=>React.createElement(React.Fragment,{key:item.id||index},renderItem({item,index}))):ListEmptyComponent)}`;
const navigation = `import React from 'react';export const useNavigation=()=>({navigate(){}});export const useFocusEffect=callback=>React.useEffect(callback,[callback]);`;
const mocks = {
  'react-native': native,
  '@react-navigation/native': navigation,
  '@expo/vector-icons': `export const Ionicons='Icon';`,
  'react-native-calendars': `export const Calendar='Calendar',LocaleConfig={locales:{}};`,
  '@react-native-community/datetimepicker': `export default 'DatePicker';`,
  '@tanstack/react-query': `export const useQueryClient=()=>({invalidateQueries:async value=>globalThis.__offlineScreenQA.invalidations.push(value)});`,
  '../../offline/useQuoteReads': `export const useQuoteReads=()=>globalThis.__offlineScreenQA.quotes;`,
  '../../offline/quoteReads': `export const saveQuoteSchedule=(...args)=>globalThis.__offlineScreenQA.save(...args);`,
  '../../components/molecules/ScreenHeader': `export const ScreenHeader='Header',HeaderIconButton='HeaderIconButton';`,
  '../../components/molecules/MapCanvas': `export default 'Map';`,
  '../../components/molecules/EmptyState': `export const EmptyState='EmptyState';`,
  '../../components/molecules/AgendaItemCard': `export default 'Scheduled';`,
  '../../components/molecules/AgendaUnscheduledCard': `export default 'Unscheduled';`,
};
const { default: Jobs } = await loadMobile('src/screens/tabs/JobsScreen.tsx', {
  ...mocks,
  './DashboardOverview': `export default 'DashboardOverview';`,
  './QuoteListControls': `export default 'QuoteListControls';`,
  './DashboardBrandHeader': `export const DASHBOARD_BRAND_HEADER_HEIGHT=62;export default 'DashboardBrandHeader';`,
  'react-native-safe-area-context': `export const useSafeAreaInsets=()=>({top:0,right:0,bottom:0,left:0});`,
  'react-native': `${native};export const LayoutAnimation={configureNext(){},Presets:{easeInEaseOut:{}}},UIManager={};export const Share={share:async payload=>globalThis.__offlineScreenQA.shares.push(payload)};`,
  '@shopify/flash-list': `import React from 'react';export const FlashList=React.forwardRef(({data,renderItem},ref)=>React.createElement('List',null,data.map((item,index)=>React.createElement(React.Fragment,{key:item.id||index},renderItem({item,index})))));`,
  'react-native-svg': `export default 'Svg';export const Polyline='Polyline',Circle='Circle',Line='Line',Text='SvgText';`,
  '@tanstack/react-query': `export const useQueryClient=()=>({invalidateQueries:async value=>globalThis.__offlineScreenQA.invalidations.push(value)});export const useQuery=()=>({data:undefined});`,
  '@react-native-async-storage/async-storage': `export default {removeItem:async()=>{}};`,
  '../../offline/SavedAccountContext': `export const useSavedAccount=()=>false;`,
  '../../hooks/useProfessionalCash': `export const useProfessionalCash=()=>({data:undefined});`,
  '../../components/molecules/JobListCard': `export default 'JobCard';`,
  '../../components/molecules/SkeletonBlock': `export const SkeletonBlock='Skeleton';`,
  '../../offline/quoteReads': `export async function assertQuoteOwner(){};export async function fetchOwnedQuote(){return globalThis.__offlineScreenQA.quotes.rows[0]};`,
  '../../services/professionalOperations': `export const operationDay=()=> '2026-11-24',operationMoney=v=>v==null?'Sin confirmar':String(v),professionalOperations={quoteAction:async()=>{const f=globalThis.__offlineScreenQA;f.rpcCalls++;if(f.rpcError)throw Error(f.rpcError.message);return {quote:{...f.quotes.rows[0],public_token:'test+client&token'}}}};`,
  '../../api/marketplace': `export async function fetchQuoteFeedbackLink(){return {url:'https://example.invalid/review'}};export async function fetchTechnicianDashboardBilling(){return {items:[]}};`,
  '../../lib/supabase': `export const supabase={rpc:async()=>{const f=globalThis.__offlineScreenQA;f.rpcCalls++;return {error:f.rpcError||null}},from:()=>{globalThis.__offlineScreenQA.directWrites++;throw Error('Unexpected raw write')}};`,
});
function fixture() {
  const f = globalThis.__offlineScreenQA = { alerts: [], invalidations: [], saves: [], shares: [], rpcCalls: 0, directWrites: 0, quotes: { owner: 'synthetic-owner', rows: [{ id: 'q-1', user_id: 'synthetic-owner', created_at: new Date().toISOString(), status: 'approved', scheduled_date: null }], saved: false, savedAt: null, isLoading: false, error: null, refetch: async () => {} } };
  f.save = async (...args) => { f.saves.push(args); };
  return f;
}
const render = async Component => { let tree; await act(async () => { tree = create(React.createElement(Component)); }); return tree; };
const close = async tree => { await act(async () => tree.unmount()); };
after(() => { delete globalThis.__offlineScreenQA; delete globalThis.__projectReadQA; });

test('Dashboard does not send a draft or bypass the workflow after its confirmation fails', async () => {
  const f = fixture(); f.quotes.rows[0].status = 'draft'; f.rpcError = { message: 'No se confirmó el envío' };
  const tree = await render(Jobs);
  try {
    await act(async () => tree.root.findByType('JobCard').props.onShare());
    assert.equal(f.rpcCalls, 1); assert.equal(f.directWrites, 0); assert.equal(f.shares.length, 0); assert.equal(f.alerts[0][0], 'Error');
    f.rpcError = null;
    await act(async () => tree.root.findByType('JobCard').props.onShare());
    assert.equal(f.shares.length, 1); assert.equal(f.invalidations.length, 2);
    assert.match(f.shares[0].message, /\/p\/q-1\?token=test%2Bclient%26token&share=/);
  } finally { await close(tree); }
});

test('Dashboard saved reads cannot send budgets or silently change their state', async () => {
  const f = fixture(); f.quotes.saved = true; f.quotes.rows[0].status = 'draft';
  const tree = await render(Jobs);
  try {
    await act(async () => tree.root.findByType('JobCard').props.onShare());
    assert.equal(f.rpcCalls, 0); assert.equal(f.directWrites, 0); assert.equal(f.shares.length, 0); assert.match(f.alerts[0][0], /Solo consulta/);
  } finally { await close(tree); }
});

const { useProjects } = await loadMobile('src/projects/useProjects.ts', {
  '@react-navigation/native': navigation,
  '../offline/SavedAccountContext': `export const useSavedAccount=()=>globalThis.__projectReadQA.saved;`,
  './projectServices': `export const projectRepository={local:(...args)=>globalThis.__projectReadQA.local(...args),sync:(...args)=>globalThis.__projectReadQA.sync(...args),remote:(...args)=>globalThis.__projectReadQA.remote(...args)};`,
});
const meta = { id: 'local-1', owner: 'synthetic-owner', countryCode: 'AR', tool: 'plano', projectKey: 'project-1', capturedAt: new Date().toISOString(), synced: false };
test('projects remain immediately readable while cloud requests are pending, without a false backup confirmation', async () => {
  const pending = deferred(); let state;
  const f = globalThis.__projectReadQA = { saved: false, local: async () => [meta], sync: () => pending.promise, remote: async () => [] };
  function Probe() { state = useProjects({ owner: meta.owner, countryCode: 'AR' }); return React.createElement('Projects', { rows: state.rows }); }
  const tree = await render(Probe);
  try {
    assert.equal(state.loading, false); assert.equal(state.refreshing, true); assert.equal(state.rows[0].synced, false);
    await act(async () => pending.resolve());
    assert.equal(state.refreshing, false); assert.equal(state.rows[0].synced, false);
  } finally { await close(tree); }
});

test('projects in saved account mode read local copies without waiting for cloud services', async () => {
  let state;
  globalThis.__projectReadQA = { saved: true, local: async () => [meta], sync: () => { throw Error('Unexpected cloud write'); }, remote: () => { throw Error('Unexpected cloud read'); } };
  function Probe() { state = useProjects({ owner: meta.owner, countryCode: 'AR' }); return React.createElement('Projects'); }
  const tree = await render(Probe);
  try { assert.equal(state.loading, false); assert.equal(state.refreshing, false); assert.deepEqual(state.rows, [meta]); assert.match(state.message, /Solo se muestran/); }
  finally { await close(tree); }
});

test('switching project country or account hides old rows immediately and ignores a late response', async () => {
  let state, scope = { owner: meta.owner, countryCode: 'AR' };
  const waiting = deferred(), oldRemote = deferred(), nextMeta = { ...meta, id: 'uy-project', countryCode: 'UY' };
  const f = globalThis.__projectReadQA = {
    saved: false,
    local: async requested => requested.countryCode === 'UY' ? waiting.promise : [meta],
    sync: async () => {}, remote: requested => requested.countryCode === 'AR' ? oldRemote.promise : Promise.resolve([]),
  };
  function Probe() { state = useProjects(scope); return React.createElement('Projects', { rows: state.rows }); }
  const tree = await render(Probe);
  try {
    assert.equal(state.rows[0].id, meta.id);
    scope = { ...scope, countryCode: 'UY' };
    await act(async () => tree.update(React.createElement(Probe)));
    assert.deepEqual(state.rows, []); assert.equal(state.loading, true);
    await act(async () => oldRemote.resolve([{ ...meta, synced: true }])); assert.deepEqual(state.rows, []);
    await act(async () => waiting.resolve([nextMeta])); assert.equal(state.rows[0].countryCode, 'UY');
    scope = { owner: 'another-account', countryCode: 'UY' }; const nextAccount = deferred(); f.local = () => nextAccount.promise;
    await act(async () => tree.update(React.createElement(Probe)));
    assert.deepEqual(state.rows, []); assert.equal(state.loading, true);
    await act(async () => nextAccount.resolve([])); assert.deepEqual(state.rows, []);
  } finally { await close(tree); }
});
