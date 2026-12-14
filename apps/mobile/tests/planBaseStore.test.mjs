
import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';
import { loadMobile } from './helpers/loadMobile.mjs';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const entry = 'src/screens/settings/NativePlanPurchase.native.tsx';
const { planBase, selectMonthlyPlanOffer } = await loadMobile('src/services/planBaseProduct.ts');
const productId = planBase.nativeProductId;
const month = (formattedPrice, extra = {}) => ({ formattedPrice, billingPeriod: 'P1M', recurrenceMode: 1, ...extra });
const offer = (token, pricingPhaseList, extra = {}) => ({
  basePlanIdAndroid: 'mensual', offerTokenAndroid: token, pricingPhasesAndroid: { pricingPhaseList }, ...extra,
});
const googleProduct = {
  id: productId, type: 'subs', platform: 'android',
  subscriptionOffers: [
    offer('trial-token', [month('Gratis'), month('ARS 8.990')]),
    offer('monthly-token', [month('ARS 8.990')]),
  ],
};
const appleProduct = {
  id: productId, type: 'subs', platform: 'ios', typeIOS: 'auto-renewable-subscription',
  displayPrice: 'USD 6.00', subscriptionPeriodUnitIOS: 'month', subscriptionPeriodNumberIOS: '1',
};

test('monthly price follows the actual store offer and skips introductory, annual and other plans', () => {
  assert.deepEqual(selectMonthlyPlanOffer(googleProduct, 'mensual'), { price: 'ARS 8.990', token: 'monthly-token' });
  assert.deepEqual(selectMonthlyPlanOffer(appleProduct, 'mensual'), { price: 'USD 6.00' });
  assert.equal(selectMonthlyPlanOffer(googleProduct, 'anual'), null);
  assert.equal(selectMonthlyPlanOffer({ ...appleProduct, subscriptionPeriodUnitIOS: 'year' }, 'mensual'), null);
  assert.equal(selectMonthlyPlanOffer({ ...googleProduct, subscriptionOffers: [offer('annual', [month('ARS 40.000', { billingPeriod: 'P1Y' })])] }, 'mensual'), null);
  assert.equal(selectMonthlyPlanOffer(undefined, 'mensual'), null);
});

const nativeUI = "export const AppState={addEventListener:()=>({remove(){}})};export const Linking={openURL:async url=>globalThis.__storePlansFixture.links.push(url)};export const Text='Text',View='View',Pressable='Link',StyleSheet={create:s=>s};";
const actions = "export const Action='Action', Notice='Notice', ui={muted:{}};";
const skuSource = `
  const f=()=>globalThis.__storePlansFixture;
  export const ErrorCode={UserCancelled:'cancelled',Pending:'pending'};
  export const purchaseUpdatedListener=fn=>{f().updated=fn;return {remove(){}}};
  export const purchaseErrorListener=fn=>{f().failed=fn;return {remove(){}}};
  export const initConnection=async()=>true;
  export const endConnection=async()=>{};
  export const fetchProducts=async request=>{f().lookups.push(request);return [f().product]};
  export const requestPurchase=async request=>{f().requests.push(request);};
  export const getAvailablePurchases=async()=>f().available;
  export const restorePurchases=async()=>{f().restores++};
  export const finishTransaction=async()=>{f().finished++};
`;

async function mounted({ provider, checkout, product }) {
  const f = globalThis.__storePlansFixture = {
    checkout, product, lookups: [], requests: [], available: [], verifies: [], prices: [], links: [], restores: 0, finished: 0,
    client: { invalidateQueries: async () => {} },
  };
  const { default: NativePurchase } = await loadMobile(entry, {
    'react-native': nativeUI,
    '@tanstack/react-query': 'export const useQueryClient=()=>globalThis.__storePlansFixture.client;',
    'expo-iap': skuSource,
    '../../projects/ProjectUI': actions,
    '../../hooks/usePlanBaseCheckout': 'export const storeProvider=' + JSON.stringify(provider) + ';export const usePlanBaseCheckout=()=>({canConnect:true,config:{data:globalThis.__storePlansFixture.checkout,isPending:false,isError:false}});',
    '../../services/storeSubscription': 'export async function confirmStoreSubscription(...args){globalThis.__storePlansFixture.verifies.push(args);return "active"}; export const refreshStoreSubscription=async()=>({active:false});',
  });
  let tree;
  await act(async () => { tree = create(React.createElement(NativePurchase, {
    owner: 'fixture-owner', visible: true, disabled: false, onPrice: value => f.prices.push(value),
  })); });
  const button = (title) => tree.root.findAllByType('Action').find(node => node.props.title === title);
  return { f, tree, button, close: async () => { await act(async () => tree.unmount()); delete globalThis.__storePlansFixture; } };
}

const baseCheckout = { productId, basePlanId: 'mensual', accountId: 'fixture-owner', active: false };
const buy = 'Suscribirme al Plan Base';

test('payment help follows the platform and leaves checkout untouched', async () => {
  const platforms = [
    ['apple', appleProduct, 'Cuenta de Apple', 'support.apple.com', 'apps.apple.com'],
    ['google', googleProduct, 'Cuenta de Google Play', 'support.google.com', 'play.google.com'],
  ];
  for (const [provider, product, account, helpHost, subscriptionHost] of platforms) {
    const { f, tree, button, close } = await mounted({ provider, product, checkout: { ...baseCheckout, sandbox: true } });
    try {
      const copy = tree.root.findAllByType('Text').map(node => React.Children.toArray(node.props.children).join(''));
      assert.ok(copy.includes(account));
      assert.equal(copy.some(line => line.includes('«Tarjeta de prueba»')), provider === 'google');
      const helpLink = tree.root.findByType('Link');
      assert.equal(helpLink.props.accessibilityRole, 'link');
      await act(async () => helpLink.props.onPress());
      await act(async () => button('Administrar suscripciones').props.onPress());
      assert.deepEqual(f.links.map(url => new URL(url).hostname), [helpHost, subscriptionHost]);
      assert.equal(f.requests.length, 0);
    } finally { await close(); }
  }
});

test('Android displays Google Play currency, but directly blocks a live or unconfigured checkout', async () => {
  for (const checkout of [null, { ...baseCheckout, sandbox: false }]) {
    const { f, button, close } = await mounted({ provider: 'google', checkout, product: googleProduct });
    try {
      assert.equal(f.prices.at(-1), 'ARS 8.990');
      assert.equal(button(buy), undefined);
      assert.equal(button('Restaurar compras'), undefined);
      assert.equal(f.requests.length, 0);
      assert.equal(f.verifies.length, 0);
    } finally { await close(); }
  }
});

test('Android purchase uses the exact monthly offer token and double tap cannot request twice', async () => {
  const { f, button, close } = await mounted({ provider: 'google', checkout: { ...baseCheckout, sandbox: true }, product: googleProduct });
  try {
    const onPress = button(buy).props.onPress;
    await act(async () => { onPress(); onPress(); });
    assert.equal(f.requests.length, 1);
    assert.deepEqual(f.requests[0].request.google.subscriptionOffers, [{ sku: productId, offerToken: 'monthly-token' }]);
    assert.equal(f.requests[0].request.google.obfuscatedAccountId, 'fixture-owner');
    await act(async () => f.updated({ productId, store: 'google', purchaseToken: 'fixture-token', purchaseState: 'purchased' }));
    assert.deepEqual(f.verifies, [['fixture-owner', 'google', 'fixture-token']]);
    assert.equal(f.finished, 0, 'Google acknowledgement stays with the authenticated server');
  } finally { await close(); }
});

test('iPhone preserves the App Store price, account binding and restore', async () => {
  const { f, button, close } = await mounted({ provider: 'apple', checkout: { ...baseCheckout, sandbox: true }, product: appleProduct });
  try {
    assert.equal(f.prices.at(-1), 'USD 6.00');
    await act(async () => button(buy).props.onPress());
    assert.deepEqual(f.requests[0].request.apple, { sku: productId, appAccountToken: 'fixture-owner' });
    await act(async () => f.failed({ code: 'cancelled' }));
    f.available = [{ productId, store: 'apple', transactionId: 'fixture-transaction', purchaseState: 'purchased' }];
    await act(async () => button('Restaurar compras').props.onPress());
    assert.deepEqual(f.verifies, [['fixture-owner', 'apple', 'fixture-transaction']]);
    assert.equal(f.finished, 1);
  } finally { await close(); }
});

test('the shared popup opens from billing and labels the current plan', async () => {
  const { default: Picker } = await loadMobile('src/screens/settings/SubscriptionPlanPicker.tsx', {
    'react-native': `
      export const Platform={OS:'android'}, Pressable='Button',Text='Text',View='View',StyleSheet={create:s=>s};
      export const Easing={out:x=>x,cubic:x=>x};
      export const Animated={View,Value:class{setValue(){}interpolate(){return 1}stopAnimation(){}},timing:()=>({start(){}})};
    `,
    '@expo/vector-icons': "export const Ionicons='Icon';",
    'expo-linear-gradient': "export const LinearGradient='Gradient';",
    '../../hooks/useReduceMotionPreference': 'export const useReduceMotionPreference=()=>true;',
    '../../projects/ProjectUI': actions,
    '../operations/OperationUI': "export const OperationSheet='Sheet';",
    './SubscriptionPaymentPreview': "export default 'PaymentPreview';",
    './NativePlanPurchase': `import React,{useEffect} from 'react';
      export default function Purchase({onPrice}){useEffect(()=>{onPrice('ARS 8.990')},[onPrice]);return null;}`,
  });
  let tree;
  await act(async () => { tree = create(React.createElement(Picker, { owner: 'fixture-owner', baseIsCurrent: true })); });
  try {
    assert.equal(tree.root.findAllByType('Sheet').length, 0);
    await act(async () => tree.root.findByProps({ title: 'Comparar planes' }).props.onPress());
    assert.equal(tree.root.findByType('Sheet').props.title, 'Planes de UrbanFix');
    const base = tree.root.findByProps({ accessibilityLabel: 'Plan Base' });
    assert.equal(base.props.accessibilityHint, 'Plan actual');
    assert.match(base.props.accessibilityValue.text, /ARS 8\.990 \/ mes/);
    await act(async () => base.props.onPress());
    assert.equal(base.props.accessibilityState.selected, true);
    await act(async () => tree.root.findByType('Sheet').props.close());
    assert.equal(tree.root.findAllByType('Sheet').length, 0);
  } finally { await act(async () => tree.unmount()); }
});
