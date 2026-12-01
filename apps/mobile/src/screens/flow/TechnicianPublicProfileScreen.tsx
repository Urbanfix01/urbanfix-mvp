import React, { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import PublicTechnicianProfileView from '../../components/organisms/PublicTechnicianProfileView';
import { ScreenHeader } from '../../components/molecules/ScreenHeader';
import { supabase } from '../../lib/supabase';
import { runAuthTransition } from '../../lib/authTransitions';
import { useProjectOwner } from '../../projects/ProjectSession';
import { ownerProfessionalPreview } from '../../services/professionalProfile';
import type { ClientTechnicianProfile } from '../../api/client';
import { COLORS, FONTS } from '../../utils/theme';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

export default function TechnicianPublicProfileScreen() {
  const owner = useProjectOwner();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ owner: string; loading: boolean; error: string; published: boolean; preview: Partial<ClientTechnicianProfile> | null }>({ owner: '', loading: true, error: '', published: false, preview: null });
  useFocusEffect(useCallback(() => {
    let active = true;
    setState({ owner, loading: true, error: '', published: false, preview: null });
    const load = async () => {
      try {
        const current = await runAuthTransition(() => supabase.auth.getUser());
        if (current.error || current.data.user?.id !== owner) throw Error('Account changed');
        const result = await supabase.from('profiles').select('*').eq('id', owner).maybeSingle();
        if (result.error || result.data?.id !== owner) throw Error('Profile unavailable');
        const check = await runAuthTransition(() => supabase.auth.getUser());
        if (!active) return;
        if (check.error || check.data.user?.id !== owner) throw Error('Account changed');
        const published = result.data.access_granted === true && result.data.profile_published === true;
        setState({ owner, loading: false, error: '', published, preview: published ? null : ownerProfessionalPreview(result.data) });
      } catch {
        if (active) setState({ owner, loading: false, error: 'No pudimos comprobar tu perfil. Revisá la conexión y volvé a intentar.', published: false, preview: null });
      }
    };
    void load();
    return () => { active = false; };
  }, [owner, attempt]));
  const current = state.owner === owner;
  if (!current || state.loading) return <View style={styles.container}>
    <ScreenHeader showBack />
    <ScreenTitle title="Perfil público" subtitle="Vista previa" inset />
    <View style={styles.center}><ActivityIndicator color={COLORS.primary} /><Text style={styles.loadingText}>Preparando tu perfil...</Text></View>
  </View>;
  if (state.error) return <View style={styles.container}>
    <ScreenHeader showBack />
    <ScreenTitle title="Perfil público" subtitle="Vista previa" inset />
    <View style={styles.center}><Text accessibilityRole="alert" style={styles.errorText}>{state.error}</Text>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver a comprobar mi perfil" onPress={() => setAttempt(value => value + 1)}><Text>Volver a intentar</Text></TouchableOpacity>
    </View>
  </View>;
  return <PublicTechnicianProfileView key={owner} technicianId={owner} headerTitle="Perfil público"
    headerSubtitle={state.published ? 'Perfil publicado' : 'Vista previa privada'}
    heroEyebrow={state.published ? 'Así te ven los clientes' : 'Solo vos podés ver esta vista previa'}
    previewNote={state.published ? 'Esta ficha consulta la información pública de tu cuenta.' : 'Tu perfil todavía no está publicado. Esta vista privada muestra tus datos comerciales guardados; no incluye documentos, información bancaria ni ubicación exacta.'}
    privatePreview={!state.published} technicianFallback={state.preview}
    shareProfileId={state.published ? owner : ''} shareUnavailableReason="Tu perfil todavía no está publicado." />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    gap: 12,
  },
  loadingText: {
    fontFamily: FONTS.body,
    color: COLORS.textSecondary,
    fontSize: 13,
  },
  errorCard: {
    width: '100%',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
    padding: 16,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  errorText: {
    flex: 1,
    fontFamily: FONTS.body,
    color: '#991B1B',
    fontSize: 13,
    lineHeight: 19,
  },
});
