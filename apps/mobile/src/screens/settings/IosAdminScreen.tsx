import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { workflowRequest } from '../../api/workflows';
import { BrandHeaderRow } from '../../components/molecules/BrandHeaderRow';
import { sessionDevices } from '../../services/sessionDevices';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import PasswordRecoveryDialog from '../auth/PasswordRecoveryDialog';

type AccountSummary = { registered: number; verified: number; updated_at: string; password_available: boolean };
type SummaryState = { status: 'loading' } | { status: 'error'; message: string }
  | { status: 'ready'; summary: AccountSummary };

function isSummary(value: unknown): value is AccountSummary {
  const summary = value as Partial<AccountSummary> | null;
  return !!summary && typeof summary.registered === 'number' && Number.isSafeInteger(summary.registered)
    && typeof summary.verified === 'number' && Number.isSafeInteger(summary.verified)
    && summary.verified >= 0 && summary.registered >= summary.verified
    && typeof summary.password_available === 'boolean'
    && typeof summary.updated_at === 'string' && Number.isFinite(Date.parse(summary.updated_at));
}

export default function IosAdminScreen({ owner, email, sessionExpiry }: {
  owner: string; email?: string; sessionExpiry?: number;
}) {
  const [refresh, setRefresh] = useState(0);
  const [active, setActive] = useState(AppState.currentState !== 'background' && AppState.currentState !== 'inactive');
  const [state, setState] = useState<SummaryState>({ status: 'loading' });
  const [signingOut, setSigningOut] = useState(false);
  const [signOutIssue, setSignOutIssue] = useState('');
  const [showPasswordRecovery, setShowPasswordRecovery] = useState(false);

  useEffect(() => {
    const listener = AppState.addEventListener('change', next => {
      setActive(next === 'active');
      if (next !== 'active') setState({ status: 'loading' });
    });
    return () => listener.remove();
  }, []);

  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setState({ status: 'loading' });
    workflowRequest({ owner }, 'ios-admin-workflow', { action: 'summary' }, controller.signal).then(result => {
      if (!isSummary(result)) throw new Error('El resumen recibido está incompleto. Volvé a intentar.');
      if (!controller.signal.aborted) setState({ status: 'ready', summary: result });
    }).catch(error => {
      if (!controller.signal.aborted) {
        setState({ status: 'error', message: error instanceof Error ? error.message : 'No pudimos cargar el resumen.' });
      }
    });
    return () => controller.abort();
  }, [owner, active, refresh, sessionExpiry]);

  const signOut = async () => {
    setSigningOut(true);
    setSignOutIssue('');
    try {
      await sessionDevices.signOut(owner);
    } catch {
      setSignOutIssue('No pudimos cerrar la sesión. Revisá la conexión y volvé a intentar.');
      setSigningOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.screen}>
      <BrandHeaderRow heading="UrbanFix" />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.identity}>
          <View style={styles.badge} accessible={false}>
            <Ionicons name="shield-checkmark-outline" color={COLORS.brand} size={27} />
          </View>
          <Text accessibilityRole="header" style={styles.title}>Administración</Text>
          {email ? <Text style={styles.email}>{email}</Text> : null}
        </View>
        {active && state.status === 'ready' ? (
          <View style={styles.summary}>
            <Text accessibilityRole="header" style={styles.heading}>Registros de los últimos 7 días</Text>
            <View style={styles.metrics}>
              <View style={styles.metric}>
                <Text style={styles.number}>{state.summary.registered}</Text>
                <Text style={styles.label}>Cuentas nuevas</Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.number}>{state.summary.verified}</Text>
                <Text style={styles.label}>Correos confirmados</Text>
              </View>
            </View>
            <Text style={styles.updated}>Actualizado {new Date(state.summary.updated_at).toLocaleString('es-AR', {
              timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
            })}</Text>
          </View>
        ) : null}
        {active && state.status === 'loading' ? (
          <View style={styles.status} accessibilityLiveRegion="polite">
            <ActivityIndicator color={COLORS.brand} />
            <Text style={styles.label}>Consultando el acceso</Text>
          </View>
        ) : null}
        {active && state.status === 'error' ? <Text accessibilityRole="alert" style={styles.notice}>{state.message}</Text> : null}
        <Pressable accessibilityRole="button" style={styles.action} disabled={!active || state.status === 'loading'}
          onPress={() => setRefresh(current => current + 1)}>
          <Ionicons name="refresh-outline" size={20} color={COLORS.brand} />
          <Text style={styles.actionLabel}>Actualizar</Text>
        </Pressable>
        {active && state.status === 'ready' && state.summary.password_available && email ? (
          <Pressable accessibilityRole="button" style={styles.action} disabled={signingOut}
            onPress={() => setShowPasswordRecovery(true)}>
            <Ionicons name="key-outline" size={20} color={COLORS.brand} />
            <Text style={styles.actionLabel}>Configurar contraseña</Text>
          </Pressable>
        ) : null}
        <Pressable accessibilityRole="button" style={styles.action} disabled={signingOut}
          onPress={() => { void signOut(); }}>
          <Ionicons name="log-out-outline" size={20} color={COLORS.brand} />
          <Text style={styles.actionLabel}>{signingOut ? 'Cerrando sesión…' : 'Cerrar sesión'}</Text>
        </Pressable>
        {signOutIssue ? <Text accessibilityRole="alert" style={styles.notice}>{signOutIssue}</Text> : null}
      </ScrollView>
      {showPasswordRecovery && email ? <PasswordRecoveryDialog email={email} onClose={() => setShowPasswordRecovery(false)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { padding: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom, gap: 12 },
  identity: { backgroundColor: COLORS.brand, borderRadius: LAYOUT.cardRadius, padding: 20, gap: 6 },
  badge: { alignSelf: 'flex-start', padding: 9, backgroundColor: COLORS.accentSoft, borderRadius: 12, marginBottom: 4 },
  title: { color: COLORS.white, fontFamily: FONTS.title, fontSize: 26 },
  email: { color: COLORS.accentSoft, fontFamily: FONTS.body, fontSize: 15 },
  summary: { backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.cardRadius, padding: 16, gap: 12 },
  heading: { color: COLORS.text, fontFamily: FONTS.title, fontSize: 17 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  metric: { flexGrow: 1, flexBasis: 112, backgroundColor: COLORS.surfaceMuted, borderRadius: 12, padding: 12 },
  number: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 29 },
  label: { color: COLORS.text, fontFamily: FONTS.subtitle, fontSize: 14 },
  updated: { color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 13 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16 },
  notice: { color: COLORS.text, fontFamily: FONTS.body, padding: 14, backgroundColor: COLORS.accentSoft, borderRadius: 12 },
  action: { minHeight: LAYOUT.controlHeight, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius },
  actionLabel: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 15 },
});
