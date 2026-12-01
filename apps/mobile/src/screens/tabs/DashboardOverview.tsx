import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import ProfilePhoto from '../../components/molecules/ProfilePhoto';
import FirstStepsCard from '../../components/organisms/FirstStepsCard';
import DashboardAnnouncements from './DashboardAnnouncements';
import DashboardConstructionCard from './DashboardConstructionCard';
import { useProfessionalIdentity } from '../../hooks/useProfessionalIdentity';
import { projectRepository } from '../../projects/projectServices';
import { mergeProjects } from '../../projects/projectWorkspace';
import { professionalSpecialties, publicProfileImage } from '../../services/professionalProfile';
import { COLORS, FONTS } from '../../utils/theme';

type Icon = React.ComponentProps<typeof Ionicons>['name'];
type Shortcut = { title: string; detail: string; icon: Icon; onPress: () => void };
type DashboardSummary = { active_jobs: number; unscheduled: number; unread: number; opportunities_available?: number };
type Props = {
  owner: string;
  offline: boolean;
  summary?: DashboardSummary;
  quoteCount: number | null;
  pendingQuotes: number;
  collected: string;
  onQuotes: () => void;
  onCreateQuote: () => void;
};

async function projectCount(owner: string, offline: boolean) {
  const totals = await Promise.all((['AR', 'UY'] as const).map(async countryCode => {
    const scope = { owner, countryCode };
    const [local, remote] = await Promise.all([
      projectRepository.local(scope),
      offline ? Promise.resolve([]) : projectRepository.remote(scope),
    ]);
    return mergeProjects(local, remote).length;
  }));
  return totals[0] + totals[1];
}

function ShortcutCard({ title, detail, icon, onPress, compact = false }: Shortcut & { compact?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title} accessibilityHint={detail} onPress={onPress}
    style={({ pressed }) => [styles.card, compact && styles.rowCard, pressed && styles.pressed]}>
    <View style={styles.cardIcon}><Ionicons name={icon} size={19} color={COLORS.brand} /></View>
    <View style={styles.cardCopy}>
      <Text style={styles.cardTitle}>{title}</Text>
      <Text style={styles.detail}>{detail}</Text>
    </View>
    <Ionicons name="chevron-forward" size={15} color={COLORS.textSecondary} style={compact ? undefined : styles.cardArrow} />
  </Pressable>;
}

export default function DashboardOverview({ owner, offline, summary, quoteCount, pendingQuotes, collected, onQuotes, onCreateQuote }: Props) {
  const navigation = useNavigation<any>();
  const [toolsOpen, setToolsOpen] = useState(false);
  const profile = useProfessionalIdentity(owner, !offline);
  const name = profile.data?.full_name?.trim() || '';
  const trades = professionalSpecialties(profile.data?.specialties);
  const visibleTrades = trades.slice(0, 2);
  const moreTrades = trades.length - visibleTrades.length;
  const avatar = publicProfileImage(profile.data?.avatar_url);
  const profileName = name || 'Mi perfil';
  const profileDetail = visibleTrades.join(' · ') || (profile.data ? 'Oficio sin informar' : 'Perfil profesional');
  const moreTradesLabel = moreTrades === 1 ? ', 1 rubro más' : moreTrades > 1 ? `, ${moreTrades} rubros más` : '';
  const projectTotal = useQuery({
    queryKey: ['dashboard-project-count', owner, offline],
    queryFn: () => projectCount(owner, offline),
    enabled: Boolean(owner),
    networkMode: offline ? 'always' : 'online',
    staleTime: 30_000,
    retry: false,
  });
  const refetchProjects = projectTotal.refetch;
  const refetchProfile = profile.refetch;
  useFocusEffect(useCallback(() => {
    if (owner) void refetchProjects({ cancelRefetch: false });
  }, [owner, refetchProjects]));
  useFocusEffect(useCallback(() => {
    if (owner && !offline) void refetchProfile({ cancelRefetch: false });
  }, [owner, offline, refetchProfile]));
  const main: Shortcut[] = [
    { title: 'Proyectos', detail: projectTotal.data !== undefined && !projectTotal.error
      ? `${projectTotal.data} ${offline ? 'guardados en este dispositivo' : 'entre Argentina y Uruguay'}`
      : 'Diseño y obra', icon: 'folder-outline', onPress: () => navigation.navigate('Proyectos') },
    { title: 'Presupuestos', detail: quoteCount === null ? 'Historial y estados'
      : `${quoteCount} en la lista · ${pendingQuotes} pendientes`, icon: 'document-text-outline', onPress: onQuotes },
    { title: 'Catálogo de precios', detail: 'Mano de obra y materiales',
      icon: 'book-outline', onPress: () => navigation.navigate('Catalogo', { initialTab: 'labor' }) },
    { title: 'Trabajos', detail: summary ? `${summary.active_jobs} activos · ${summary.unscheduled} por coordinar`
      : 'Trabajos asignados', icon: 'briefcase-outline', onPress: () => navigation.navigate('ProfessionalWork', { section: 'jobs' }) },
  ];
  const resources: Shortcut[] = [
    { title: 'Oportunidades', detail: typeof summary?.opportunities_available === 'number' ? `${summary.opportunities_available} disponibles` : 'Solicitudes y propuestas', icon: 'search-outline', onPress: () => navigation.navigate('ProfessionalWork') },
    { title: 'Mensajes', detail: 'Conversaciones de tus solicitudes', icon: 'chatbubble-outline', onPress: () => navigation.navigate('RequestMessages') },
    { title: 'Mapa operativo', detail: 'Solicitudes y oportunidades cercanas', icon: 'compass-outline', onPress: () => navigation.navigate('Operativo') },
    { title: 'Mapa de trabajos', detail: 'Ubicaciones de obra guardadas', icon: 'map-outline', onPress: () => navigation.navigate('Mapa') },
    { title: 'Notificaciones', detail: summary ? `${summary.unread} sin leer` : 'Actividad de tu cuenta', icon: 'notifications-outline', onPress: () => navigation.navigate('Notificaciones') },
    { title: 'Mi perfil público', detail: 'Tu ficha en la vidriera de técnicos', icon: 'storefront-outline', onPress: () => navigation.navigate('TechnicianPublicProfile') },
    { title: 'Caja, Finanzas y Clientes', detail: `Cobrado este mes: ${collected}`, icon: 'wallet-outline', onPress: () => navigation.navigate('Más') },
    { title: 'Comunidad', detail: 'Publicaciones y comentarios', icon: 'chatbubbles-outline', onPress: () => navigation.navigate('Community') },
  ];

  return <View style={styles.section}>
    <Pressable accessibilityRole="button" accessibilityLabel={`${profileName}, ${profileDetail}${moreTradesLabel}`}
      accessibilityHint="Abre tu perfil de comunidad y tus publicaciones" onPress={() => navigation.navigate('CommunityProfile')}
      style={({ pressed }) => [styles.profile, pressed && styles.pressed]}>
      <ProfilePhoto key={`${owner}:${avatar || ''}`} uri={avatar} name={name} />
      <View style={styles.cardCopy}>
        <Text style={styles.profileName} numberOfLines={2}>{profileName}</Text>
        <View style={styles.profileTrades}>
          <Text style={styles.profileTrade} numberOfLines={1}>{profileDetail}</Text>
          {moreTrades > 0 ? <Text style={styles.moreTrades}>+{moreTrades}</Text> : null}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={COLORS.brand} />
    </Pressable>
    <FirstStepsCard owner={owner} audience="tecnico" steps={[
      { label: 'Crear mi primer presupuesto', detail: 'Cargá un cliente y agregá partidas.', icon: 'document-text-outline', onPress: onCreateQuote },
      { label: 'Empezar un proyecto', detail: 'Elegí el rubro y organizá la obra.', icon: 'folder-outline', onPress: () => navigation.navigate('NewProject') },
      { label: 'Revisar mi perfil profesional', detail: 'Actualizá tus especialidades, zona y fotos.', icon: 'person-outline', onPress: () => navigation.navigate('Perfil') },
    ]} />
    <Text accessibilityRole="header" style={styles.heading}>Tu actividad</Text>
    <View style={styles.grid}>
      {main.map(item => <View key={item.title} style={styles.cell}><ShortcutCard {...item} /></View>)}
    </View>
    <DashboardConstructionCard onPress={() => navigation.navigate('DesignWorkspace', { mode: 'construction' })} />
    <DashboardAnnouncements />
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: toolsOpen }} onPress={() => setToolsOpen(value => !value)}
      style={({ pressed }) => [styles.tools, pressed && styles.pressed]}>
      <View style={styles.cardIcon}><Ionicons name="apps-outline" size={19} color={COLORS.brand} /></View>
      <View style={styles.cardCopy}>
        <Text style={styles.cardTitle}>Herramientas y actividad</Text>
        <Text style={styles.detail}>Mapas, notificaciones, Caja y más</Text>
      </View>
      <Ionicons name={toolsOpen ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.brand} />
    </Pressable>
    {toolsOpen ? <View style={styles.resources}>
      {resources.map(item => <ShortcutCard key={item.title} {...item} compact />)}
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 10, marginBottom: 18 },
  profile: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, marginBottom: 4, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white },
  profileName: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 18, lineHeight: 23 },
  profileTrades: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  profileTrade: { flexShrink: 1, color: COLORS.textSecondary, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  moreTrades: { color: COLORS.brand, backgroundColor: COLORS.accentSoft, fontFamily: FONTS.title, fontSize: 11, lineHeight: 17, paddingHorizontal: 6, borderRadius: 7 },
  heading: { fontFamily: FONTS.title, fontSize: 20, color: COLORS.text, marginBottom: 2 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, marginHorizontal: -5 },
  cell: { flexBasis: '50%', flexGrow: 1, minWidth: 136, paddingHorizontal: 5 },
  card: { flex: 1, position: 'relative', borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white, gap: 8, padding: 12 },
  cardIcon: { alignSelf: 'flex-start', backgroundColor: COLORS.accentSoft, width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, minWidth: 0, gap: 3 },
  cardArrow: { position: 'absolute', top: 19, right: 10 },
  cardTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 20 },
  detail: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  pressed: { opacity: .72 },
  tools: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white },
  resources: { gap: 6 },
  rowCard: { flexDirection: 'row', alignItems: 'center', minHeight: 62 },
});
