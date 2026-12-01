import React, { useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { confirmAction } from '../../navigation/confirmAction';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { DirectoryGroup } from '../../projects/SettingsDirectory';
import { Notice, ui } from '../../projects/ProjectUI';
import { deleteCurrentAccount, DELETION_SUCCESS, DELETION_WARNING } from '../../services/accountDeletion';
import { sessionDevices } from '../../services/sessionDevices';
import { COLORS, FONTS } from '../../utils/theme';

type AccountAction = 'exit' | 'delete';

export default function AccountAccess({ owner, showDeletion = true, statusAction }: {
  owner: string; showDeletion?: boolean; statusAction?: ReactNode;
}) {
  const saved = useSavedAccount();
  const mounted = useRef(true);
  const confirmation = useRef<symbol | null>(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState<AccountAction | null>(null);
  const [notice, setNotice] = useState<{ error: boolean; text: string }>();

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; confirmation.current = null; };
  }, []);

  const ask = (action: AccountAction) => {
    const deleting = action === 'delete';
    if (pending.current || confirmation.current || (deleting && saved)) return;
    const request = Symbol();
    confirmation.current = request;
    const title = deleting ? 'Solicitar eliminación' : 'Cerrar sesión';
    const message = deleting ? DELETION_WARNING : 'Para volver a tus herramientas vas a tener que ingresar de nuevo.';
    confirmAction(title, message, async () => {
      if (!mounted.current || confirmation.current !== request || pending.current) return;
      confirmation.current = null;
      pending.current = true;
      setBusy(action);
      setNotice(undefined);
      try {
        if (deleting) {
          await deleteCurrentAccount(owner);
          if (mounted.current) setNotice({ error: false, text: DELETION_SUCCESS });
        } else {
          await sessionDevices.signOut(owner);
        }
      } catch (error) {
        if (mounted.current) setNotice({
          error: true,
          text: error instanceof Error && error.message ? error.message
            : deleting ? 'No pudimos registrar la solicitud.' : 'No pudimos cerrar la sesión. Volvé a intentar.',
        });
      } finally {
        pending.current = false;
        if (mounted.current) setBusy(null);
      }
    }, {
      label: deleting ? 'Solicitar' : 'Salir',
      destructive: true,
      cancel: () => { confirmation.current = null; },
    });
  };

  return <>
    <DirectoryGroup title="Sesión y cuenta">
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cerrar sesión en este dispositivo"
        disabled={!!busy} accessibilityState={{ disabled: !!busy, busy: busy === 'exit' }}
        style={[styles.action, busy && ui.disabled]} onPress={() => ask('exit')}>
        {busy === 'exit' ? <ActivityIndicator color={COLORS.brand} /> : <Ionicons name="log-out-outline" size={21} color={COLORS.brand} />}
        <Text style={styles.label}>Cerrar sesión</Text>
      </TouchableOpacity>
      {showDeletion ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Solicitar eliminación"
        disabled={!!busy || saved} accessibilityState={{ disabled: !!busy || saved, busy: busy === 'delete' }}
        style={[styles.action, styles.divider, (busy || saved) && ui.disabled]} onPress={() => ask('delete')}>
        {busy === 'delete' ? <ActivityIndicator color="#9A3412" /> : <Ionicons name="trash-outline" size={20} color="#9A3412" />}
        <Text style={[styles.label, styles.deleteLabel]}>Solicitar eliminación</Text>
      </TouchableOpacity> : null}
      {statusAction}
    </DirectoryGroup>
    {showDeletion && saved ? <Text style={ui.muted}>Conectate para solicitar la eliminación de la cuenta.</Text> : null}
    {notice?.error ? <Notice text={notice.text} /> : notice
      ? <Text accessibilityLiveRegion="polite" style={styles.success}>{notice.text}</Text> : null}
  </>;
}

const styles = StyleSheet.create({
  action: { paddingHorizontal: 14, paddingVertical: 9, minHeight: 51, flexDirection: 'row', gap: 12, alignItems: 'center' },
  label: { flex: 1, fontFamily: FONTS.subtitle, fontSize: 14, color: COLORS.brand },
  divider: { borderTopColor: COLORS.border, borderTopWidth: StyleSheet.hairlineWidth },
  deleteLabel: { color: '#9A3412' },
  success: { color: '#166534', backgroundColor: '#EDF7F0', borderRadius: 10, padding: 12, fontFamily: FONTS.subtitle, fontSize: 13 },
});
