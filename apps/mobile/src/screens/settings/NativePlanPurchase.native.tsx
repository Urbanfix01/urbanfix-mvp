import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import type { Purchase } from 'expo-iap';
import { Action, Notice, ui } from '../../projects/ProjectUI';
import { COLORS, FONTS } from '../../utils/theme';
import { confirmStoreSubscription, refreshStoreSubscription } from '../../services/storeSubscription';
import { storeProvider, usePlanBaseCheckout } from '../../hooks/usePlanBaseCheckout';
import { planBase, selectMonthlyPlanOffer, type MonthlyPlanOffer } from '../../services/planBaseProduct';
import type { NativePlanPurchaseProps } from './NativePlanPurchase';

type Store = typeof import('expo-iap');
const provider = storeProvider;
const storeDetails = {
  apple: {
    name: 'App Store',
    account: 'Cuenta de Apple',
    help: 'https://support.apple.com/es-la/118293',
    subscriptions: 'https://apps.apple.com/account/subscriptions',
  },
  google: {
    name: 'Google Play',
    account: 'Cuenta de Google Play',
    help: 'https://support.google.com/googleplay/answer/4646404?co=GENIE.Platform%3DAndroid&hl=es-419',
    subscriptions: 'https://play.google.com/store/account/subscriptions',
  },
};
const store = storeDetails[provider];

export default function NativePlanPurchase({ owner, visible, disabled, onPrice, onBusyChange }: NativePlanPurchaseProps) {
  const queryClient = useQueryClient();
  const { canConnect, config } = usePlanBaseCheckout(owner);
  const checkout = config.data;
  const sdk = useRef<Store | null>(null);
  const actionPending = useRef(false);
  const restoreRef = useRef<(() => Promise<void>) | null>(null);
  const data = useRef({ connected: false, verifying: new Map<string, Promise<string>>() });
  const [offer, setOffer] = useState<MonthlyPlanOffer | null>(null);
  const [connected, setConnected] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const finishAction = useCallback(() => {
    actionPending.current = false;
    setBusy(false);
  }, []);
  const productId = checkout?.productId ?? planBase.nativeProductId;
  const basePlanId = checkout?.basePlanId ?? planBase.googleBasePlanId;
  const canVerify = Boolean(checkout && (provider === 'apple' || checkout.sandbox));

  useEffect(() => { onPrice(offer?.price ?? null); }, [offer, onPrice]);
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);

  useEffect(() => {
    if (!canConnect || config.isPending) return;
    let mounted = true;
    let purchaseListener: { remove: () => void } | undefined;
    let errorListener: { remove: () => void } | undefined;
    const storeSession = data.current;
    const check = (purchase: Purchase) => {
      if (!mounted || !sdk.current || !canVerify || purchase.productId !== productId || purchase.store !== provider) return Promise.resolve('ignored');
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
      if (state !== 'active' || !canVerify) return;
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
        if (purchase.productId !== productId || purchase.store !== provider) return;
        void check(purchase).then(report).catch((error: Error) => {
          if (mounted) setNotice(error.message || 'No pudimos comprobar la compra. Usá Restaurar compras.');
        }).finally(() => { if (mounted) finishAction(); });
      });
      errorListener = store.purchaseErrorListener(error => {
        if (!mounted) return;
        finishAction();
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
      const product = products?.find(item => item.id === productId && item.type === 'subs');
      if (mounted) setOffer(selectMonthlyPlanOffer(product?.type === 'subs' ? product : undefined, basePlanId));
      if (canVerify) void sync(false).catch(() => {});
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
  }, [basePlanId, canConnect, canVerify, config.isPending, finishAction, owner, productId, queryClient]);

  if (!visible || !canConnect) return null;

  const canBuy = Boolean(connected && checkout && offer && !checkout.active
    && (provider === 'google' ? checkout.sandbox : !disabled));
  const subscribe = async () => {
    if (actionPending.current || !canBuy || !checkout || !sdk.current || !offer) return;
    actionPending.current = true;
    setNotice('');
    setBusy(true);
    try {
      await sdk.current.requestPurchase({ type: 'subs', request: {
        apple: { sku: checkout.productId, appAccountToken: checkout.accountId },
        google: { skus: [checkout.productId], obfuscatedAccountId: checkout.accountId,
          subscriptionOffers: offer.token ? [{ sku: checkout.productId, offerToken: offer.token }] : [] },
      } });
    } catch (error) {
      finishAction();
      if ((error as { code?: string })?.code !== sdk.current?.ErrorCode.UserCancelled) {
        setNotice('La tienda no pudo iniciar la compra.');
      }
    }
  };

  const restore = async () => {
    if (!restoreRef.current || actionPending.current) return;
    actionPending.current = true;
    setBusy(true);
    setNotice('');
    try { await restoreRef.current(); }
    catch (error) { setNotice((error as Error).message || 'No pudimos restaurar la compra.'); }
    finally { finishAction(); }
  };

  const openStoreLink = (url: string, errorMessage: string) => {
    void Linking.openURL(url).catch(() => setNotice(errorMessage));
  };

  return <View style={{ gap: 10 }}>
    {checkout?.sandbox ? <Text style={styles.caption}>Modo de prueba de {store.name}.</Text> : null}
    {checkout?.active ? <Text style={styles.caption}>Plan Base activo.</Text> : null}
    {canVerify && <View style={styles.payment}>
      <Text accessibilityRole="header" style={styles.label}>Medio de pago</Text>
      <Text style={styles.account}>{store.account}</Text>
      <Text style={styles.caption}>
        {checkout?.active
          ? `Administrá el medio de pago de tu cuenta en ${store.name}.`
          : `Al confirmar, ${store.name} te muestra los medios disponibles para tu cuenta.`}
      </Text>
      {provider === 'google' && checkout?.sandbox && canBuy && <Text style={styles.caption}>
        Confirmá solo si Google Play muestra «Tarjeta de prueba».
      </Text>}
      <Pressable accessibilityRole="link" disabled={busy} accessibilityState={{ disabled: busy }}
        style={({ pressed }) => [styles.help, pressed && styles.pressed]}
        onPress={() => openStoreLink(store.help, 'No pudimos abrir la ayuda de medios de pago.')}>
        <Text style={styles.helpText}>Cómo cambiar el medio de pago</Text>
      </Pressable>
    </View>}
    {offer && canBuy ? <>
      <Text style={styles.caption}>{offer.price} por mes. Se renueva automáticamente. Podés cancelarla desde {store.name}.</Text>
      <Action primary icon="card-outline" title="Suscribirme al Plan Base" busy={busy} disabled={busy} onPress={() => void subscribe()} />
    </> : null}
    {connected && canVerify ? <Action title="Restaurar compras" icon="refresh" disabled={busy} onPress={() => void restore()} /> : null}
    {canVerify ? <Action title="Administrar suscripciones" icon="settings-outline" disabled={busy}
      onPress={() => openStoreLink(store.subscriptions, 'No pudimos abrir la configuración de suscripciones.')} /> : null}
    {config.isPending && !offer && !notice ? <Text style={{ ...ui.muted, color: COLORS.accentSoft }}>Consultando el precio en {store.name}…</Text> : null}
    {config.isError && !notice ? <Notice text="No pudimos comprobar la disponibilidad. Revisá tu conexión." /> : null}
    {!notice && !config.isPending && !checkout?.active && !canBuy && !config.isError ? <Text style={{ ...ui.muted, color: COLORS.accentSoft }}>
      {offer ? 'La compra todavía no está disponible para tu cuenta.' : 'El precio todavía no está disponible en esta tienda.'}
    </Text> : null}
    <Notice text={notice} />
  </View>;
}

const styles = StyleSheet.create({
  payment: {
    paddingTop: 12, paddingHorizontal: 12, gap: 3,
    borderRadius: 12, borderWidth: 1, borderColor: '#FFFFFF33', backgroundColor: '#FFFFFF0D',
  },
  label: { fontFamily: FONTS.subtitle, color: COLORS.accentSoft, fontSize: 12, lineHeight: 17 },
  account: { fontFamily: FONTS.title, color: COLORS.white, fontSize: 15, lineHeight: 21 },
  caption: { ...ui.muted, color: COLORS.accentSoft },
  help: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  helpText: { fontFamily: FONTS.subtitle, color: '#FFBE72', fontSize: 13, lineHeight: 18, textDecorationLine: 'underline' },
  pressed: { opacity: 0.72 },
});
