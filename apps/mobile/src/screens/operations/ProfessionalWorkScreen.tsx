import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useQuery } from '@tanstack/react-query';
import MapCanvas from '../../components/molecules/MapCanvas';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { Action, IconButton, Notice, ProjectHeader, ui, type IconName } from '../../projects/ProjectUI';
import { useProjectOwner } from '../../projects/ProjectSession';
import { JOB_STATES, operationMoney, professionalOperations, type OperationRow, type OpportunityState } from '../../services/professionalOperations';
import type { MapPoint } from '../../types/maps';
import { mapRegionForPoints } from '../../utils/mapGeometry';
import { getStatusLabelEs } from '../../utils/status';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import QuoteListControls from '../tabs/QuoteListControls';
import { confirmOperation, OperationPager, OperationSheet, OperationState, useOperationAction, useOperationResource } from './OperationUI';
import ProfessionalOpportunity from './ProfessionalOpportunity';
import { ProfessionalSchedule } from './ProfessionalSchedule';
import { MessageSheet } from './MessageWorkspace';

const sections = [{ key: 'jobs', label: 'Mis trabajos' }, { key: 'opportunities', label: 'Oportunidades' }] as const;
const opportunityViews = [{ key: 'available', label: 'Disponibles' }, { key: 'sent', label: 'Respondidas' }] as const;
const opportunityKinds = [{ key: 'all', label: 'Todas' }, { key: 'direct', label: 'Directas' }, { key: 'marketplace', label: 'Públicas' }] as const;
const jobStates = [{ key: 'active', label: 'Activos' }, { key: 'all', label: 'Todos' },
  ...Object.entries(JOB_STATES).map(([key, label]) => ({ key, label }))];
const jobLabels = {
  search: 'Buscar trabajos', hint: 'Buscá por título del trabajo', placeholder: 'Buscar trabajo',
  filter: 'Estado', filterTitle: 'Filtrar por estado', group: 'Estados del trabajo',
};
const opportunityLabels = {
  search: 'Buscar oportunidades', hint: 'Buscá por título de la solicitud', placeholder: 'Buscar solicitud',
  filter: 'Origen', filterTitle: 'Filtrar por origen', group: 'Origen de las oportunidades',
};
const stateColors: Record<string, { backgroundColor: string; color: string }> = {
  selected: { backgroundColor: COLORS.accentSoft, color: '#804200' },
  scheduled: { backgroundColor: '#E7F0FC', color: '#244E89' },
  in_progress: { backgroundColor: '#E4F4EC', color: '#075A47' },
  completed: { backgroundColor: '#EDE9FE', color: '#503480' },
  cancelled: { backgroundColor: '#FFE4E6', color: '#9C2639' },
};
const defaultColors = { backgroundColor: COLORS.surfaceMuted, color: COLORS.brand };
const dateFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const formatDate = (value: unknown) => {
  const time = typeof value === 'string' ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? dateFormat.format(time) : '';
};
const jobTitle = (row: OperationRow) => row.title?.trim() || 'Trabajo sin título';
const jobPlace = (row: OperationRow) => [row.category, row.city].filter(Boolean).join(' · ');
const workMapLabels = {
  region: 'Mapa de mis trabajos',
  fit: 'Encuadrar mis trabajos',
  unavailable: 'No se pudo iniciar el mapa. Podés abrir tus trabajos desde el listado.',
};

export default function ProfessionalWorkScreen() {
  const owner = useProjectOwner(), route = useRoute<any>();
  return <ProfessionalWork key={owner} owner={owner} initial={route.params?.section} />;
}

export function ProfessionalWork({ owner, initial }: { owner: string; initial?: string }) {
  const navigation = useNavigation<any>();
  const scroll = useRef<ScrollView>(null);
  const [section, setSection] = useState<typeof sections[number]['key']>(initial === 'jobs' ? 'jobs' : 'opportunities');
  const [view, setView] = useState<OpportunityState['view']>('available');
  const [kind, setKind] = useState<OpportunityState['kind']>('all');
  const [status, setStatus] = useState('active');
  const [search, setSearch] = useState(''), [query, setQuery] = useState('');
  const [page, setPage] = useState(1), [selected, setSelected] = useState('');
  const isJobs = section === 'jobs';
  const resourceKey = JSON.stringify(isJobs ? ['jobs', status, query, page] : ['opportunities', view, kind, query, page]);
  const resource = useOperationResource(owner, resourceKey, () => isJobs
    ? professionalOperations.jobs(owner, { page, status, search: query })
    : professionalOperations.opportunities(owner, { page, view, kind, search: query }));
  const focused = useRef(false);
  const refresh = useRef(resource.refresh);
  refresh.current = resource.refresh;
  useFocusEffect(useCallback(() => {
    if (focused.current) refresh.current();
    focused.current = true;
  }, [owner]));

  useEffect(() => {
    const term = search.trim();
    if (term === query) return;
    const applySearch = () => { setPage(1); setQuery(term); };
    if (!term) { applySearch(); return; }
    const timeout = setTimeout(applySearch, 320);
    return () => clearTimeout(timeout);
  }, [search, query]);

  const rows: OperationRow[] = (isJobs ? resource.data?.jobs : resource.data?.requests) ?? [];
  const total: number = resource.data?.total ?? 0;
  const changePage = (next: number) => { setPage(next); scroll.current?.scrollTo({ y: 0, animated: false }); };
  const filter = (update: () => void) => { setPage(1); update(); };
  const close = () => { setSelected(''); resource.refresh(); };
  const resultText = isJobs ? (total === 1 ? '1 trabajo' : total + ' trabajos') : (total === 1 ? '1 solicitud' : total + ' solicitudes');

  return <View style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()} action={<IconButton header name="refresh-outline"
      label="Actualizar trabajos y oportunidades" onPress={resource.refresh} disabled={resource.loading} />} />
    <BrandScrollView ref={scroll} contentContainerStyle={[ui.content, styles.list]} keyboardShouldPersistTaps="handled">
      <WorkTabs label="Trabajos y oportunidades" options={sections} value={section} onChange={next => filter(() => setSection(next))} />
      {isJobs ? <QuoteListControls search={search} onSearch={setSearch} labels={jobLabels} maxSearchLength={120}
        filter={status} filters={jobStates} onFilter={next => filter(() => setStatus(next))} /> :
        <>
          <QuoteListControls search={search} onSearch={setSearch} labels={opportunityLabels} maxSearchLength={120}
            filter={kind} filters={opportunityKinds} onFilter={next => filter(() => setKind(next))} />
          <WorkTabs label="Estado de las oportunidades" options={opportunityViews} value={view} onChange={next => filter(() => setView(next))} />
        </>}
      <OperationState resource={resource} />
      {resource.error ? <Action title="Reintentar" icon="refresh-outline" onPress={resource.refresh} /> : null}
      {!resource.loading && resource.data ? <>
        {!isJobs && !resource.data.profile_ready ? <Notice text="Tu perfil debe estar aprobado y publicado para responder oportunidades." /> : null}
        {total ? <Text style={styles.muted} accessibilityLiveRegion="polite">{resultText}</Text> : null}
        {isJobs ? <ProfessionalWorkMap owner={owner} rows={rows} saved={resource.saved} onSelect={setSelected}
          emptyText={status === 'active' && !query ? 'Sin trabajos activos.' : 'No hay resultados para estos filtros.'} /> : null}
        {!isJobs && !rows.length ? <View style={[styles.surface, styles.empty]}>
          <Ionicons name="search-outline" size={26} color={COLORS.brand} />
          <Text style={styles.cardTitle}>No hay resultados para estos filtros.</Text>
        </View> : null}
        {rows.map(row => <WorkListItem key={row.id} row={row} job={isJobs} onPress={() => setSelected(row.id)} />)}
        {total > 20 || page > 1 ? <OperationPager page={page} total={total} change={changePage} /> : null}
      </> : null}
    </BrandScrollView>
    {selected ? isJobs ? <ProfessionalJob key={owner + ':' + selected} owner={owner} id={selected} close={close} /> :
      <ProfessionalOpportunity key={owner + ':' + selected} owner={owner} id={selected} close={close} /> : null}
  </View>;
}

function ProfessionalWorkMap({ owner, rows, saved, onSelect, emptyText }: {
  owner: string;
  rows: OperationRow[];
  saved: boolean;
  onSelect: (id: string) => void;
  emptyText: string;
}) {
  const needsLocations = !saved && rows.some(row => row.work_location === undefined);
  const legacy = useQuery({
    queryKey: ['professional-work-map', owner],
    queryFn: () => professionalOperations.legacyJobLocations(owner),
    enabled: needsLocations,
    retry: false,
    staleTime: 60_000,
  });
  const legacyLocations = needsLocations ? legacy.data : undefined;
  const { points, missing, unknown } = useMemo(() => {
    const points: MapPoint[] = [];
    let missing = 0, unknown = 0;
    for (const row of rows) {
      const previous = legacyLocations?.get(row.id);
      const location = row.work_location !== undefined
        ? row.work_location : previous?.version === row.version ? previous?.point : undefined;
      if (location === undefined) { unknown++; continue; }
      if (location === null) { missing++; continue; }
      points.push({
        id: row.id,
        title: jobTitle(row),
        amount: 0,
        address: '',
        createdAt: row.updated_at,
        lat: location.lat,
        lng: location.lng,
        status: { key: row.status, label: JOB_STATES[row.status], color: (stateColors[row.status] ?? defaultColors).color },
      });
    }
    return { points, missing, unknown };
  }, [rows, legacyLocations]);
  const region = useMemo(() => mapRegionForPoints(points), [points]);
  const loadingLocations = needsLocations && legacy.isFetching && !legacyLocations;
  const statusText = !rows.length ? emptyText : loadingLocations ? 'Consultando ubicaciones…' :
    unknown ? 'Hay trabajos cuya ubicación no se pudo confirmar.' :
      !points.length ? 'Estos trabajos no tienen una ubicación guardada.' : '';

  return <View style={[styles.surface, styles.workMap]}>
    <View style={styles.mapHeading}>
      <Ionicons name="map-outline" size={20} color={COLORS.brand} />
      <Text accessibilityRole="header" style={[styles.cardTitle, styles.infoText]}>Mapa de mis trabajos</Text>
      {points.length ? <Text style={styles.muted}>{points.length} de {rows.length} {rows.length === 1 ? 'ubicado' : 'ubicados'}</Text> : null}
    </View>
    {points.length ? <MapCanvas points={points} region={region} height={240} labels={workMapLabels}
      formatMoney={operationMoney} markerPopup={false} onSelect={point => onSelect(point.id)} /> : null}
    {statusText ? <Text accessibilityLiveRegion="polite" style={styles.muted}>{statusText}</Text> : null}
    {points.length > 0 && missing > 0 ? <Text style={styles.muted}>{missing} sin ubicación guardada</Text> : null}
  </View>;
}

function WorkTabs<Key extends string>({ label, options, value, onChange }: {
  label: string;
  options: ReadonlyArray<{ key: Key; label: string }>;
  value: Key;
  onChange: (key: Key) => void;
}) {
  return <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel={label}>
    {options.map(option => {
      const active = value === option.key;
      return <Pressable key={option.key} accessibilityRole="tab" accessibilityLabel={option.label}
        accessibilityState={{ selected: active }} aria-selected={active}
        style={[styles.tab, active && styles.activeTab]} onPress={() => { if (!active) onChange(option.key); }}>
        <Text style={[styles.tabText, active && styles.activeTabText]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

function WorkBadge({ state, label }: { state?: string; label: string }) {
  const colors = stateColors[state || ''] ?? defaultColors;
  return <Text style={[styles.badge, colors]}>{label}</Text>;
}

function WorkListItem({ row, job, onPress }: { row: OperationRow; job: boolean; onPress: () => void }) {
  const title = job ? jobTitle(row) : row.title || 'Solicitud sin título';
  const place = jobPlace(row);
  const status = job ? JOB_STATES[row.status] : row.proposal ? 'Respuesta enviada' : row.mode === 'direct' ? 'Pedido directo' : 'Solicitud pública';
  const state = job ? row.status : row.proposal ? 'scheduled' : undefined;
  return <Pressable accessibilityRole="button" accessibilityLabel={(job ? 'Ver trabajo ' : 'Ver solicitud ') + title}
    accessibilityHint={status} onPress={onPress} style={({ pressed }) => [
      styles.surface, styles.listItem, { borderLeftColor: stateColors[state]?.color ?? COLORS.primary }, pressed && ui.pressed,
    ]}>
    <View style={styles.icon}><Ionicons name={job ? 'briefcase-outline' : 'document-text-outline'} size={19} color={COLORS.brand} /></View>
    <View style={styles.itemCopy}>
      <Text style={styles.cardTitle} numberOfLines={2}>{title}</Text>
      {job && row.client_name && row.client_name !== title ? <Text style={styles.clientName} numberOfLines={1}>{row.client_name}</Text> : null}
      {place ? <Text style={styles.muted} numberOfLines={1}>{place}</Text> : null}
      <WorkBadge state={state} label={status} />
    </View>
    <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
  </Pressable>;
}

export function ProfessionalJob({ owner, id, close }: { owner: string; id: string; close: () => void }) {
  const navigation = useNavigation<any>();
  const [page, setPage] = useState(1), [scheduling, setScheduling] = useState(false);
  const [messaging, setMessaging] = useState(false);
  const detail = useOperationResource(owner, 'job:' + id, () => professionalOperations.job(owner, id));
  const history = useOperationResource(owner, 'job-history:' + id + ':' + page, () => professionalOperations.history(owner, id, page));
  const action = useOperationAction(owner + ':job:' + id, detail.saved);
  const row = detail.data?.job, quote = detail.data?.quote, appointment = detail.data?.appointment;
  const refresh = () => { action.reset(); detail.refresh(); history.refresh(); };
  const disabled = action.busy || action.blocked || detail.saved;
  const transition = (name: 'start_work' | 'complete_work') => {
    if (!row || detail.loading || disabled) return;
    const title = name === 'start_work' ? 'Iniciar trabajo' : 'Finalizar trabajo';
    const message = 'Se actualizará el estado del trabajo. Esta acción no registra pagos ni cobros.';
    const save = () => void action.run(async () => {
      await professionalOperations.transition(owner, row, name);
      if (action.isCurrent()) {
        setPage(1);
        detail.refresh();
        history.refresh();
      }
    });
    if (Platform.OS === 'web') {
      if (window.confirm(title + '\n\n' + message)) save();
    } else confirmOperation(title, message, save);
  };

  if (scheduling) return <ProfessionalSchedule owner={owner} id={id} kind="request"
    close={() => setScheduling(false)} onSaved={() => { setScheduling(false); setPage(1); refresh(); }} />;
  if (messaging && row) return <MessageSheet owner={owner} audience="professional"
    target={{ request_id: id, subject: jobTitle(row) }} close={() => setMessaging(false)} />;

  const visitDate = formatDate(appointment?.starts_at);
  const address = [row?.address, row?.city].filter(Boolean).join(' · ');
  const canStart = row?.status === 'selected' || row?.status === 'scheduled';
  const visitEditable = row?.status === 'scheduled' && ['scheduled', 'confirmed'].includes(appointment?.status);
  const finished = formatDate(row?.status === 'cancelled' ? row.cancelled_at : row?.completed_at);

  return <OperationSheet title="Detalle del trabajo" close={close} locked={action.busy}
    action={<IconButton header name="refresh-outline" label="Actualizar detalle e historial" disabled={action.busy || detail.loading} onPress={refresh} />}>
    <View style={styles.detail}>
      <OperationState resource={detail} />
      <Notice text={action.error} />
      {row ? <>
        <View style={[styles.surface, styles.detailCard]}>
          <WorkBadge state={row.status} label={JOB_STATES[row.status]} />
          <Text accessibilityRole="header" style={styles.detailTitle}>{jobTitle(row)}</Text>
          {row.category ? <Text style={styles.muted}>{row.category}</Text> : null}
          {row.description ? <Text style={styles.body}>{row.description}</Text> : null}
          {finished ? <Text style={styles.muted}>{finished}</Text> : null}
          {row.status === 'cancelled' && row.cancellation_reason ? <Text style={styles.body}>{row.cancellation_reason}</Text> : null}
          {row.status === 'selected' ? <Action title="Coordinar visita" icon="calendar-outline" primary disabled={disabled} onPress={() => setScheduling(true)} /> : null}
          {canStart ? <Action title="Iniciar trabajo" icon="play-outline" primary={row.status === 'scheduled'}
            disabled={disabled} busy={action.busy} onPress={() => transition('start_work')} /> : null}
          {row.status === 'in_progress' ? <Action title="Finalizar trabajo" icon="checkmark-circle-outline" primary
            disabled={disabled} busy={action.busy} onPress={() => transition('complete_work')} /> : null}
          <Action title="Mensajes con el vecino" icon="chatbubble-outline" disabled={action.busy || detail.saved}
            onPress={() => setMessaging(true)} />
        </View>

        {row.client_name || row.client_phone || address || visitDate || row.preferred_window ? <View style={[styles.surface, styles.detailCard]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Cliente y visita</Text>
          {row.client_name ? <WorkInfo icon="person-outline">{row.client_name}</WorkInfo> : null}
          {row.client_phone ? <WorkInfo icon="call-outline">{row.client_phone}</WorkInfo> : null}
          {address ? <WorkInfo icon="location-outline">{address}</WorkInfo> : null}
          {visitDate ? <WorkInfo icon="calendar-outline">{visitDate}</WorkInfo> : null}
          {row.preferred_window ? <WorkInfo icon="time-outline">{row.preferred_window}</WorkInfo> : null}
          {visitEditable ? <Action title="Cambiar horario" icon="calendar-outline" disabled={disabled} onPress={() => setScheduling(true)} /> : null}
        </View> : null}

        {quote ? <View style={[styles.surface, styles.detailCard]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Presupuesto asociado</Text>
          <Text style={styles.body}>{quote.title || quote.quote_number || 'Presupuesto'}</Text>
          <WorkBadge label={getStatusLabelEs(quote.status)} />
          <View style={styles.moneyLine}><Text style={styles.muted}>Total</Text><Text style={styles.clientName}>{operationMoney(quote.total_amount)}</Text></View>
          <View style={styles.moneyLine}><Text style={styles.muted}>Cobrado</Text><Text style={styles.clientName}>{operationMoney(quote.paid_amount)}</Text></View>
          <Action title="Ver partidas y revisiones" icon="document-text-outline" onPress={() => {
            close();
            navigation.navigate('JobDetail', { jobId: quote.id });
          }} />
        </View> : null}

        <View style={[styles.surface, styles.detailCard]}>
          <Text accessibilityRole="header" style={styles.cardTitle}>Historial del trabajo</Text>
          <OperationState resource={history} />
          {history.error ? <Action title="Reintentar historial" onPress={history.refresh} /> : null}
          {history.data?.events.length === 0 ? <Text style={styles.muted}>Todavía no hay movimientos registrados.</Text> : null}
          {history.data?.events.map((event: OperationRow) => <View key={event.id} style={styles.historyRow}>
            <View style={styles.historyDot} />
            <View style={styles.itemCopy}>
              <Text style={styles.clientName}>{event.label}</Text>
              <Text style={styles.muted}>{formatDate(event.created_at) || 'Fecha no informada'}</Text>
            </View>
          </View>)}
          {history.data && (history.data.total > 20 || page > 1)
            ? <OperationPager page={page} total={history.data.total} change={setPage} /> : null}
        </View>
      </> : null}
    </View>
  </OperationSheet>;
}

function WorkInfo({ icon, children }: { icon: IconName; children: string }) {
  return <View style={styles.infoRow}>
    <Ionicons name={icon} size={16} color={COLORS.brand} />
    <Text style={[styles.body, styles.infoText]}>{children}</Text>
  </View>;
}

const styles = StyleSheet.create({
  list: { gap: 9 },
  detail: { gap: 10, marginBottom: 10 },
  surface: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: LAYOUT.controlRadius },
  tabs: { flexDirection: 'row', gap: 3, padding: 3, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceMuted, borderRadius: LAYOUT.controlRadius },
  tab: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderRadius: 8 },
  activeTab: { backgroundColor: COLORS.brand },
  tabText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, textAlign: 'center' },
  activeTabText: { color: COLORS.white, fontFamily: FONTS.title },
  listItem: { borderLeftWidth: 3, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 10 },
  icon: { width: 38, height: 38, alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center',
    backgroundColor: COLORS.accentSoft, borderRadius: 10 },
  itemCopy: { flex: 1, minWidth: 0, gap: 3 },
  badge: { alignSelf: 'flex-start', marginTop: 2, borderRadius: 7, paddingVertical: 4, paddingHorizontal: 7, fontFamily: FONTS.subtitle, fontSize: 11 },
  cardTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, lineHeight: 20 },
  clientName: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  muted: { color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  body: { color: COLORS.text, fontFamily: FONTS.body, fontSize: 14, lineHeight: 21 },
  empty: { padding: 16, gap: 8, alignItems: 'flex-start' },
  workMap: { padding: 10, gap: 8 },
  mapHeading: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  detailCard: { padding: 12, gap: 9 },
  detailTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 21, lineHeight: 27 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  infoText: { flex: 1, minWidth: 0 },
  moneyLine: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  historyRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9, paddingVertical: 7,
    borderTopWidth: 1, borderTopColor: COLORS.border },
  historyDot: { height: 8, width: 8, marginTop: 5, borderRadius: 4, backgroundColor: COLORS.primary },
});
