import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import {
  ActivityIndicator,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';

import { clientOperations } from '../../services/clientOperations';
import { supabase } from '../../lib/supabase';
import { ScreenHeader } from '../../components/molecules/ScreenHeader';
import { COLORS, FONTS, FORM } from '../../utils/theme';
import { useProjectOwner } from '../../projects/ProjectSession';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import FirstStepsCard, { ProfileSetupNote } from '../../components/organisms/FirstStepsCard';
import ProfilePhoto from '../../components/molecules/ProfilePhoto';
import { publicProfileImage } from '../../services/professionalProfile';

const getFirstName = (value: string) => {
  const parts = String(value || '').trim().split(/\s+/).filter(Boolean);
  return parts[0] || '';
};

type ClientProfileScreenProps = {
  requiredCompletion?: boolean;
  onProfileUpdated?: () => void;
};
type EditableProfileField = 'full_name' | 'phone' | 'city';

export default function ClientProfileScreen({
  requiredCompletion = false,
  onProfileUpdated,
}: ClientProfileScreenProps) {
  const { width } = useWindowDimensions();
  const owner = useProjectOwner();
  const navigation = useNavigation<any>();
  const alive = useRef(true), loaded = useRef(false), loadGeneration = useRef(0), workspaceGeneration = useRef(0);
  const dirtyFields = useRef(new Set<EditableProfileField>()), editVersion = useRef(0), savePending = useRef(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [avatar, setAvatar] = useState<string | null>(null);
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [message, setMessage] = useState('');
  const [workspaceError, setWorkspaceError] = useState('');
  const [workspace, setWorkspace] = useState<{ total: number; completed: number } | null>(null);

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; loadGeneration.current++; workspaceGeneration.current++; };
  }, []);
  const editField = (field: EditableProfileField, value: string) => {
    dirtyFields.current.add(field); editVersion.current++;
    if (field === 'full_name') setFullName(value);
    else if (field === 'phone') setPhone(value);
    else setCity(value);
  };

  const loadWorkspaceContext = useCallback(async () => {
    const request = ++workspaceGeneration.current;
    setWorkspaceError('');
    try {
      const payload = await clientOperations.activity(owner);
      if (!alive.current || request !== workspaceGeneration.current) return;
      setWorkspace(payload);
    } catch {
      if (!alive.current || request !== workspaceGeneration.current) return;
      setWorkspace(null);
      setWorkspaceError('No pudimos consultar tus solicitudes.');
    }
  }, [owner]);

  const loadProfile = useCallback(
    async (isRefresh = false) => {
      const request = ++loadGeneration.current;
      const isCurrent = () => alive.current && request === loadGeneration.current;
      if (isRefresh) setRefreshing(true);
      else if (!loaded.current) setLoading(true);

      setMessage('');
      try {
        const {
          data: { user },
          error: userError,
        } = await supabase.auth.getUser();

        if (!isCurrent()) return;
        if (userError || !user || user.id !== owner) {
          throw new Error('Sesion no valida.');
        }

        setEmail(String(user.email || ''));

        const { data, error } = await supabase
          .from('profiles')
          .select('full_name, phone, city, avatar_url')
          .eq('id', user.id)
          .maybeSingle();

        if (!isCurrent()) return;
        if (error) throw error;
        setAvatar(publicProfileImage(data?.avatar_url));

        if (!dirtyFields.current.has('full_name')) setFullName(String(data?.full_name || user.user_metadata?.full_name || ''));
        if (!dirtyFields.current.has('phone')) setPhone(String(data?.phone || ''));
        if (!dirtyFields.current.has('city')) setCity(String(data?.city || ''));
        loaded.current = true;

        if (!requiredCompletion) {
          await loadWorkspaceContext();
        } else {
          setWorkspace(null);
          setWorkspaceError('');
        }
      } catch (error: any) {
        if (isCurrent()) setMessage(error?.message || 'No pudimos cargar el perfil.');
      } finally {
        if (isCurrent()) { setLoading(false); setRefreshing(false); }
      }
    },
    [loadWorkspaceContext, requiredCompletion, owner]
  );

  useFocusEffect(
    useCallback(() => {
      void loadProfile();
      return () => { loadGeneration.current++; workspaceGeneration.current++; };
    }, [loadProfile])
  );

  const handleSaveProfile = async () => {
    if (savePending.current) return;
    savePending.current = true;
    const submittedVersion = editVersion.current;
    setSaving(true);
    setMessage('');

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!alive.current) return;
      if (!user || user.id !== owner) throw new Error('No pudimos guardar: la sesión cambió. Volvé a abrir tu perfil.');
      if (!phone.trim() || !city.trim()) {
        throw new Error('Completa telefono y ciudad.');
      }

      const profilePayload: Record<string, unknown> = {
        phone: phone.trim(),
        city: city.trim(),
      };

      if (!requiredCompletion || fullName.trim()) {
        profilePayload.full_name = fullName.trim();
      }

      const { data: updated, error } = await supabase.from('profiles')
        .update(profilePayload).eq('id', owner).select('id').maybeSingle();

      if (!alive.current) return;
      if (error) throw error;
      if (updated?.id !== owner) throw new Error('No pudimos confirmar el guardado. Tus cambios se conservan para reintentar.');
      // An earlier refresh may still contain the values from before this save.
      loadGeneration.current++; setRefreshing(false);
      if (submittedVersion === editVersion.current) dirtyFields.current.clear();
      setMessage(submittedVersion === editVersion.current ? 'Perfil actualizado.' : 'Guardamos los datos enviados. Tenés cambios nuevos sin guardar.');
      if (!requiredCompletion) {
        await loadWorkspaceContext();
      }
      if (alive.current) onProfileUpdated?.();
    } catch (error: any) {
      if (alive.current) setMessage(error?.message || 'No pudimos guardar el perfil.');
    } finally {
      savePending.current = false;
      if (alive.current) setSaving(false);
    }
  };

  const isErrorMessage = /error|no pudimos|invalida|expirada|missing|unauthorized/i.test(message);
  const isCompactScreen = width < 390;
  const firstName = getFirstName(fullName);
  const profileHighlights = [
    { key: 'zone', label: 'Zona base', value: city || 'Pendiente' },
    { key: 'requests', label: 'Solicitudes', value: workspace?.total ?? '—' },
    { key: 'history', label: 'Finalizadas', value: workspace?.completed ?? '—' },
  ];
  const profileSecondaryText = city || email || 'Completa tus datos para coordinar mejor.';
  const profileTitle = requiredCompletion ? 'Completá tu perfil' : 'Mi perfil';
  const saveLabel = requiredCompletion ? 'Guardar y continuar' : 'Guardar perfil';

  return (
    <View style={styles.container}>
      <ScreenHeader />
      {loading ? <ScreenTitle title={profileTitle} inset /> : null}

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator color={COLORS.primary} />
          <Text style={styles.loadingText}>Cargando perfil...</Text>
        </View>
      ) : (
        <BrandScrollView
          contentContainerStyle={styles.content}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadProfile(true)} />}
          showsVerticalScrollIndicator={false}
        >
          <ScreenTitle title={profileTitle} subtitle={requiredCompletion ? undefined : 'Cliente'} />
          {requiredCompletion ? (
            <ProfileSetupNote audience="cliente" />
          ) : (
            <>
              <FirstStepsCard owner={owner} audience="cliente" steps={[
                { label: 'Publicar mi primer pedido', detail: 'Contá qué necesitás hacer en tu casa.', icon: 'create-outline', onPress: () => navigation.navigate('Publicar') },
                { label: 'Buscar profesionales', detail: 'Explorá quién trabaja cerca de tu zona.', icon: 'map-outline', onPress: () => navigation.navigate('Mapa') },
              ]} />
              <TouchableOpacity style={styles.communityLink} accessibilityRole="button"
                accessibilityLabel="Cuenta y seguridad" onPress={() => navigation.navigate('AccountSettings')}>
                <Ionicons name="settings-outline" size={20} color={COLORS.brand} />
                <Text style={styles.communityLinkText}>Cuenta y seguridad</Text>
                <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
              </TouchableOpacity>
              <View style={styles.brandCard}>
                <View style={styles.brandBanner}>
                  <View style={styles.brandGlowPrimary} />
                  <View style={styles.brandGlowSecondary} />
                  <View style={styles.brandBannerContent}>
                    <Text style={styles.brandEyebrow}>Perfil cliente</Text>
                    <Text style={styles.brandBannerTitle}>
                      {firstName ? `Hola, ${firstName}` : 'Tu espacio cliente'}
                    </Text>
                    <Text style={styles.brandBannerText}>
                      Gestiona tu identidad, tu actividad y tus accesos rapidos desde un solo lugar.
                    </Text>
                  </View>
                </View>

                <View style={styles.brandContent}>
                  <TouchableOpacity style={styles.avatarContainer} accessibilityRole="button"
                    accessibilityLabel="Ver mi perfil en Comunidad" onPress={() => navigation.navigate('CommunityProfile')}>
                    <ProfilePhoto key={avatar} uri={avatar} name={fullName} />
                  </TouchableOpacity>

                  <View style={styles.brandInfo}>
                    <Text style={styles.businessName}>{fullName || 'Tu perfil cliente'}</Text>
                    <Text style={styles.personName}>{profileSecondaryText}</Text>
                    <View style={styles.verifiedBadge}>
                      <Ionicons name="checkmark-circle" size={14} color="#FFFFFF" />
                      <Text style={styles.verifiedText}>Cliente UrbanFix</Text>
                    </View>
                  </View>

                  <View style={[styles.profileHighlights, isCompactScreen && styles.profileHighlightsCompact]}>
                    {profileHighlights.map((item) => (
                      <View key={item.key} style={styles.profileHighlightCard}>
                        <Text style={styles.profileHighlightLabel}>{item.label}</Text>
                        <Text style={styles.profileHighlightValue}>{item.value}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              </View>

              <TouchableOpacity style={styles.communityLink} accessibilityRole="button"
                accessibilityLabel="Ver Comunidad" onPress={() => navigation.navigate('Community')}>
                <Ionicons name="chatbubbles-outline" size={20} color={COLORS.brand} />
                <Text style={styles.communityLinkText}>Ver Comunidad</Text>
                <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
              </TouchableOpacity>

              {!!workspaceError && (
                <View style={[styles.noticeCard, styles.noticeCardError]}>
                  <Ionicons name="warning-outline" size={16} color="#991B1B" />
                  <Text style={styles.errorInline}>{workspaceError}</Text>
                </View>
              )}

            </>
          )}

          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <View style={styles.sectionCopy}>
                <Text style={styles.sectionEyebrow}>Tus datos</Text>
                <Text style={styles.cardTitle}>Informacion de contacto</Text>
              </View>
              <View style={styles.sectionPill}>
                <Text style={styles.sectionPillText}>Editable</Text>
              </View>
            </View>
            {!requiredCompletion ? <Text style={styles.sectionDescription}>
              Usamos estos datos para coordinar visitas y encontrar profesionales de tu zona.
            </Text> : null}

            {!requiredCompletion && (
              <>
                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Email</Text>
                  <View style={styles.emailPill}>
                    <Ionicons name="mail-outline" size={15} color="#64748B" />
                    <Text style={styles.emailText}>{email || 'Sin email'}</Text>
                  </View>
                </View>

                <View style={styles.fieldGroup}>
                  <Text style={styles.label}>Nombre y apellido</Text>
                  <TextInput
                    style={styles.input}
                    value={fullName}
                    accessibilityLabel="Nombre y apellido"
                    onChangeText={value => editField('full_name', value)}
                    placeholder="Nombre completo"
                    placeholderTextColor="#94A3B8"
                  />
                </View>
              </>
            )}

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Telefono / WhatsApp</Text>
              <TextInput
                style={styles.input}
                value={phone}
                accessibilityLabel="Teléfono o WhatsApp"
                onChangeText={value => editField('phone', value)}
                placeholder="Tu telefono"
                placeholderTextColor="#94A3B8"
                keyboardType="phone-pad"
              />
            </View>

            <View style={styles.fieldGroup}>
              <Text style={styles.label}>Ciudad</Text>
              <TextInput
                style={styles.input}
                value={city}
                accessibilityLabel="Ciudad"
                onChangeText={value => editField('city', value)}
                placeholder="Tu ciudad"
                placeholderTextColor="#94A3B8"
              />
            </View>

            {!!message && (
              <View style={[styles.feedbackCard, isErrorMessage ? styles.feedbackCardError : styles.feedbackCardSuccess]}>
                <Ionicons
                  name={isErrorMessage ? 'warning-outline' : 'checkmark-circle-outline'}
                  size={16}
                  color={isErrorMessage ? '#991B1B' : '#166534'}
                />
                <Text style={[styles.messageText, isErrorMessage ? styles.messageError : styles.messageSuccess]}>
                  {message}
                </Text>
              </View>
            )}

            <TouchableOpacity style={styles.primaryBtn} accessibilityRole="button" accessibilityLabel={saveLabel}
              disabled={saving} onPress={handleSaveProfile}>
              {saving ? (
                <ActivityIndicator color={COLORS.text} />
              ) : (
                <View style={styles.buttonRow}>
                  <Ionicons name="save-outline" size={16} color="#FFF" />
                  <Text style={styles.primaryBtnText}>{saveLabel}</Text>
                </View>
              )}
            </TouchableOpacity>
          </View>

          {requiredCompletion ? <TouchableOpacity style={styles.communityLink} accessibilityRole="button"
            accessibilityLabel="Cuenta y seguridad" onPress={() => navigation.navigate('AccountSettings')}>
            <Ionicons name="settings-outline" size={20} color={COLORS.brand} />
            <Text style={styles.communityLinkText}>Cuenta y seguridad</Text>
            <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
          </TouchableOpacity> : null}
        </BrandScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loadingWrap: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 10 },
  loadingText: { fontFamily: FONTS.body, color: COLORS.textSecondary },
  content: { padding: 16, gap: 14, paddingBottom: 30 },
  brandCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#EDE6DB',
    overflow: 'hidden',
    shadowColor: '#0F172A',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 10 },
    elevation: 4,
  },
  brandBanner: {
    minHeight: 126,
    paddingHorizontal: 20,
    paddingVertical: 18,
    justifyContent: 'flex-end',
    backgroundColor: '#F5F1E8',
    borderBottomWidth: 1,
    borderBottomColor: '#EFE6D8',
    overflow: 'hidden',
  },
  brandGlowPrimary: {
    position: 'absolute',
    top: -42,
    right: -22,
    width: 168,
    height: 168,
    borderRadius: 84,
    backgroundColor: 'rgba(249, 115, 22, 0.14)',
  },
  brandGlowSecondary: {
    position: 'absolute',
    bottom: -58,
    left: -24,
    width: 148,
    height: 148,
    borderRadius: 74,
    backgroundColor: 'rgba(250, 204, 21, 0.14)',
  },
  brandBannerContent: { gap: 6, maxWidth: '86%' },
  brandEyebrow: {
    fontFamily: FONTS.subtitle,
    color: '#9A8F7B',
    fontSize: 10,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  brandBannerTitle: {
    fontFamily: FONTS.title,
    color: '#0F172A',
    fontSize: 23,
    lineHeight: 28,
  },
  brandBannerText: {
    fontFamily: FONTS.body,
    color: '#475569',
    fontSize: 13,
    lineHeight: 19,
  },
  brandContent: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 22,
    marginTop: -42,
    gap: 12,
  },
  avatarContainer: {
    padding: 4,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#1F2937',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  communityLink: {
    minHeight: 46, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: 12, backgroundColor: COLORS.card,
  },
  communityLinkText: { flex: 1, color: COLORS.brand, fontSize: 14, fontFamily: FONTS.subtitle },
  brandInfo: { alignItems: 'center', gap: 4 },
  businessName: {
    fontFamily: FONTS.title,
    fontSize: 20,
    color: COLORS.text,
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  personName: {
    fontFamily: FONTS.body,
    fontSize: 13,
    color: COLORS.textLight,
    textAlign: 'center',
  },
  verifiedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#0F172A',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    marginTop: 4,
  },
  verifiedText: {
    fontSize: 10,
    color: '#FFFFFF',
    fontFamily: FONTS.subtitle,
    letterSpacing: 0.4,
  },
  profileHighlights: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    width: '100%',
  },
  profileHighlightsCompact: {
    flexDirection: 'column',
  },
  profileHighlightCard: {
    flexGrow: 1,
    minWidth: 96,
    borderWidth: 1,
    borderColor: '#EFE6D8',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 11,
    backgroundColor: '#FBFBF9',
    gap: 4,
  },
  profileHighlightLabel: {
    fontFamily: FONTS.body,
    color: '#9A8F7B',
    fontSize: 11,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  profileHighlightValue: {
    fontFamily: FONTS.subtitle,
    color: '#0F172A',
    fontSize: 13,
  },
  sectionTitle: {
    fontFamily: FONTS.subtitle,
    fontSize: 11,
    color: '#9A8F7B',
    letterSpacing: 1.6,
    textTransform: 'uppercase',
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
    gap: 12,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 2,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  sectionCopy: { flex: 1, gap: 3 },
  sectionEyebrow: {
    fontFamily: FONTS.subtitle,
    color: '#EA580C',
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  sectionPill: {
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: '#FFF7ED',
    borderWidth: 1,
    borderColor: '#FED7AA',
  },
  sectionPillText: {
    fontFamily: FONTS.subtitle,
    color: '#C2410C',
    fontSize: 11,
  },
  sectionDescription: {
    fontFamily: FONTS.body,
    color: '#64748B',
    fontSize: 12,
    lineHeight: 18,
  },
  cardTitle: { fontFamily: FONTS.subtitle, fontSize: 18, color: COLORS.text },
  mapHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  inlineRefreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: '#F8FAFC',
  },
  inlineRefreshText: { fontFamily: FONTS.subtitle, fontSize: 11, color: '#334155' },
  mapBaseText: { fontFamily: FONTS.body, color: '#64748B', fontSize: 12, flex: 1, lineHeight: 18 },
  contextCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: '#FED7AA',
    backgroundColor: '#FFF7ED',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  contextText: {
    fontFamily: FONTS.body,
    color: '#9A3412',
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  noticeCardError: {
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  warningText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#92400E',
    lineHeight: 18,
    flex: 1,
  },
  errorInline: {
    fontFamily: FONTS.body,
    fontSize: 12,
    color: '#991B1B',
    lineHeight: 18,
    flex: 1,
  },
  nearbyLoadingWrap: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingVertical: 22,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#F8FAFC',
  },
  nearbyLoadingText: { fontFamily: FONTS.body, color: '#64748B', fontSize: 12 },
  nearbyListWrap: { gap: 10, marginTop: 2 },
  nearbyRow: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  nearbyRowSelected: {
    borderColor: '#F59E0B',
    backgroundColor: '#FFFBEB',
  },
  nearbyRowMain: { flex: 1, gap: 4 },
  nearbyRowTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexWrap: 'wrap',
  },
  nearbyName: { fontFamily: FONTS.subtitle, fontSize: 13, color: '#0F172A' },
  nearbyMeta: { fontFamily: FONTS.body, fontSize: 12, color: '#64748B' },
  nearbyAddress: { fontFamily: FONTS.body, fontSize: 12, color: '#94A3B8' },
  nearbyRowRight: { alignItems: 'flex-end', gap: 3 },
  nearbyDistance: { fontFamily: FONTS.subtitle, fontSize: 12, color: '#0F172A' },
  nearbyHint: { fontFamily: FONTS.body, fontSize: 11, color: '#64748B' },
  availabilityBadge: {
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  availabilityBadgeOn: {
    borderColor: '#BBF7D0',
    backgroundColor: '#F0FDF4',
  },
  availabilityBadgeOff: {
    borderColor: '#FDE68A',
    backgroundColor: '#FFFBEB',
  },
  availabilityBadgeText: {
    fontFamily: FONTS.subtitle,
    fontSize: 10,
  },
  availabilityBadgeTextOn: { color: '#166534' },
  availabilityBadgeTextOff: { color: '#B45309' },
  emptyMapBox: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 16,
    paddingVertical: 18,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: '#F8FAFC',
  },
  emptyMapText: { fontFamily: FONTS.body, color: '#64748B', fontSize: 12, textAlign: 'center' },
  menuContainer: {
    backgroundColor: '#FFF',
    borderRadius: 16,
    overflow: 'hidden',
    marginBottom: 4,
    borderWidth: 1,
    borderColor: '#EFE6D8',
    shadowColor: '#1F2937',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
    elevation: 3,
  },
  menuOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F3EDE2',
    backgroundColor: '#FFF',
  },
  menuLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: '#FFF3D6',
    borderWidth: 1,
    borderColor: '#F3D59A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuText: { fontSize: 14, fontFamily: FONTS.subtitle, color: COLORS.text },
  badge: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    marginLeft: 6,
  },
  badgeText: { fontSize: 8, fontFamily: FONTS.title, color: '#FFF', letterSpacing: 0.6 },
  chevronCircle: {
    width: 28,
    height: 28,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#F8FAFC',
  },
  fieldGroup: { gap: 6 },
  label: { fontFamily: FONTS.subtitle, color: COLORS.text, fontSize: 13, marginTop: 2 },
  input: FORM.input,
  emailPill: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  emailText: { fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 13 },
  feedbackCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  feedbackCardError: { borderColor: '#FECACA', backgroundColor: '#FEF2F2' },
  feedbackCardSuccess: { borderColor: '#BBF7D0', backgroundColor: '#F0FDF4' },
  messageText: {
    fontFamily: FONTS.body,
    fontSize: 12,
    lineHeight: 18,
    flex: 1,
  },
  messageError: { color: '#991B1B' },
  messageSuccess: { color: '#166534' },
  primaryBtn: { ...FORM.button, marginTop: 6 },
  primaryBtnText: FORM.buttonText,
  buttonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
});
