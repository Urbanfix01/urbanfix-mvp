import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { fetchNearbyRequests, type NearbyRequest } from '../../api/marketplace';
import MapCanvas from '../../components/molecules/MapCanvas';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { useProfessionalTabScroll } from '../../navigation/professionalTabScroll';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, Notice, ui } from '../../projects/ProjectUI';
import { JOB_STATES } from '../../services/professionalOperations';
import type { MapPoint } from '../../types/maps';
import { mapCoordinate, mapRegionForPoints } from '../../utils/mapGeometry';
import { formatCurrency } from '../../utils/number';
import { normalizeRubroText } from '../../utils/rubros';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { ProfessionalJob } from '../operations/ProfessionalWorkScreen';
import QuoteListControls from './QuoteListControls';

const filters = [
  { key: 'all', label: 'Todas' },
  { key: 'marketplace', label: 'Públicas' },
  { key: 'direct', label: 'Directas' },
  { key: 'urgent', label: 'Urgentes' },
  { key: 'responded', label: 'Respondidas' },
  { key: 'assigned', label: 'Asignadas' },
] as const;
type RequestFilter = typeof filters[number]['key'];
type RequestView = 'map' | 'list';
const listChunk = 12;
const noRequests: NearbyRequest[] = [];
const searchLabels = {
  search: 'Buscar solicitudes', hint: 'Buscá por pedido, rubro o localidad',
  placeholder: 'Pedido, rubro o zona', filter: 'Solicitudes',
  filterTitle: 'Filtrar solicitudes', group: 'Filtros de solicitudes',
};
const mapLabels = {
  region: 'Mapa geográfico de solicitudes',
  fit: 'Encuadrar solicitudes',
  unavailable: 'No se pudo iniciar el mapa. Podés consultar las solicitudes en la lista.',
};

const responded = (row: NearbyRequest) => row.my_quote_status === 'submitted' || row.my_quote_status === 'accepted' || row.my_quote_status === 'rejected';
const matchesFilter = (row: NearbyRequest, filter: RequestFilter) => {
  if (filter === 'all') return true;
  if (filter === 'urgent') return row.urgency === 'alta';
  if (filter === 'responded') return responded(row);
  if (filter === 'assigned') return row.assigned_to_me;
  return row.mode === filter;
};
const statusOf = (row: NearbyRequest): MapPoint['status'] => {
  if (row.assigned_to_me) return { key: 'assigned', label: JOB_STATES[row.status] || 'Asignada', color: '#216256' };
  if (row.urgency === 'alta') return { key: 'urgent', label: 'Urgente', color: '#B83D31' };
  if (responded(row)) return { key: 'responded', label: 'Respondida', color: '#27609A' };
  return { key: 'open', label: 'Abierta', color: COLORS.brand };
};

export default function OperationalScreen() {
  const owner = useProjectOwner();
  return <OperationalRequestsScreen key={owner} owner={owner} />;
}

function OperationalRequestsScreen({ owner }: { owner: string }) {
  const navigation = useNavigation<any>();
  const { onScroll } = useProfessionalTabScroll();
  const scroll = useRef<ScrollView>(null);
  const focused = useRef(false);
  const [view, setView] = useState<RequestView>('map');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<RequestFilter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [openJobId, setOpenJobId] = useState<string | null>(null);
  const [limit, setLimit] = useState(listChunk);
  const [focusKey, setFocusKey] = useState(0);
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['operativo-nearby-requests', owner],
    queryFn: ({ signal }) => fetchNearbyRequests({ signal, expectedOwner: owner }),
    staleTime: 30_000,
    retry: 1,
  });

  useFocusEffect(useCallback(() => {
    if (focused.current) void refetch();
    focused.current = true;
  }, [refetch]));

  const requests = data?.requests ?? noRequests;
  const terms = useMemo(() => normalizeRubroText(search).split(' ').filter(Boolean), [search]);
  const visible = useMemo(() => requests.filter(row => {
    if (!matchesFilter(row, filter)) return false;
    if (!terms.length) return true;
    const text = normalizeRubroText([row.title, row.category, row.city].join(' '));
    return terms.every(term => text.includes(term));
  }), [requests, filter, terms]);
  const points = useMemo(() => visible.flatMap((row): MapPoint[] => {
    const coordinate = mapCoordinate(row.location_lat, row.location_lng);
    return coordinate ? [{
      ...coordinate, id: row.id, title: row.title, address: row.address, createdAt: row.created_at,
      amount: row.my_price_ars ?? 0, status: statusOf(row),
    }] : [];
  }), [visible]);
  const region = useMemo(() => mapRegionForPoints(points), [points]);
  const selected = view === 'map' ? visible.find(row => row.id === selectedId && row.location_precision !== 'missing') : undefined;
  const missing = visible.length - points.length;
  const emptyResults = requests.length ? 'No hay coincidencias para estos filtros.'
    : data?.warning || error ? 'No hay solicitudes confirmadas en esta consulta.' : 'No hay solicitudes activas para mostrar.';
  const clearSelection = () => { setSelectedId(null); setLimit(listChunk); };
  const changeView = (next: RequestView) => {
    setView(next);
    scroll.current?.scrollTo({ y: 0, animated: false });
  };
  const showOnMap = (id: string) => {
    setSelectedId(id);
    setFocusKey(value => value + 1);
    changeView('map');
  };
  const openDetail = (row: NearbyRequest) => {
    if (row.assigned_to_me) setOpenJobId(row.id);
    else navigation.navigate('RequestApplication', { requestId: row.id });
  };
  const refresh = () => { void refetch(); };

  return <View style={ui.root}>
    <ScreenHeader rightAction={<HeaderIconButton name="refresh-outline" label="Actualizar solicitudes"
      onPress={refresh} disabled={isFetching} />} />
    <BrandScrollView ref={scroll} onScroll={onScroll} scrollEventThrottle={16} keyboardShouldPersistTaps="handled"
      contentContainerStyle={[ui.content, styles.content, { paddingBottom: 28 }]}
      refreshControl={<RefreshControl refreshing={isFetching && !!data} onRefresh={refresh}
        tintColor={COLORS.primary} colors={[COLORS.primary]} />}>
      <ScreenTitle title="Mapa operativo" subtitle="Solicitudes de vecinos" />
      {isLoading && !data ? <View style={[styles.surface, styles.empty]}>
        <ActivityIndicator color={COLORS.primary} />
        <Text style={styles.muted} accessibilityLiveRegion="polite">Consultando solicitudes…</Text>
      </View> : null}
      {error && !data ? <View style={[styles.surface, styles.empty]}>
        <Text accessibilityRole="alert" style={styles.label}>No pudimos consultar las solicitudes.</Text>
        <Action title="Reintentar" icon="refresh-outline" onPress={refresh} />
      </View> : null}
      {data ? <>
        <QuoteListControls search={search} labels={searchLabels} maxSearchLength={120} onSearch={term => {
          clearSelection();
          setSearch(term);
        }} filter={filter} filters={filters} onFilter={next => {
          clearSelection();
          setFilter(next);
        }} />
        <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Vista de solicitudes">
          <ViewTab icon="map-outline" label="Mapa" count={points.length} active={view === 'map'} onPress={() => changeView('map')} />
          <ViewTab icon="list-outline" label="Lista" count={visible.length} active={view === 'list'} onPress={() => changeView('list')} />
        </View>
        <Notice text={error ? 'No se pudo actualizar. Se conserva la última consulta.' : data.warning} />
        {view === 'map' ? <>
          {points.length ? <View style={[styles.surface, styles.mapPanel]} testID="operational-map-panel">
            <MapCanvas points={points} region={region} selectedId={selected?.id} focusKey={focusKey}
              onSelect={point => setSelectedId(point.id)} formatMoney={formatCurrency} markerPopup={false} height={304} labels={mapLabels} />
            {!selected && (missing > 0 ? <Pressable accessibilityRole="button" accessibilityLabel="Ver lista completa, incluye solicitudes sin ubicación"
              style={styles.mapFooter} onPress={() => changeView('list')}>
              <Ionicons name="list-outline" size={17} color={COLORS.brand} />
              <Text style={styles.label}>{missing} sin ubicación · Ver lista</Text>
              <Ionicons name="chevron-forward" size={15} color={COLORS.brand} />
            </Pressable> : <Text style={styles.mapHint}>Tocá un punto para ver la solicitud.</Text>)}
          </View> : <View style={[styles.surface, styles.empty]}>
            <Ionicons name="location-outline" size={25} color={COLORS.brand} />
            <Text style={styles.label}>{visible.length ? 'Estas solicitudes no tienen ubicación en el mapa.' : emptyResults}</Text>
            {visible.length ? <Action title="Ver lista de solicitudes" onPress={() => changeView('list')} /> : null}
          </View>}
          {selected ? <RequestCard row={selected} onOpen={() => openDetail(selected)} preview /> : null}
        </> : <>
          {visible.length ? visible.slice(0, limit).map(row => <RequestCard key={row.id} row={row}
            onOpen={() => openDetail(row)} onLocate={row.location_precision === 'missing' ? undefined : () => showOnMap(row.id)} />)
            : <View style={[styles.surface, styles.empty]}><Text style={styles.label}>{emptyResults}</Text></View>}
          {visible.length > limit ? <Action title="Ver más solicitudes" onPress={() => setLimit(value => value + listChunk)} /> : null}
        </>}
      </> : null}
      <View style={styles.links}>
        <Action title="Oportunidades y mis trabajos" icon="briefcase-outline" onPress={() => navigation.navigate('ProfessionalWork')} />
        <Action title="Mapa de trabajos" icon="map-outline" onPress={() => navigation.navigate('Mapa')} />
      </View>
    </BrandScrollView>
    {openJobId ? <ProfessionalJob key={openJobId} owner={owner} id={openJobId} close={() => {
      setOpenJobId(null);
      refresh();
    }} /> : null}
  </View>;
}

function ViewTab({ icon, label, count, active, onPress }: {
  icon: 'map-outline' | 'list-outline'; label: string; count: number; active: boolean; onPress: () => void;
}) {
  const color = active ? COLORS.white : COLORS.brand;
  return <Pressable accessibilityRole="tab" accessibilityLabel={label + ', ' + count} aria-selected={active}
    accessibilityState={{ selected: active }} onPress={() => { if (!active) onPress(); }}
    style={[styles.tab, active && styles.activeTab]}>
    <Ionicons name={icon} color={color} size={17} />
    <Text style={[styles.label, { color }]}>{label}</Text>
    <Text style={[styles.tabCount, { color }]}>{count}</Text>
  </Pressable>;
}

function RequestCard({ row, onOpen, onLocate, preview = false }: {
  row: NearbyRequest; onOpen: () => void; onLocate?: () => void; preview?: boolean;
}) {
  const status = statusOf(row);
  const location = [row.address, row.city].filter(Boolean).join(' · ');
  const detailLabel = row.assigned_to_me ? 'Ver trabajo' : 'Ver solicitud';
  return <View testID={preview ? 'selected-operational-request' : 'operational-request-' + row.id}
    style={[styles.surface, styles.request, preview && { borderColor: status.color }]}>
    <View style={styles.requestMeta}>
      <Text style={styles.origin}>{row.assigned_to_me ? 'Asignada a vos' : row.mode === 'direct' ? 'Solicitud directa' : 'Solicitud pública'}</Text>
      <View style={styles.status}>
        <View style={[styles.dot, { backgroundColor: status.color }]} />
        <Text style={[styles.statusText, { color: status.color }]}>{status.label}</Text>
      </View>
    </View>
    <Text accessibilityRole="header" accessibilityLiveRegion={preview ? 'polite' : undefined}
      numberOfLines={2} style={styles.requestTitle}>{row.title}</Text>
    {row.category ? <Text numberOfLines={1} style={styles.muted}>{row.category}</Text> : null}
    <View style={styles.location}>
      <Ionicons name="location-outline" size={15} color={COLORS.brand} />
      <Text style={[styles.muted, styles.grow]} numberOfLines={2}>
        {[location, row.location_precision === 'exact' ? '' :
          row.location_precision === 'approx' ? 'Ubicación aproximada' : 'Sin ubicación en el mapa'].filter(Boolean).join(' · ')}
      </Text>
    </View>
    {responded(row) && status.key !== 'responded' ? <Text style={styles.muted}>Ya enviaste una respuesta.</Text> : null}
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel={detailLabel + ' ' + row.title} onPress={onOpen}
        style={styles.primaryAction}>
        <Text style={[styles.label, styles.primaryLabel]}>{detailLabel}</Text>
        <Ionicons name="chevron-forward" size={17} color={COLORS.white} />
      </Pressable>
      {onLocate ? <Pressable accessibilityRole="button" accessibilityLabel={'Ubicar ' + row.title} onPress={onLocate}
        style={styles.locate}>
        <Ionicons name="locate-outline" size={19} color={COLORS.brand} />
        <Text style={styles.label}>Ubicar</Text>
      </Pressable> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 10 },
  surface: { borderRadius: LAYOUT.controlRadius, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  mapPanel: { padding: 5, gap: 3 },
  mapHint: { color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 12, padding: 8 },
  mapFooter: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 9, gap: 6 },
  empty: { alignItems: 'flex-start', gap: 8, padding: 13 },
  tabs: { flexDirection: 'row', gap: 4, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.surfaceMuted, borderColor: COLORS.border, borderWidth: 1, padding: 3 },
  tab: { flex: 1, flexDirection: 'row', minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 9 },
  activeTab: { backgroundColor: COLORS.brand },
  tabCount: { fontFamily: FONTS.body, fontSize: 12 },
  request: { gap: 5, padding: 12 },
  requestMeta: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 },
  origin: { fontFamily: FONTS.subtitle, fontSize: 12, color: COLORS.textLight },
  status: { backgroundColor: COLORS.surfaceMuted, borderRadius: 7, flexDirection: 'row', alignItems: 'center', gap: 5, paddingVertical: 4, paddingHorizontal: 7 },
  statusText: { fontFamily: FONTS.subtitle, fontSize: 11 },
  dot: { height: 7, width: 7, borderRadius: 4 },
  label: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13 },
  requestTitle: { fontFamily: FONTS.title, fontSize: 16, lineHeight: 21, color: COLORS.brand },
  muted: { fontFamily: FONTS.body, fontSize: 12, lineHeight: 17, color: COLORS.textLight },
  location: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', gap: 7, marginTop: 4 },
  primaryAction: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 4,
    minHeight: LAYOUT.touchTarget, backgroundColor: COLORS.brand, borderRadius: 8, paddingHorizontal: 11 },
  primaryLabel: { color: COLORS.white, flexShrink: 1 },
  locate: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: LAYOUT.touchTarget, borderRadius: 8, borderWidth: 1,
    borderColor: COLORS.border, paddingHorizontal: 10, backgroundColor: COLORS.accentSoft },
  links: { gap: 7, marginTop: 7 },
});
