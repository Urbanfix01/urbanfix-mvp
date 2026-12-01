import React, { useMemo, useRef, useState } from 'react';
import { useBrandBottomClearance, useBrandScrollProps } from '../navigation/BrandScreenScroll';
import { ActivityIndicator, FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useProjectOwner } from './ProjectSession';
import { mergeProjects, PROJECT_TOOLS, type ProjectMeta, type ProjectTool } from './projectWorkspace';
import { useProjects } from './useProjects';
import { useProjectListState } from './useProjectListState';
import { ACTIVE_PROJECT, entryKey, projectListKey, projectListView, type ProjectListAction, type ProjectListEntry, type ProjectListView } from './projectListState';
import { Action, IconButton, Notice, ProjectHeader, TEAL, ui, type IconName } from './ProjectUI';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';
import { useProfessionalTabScroll } from '../navigation/professionalTabScroll';

import { DEFAULT_PROJECT_FILTERS, filterProjectList, PROJECT_BACKUP_OPTIONS, PROJECT_ORDER_OPTIONS, PROJECT_TYPE_OPTIONS, type ProjectFilters } from './ProjectListFilters';

export default function ProjectsScreen() {
  const owner = useProjectOwner();
  return <SafeAreaView edges={[]} style={ui.root}>
    <ProjectList key={owner} owner={owner} />
  </SafeAreaView>;
}
const toolIcons: Record<ProjectTool, IconName> = {
  plano: 'map-outline', casa: 'home-outline', ambientes: 'grid-outline',
  estructuras: 'construct-outline', redes: 'water-outline', colector: 'git-network-outline',
};
const projectDate = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
const joinNotices = (...messages: string[]) => [...new Set(messages.filter(Boolean))].join(' ');
const views = [
  { key: 'active', label: 'Activos' }, { key: 'archived', label: 'Archivados' }, { key: 'trash', label: 'Papelera' },
] as const;
const actionLabels: Record<ProjectListAction, string> = { archive: 'Archivar', trash: 'Mover a papelera', restore: 'Restaurar' };

function ProjectList({ owner }: { owner: string }) {
  const brandScroll = useBrandScrollProps();
  const { onScroll } = useProfessionalTabScroll();
  const bottomSpace = useBrandBottomClearance();
  const navigation = useNavigation<any>();
  const ar = useProjects({ owner, countryCode: 'AR' });
  const uy = useProjects({ owner, countryCode: 'UY' });
  const management = useProjectListState(owner);
  const [view, setView] = useState<ProjectListView>('active');
  const [selection, setSelection] = useState<Set<string> | null>(null);
  const [confirm, setConfirm] = useState<ProjectListAction | null>(null);
  const [busy, setBusy] = useState(false);
  const [changeError, setChangeError] = useState('');
  const inFlight = useRef(false);
  const list = useMemo(() => mergeProjects(ar.rows, uy.rows), [ar.rows, uy.rows]);
  const states = useMemo(() => new Map(management.entries.map(entry => [entryKey(entry), entry])), [management.entries]);
  const projects = useMemo(() => list.filter(row => projectListView(states.get(projectListKey(row)) ?? ACTIVE_PROJECT) === view),
    [list, states, view]);
  const refreshing = ar.refreshing || uy.refreshing || management.refreshing;
  const error = joinNotices(ar.error, uy.error);
  const refresh = () => Promise.all([ar.refresh(), uy.refresh(), management.refresh()]);
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState(DEFAULT_PROJECT_FILTERS);
  const [editing, setEditing] = useState<ProjectFilters | null>(null);
  const rows = filterProjectList(projects, search, filters);
  const open = (row: ProjectMeta, showVersions = false) => navigation.navigate('ProjectDetail', { row, showVersions });
  const filtering = Boolean(search.trim() || filters.tool || filters.backup);
  const loading = !projects.length && (ar.loading || uy.loading || management.loading);
  const missingState = view !== 'active' && !management.hasSnapshot;
  const resultLabel = loading ? 'Cargando proyectos…'
    : (error && !projects.length) || missingState ? 'Lista no disponible'
    : filtering ? `${rows.length} de ${projects.length} proyectos`
    : `${rows.length} ${rows.length === 1 ? 'proyecto' : 'proyectos'}`;
  const activeFilters = [
    filters.tool ? { label: PROJECT_TOOLS[filters.tool], clear: () => setFilters(current => ({ ...current, tool: '' })) } : null,
    filters.backup ? {
      label: filters.backup === 'synced' ? 'Respaldados' : 'Respaldo pendiente',
      clear: () => setFilters(current => ({ ...current, backup: '' })),
    } : null,
    filters.order === 'name' ? {
      label: 'Nombre A–Z', clear: () => setFilters(current => ({ ...current, order: 'recent' })),
    } : null,
  ].flatMap(option => option ? [option] : []);
  const clearAll = () => { setSearch(''); setFilters(DEFAULT_PROJECT_FILTERS); };
  const choose = (row: ProjectMeta) => {
    if (inFlight.current) return;
    const key = projectListKey(row);
    setChangeError('');
    setSelection(current => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };
  const leaveSelection = () => { if (!inFlight.current) setSelection(null); };
  const changeView = (next: ProjectListView) => {
    if (inFlight.current) return;
    setView(next);
    setSelection(null);
    setChangeError('');
  };
  const chosen = selection ? rows.filter(row => selection.has(projectListKey(row))) : [];
  const count = chosen.length;
  const apply = async () => {
    if (!confirm || !count || inFlight.current || !management.canManage) return;
    const entries: ProjectListEntry[] = chosen.map(row => ({
      owner_user_id: owner, country_code: row.countryCode, tool: row.tool, project_key: row.projectKey,
      ...ACTIVE_PROJECT,
      ...states.get(projectListKey(row)),
    }));
    inFlight.current = true;
    setBusy(true);
    setConfirm(null);
    setChangeError('');
    try {
      await management.change(confirm, entries);
      setSelection(null);
    } catch (failure) {
      setSelection(null);
      setChangeError(failure instanceof Error ? failure.message : 'No se pudo confirmar el cambio.');
    } finally { inFlight.current = false; setBusy(false); }
  };
  const actionsDisabled = busy || !management.canManage;
  const selectionSpace = count ? (management.actionNotice ? 150 : 110) : 0;
  const emptyLabel = view === 'trash' ? 'La papelera está vacía.'
    : view === 'archived' ? 'Todavía no hay proyectos archivados.' : 'Todavía no hay proyectos disponibles.';

  return <>
    <ProjectHeader action={<IconButton header name="refresh" label="Actualizar proyectos" disabled={refreshing} onPress={() => void refresh()} />} />
    <FlatList data={rows} keyExtractor={projectListKey}
      {...brandScroll({ contentContainerStyle: [ui.content, { paddingBottom: LAYOUT.pageBottom + selectionSpace }], onScroll })}
      refreshing={refreshing} onRefresh={refresh} keyboardShouldPersistTaps="handled"
      ListHeaderComponent={<>
        <View style={styles.toolbar}>
          {!selection ? <><View style={styles.actions}>
            <View style={styles.primaryAction}>
              <Action title="Nuevo proyecto" icon="add-outline" primary onPress={() => navigation.navigate('NewProject')} />
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Importar copia de proyecto"
              onPress={() => navigation.navigate('ImportProject')}
              style={({ pressed }) => [ui.action, pressed && ui.pressed]}>
              <Ionicons name="download-outline" size={18} color={TEAL} /><Text style={ui.actionText}>Importar</Text>
            </Pressable>
          </View>
          <View style={styles.searchRow}>
            <View style={styles.search}>
              <Ionicons name="search-outline" size={18} color={COLORS.textSecondary} />
              <TextInput accessibilityLabel="Buscar proyecto" placeholder="Nombre o tipo de obra" placeholderTextColor={COLORS.textSecondary}
                value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} returnKeyType="search" style={styles.searchInput} />
              {search ? <Pressable accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setSearch('')}
                style={({ pressed }) => [styles.searchClear, pressed && ui.pressed]}>
                <Ionicons name="close-circle" size={18} color={TEAL} />
              </Pressable> : null}
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Filtros de proyectos" accessibilityState={{ expanded: !!editing }}
              onPress={() => setEditing(filters)} style={({ pressed }) => [styles.filterButton, !!activeFilters.length && styles.selectedFilter, pressed && ui.pressed]}>
              <Ionicons name="options-outline" size={19} color={TEAL} />
              <Text style={styles.controlText}>Filtros</Text>
            </Pressable>
          </View></> : null}
          <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Estado de los proyectos">
            {views.map(({ key, label }) => <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label}
              accessibilityState={{ selected: view === key, disabled: busy }} aria-selected={view === key}
              onPress={() => changeView(key)} disabled={busy} style={[styles.tab, view === key && styles.tabSelected]}>
              <Text style={[styles.controlText, view === key && styles.tabSelectedText]}>{label}</Text>
            </Pressable>)}
          </View>
          <View style={styles.results}>
            <Text accessibilityLiveRegion="polite" style={styles.resultCount}>{selection ? 'Tocá los proyectos para marcarlos.' : resultLabel}</Text>
            {!selection && (filtering || activeFilters.length > 0) ? <Pressable accessibilityRole="button" accessibilityLabel="Limpiar filtros"
              onPress={clearAll} style={styles.clearFilters}><Text style={styles.controlText}>Limpiar filtros</Text></Pressable> : null}
            {rows.length || selection ? <Pressable accessibilityRole="button"
              accessibilityLabel={selection ? 'Salir de la selección' : 'Seleccionar proyectos'} disabled={busy}
              style={[styles.listAction, busy && ui.disabled]} onPress={() => {
                if (selection) leaveSelection();
                else if (!inFlight.current) { setChangeError(''); setSelection(new Set()); }
              }}>
              <Ionicons name={selection ? 'close-outline' : 'checkbox-outline'} size={16} color={TEAL} />
              <Text style={styles.controlText}>{selection ? 'Salir' : 'Seleccionar'}</Text>
            </Pressable> : null}
          </View>
          {!selection && activeFilters.length ? <View style={styles.chips}>
            {activeFilters.map(({ label, clear }) => <Pressable key={label} accessibilityRole="button" accessibilityLabel={`Quitar filtro ${label}`}
              onPress={clear} style={styles.chip}><Text style={styles.controlText}>{label}</Text><Ionicons name="close" size={15} color={TEAL} /></Pressable>)}
          </View> : null}
        </View>
        <Notice text={error || joinNotices(ar.message, uy.message)} />
        <Notice text={changeError} />
      </>}
      ListEmptyComponent={
        <View style={styles.empty}>
          {loading ? <ActivityIndicator accessibilityLabel="Cargando proyectos" color={TEAL} /> : <>
            <Text style={styles.cardTitle}>{error ? 'No se confirmó el historial completo.'
              : missingState ? 'No pudimos consultar esta lista.'
              : projects.length ? 'Sin proyectos para estos filtros.' : emptyLabel}</Text>
            {error || missingState ? <Action title="Reintentar" icon="refresh" onPress={() => void refresh()} /> : null}
          </>}
        </View>
      }
      renderItem={({ item }) => <ProjectCard item={item} selected={Boolean(selection?.has(projectListKey(item)))} selecting={selection !== null}
        inTrash={view === 'trash'} open={() => selection || view === 'trash' ? choose(item) : open(item)}
        history={() => open(item, true)} onLongPress={() => choose(item)} />} />
    {selection && count ? <View style={[styles.selectionBar, { bottom: bottomSpace + 6 }]}>
      <View style={styles.results}>
        <Text accessibilityLiveRegion="polite" style={styles.resultCount}>{busy ? 'Aplicando cambios…' : `${count} ${count === 1 ? 'seleccionado' : 'seleccionados'}`}</Text>
        <IconButton name="close-outline" label="Cerrar selección" disabled={busy} onPress={leaveSelection} />
      </View>
      <View style={styles.actions}>
        {view === 'active' ? <BatchButton action="archive" disabled={actionsDisabled} onPress={setConfirm} /> :
          <BatchButton action="restore" disabled={actionsDisabled} onPress={setConfirm} />}
        {view !== 'trash' ? <BatchButton action="trash" disabled={actionsDisabled} onPress={setConfirm} /> : null}
      </View>
      {management.actionNotice ? <Text accessibilityLiveRegion="polite" style={ui.muted}>{management.actionNotice}</Text> : null}
    </View> : null}
    {editing ? <Modal visible transparent animationType="slide" onRequestClose={() => setEditing(null)}>
      <View style={ui.sheetBackdrop}>
        <SafeAreaView edges={['bottom']} style={[ui.sheet, styles.filterSheet]}>
          <View style={styles.sheetHeading}>
            <Text accessibilityRole="header" accessibilityLabel="Filtros de proyectos" style={ui.title}>Filtros</Text>
            <IconButton name="close" label="Cerrar filtros" onPress={() => setEditing(null)} />
          </View>
          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            <FilterChoices label="Tipo de proyecto" options={PROJECT_TYPE_OPTIONS} value={editing.tool}
              select={tool => setEditing(current => current && { ...current, tool })} />
            <FilterChoices label="Respaldo" options={PROJECT_BACKUP_OPTIONS} value={editing.backup}
              select={backup => setEditing(current => current && { ...current, backup })} />
            <FilterChoices label="Orden" options={PROJECT_ORDER_OPTIONS} value={editing.order}
              select={order => setEditing(current => current && { ...current, order })} />
          </ScrollView>
          <View style={styles.actions}>
            <Action title="Restablecer" onPress={() => setEditing(DEFAULT_PROJECT_FILTERS)} />
            <View style={styles.primaryAction}>
              <Action title="Ver proyectos" primary onPress={() => { setFilters(editing); setEditing(null); }} />
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal> : null}
    {confirm ? <Modal visible transparent animationType="fade" onRequestClose={() => setConfirm(null)}>
      <View style={ui.sheetBackdrop}>
        <SafeAreaView edges={['bottom']} accessibilityViewIsModal style={[ui.sheet, styles.filterSheet]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>
            ¿{actionLabels[confirm]} {count === 1 ? 'este proyecto' : `${count} proyectos`}?
          </Text>
          <Text style={ui.muted}>{confirm === 'trash' ? 'Podés recuperarlos desde la Papelera. Se conservan sus versiones y presupuestos.'
            : confirm === 'archive' ? 'Los vas a encontrar en Archivados.' : 'Cada proyecto vuelve a la lista donde estaba antes.'}</Text>
          <View style={styles.actions}>
            <Action title="Cancelar" onPress={() => setConfirm(null)} />
            <View style={styles.primaryAction}><Action title="Confirmar" primary disabled={!count || !management.canManage} onPress={() => void apply()} /></View>
          </View>
        </SafeAreaView>
      </View>
    </Modal> : null}
  </>;
}

function BatchButton({ action, disabled, onPress }: { action: ProjectListAction; disabled: boolean; onPress: (action: ProjectListAction) => void }) {
  const trash = action === 'trash';
  return <Pressable accessibilityRole="button" accessibilityLabel={actionLabels[action]} disabled={disabled} accessibilityState={{ disabled }}
    style={[styles.listAction, styles.batchAction, trash && styles.trashAction, disabled && ui.disabled]} onPress={() => onPress(action)}>
    <Ionicons name={trash ? 'trash-outline' : action === 'archive' ? 'archive-outline' : 'refresh-outline'} size={17} color={trash ? '#9C2639' : TEAL} />
    <Text style={[styles.controlText, trash && styles.trashText]}>{actionLabels[action]}</Text>
  </Pressable>;
}

function ProjectCard({ item, selected, selecting, inTrash, open, history, onLongPress }: {
  item: ProjectMeta; selected: boolean; selecting: boolean; inTrash: boolean; open: () => void; history: () => void; onLongPress: () => void;
}) {
  const backupColor = item.synced ? '#17614B' : '#85500D';
  const checks = selecting || inTrash;
  return <View style={[styles.card, selected && styles.cardSelected]}>
    <Pressable accessibilityRole={checks ? 'checkbox' : 'button'}
      accessibilityLabel={`${checks ? 'Seleccionar' : 'Abrir proyecto'} ${item.name}`}
      accessibilityState={checks ? { checked: selected } : undefined} aria-checked={checks ? selected : undefined}
      onPress={open} onLongPress={checks ? undefined : onLongPress}
      style={({ pressed }) => [styles.cardBody, pressed && ui.pressed]}>
      <View style={styles.toolIcon}><Ionicons name={checks ? selected ? 'checkbox' : 'square-outline' : toolIcons[item.tool]} size={22} color={TEAL} /></View>
      <View style={styles.cardCopy}>
        <Text style={styles.cardTitle}>{item.name}</Text>
        <Text style={ui.muted}>{PROJECT_TOOLS[item.tool]} · {projectDate.format(new Date(item.capturedAt))}</Text>
      </View>
      {!checks ? <Ionicons name="chevron-forward" size={17} color={TEAL} /> : null}
    </Pressable>
    {!checks ? <View style={styles.cardFooter}>
      <View style={styles.backup}>
        <Ionicons name={item.synced ? 'cloud-done-outline' : 'cloud-offline-outline'} size={16} color={backupColor} />
        <Text style={[styles.backupText, { color: backupColor }]}>{item.synced ? 'Respaldado en cuenta' : 'Respaldo pendiente'}</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel={`Historial de ${item.name}`}
        onPress={history} style={({ pressed }) => [styles.history, pressed && ui.pressed]}>
        <Ionicons name="time-outline" size={16} color={TEAL} />
        <Text style={styles.controlText}>Historial</Text>
      </Pressable>
    </View> : null}
  </View>;
}

function FilterChoices<Value extends string>({ label, options, value, select }: {
  label: string; options: readonly { value: Value; label: string }[]; value: Value; select: (value: Value) => void;
}) {
  return <View style={styles.filterGroup}>
    <Text style={styles.filterLabel}>{label}</Text>
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.chips}>
      {options.map(option => <Pressable key={option.value} accessibilityRole="radio" accessibilityLabel={option.label}
        accessibilityState={{ checked: value === option.value }} onPress={() => select(option.value)}
        style={({ pressed }) => [styles.option, value === option.value && styles.selectedFilter, pressed && ui.pressed]}>
        <Ionicons name={value === option.value ? 'radio-button-on' : 'radio-button-off'} size={15} color={TEAL} />
        <Text style={styles.controlText}>{option.label}</Text>
      </Pressable>)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  toolbar: { gap: 10, marginBottom: 10 },
  actions: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  primaryAction: { flex: 1, minWidth: 0 },
  searchRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  search: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', minHeight: LAYOUT.controlHeight,
    paddingLeft: 10, gap: 6, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  searchInput: { flex: 1, minWidth: 0, minHeight: LAYOUT.controlHeight, paddingVertical: 10, paddingRight: 4,
    fontFamily: FONTS.body, fontSize: 16, color: COLORS.text },
  searchClear: { minWidth: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  filterButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, paddingHorizontal: 10,
    minHeight: LAYOUT.controlHeight, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  selectedFilter: { borderColor: COLORS.brand, backgroundColor: COLORS.accentSoft },
  tabs: { flexDirection: 'row', padding: 3, gap: 3, borderWidth: 1, borderColor: COLORS.border,
    borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.surfaceMuted },
  tab: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, borderRadius: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 2 },
  tabSelected: { backgroundColor: COLORS.brand },
  tabSelectedText: { color: COLORS.white },
  results: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  resultCount: { flex: 1, minWidth: 0, fontFamily: FONTS.subtitle, color: COLORS.textSecondary, fontSize: 13 },
  clearFilters: { minHeight: LAYOUT.touchTarget, paddingHorizontal: 4, justifyContent: 'center' },
  controlText: { flexShrink: 1, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17, color: TEAL },
  listAction: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 5, paddingHorizontal: 9, paddingVertical: 6, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  selectionBar: { position: 'absolute', left: LAYOUT.pageInset, right: LAYOUT.pageInset, zIndex: 5, gap: 6, padding: 9,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.cardRadius, backgroundColor: COLORS.card, elevation: 4 },
  batchAction: { flex: 1, minWidth: 0 },
  trashAction: { backgroundColor: '#FDF1F2', borderColor: '#ECD0D5' },
  trashText: { color: '#9C2639' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'stretch', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, maxWidth: '100%', paddingHorizontal: 9,
    minHeight: LAYOUT.touchTarget, borderRadius: 10, backgroundColor: COLORS.accentSoft },
  card: { marginBottom: 8, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, borderLeftWidth: 3,
    borderLeftColor: COLORS.primary, overflow: 'hidden', backgroundColor: COLORS.card },
  cardSelected: { borderColor: COLORS.brand, backgroundColor: COLORS.accentSoft },
  cardBody: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 70, padding: 12 },
  toolIcon: { width: 39, height: 39, borderRadius: 10, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  cardCopy: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, lineHeight: 20 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6,
    borderTopWidth: 1, borderTopColor: COLORS.border, paddingHorizontal: 12, backgroundColor: '#FCF9F6' },
  backup: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 5 },
  backupText: { flexShrink: 1, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 16 },
  history: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, minHeight: LAYOUT.touchTarget, paddingHorizontal: 3 },
  empty: { borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, padding: 14, gap: 8 },
  filterSheet: { gap: 10, width: '100%', maxWidth: 560, alignSelf: 'center' },
  sheetHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  filterGroup: { marginBottom: 14, gap: 7 },
  filterLabel: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13 },
  option: { minHeight: LAYOUT.touchTarget, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 9, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, borderRadius: 10 },
});
