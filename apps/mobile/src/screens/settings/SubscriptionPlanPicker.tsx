import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useReduceMotionPreference } from '../../hooks/useReduceMotionPreference';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { Action } from '../../projects/ProjectUI';
import { OperationSheet } from '../operations/OperationUI';
import { planBase } from '../../services/planBaseProduct';
import type { IconName } from '../../projects/ProjectUI';
import SubscriptionPaymentPreview from './SubscriptionPaymentPreview';
import NativePlanPurchase from './NativePlanPurchase';

type PlanId = 'free' | 'base';
type Tier = {
  title: string;
  summary: string;
  headline: string;
  price: string;
  icon: IconName;
  includes?: string;
  benefits: { title: string; detail: string }[];
};

const baseMonthlyAmount = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 }).format(planBase.webTestMonthlyArs);
const tiers: Record<PlanId, Tier> = {
  free: {
    title: 'Gratuita', summary: 'Perfil y mapa', headline: 'Mostrá tu oficio', price: 'Sin costo', icon: 'person-outline',
    benefits: [
      { title: 'Perfil en el mapa', detail: 'Tu ficha muestra tu especialidad y tu zona cuando se publica en el mapa.' },
      { title: 'Presupuestos anteriores', detail: 'Abrí tus presupuestos guardados y descargalos en PDF.' },
    ],
  },
  base: {
    title: 'Plan Base', summary: 'Presupuestos manuales', headline: 'Cotizá tu próximo trabajo',
    price: 'Precio en la tienda', icon: 'document-text-outline', includes: 'Incluye todo lo de Gratuita',
    benefits: [
      { title: 'Presupuestos a tu medida', detail: 'Cargá las partidas, cantidades y precios de cada trabajo.' },
      { title: 'PDF listo para compartir', detail: 'Generá un PDF y envialo a tu cliente desde la app.' },
    ],
  },
};
const planIds = ['free', 'base'] as const;
const upcomingPlans = [
  { title: 'Plan Estándar', summary: 'Presupuestos con IA', icon: 'book-outline' },
  { title: 'Plan PRO', summary: '', icon: 'star-outline' },
] as const;

export default function SubscriptionPlanPicker({
  owner, initialPlan = 'free', initiallyOpen = false, freeIsCurrent = false, baseIsCurrent = false, canPurchase = true, allowStore = true, legalLinks,
}: {
  owner: string; initialPlan?: PlanId; initiallyOpen?: boolean; freeIsCurrent?: boolean;
  baseIsCurrent?: boolean; canPurchase?: boolean; allowStore?: boolean; legalLinks?: React.ReactNode;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  const [storeBusy, setStoreBusy] = useState(false);
  const [selected, setSelected] = useState(initialPlan);
  const [showPaymentPreview, setShowPaymentPreview] = useState(false);
  const [nativePrice, setNativePrice] = useState<string | null>(null);
  const canPreviewPayment = Platform.OS === 'web' && __DEV__ && selected === 'base' && typeof window !== 'undefined'
    && ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const plan = tiers[selected];
  const storeName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const priceFor = (id: PlanId) => {
    if (id === 'free') return tiers.free.price;
    if (nativePrice && allowStore) return nativePrice + ' / mes';
    return Platform.OS === 'web' ? 'USD ' + planBase.monthlyReferenceUsd + ' / mes · referencia' : 'Precio en ' + storeName;
  };
  const close = () => {
    setOpen(false);
    setNativePrice(null);
    setShowPaymentPreview(false);
  };
  const reduceMotion = useReduceMotionPreference();
  const reveal = useRef(new Animated.Value(1)).current;
  const offset = reveal.interpolate({ inputRange: [0, 1], outputRange: [6, 0] });
  const opacity = reveal.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });

  useEffect(() => {
    if (reduceMotion) reveal.setValue(1);
    return () => reveal.stopAnimation();
  }, [reduceMotion, reveal]);

  const choose = (id: PlanId) => {
    if (id === selected) return;
    setSelected(id);
    setShowPaymentPreview(false);
    if (!reduceMotion) {
      reveal.setValue(0);
      Animated.timing(reveal, {
        toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== 'web',
      }).start();
    }
  };

  return <View style={styles.section} testID="subscription-plan-picker">
    <Action title="Comparar planes" icon="layers-outline" primary onPress={() => { setSelected(initialPlan); setOpen(true); }} />
    {open && (canPreviewPayment && showPaymentPreview ? (
      <SubscriptionPaymentPreview title={plan.title} benefit={plan.summary} amount={baseMonthlyAmount}
        close={() => setShowPaymentPreview(false)} />
    ) : (
    <OperationSheet title="Planes de UrbanFix" close={close} locked={storeBusy}>
    <View style={[styles.section, styles.sheet]}>
    <View style={styles.grid}>
      {planIds.map(id => {
        const tier = tiers[id];
        const checked = selected === id;
        const current = id === 'free' ? freeIsCurrent : baseIsCurrent;
        return <Pressable key={id} accessibilityRole="button" accessibilityLabel={tier.title}
          accessibilityHint={current ? 'Plan actual' : undefined} accessibilityState={{ selected: checked }}
          accessibilityValue={{ text: id === 'base' ? `${tier.summary}. ${priceFor(id)}` : tier.summary }}
          disabled={storeBusy} aria-pressed={checked} onPress={() => choose(id)}
          style={({ pressed }) => [styles.option, checked && styles.selected, pressed && styles.pressed]}>
          <View style={styles.optionTop}>
            <View style={styles.tileIcon}><Ionicons name={tier.icon} size={18} color={COLORS.brand} /></View>
            <Ionicons name={checked ? 'checkmark-circle' : 'ellipse-outline'} size={19}
              color={checked ? '#8C4200' : COLORS.textSecondary} />
          </View>
          <Text style={styles.optionTitle}>{tier.title}</Text>
          <Text style={styles.optionDetail}>{tier.summary}</Text>
          {id === 'base' ? <Text style={styles.basePrice}>{priceFor(id)}</Text> : null}
          {current ? <Text style={styles.current}>Tu plan actual</Text> : null}
        </Pressable>;
      })}
      {upcomingPlans.map(tier => <Pressable key={tier.title} accessibilityRole="button"
        accessibilityLabel={`${tier.title}, Próximamente`} accessibilityHint={tier.summary || undefined}
        disabled accessibilityState={{ disabled: true }} aria-disabled
        style={[styles.option, styles.comingSoon]}>
        <View style={[styles.tileIcon, styles.soonIcon]}><Ionicons name={tier.icon} size={18} color={COLORS.brand} /></View>
        <Text style={styles.optionTitle}>{tier.title}</Text>
        {tier.summary ? <Text style={styles.optionDetail}>{tier.summary}</Text> : null}
        <Text style={styles.soon}>Próximamente</Text>
      </Pressable>)}
    </View>
    <LinearGradient colors={['#42214E', COLORS.brand, '#1D0A2A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
      style={styles.details} accessibilityLiveRegion="polite" testID="subscription-plan-details">
      <View pointerEvents="none" style={styles.highlight} />
      <Animated.View testID="subscription-plan-reveal" style={[styles.panelContent, { opacity, transform: [{ translateY: offset }] }]}>
        <View style={styles.panelTop}>
          <Text style={styles.planName}>{plan.title}</Text>
          <Text style={styles.price}>{priceFor(selected)}</Text>
        </View>
        <Text accessibilityRole="header" style={styles.headline}>{plan.headline}</Text>
        {plan.includes ? <Text style={styles.caption}>{plan.includes}</Text> : null}
        {plan.benefits.map(benefit => <View style={styles.benefit} key={benefit.title}>
          <Ionicons name="checkmark-circle-outline" size={18} color="#FFBE72" />
          <View style={styles.benefitCopy}>
            <Text style={styles.benefitTitle}>{benefit.title}</Text>
            <Text style={styles.benefitText}>{benefit.detail}</Text>
          </View>
        </View>)}
        {canPreviewPayment ? <>
          <Text style={styles.caption}>Mercado Pago de prueba · ARS {baseMonthlyAmount} por mes</Text>
          <Action title="Simular pago" icon="card-outline" primary onPress={() => setShowPaymentPreview(true)} />
        </> : null}
        {allowStore ? <NativePlanPurchase key={owner} owner={owner} visible={selected === 'base'}
          disabled={!canPurchase} onPrice={setNativePrice} onBusyChange={setStoreBusy} /> : null}
      </Animated.View>
    </LinearGradient>
    {legalLinks}
    </View>
    </OperationSheet>
    ))}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  sheet: { alignSelf: 'center', width: '100%', maxWidth: 680 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: {
    flexBasis: '47%', flexGrow: 1, minWidth: 0, minHeight: 100, gap: 4, padding: 12,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, backgroundColor: COLORS.card,
  },
  optionTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tileIcon: {
    width: 30, height: 30, borderRadius: 9, marginBottom: 2,
    backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center',
  },
  selected: { borderColor: '#D97713', backgroundColor: '#FFF9EF' },
  pressed: { opacity: 0.8 },
  comingSoon: { backgroundColor: COLORS.surfaceMuted },
  soonIcon: { backgroundColor: COLORS.card },
  optionTitle: { fontFamily: FONTS.title, fontSize: 14, lineHeight: 19, color: COLORS.brand },
  optionDetail: { fontFamily: FONTS.body, fontSize: 12, lineHeight: 17, color: COLORS.textSecondary },
  basePrice: { fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17, color: COLORS.brand },
  current: {
    alignSelf: 'flex-start', marginTop: 2, paddingVertical: 2, paddingHorizontal: 6, borderRadius: 6,
    overflow: 'hidden', color: COLORS.brand, backgroundColor: COLORS.accentSoft, fontFamily: FONTS.subtitle, fontSize: 11,
  },
  soon: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17 },
  details: { borderRadius: LAYOUT.cardRadius, overflow: 'hidden', position: 'relative' },
  highlight: { position: 'absolute', height: 2, left: 16, right: 16, top: 0, backgroundColor: '#DC9E67' },
  panelContent: { padding: 15, gap: 11 },
  panelTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  planName: { fontFamily: FONTS.subtitle, color: '#FFD19D', fontSize: 13, lineHeight: 19 },
  price: {
    color: COLORS.accentSoft, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17,
    paddingVertical: 3, paddingHorizontal: 7, borderRadius: 8, overflow: 'hidden', backgroundColor: '#5A365F',
  },
  headline: { fontFamily: FONTS.title, color: COLORS.white, fontSize: 22, lineHeight: 28 },
  caption: { color: '#E6CFE8', fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 18, marginTop: -4 },
  benefit: { flexDirection: 'row', alignItems: 'flex-start', gap: 7 },
  benefitCopy: { flex: 1, minWidth: 0, gap: 2 },
  benefitTitle: { color: COLORS.white, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18 },
  benefitText: { color: '#EDE0F0', fontFamily: FONTS.body, fontSize: 12, lineHeight: 18 },
});
