import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { BrandScrollView } from '../navigation/BrandScreenScroll';
import { useOpenOfixChat } from '../navigation/ofixChatContext';
import { useProfessionalTabScroll } from '../navigation/professionalTabScroll';
import { ScreenTitle } from '../components/molecules/ScreenTitle';
import { normalizeRubroText } from '../utils/rubros';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';
import { Notice, ProjectHeader, type IconName, ui } from './ProjectUI';
import { DirectoryGroup, DirectoryRow } from './SettingsDirectory';
import { useUrbanFixBrowser } from './useUrbanFixBrowser';

type Tool = { title: string; icon: IconName; keywords?: string } & (
  { route: string; params?: { initialTab: 'material' | 'labor' } } | { path: string } | { assistant: true }
);

const toolGroups: { title: string; tools: Tool[] }[] = [
  { title: 'Asistente', tools: [
    { title: 'OFI-X', icon: 'chatbox-ellipses-outline', assistant: true, keywords: 'ayuda guia chat asistente ofix' },
  ] },
  { title: 'Gestión profesional', tools: [
    { title: 'Caja', icon: 'wallet-outline', route: 'CashWorkspace', keywords: 'cobros pagos saldo' },
    { title: 'Clientes', icon: 'people-outline', route: 'ProfessionalClients', keywords: 'contactos' },
    { title: 'Finanzas', icon: 'bar-chart-outline', route: 'FinanceWorkspace', keywords: 'ingresos gastos deudas' },
  ] },
  { title: 'Trabajos y mensajes', tools: [
    { title: 'Mensajes', icon: 'chatbubble-outline', route: 'RequestMessages', keywords: 'conversaciones chat solicitudes' },
    { title: 'Mapa de trabajos', icon: 'map-outline', route: 'Mapa', keywords: 'ubicaciones' },
  ] },
  { title: 'Catálogos y recursos', tools: [
    { title: 'Catálogo de precios', icon: 'book-outline', route: 'Catalogo', keywords: 'costos rubros' },
    { title: 'Materiales y renders', icon: 'cube-outline', route: 'Catalogo', params: { initialTab: 'material' } },
    { title: 'Valores de mano de obra', icon: 'receipt-outline', route: 'Catalogo', params: { initialTab: 'labor' }, keywords: 'precios tarifas' },
    { title: 'Escuelita', icon: 'school-outline', path: '/diseno-y-obra/escuelita', keywords: 'cursos aprendizaje' },
    { title: 'Ficha de obra y entregas', icon: 'folder-open-outline', path: '/diseno-y-obra/proyectos' },
    { title: 'Normativas', icon: 'library-outline', path: '/diseno-y-obra/normas', keywords: 'normas' },
  ] },
  { title: 'Comunidad', tools: [
    { title: 'Ver Comunidad', icon: 'chatbubbles-outline', route: 'Community' },
    { title: 'Mis publicaciones', icon: 'person-circle-outline', route: 'CommunityProfile' },
  ] },
];

export default function MoreScreen() {
  const { onScroll } = useProfessionalTabScroll();
  const navigation = useNavigation<any>();
  const openOfixChat = useOpenOfixChat();
  const { open, opening, error } = useUrbanFixBrowser();
  const [search, setSearch] = useState('');
  const terms = normalizeRubroText(search).split(' ').filter(Boolean);
  const groups = toolGroups.map(({ title, tools }) => ({
    title,
    tools: tools.filter(tool => {
      const text = normalizeRubroText([title, tool.title, tool.keywords].join(' '));
      return terms.every(term => text.includes(term));
    }),
  })).filter(group => group.tools.length);

  return <SafeAreaView edges={[]} style={ui.root}>
    <ProjectHeader />
    <BrandScrollView contentContainerStyle={[ui.content, styles.content]}
      onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled">
      <ScreenTitle title="Herramientas" />
      <Pressable accessibilityRole="button" accessibilityLabel="Cuenta y seguridad"
        onPress={() => navigation.navigate('AccountSettings')} style={({ pressed }) => [styles.account, pressed && ui.pressed]}>
        <View style={styles.accountIcon}>
          <Ionicons name="person-circle-outline" size={25} color={COLORS.brand} />
        </View>
        <View style={styles.accountCopy}>
          <Text style={styles.accountTitle}>Cuenta y seguridad</Text>
          <Text style={styles.accountSubtitle}>Perfil, notificaciones y preferencias</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={COLORS.brand} />
      </Pressable>
      <View style={styles.search}>
        <Ionicons name="search-outline" size={19} color={COLORS.brand} />
        <TextInput style={styles.input} accessibilityLabel="Buscar herramienta" placeholder="Buscá una herramienta"
          placeholderTextColor={COLORS.textSecondary} autoCapitalize="none" autoCorrect={false} value={search}
          onChangeText={setSearch} returnKeyType="search" />
        {search ? <Pressable accessibilityRole="button" accessibilityLabel="Limpiar búsqueda"
          style={styles.clear} onPress={() => setSearch('')}>
          <Ionicons name="close-circle-outline" size={19} color={COLORS.brand} />
        </Pressable> : null}
      </View>
      <Notice text={error} />
      {groups.map(group => <DirectoryGroup key={group.title} title={group.title}>
        {group.tools.map((tool, index) => 'path' in tool
          ? <DirectoryRow key={tool.title} title={tool.title} icon={tool.icon} web divider={index > 0}
            disabled={!!opening} busy={opening === tool.path} onPress={() => void open(tool.path)} />
          : <DirectoryRow key={tool.title} title={tool.title} icon={tool.icon} divider={index > 0}
            onPress={'assistant' in tool ? openOfixChat : () => navigation.navigate(tool.route, tool.params)} />)}
      </DirectoryGroup>)}
      {groups.length === 0 ? <Text style={ui.muted} accessibilityLiveRegion="polite">No encontramos herramientas con esa búsqueda.</Text> : null}
    </BrandScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  content: { gap: 16 },
  account: { flexDirection: 'row', alignItems: 'center', minHeight: 65, gap: 12, padding: 11, backgroundColor: COLORS.accentSoft, borderColor: COLORS.border, borderWidth: 1, borderRadius: LAYOUT.cardRadius },
  accountIcon: { height: 40, width: 40, borderRadius: 11, backgroundColor: COLORS.white, alignItems: 'center', justifyContent: 'center' },
  accountCopy: { flex: 1, minWidth: 0, gap: 3 },
  accountTitle: { fontFamily: FONTS.title, fontSize: 14, color: COLORS.brand },
  accountSubtitle: { fontFamily: FONTS.body, fontSize: 12, lineHeight: 17, color: COLORS.textSecondary },
  search: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 13, paddingRight: 4, backgroundColor: COLORS.white, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius },
  input: { flex: 1, minWidth: 0, minHeight: LAYOUT.controlHeight, color: COLORS.text, fontFamily: FONTS.body, fontSize: 14, paddingRight: 8 },
  clear: { width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, justifyContent: 'center', alignItems: 'center' },
});
