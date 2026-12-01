import React, { useEffect } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { readQuotePlanAccess } from '../../services/quotePlanAccess';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import JobConfigScreen from './JobConfigScreen';

export default function QuoteEntryScreen() {
  const owner = useProjectOwner();
  const route = useRoute();
  const params = route.params as { quote?: { id?: string } } | undefined;
  return Platform.OS === 'android' || params?.quote?.id
    ? <JobConfigScreen />
    : <NewQuoteAccess key={owner} owner={owner} />;
}

function NewQuoteAccess({ owner }: { owner: string }) {
  const navigation = useNavigation<any>();
  const saved = useSavedAccount();
  const access = useQuery({
    queryKey: ['quote-plan-access', owner],
    queryFn: ({ signal }) => readQuotePlanAccess(owner, signal),
    enabled: !saved, retry: false, gcTime: 0, refetchOnWindowFocus: false, refetchOnReconnect: false,
  });
  const locked = access.data === false;
  const { refetch } = access;
  useEffect(() => {
    if (!locked || saved) return;
    return navigation.addListener('focus', () => { void refetch({ cancelRefetch: false }); });
  }, [locked, navigation, refetch, saved]);

  if (access.data === true) return <JobConfigScreen />;

  return <View style={ui.root}>
    <ProjectHeader back={navigation.goBack} />
    <BrandScrollView contentContainerStyle={[ui.content, styles.content]}>
      <ScreenTitle title="Nuevo presupuesto" />
      {saved || access.isPaused ? <Notice text="Conectate a Internet para comprobar tu Plan Profesional." />
        : access.isError ? <>
          <Notice text="No pudimos comprobar tu plan. Revisá la conexión y volvé a intentar." />
          <Action title="Reintentar" icon="refresh" busy={access.isFetching} onPress={() => void refetch()} />
        </>
        : !locked ? <View style={styles.loading}>
          <ActivityIndicator color={COLORS.brand} />
          <Text accessibilityLiveRegion="polite" style={ui.muted}>Comprobando tu plan…</Text>
        </View>
        : <>
          <View style={styles.card}>
            <View style={styles.icon}><Ionicons name="document-text-outline" size={25} color={COLORS.brand} /></View>
            <Text accessibilityRole="header" style={styles.title}>Creá presupuestos con el Plan Profesional</Text>
            <Text style={styles.detail}>Armá partidas con cantidades y precios, y compartí el presupuesto en PDF con tus clientes.</Text>
            <Action title="Ver planes" icon="arrow-forward" primary
              onPress={() => navigation.navigate('BillingAccount', { fromNewQuote: true })} />
          </View>
          <View style={styles.history}>
            <Ionicons name="folder-open-outline" size={20} color={COLORS.brand} />
            <Text style={styles.historyText}>Podés seguir consultando y descargando tus presupuestos anteriores.</Text>
          </View>
          <Action title="Ver mis presupuestos" icon="list-outline"
            onPress={() => navigation.replace('Quotes')} />
        </>}
    </BrandScrollView>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 14, alignSelf: 'center', width: '100%', maxWidth: 540 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 12 },
  card: { backgroundColor: COLORS.brand, borderRadius: LAYOUT.cardRadius, padding: 16, gap: 14 },
  icon: { backgroundColor: COLORS.accentSoft, width: 46, height: 46, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  title: { color: COLORS.white, fontFamily: FONTS.title, fontSize: 22, lineHeight: 28 },
  detail: { color: COLORS.accentSoft, fontFamily: FONTS.body, fontSize: 14, lineHeight: 21 },
  history: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12,
    borderRadius: LAYOUT.controlRadius, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  historyText: { flex: 1, color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 19 },
});
