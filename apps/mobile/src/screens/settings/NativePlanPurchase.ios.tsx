import React, { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Platform, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ProductSubscription, Purchase } from 'expo-iap';
import { Action, Notice, ui } from '../../projects/ProjectUI';
import { COLORS } from '../../utils/theme';
import { confirmStoreSubscription, readStoreCheckout, refreshStoreSubscription } from '../../services/storeSubscription';
import { isExpoGoRuntime } from '../../utils/runtime';
import type { NativePlanPurchaseProps } from './NativePlanPurchase';

type Store = typeof import('expo-iap');
type PriceOffer = { price: string; token?: string };
const provider = Platform.OS === 'ios' ? 'apple' : 'google';
const storeName = provider === 'apple' ? 'App Store' : 'Google Play';

function priceOffer(product: ProductSubscription | undefined, basePlanId: string): PriceOffer | null {
  if (product?.platform === 'ios') return product.displayPrice ? { price: product.displayPrice } : null;
  const offer = product?.platform === 'android' ? product.subscriptionOffers.find(item =>
    item.basePlanIdAndroid === basePlanId && item.pricingPhasesAndroid?.pricingPhaseList.length === 1) : undefined;
  const phase = offer?.pricingPhasesAndroid?.pricingPhaseList[0];
  return phase?.billingPeriod === 'P1M' && phase.recurrenceMode === 1 && phase.formattedPrice && offer?.offerTokenAndroid
    ? { price: phase.formattedPrice, token: offer.offerTokenAndroid } : null;
}

export default function NativePlanPurchase({ owner, visible, disabled, onPrice }: NativePlanPurchaseProps) {
  const queryClient = useQueryClient();
  const canConnect = !isExpoGoRuntime();
  const config = useQuery({
    queryKey: ['store-checkout', owner, provider],
    queryFn: ({ signal }) => readStoreCheckout(owner, provider, signal),
    enabled: canConnect,
    retry: false,
    staleTime: 60_000,
  });
  const checkout = config.data;
  const sdk = useRef<Store | null>(null);
  const restoreRef = useRef<(() => Promise<void>) | null>(null);
  const data = useRef({ connected: false, verifying: new Map<string, Promise<string>>() });
  const [offer, setOffer] = useState<PriceOffer | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const productId = checkout?.productId;
  const basePlanId = checkout?.basePlanId;

  useEffect(() => onPrice(offer?.price ?? null), [offer, onPrice]);

  useEffect(() => {
    if (!canConnect || !productId || !basePlanId) return;
    let mounted = true;
    let purchaseListener: { remove: () => void } | undefined;
    let errorListener: { remove: () => void } | undefined;
    const storeSession = data.current;
    const check = (purchase: Purchase) => {
      if (!mounted || !sdk.current || purchase.productId !== productId || purchase.store !== provider) return Promise.resolve('ignored');
      const key = provider === 'apple' ? purchase.transactionId : purchase.purchaseToken;
      if (purchase.purchaseState === 'pending' && (provider === 'apple' || !key)) return Promise.resolve('pending');
      if (!key) return Promise.resolve('ignored');
      const previous = storeSession.verifying.get(key);
      if (previous) return previous;
      const store = sdk.current;
      const result = (async () => {
        const state = await confirmStoreSubscription(owner, provider, key);
        if (provider === 'apple' && state !== 'pending') await store.finishTransaction({ purchase, isConsumable: false });
        if (state === 'active') await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['billing-account', owner] }),
          queryClient.invalidateQueries({ queryKey: ['store-checkout', owner, provider] }),
          queryClient.invalidateQueries({ queryKey: ['quote-plan-access', owner] }),
        ]);
        return state;
      })().finally(() => storeSession.verifying.delete(key));
      storeSession.verifying.set(key, result);
      return result;
    };
    const report = (state: string) => {
      if (!mounted) return;
      if (state === 'active') setNotice('Plan Base activo. Ya podés crear presupuestos.');
      if (state === 'pending') setNotice('La tienda todavía tiene que confirmar el pago.');
      if (state === 'inactive') setNotice('La tienda indica que esta suscripción está vencida o inactiva.');
    };
    const sync = async (restore: boolean) => {
      const store = sdk.current;
      if (!storeSession.connected || !store) return;
      if (restore && provider === 'apple') await store.restorePurchases();
      const purchases = await store.getAvailablePurchases({ onlyIncludeActiveItemsIOS: true });
      const results = await Promise.all(purchases.filter(p => p.productId === productId).map(check));
      const result = ['active', 'pending', 'inactive'].find(state => results.includes(state));
      if (result) report(result);
      else if (restore && mounted) setNotice('La tienda no encontró una compra activa para restaurar.');
    };
    restoreRef.current = () => sync(true);
    const appState = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      void refreshStoreSubscription(owner).then(() => Promise.all([
        queryClient.invalidateQueries({ queryKey: ['billing-account', owner] }),
        queryClient.invalidateQueries({ queryKey: ['store-checkout', owner, provider] }),
        queryClient.invalidateQueries({ queryKey: ['quote-plan-access', owner] }),
      ])).catch(() => {});
    });
    void (async () => {
      const store = await import('expo-iap');
      if (!mounted) return;
      sdk.current = store;
      purchaseListener = store.purchaseUpdatedListener(purchase => {
        void check(purchase).then(report).catch((error: Error) => {
          if (mounted) setNotice(error.message || 'No pudimos comprobar la compra. Usá Restaurar compras.');
        }).finally(() => { if (mounted) setBusy(false); });
      });
      errorListener = store.purchaseErrorListener(error => {
        if (!mounted) return;
        setBusy(false);
        if (error.code === store.ErrorCode.UserCancelled) setNotice('Compra cancelada.');
        else if (error.code === store.ErrorCode.Pending) report('pending');
        else setNotice('La tienda no pudo completar la compra. Podés reintentar o restaurarla.');
      });
      const ready = await store.initConnection();
      if (!mounted) return;
      if (!ready) throw new Error('La tienda no está disponible.');
      storeSession.connected = true;
      setConnected(true);
      const products = await store.fetchProducts({ skus: [productId], type: 'subs' });
      const product = products?.find(item => item.id === productId && item.type === 'subs') as ProductSubscription | undefined;
      if (mounted) setOffer(priceOffer(product, basePlanId));
      void sync(false).catch(() => {});
    })().catch(() => { if (mounted) setNotice('No pudimos conectar con la tienda.'); });
    return () => {
      mounted = false;
      appState.remove();
      purchaseListener?.remove();
      errorListener?.remove();
      const store = sdk.current;
      sdk.current = null;
      storeSession.connected = false;
      restoreRef.current = null;
      if (store) void store.endConnection().catch(() => {});
    };
  }, [basePlanId, canConnect, owner, productId, queryClient]);

  if (!visible || !canConnect) return null;

  const canBuy = Boolean(checkout && offer && !checkout.active && (!disabled || (provider === 'google' && checkout.sandbox)));
  const subscribe = async () => {
    if (busy || !canBuy || !checkout || !sdk.current || !offer) return;
    setNotice('');
    setBusy(true);
    try {
      await sdk.current.requestPurchase({ type: 'subs', request: {
        apple: { sku: checkout.productId, appAccountToken: checkout.accountId },
        google: { skus: [checkout.productId], obfuscatedAccountId: checkout.accountId,
          subscriptionOffers: offer.token ? [{ sku: checkout.productId, offerToken: offer.token }] : [] },
      } });
    } catch (error) {
      setBusy(false);
      if ((error as { code?: string })?.code !== sdk.current?.ErrorCode.UserCancelled) {
        setNotice('La tienda no pudo iniciar la compra.');
      }
    }
  };

  const restore = async () => {
    if (!restoreRef.current || busy) return;
    setBusy(true);
    setNotice('');
    try { await restoreRef.current(); }
    catch (error) { setNotice((error as Error).message || 'No pudimos restaurar la compra.'); }
    finally { setBusy(false); }
  };

  return <View style={{ gap: 10 }}>
    {checkout?.sandbox ? <Text style={ui.muted}>Modo de prueba de {storeName}.</Text> : null}
    {checkout?.active ? <Text style={ui.muted}>Plan Base activo.</Text> : null}
    {offer && canBuy ? <>
      <Text style={{ ...ui.muted, color: COLORS.accentSoft }}>{offer.price} por mes. La suscripción se renueva automáticamente y podés cancelarla en la tienda.</Text>
      {provider === 'google' && checkout?.sandbox ? <Text style={{ ...ui.muted, color: COLORS.accentSoft }}>
        Confirmá solo si Google Play muestra «Tarjeta de prueba» como medio de pago.
      </Text> : null}
      <Action primary icon="card-outline" title="Suscribirme al Plan Base" busy={busy} disabled={busy} onPress={() => void subscribe()} />
    </> : null}
    {connected ? <Action title="Restaurar compras" icon="refresh" disabled={busy} onPress={() => void restore()} /> : null}
    {checkout ? <Action title="Administrar suscripciones" icon="settings-outline" disabled={busy} onPress={() => {
      const url = provider === 'apple' ? 'https://apps.apple.com/account/subscriptions' : 'https://play.google.com/store/account/subscriptions';
      void Linking.openURL(url).catch(() => setNotice('No pudimos abrir la configuración de suscripciones.'));
    }} /> : null}
    {config.isError || (checkout && !offer && !checkout.active && !notice) ? <Notice text="El Plan Base todavía no está disponible en esta tienda." /> : null}
    <Notice text={notice} />
  </View>;
}
