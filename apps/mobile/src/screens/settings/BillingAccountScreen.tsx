import React from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { useUrbanFixBrowser } from '../../projects/useUrbanFixBrowser';
import { readBillingAccount } from '../../services/billingAccount';
import { readQuotePlanAccess } from '../../services/quotePlanAccess';
import { usePlanBaseCheckout } from '../../hooks/usePlanBaseCheckout';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import SubscriptionPlanPicker from './SubscriptionPlanPicker';

const subscriptionStates: Record<string, string> = {
  active: 'Activa', trialing: 'En prueba', expired: 'Vencida', past_due: 'Pago pendiente', paused: 'Pausada',
  cancelled: 'Cancelada', canceled: 'Cancelada', pending: 'Pendiente', refunded: 'Reembolsada', rejected: 'Rechazada',
};
const endedSubscriptions = new Set(['expired', 'cancelled', 'canceled', 'refunded', 'rejected']);
const paymentStates: Record<string, string> = {
  approved: 'Aprobado', pending: 'Pendiente', in_process: 'En proceso', authorized: 'Autorizado',
  rejected: 'Rechazado', refunded: 'Reembolsado', cancelled: 'Cancelado', canceled: 'Cancelado',
  charged_back: 'Contracargo', in_mediation: 'En mediación',
};

function money(amount: number | null, currency: string | null) {
  if (amount === null || !currency || !/^[A-Z]{3}$/.test(currency)) return 'Importe sin confirmar';
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency, currencyDisplay: 'code' }).format(amount);
}

function billingDate(value: string | null) {
  if (!value) return '';
  const date = new Date(value.length === 10 ? `${value}T12:00:00-03:00` : value);
  if (!Number.isFinite(date.getTime())) return '';
  return date.toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short', year: 'numeric' });
}

export default function BillingAccountScreen() {
  const owner = useProjectOwner();
  const navigation = useNavigation();
  const route = useRoute();
  const { open, opening, error: legalLinkError } = useUrbanFixBrowser();
  const compareFromQuote = (route.params as { fromNewQuote?: boolean } | undefined)?.fromNewQuote === true;
  const saved = useSavedAccount();
  const query = useQuery({
    queryKey: ['billing-account', owner],
    queryFn: ({ signal }) => readBillingAccount(owner, signal),
    enabled: !saved, retry: false, gcTime: 0,
  });
  const quoteAccess = useQuery({
    queryKey: ['quote-plan-access', owner], queryFn: ({ signal }) => readQuotePlanAccess(owner, signal),
    enabled: !saved && Platform.OS !== 'web', retry: false,
  });
  const account = !saved && !query.isError ? query.data : undefined;
  const { config: storeCheckout } = usePlanBaseCheckout(owner, !saved);
  const baseIsCurrent = !saved && !storeCheckout.isError && storeCheckout.data?.active === true;
  const current = account?.subscription;
  const currentIsActive = current?.status === 'active' || current?.status === 'trialing';
  const freeIsCurrent = !baseIsCurrent && (current === null || (current !== undefined && endedSubscriptions.has(current.status)));
  const subscriptionName = current?.plan_name || 'Plan UrbanFix';
  const subscriptionStatus = current && Object.hasOwn(subscriptionStates, current.status)
    ? subscriptionStates[current.status] : 'Estado sin confirmar';
  const end = billingDate(current?.current_period_end || null);

  const legalLinks = <View style={styles.legalLinks}>
    <Action title="Términos de uso" icon="document-text-outline" disabled={!!opening}
      busy={opening === '/terminos'} onPress={() => void open('/terminos')} />
    <Action title="Política de privacidad" icon="shield-checkmark-outline" disabled={!!opening}
      busy={opening === '/privacidad'} onPress={() => void open('/privacidad')} />
  </View>;

  return <View style={ui.root}>
    <ProjectHeader back={navigation.goBack} action={!saved ? <IconButton name="refresh" label="Actualizar facturación"
      onPress={() => void query.refetch()} disabled={query.isFetching} header /> : undefined} />
    <BrandScrollView contentContainerStyle={[ui.content, styles.content]}>
      <ScreenTitle title="Planes y suscripción" />
      {account || baseIsCurrent ? <View style={styles.hero} testID="current-billing-plan">
        <View style={styles.heroTop}>
          <View style={styles.heroIcon}>
            <Ionicons name={freeIsCurrent ? 'person-outline' : 'card-outline'} size={20} color={COLORS.brand} />
          </View>
          <View style={styles.heroCopy}>
            <Text accessibilityRole="header" style={styles.heroLabel}>
              {freeIsCurrent || currentIsActive || baseIsCurrent ? 'Plan actual' : 'Tu suscripción'}
            </Text>
            <Text style={styles.heroTitle}>{baseIsCurrent ? 'Plan Base' : freeIsCurrent ? 'Gratuita' : subscriptionName}</Text>
          </View>
          {freeIsCurrent ? <Text style={styles.pill}>Sin costo</Text> : null}
        </View>
        {baseIsCurrent ? <Text style={styles.pill}>Activo en {Platform.OS === 'ios' ? 'App Store' : 'Google Play'}</Text> : current ? freeIsCurrent
          ? <Text style={styles.heroMeta}>Última suscripción · {subscriptionName} · {subscriptionStatus}</Text>
          : <View style={styles.heroDetails}>
            <Text style={styles.pill}>{subscriptionStatus}</Text>
            <Text style={styles.heroMeta}>{end ? `Fin del período · ${end}` : 'Fin del período sin informar'}</Text>
          </View>
        : null}
      </View> : null}
      <SubscriptionPlanPicker key={owner} owner={owner} initialPlan={compareFromQuote || baseIsCurrent ? 'base' : 'free'}
        initiallyOpen={compareFromQuote} freeIsCurrent={freeIsCurrent} baseIsCurrent={baseIsCurrent}
        canPurchase={!saved && quoteAccess.data === false && !quoteAccess.isFetching} allowStore={!saved}
        legalLinks={<>{legalLinks}<Notice text={legalLinkError} /></>} />
      {legalLinks}
      <Notice text={legalLinkError} />
      {saved || query.isPaused ? <Notice text="Conectate a Internet para consultar la facturación de tu cuenta." /> : null}
      {!saved && !query.isPaused && query.isPending ? <View style={styles.feedback}>
        <ActivityIndicator color={COLORS.brand} />
        <Text accessibilityLiveRegion="polite" style={ui.muted}>Consultando tu cuenta…</Text>
      </View> : null}
      {!saved && query.isError ? <View>
        <Notice text="No pudimos cargar la facturación. Volvé a intentar." />
        <Action title="Reintentar" icon="refresh" busy={query.isFetching} onPress={() => void query.refetch()} />
      </View> : null}
      {account ? <>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>Planes de la web</Text>
          <Text style={ui.muted}>Acceso al catálogo de valores de mano de obra.</Text>
          {account.plans.length ? account.plans.map(plan => <View key={plan.id} style={styles.plan}>
            <View style={styles.planTop}>
              <Text style={[styles.itemTitle, styles.planName]}>{plan.name}</Text>
              {currentIsActive && plan.id === current?.plan_id ? <Text style={styles.pill}>Tu plan</Text> : null}
            </View>
            <Text style={styles.price}>{money(plan.price_ars, 'ARS')}</Text>
            {plan.duration_months ? <Text style={ui.muted}>{plan.duration_months === 1 ? '1 mes' : `${plan.duration_months} meses`} de acceso</Text> : null}
            {plan.includes_professional_quotes ? <Text style={ui.muted}>Incluye Presupuestos del Plan Profesional</Text> : null}
            {plan.description ? <Text style={ui.muted}>{plan.description}</Text> : null}
            {plan.trial_days > 0 ? <Text style={ui.muted}>{plan.trial_days === 1 ? '1 día' : `${plan.trial_days} días`} de prueba</Text> : null}
          </View>) : <Text style={styles.empty}>Todavía no hay planes para mostrar.</Text>}
        </View>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.heading}>Movimientos recientes</Text>
          <View style={styles.ledger}>
            {account.payments.length ? account.payments.map((payment, index) => <View key={payment.id}
              style={[styles.movement, index > 0 && styles.divider]}>
              <Ionicons name="receipt-outline" size={18} color={COLORS.brand} />
              <View style={styles.movementCopy}>
                <Text style={styles.itemTitle}>{money(payment.amount, payment.currency)}</Text>
                <Text style={ui.muted}>{billingDate(payment.occurred_at) || 'Fecha sin informar'}</Text>
              </View>
              <Text style={styles.movementState}>{Object.hasOwn(paymentStates, payment.status) ? paymentStates[payment.status] : 'Sin confirmar'}</Text>
            </View>) : <Text style={styles.empty}>Todavía no hay movimientos registrados.</Text>}
          </View>
        </View>
      </> : null}
    </BrandScrollView>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 18, maxWidth: 700, width: '100%', alignSelf: 'center' },
  legalLinks: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feedback: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12 },
  hero: { gap: 10, padding: 16, borderRadius: LAYOUT.cardRadius, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  heroIcon: { width: 35, height: 35, backgroundColor: COLORS.accentSoft, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  heroCopy: { flex: 1, minWidth: 0, gap: 2 },
  heroLabel: { fontFamily: FONTS.subtitle, fontSize: 14, color: COLORS.textSecondary },
  heroTitle: { fontFamily: FONTS.title, fontSize: 20, color: COLORS.brand },
  heroDetails: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  heroMeta: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 20 },
  section: { gap: 8 },
  heading: { fontFamily: FONTS.title, fontSize: 17, color: COLORS.brand },
  plan: { gap: 4, padding: 13, borderRadius: LAYOUT.cardRadius, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  planTop: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  planName: { flexGrow: 1, flexShrink: 1 },
  itemTitle: { fontFamily: FONTS.title, fontSize: 14, color: COLORS.brand },
  price: { fontFamily: FONTS.title, fontSize: 20, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  pill: { backgroundColor: COLORS.accentSoft, color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, borderRadius: 8, overflow: 'hidden', paddingVertical: 4, paddingHorizontal: 7 },
  empty: { ...ui.muted, padding: 13 },
  ledger: { borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.cardRadius, backgroundColor: COLORS.card },
  movement: { flexDirection: 'row', alignItems: 'center', minHeight: 61, gap: 8, padding: 12 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderColor: COLORS.border },
  movementCopy: { flex: 1, minWidth: 0, gap: 3 },
  movementState: { maxWidth: '37%', fontFamily: FONTS.subtitle, fontSize: 12, textAlign: 'right', color: COLORS.brand },
});
