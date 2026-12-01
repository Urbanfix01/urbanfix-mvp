import React, { useMemo, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useQuoteReads } from '../../offline/useQuoteReads';
import SavedReadNotice from '../../offline/SavedReadNotice';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import MapCanvas from '../../components/molecules/MapCanvas';
import { SkeletonBlock } from '../../components/molecules/SkeletonBlock';
import { Action, Notice, ui } from '../../projects/ProjectUI';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { formatCurrency } from '../../utils/number';
import { mapRegionForPoints } from '../../utils/mapGeometry';
import { quoteMapData, quoteWorkMapLinks, type WorkMapPoint, type WorkMapRecord } from '../../utils/quoteMap';
import { normalizeRubroText } from '../../utils/rubros';
import QuoteListControls from './QuoteListControls';

const filters = [
  { key: 'all', label: 'Todos' }, { key: 'pending', label: 'Presupuestados' },
  { key: 'approved', label: 'Aprobados' }, { key: 'scheduled', label: 'Agendados' },
  { key: 'in_progress', label: 'En curso' }, { key: 'closed', label: 'Cerrados' },
] as const;
const searchLabels = {
  search: 'Buscar en el mapa', hint: 'Buscá por obra, cliente o dirección',
  placeholder: 'Obra, cliente o calle', filter: 'Estado', filterTitle: 'Filtrar por estado', group: 'Estados de los trabajos',
};
const mapLabels = {
  region: 'Mapa geográfico de trabajos',
  fit: 'Encuadrar trabajos',
  unavailable: 'No se pudo iniciar el mapa. Los trabajos siguen disponibles en la lista.',
};
const dateFormat = new Intl.DateTimeFormat('es-AR', { dateStyle: 'medium' });
const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
const listChunk = 12;
type Work = WorkMapPoint | WorkMapRecord;
type MapView = 'located' | 'missing';
const titleOf = (row: Work) => row.workTitle || row.title;

export default function MapScreen() {
  const navigation = useNavigation<any>();
  const { owner, rows, isLoading, isFetching, error, refetch, saved, savedAt } = useQuoteReads();
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<typeof filters[number]['key']>('all');
  const [allDates, setAllDates] = useState(false);
  const [view, setView] = useState<MapView>('located');
  const [limit, setLimit] = useState(listChunk);
  const [selection, setSelection] = useState<{ owner: string; id: string } | null>(null);

  const data = useMemo(() => quoteMapData(rows, undefined, allDates), [rows, allDates]);
  const words = useMemo(() => normalizeRubroText(search).split(' ').filter(Boolean), [search]);
  const { located, missing } = useMemo(() => {
    const matches = (row: Work) => {
      if (filter !== 'all' && row.status.key !== filter) return false;
      if (!words.length) return true;
      const text = normalizeRubroText([row.workTitle, row.title, row.address].join(' '));
      return words.every(word => text.includes(word));
    };
    return { located: data.points.filter(matches), missing: data.unlocated.filter(matches) };
  }, [data, filter, words]);
  const markers = useMemo(() => located.map(row => ({ ...row, title: titleOf(row) })), [located]);
  const region = useMemo(() => mapRegionForPoints(markers), [markers]);
  const inMap = view === 'located';
  const list = inMap ? located : missing;
  const selected = !error && !isLoading && selection?.owner === owner
    ? list.find(row => row.id === selection.id) : undefined;
  const period = allDates ? 'Todo el historial' : 'Últimos 3 meses';
  const changeFilter = (change: () => void) => { setLimit(listChunk); setSelection(null); change(); };
  const refresh = () => { setSelection(null); void refetch(); };
  const empty = filter !== 'all' || words.length ? 'No hay coincidencias para estos filtros.'
    : inMap ? 'No hay trabajos con una ubicación de obra válida en este período.' : 'No hay trabajos pendientes de ubicar.';

  return <View style={styles.root}>
    <ScreenHeader showBack rightAction={<HeaderIconButton name="refresh-outline" label="Actualizar mapa de trabajos"
      onPress={refresh} disabled={isLoading || isFetching} />} />
    <BrandScrollView contentContainerStyle={[ui.content, styles.content]} keyboardShouldPersistTaps="handled">
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.heading}>Mapa de trabajos</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={'Período: ' + period}
          accessibilityHint={allDates ? 'Mostrar los últimos tres meses' : 'Mostrar todo el historial'}
          onPress={() => changeFilter(() => setAllDates(value => !value))} style={({ pressed }) => [styles.period, pressed && ui.pressed]}>
          <Ionicons name="calendar-outline" size={15} color={COLORS.brand} />
          <Text style={styles.periodText}>{period}</Text>
        </Pressable>
      </View>
      {saved && !error ? <SavedReadNotice savedAt={savedAt} /> : null}
      {isLoading ? <SkeletonBlock height={360} radius={14} /> : error ? <View style={[styles.surface, styles.empty]}>
        <Ionicons name="alert-circle-outline" size={26} color={COLORS.danger} />
        <Text accessibilityRole="alert" style={styles.body}>No pudimos cargar tus trabajos.</Text>
        <Action title="Reintentar" icon="refresh-outline" onPress={refresh} />
      </View> : <>
        <QuoteListControls search={search} labels={searchLabels} maxSearchLength={120}
          onSearch={term => changeFilter(() => setSearch(term))}
          filter={filter} filters={filters} onFilter={next => changeFilter(() => setFilter(next))} />
        <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Ubicaciones de los trabajos">
          {([{ key: 'located', label: 'En el mapa', count: located.length }, { key: 'missing', label: 'Sin ubicación', count: missing.length }] as const)
            .map(({ key, label, count }) => {
              const active = view === key;
              return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label + ', ' + count}
                accessibilityState={{ selected: active }} aria-selected={active}
                style={[styles.tab, active && styles.activeTab]} onPress={() => { if (!active) changeFilter(() => setView(key)); }}>
                <Text style={[styles.tabLabel, active && styles.activeTabLabel]}>{label}</Text>
                <Text style={[styles.tabCount, active && styles.activeTabLabel]}>{count}</Text>
              </Pressable>;
            })}
        </View>
        {inMap && markers.length ? <MapCanvas key={owner} points={markers} region={region} height={360}
          labels={mapLabels} markerPopup={false} onSelect={point => setSelection({ owner, id: point.id })} formatMoney={formatCurrency} /> : null}
        {!list.length ? <View style={[styles.surface, styles.empty]}>
          <Ionicons name={inMap ? 'location-outline' : 'checkmark-circle-outline'} size={27} color={COLORS.brand} />
          <Text style={styles.body}>{empty}</Text>
        </View> : <>
          {inMap ? <Text accessibilityRole="header" style={styles.sectionTitle}>Trabajos en el mapa</Text>
            : <Text style={styles.muted}>Revisá la ubicación de la obra en estos presupuestos para poder marcarlos en el mapa.</Text>}
          {list.slice(0, limit).map(row => <WorkMapCard key={row.id} row={row} onPress={() => setSelection({ owner, id: row.id })} />)}
          {list.length > limit ? <Action title="Ver más trabajos" onPress={() => setLimit(value => value + listChunk)} /> : null}
        </>}
      </>}
    </BrandScrollView>
    {selected ? <WorkMapSheet key={owner + ':' + selected.id} row={selected}
      close={() => setSelection(null)} open={() => {
        setSelection(null);
        navigation.navigate('JobDetail', { jobId: selected.id });
      }} /> : null}
  </View>;
}

function WorkStatus({ row }: { row: Work }) {
  return <View style={styles.status}>
    <View style={[styles.statusDot, { backgroundColor: row.status.color }]} />
    <Text style={styles.statusText}>{row.status.label}</Text>
  </View>;
}

function WorkMapCard({ row, onPress }: { row: Work; onPress: () => void }) {
  const title = titleOf(row);
  return <Pressable accessibilityRole="button" accessibilityLabel={'Ver trabajo ' + title}
    style={({ pressed }) => [styles.surface, styles.card, pressed && ui.pressed]} onPress={onPress}>
    <View style={styles.icon}>
      <Ionicons name={'lat' in row ? 'location-outline' : 'document-text-outline'} size={19} color={COLORS.brand} />
    </View>
    <View style={styles.copy}>
      <Text numberOfLines={2} style={styles.cardTitle}>{title}</Text>
      {title !== row.title ? <Text numberOfLines={1} style={styles.muted}>{row.title}</Text> : null}
      {row.address ? <Text numberOfLines={1} style={styles.muted}>{row.address}</Text> : null}
      <WorkStatus row={row} />
    </View>
    <Ionicons name="chevron-forward" size={16} color={COLORS.brand} />
  </Pressable>;
}

function WorkMapSheet({ row, close, open }: { row: Work; close: () => void; open: () => void }) {
  const [error, setError] = useState('');
  const title = titleOf(row);
  const located = 'lat' in row;
  const url = located ? quoteWorkMapLinks({ location_lat: row.lat, location_lng: row.lng })?.externalUrl : null;
  return <Modal transparent visible animationType="fade" onRequestClose={close}>
    <View style={ui.sheetBackdrop}>
      <Pressable accessible={false} focusable={false} onPress={close} style={StyleSheet.absoluteFillObject} />
      <SafeAreaView edges={['bottom', 'left', 'right']} accessibilityViewIsModal onAccessibilityEscape={close} style={[ui.sheet, styles.sheet]}>
        <View style={styles.sheetTop}>
          <WorkStatus row={row} />
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar detalle del mapa" onPress={close} style={styles.close}>
            <Ionicons name="close" size={20} color={COLORS.brand} />
          </Pressable>
        </View>
        <Text accessibilityRole="header" style={styles.sheetTitle}>{title}</Text>
        {title !== row.title ? <Text style={styles.body}>{row.title}</Text> : null}
        {row.address ? <View style={styles.address}>
          <Ionicons name="location-outline" size={17} color={COLORS.brand} />
          <Text style={[styles.body, styles.addressText]}>{row.address}</Text>
        </View> : null}
        {!located ? <Text style={styles.muted}>Sin ubicación de obra válida.</Text> : null}
        <View style={styles.sheetMeta}>
          <Text style={styles.cardTitle}>{row.amountLabel || money.format(row.amount)}</Text>
          <Text style={styles.muted}>{dateFormat.format(new Date(row.createdAt))}</Text>
        </View>
        <Notice text={error} />
        <Action title="Ver presupuesto" icon="document-text-outline" primary onPress={open} />
        {url ? <Action title="Cómo llegar" icon="navigate-outline" onPress={() => {
          setError('');
          void Linking.openURL(url).catch(() => setError('No pudimos abrir la ubicación. Volvé a intentar.'));
        }} /> : null}
      </SafeAreaView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.background },
  content: { gap: 10 },
  headingRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: 8, rowGap: 4 },
  heading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 21, lineHeight: 28 },
  period: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  periodText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 11 },
  tabs: { flexDirection: 'row', gap: 3, padding: 3, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted, borderRadius: LAYOUT.controlRadius },
  tab: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 5, paddingHorizontal: 4, borderRadius: 8 },
  activeTab: { backgroundColor: COLORS.brand },
  tabLabel: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
  tabCount: { color: COLORS.textLight, fontFamily: FONTS.title, fontSize: 11 },
  activeTabLabel: { color: COLORS.white },
  surface: { borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  sectionTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, lineHeight: 21 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 66, padding: 10 },
  icon: { height: 35, width: 35, alignItems: 'center', justifyContent: 'center', borderRadius: 9, backgroundColor: COLORS.accentSoft },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  cardTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 20 },
  muted: { color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  body: { color: COLORS.text, fontFamily: FONTS.body, fontSize: 14, lineHeight: 20 },
  status: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 6, paddingVertical: 3,
    backgroundColor: COLORS.surfaceMuted, borderRadius: 7 },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  statusText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 11 },
  empty: { padding: 14, gap: 10, alignItems: 'flex-start' },
  sheet: { alignSelf: 'center', maxWidth: 520, width: '100%', gap: 8 },
  sheetTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  close: { width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center',
    borderRadius: 10, backgroundColor: COLORS.surfaceMuted },
  sheetTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 20, lineHeight: 26 },
  address: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  addressText: { flex: 1, minWidth: 0 },
  sheetMeta: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
});
