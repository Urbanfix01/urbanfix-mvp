import React, { useCallback, useMemo, useRef, useState } from 'react';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { AppState, Pressable, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Action, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { useProjectOwner } from '../../projects/ProjectSession';
import { useQuoteReads } from '../../offline/useQuoteReads';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import MapCanvas from '../../components/molecules/MapCanvas';
import { mapCoordinate, mapRegionForPoints } from '../../utils/mapGeometry';
import { JOB_STATES, operationDay, operationLocalTime, operationTimezone, professionalOperations, type AgendaState, type OperationRow } from '../../services/professionalOperations';
import { OperationPager, OperationState, useOperationResource } from './OperationUI';
import { ProfessionalJob } from './ProfessionalWorkScreen';
import { useProfessionalTabScroll } from '../../navigation/professionalTabScroll';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { AgendaDayPicker, agendaDayLabel } from './AgendaDayPicker';
import { ProfessionalSchedule } from './ProfessionalSchedule';
import { NewAgendaVisit } from './NewAgendaVisit';

export { ProfessionalSchedule } from './ProfessionalSchedule';

const sections = [
  { key: 'events', label: 'Turnos', count: 'total' },
  { key: 'pending', label: 'Por coordinar', count: 'pending_total' },
  { key: 'tasks', label: 'Tareas', count: 'task_total' },
] as const;
type Section = typeof sections[number]['key'];
const eventStates: Record<string, string> = { ...JOB_STATES, confirmed: 'Confirmado', approved: 'Aprobado', paid: 'Cobrado' };
const taskStates: Record<string, string> = { pending: 'Pendiente', completed: 'Completada', cancelled: 'Cancelada' };
const upcomingStates = new Set(['scheduled', 'confirmed', 'approved', 'paid', 'in_progress']);
const eventKey = (row: OperationRow) => `${row.kind}:${row.id}`;

export default function ProfessionalAgendaScreen() { const owner = useProjectOwner(); return <ProfessionalAgenda key={owner} owner={owner}/>; }

export function ProfessionalAgenda({ owner }: { owner: string }) {
  const { onScroll } = useProfessionalTabScroll();
  const navigation = useNavigation<any>(), quotes = useQuoteReads();
  const cachedOnly = useSavedAccount();
  const [section, setSection] = useState<Section>('events');
  const [creating, setCreating] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [state, setState] = useState<AgendaState>(() => { const day = operationDay(); return { day, month: day.slice(0, 7), timezone: operationTimezone(), page: 1, pending_page: 1, task_page: 1, filter: 'all' }; });
  const [selected, setSelected] = useState(''), [target, setTarget] = useState<{ kind: string; id: string } | null>(null);
  const scroll = useRef<ScrollView>(null);
  const followingToday = useRef(true);
  const focused = useRef(false);
  const resource = useOperationResource(owner, `agenda:${JSON.stringify(state)}`, () => professionalOperations.agenda(owner, state));
  const refresh = () => {
    const day = operationDay();
    setNow(Date.now());
    setState(current => ({
      ...current, timezone: operationTimezone(),
      ...(followingToday.current && day !== current.day ? { day, month: day.slice(0, 7), page: 1, task_page: 1 } : {}),
    }));
    resource.refresh();
  };
  const refreshRef = useRef(refresh); refreshRef.current = refresh;
  useFocusEffect(useCallback(() => {
    if (focused.current) refreshRef.current();
    focused.current = true;
    let clockDay = operationDay();
    const timer = setInterval(() => {
      const timestamp = Date.now();
      const day = operationDay(new Date(timestamp));
      setNow(timestamp);
      if (day !== clockDay && followingToday.current) refreshRef.current();
      clockDay = day;
    }, 60_000);
    const subscription = AppState.addEventListener('change', value => { if (value === 'active') refreshRef.current(); });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [owner]));
  const changeDay = (day: string) => { followingToday.current = false; setState(current => ({ ...current, day, month: day.slice(0, 7), page: 1, task_page: 1 })); };
  const changeMonth = (month: string) => { if (month === state.month) return; followingToday.current = false; setState(current => ({ ...current, month, day: `${month}-01`, page: 1, task_page: 1 })); };
  const goToToday = () => {
    const day = operationDay();
    setNow(Date.now());
    followingToday.current = true;
    setState(current => ({ ...current, day, month: day.slice(0, 7), timezone: operationTimezone(), page: 1, task_page: 1 }));
    if (state.day === day && state.page === 1 && state.task_page === 1) resource.refresh();
  };
  const agenda = resource.data;
  const today = operationDay(new Date(now));
  const next: OperationRow | undefined = state.day === today && state.page === 1
    ? agenda?.events.find((row: OperationRow) => row.active !== false && upcomingStates.has(row.status) && Date.parse(row.starts_at) > now)
    : undefined;
  const legacy = useMemo(() => quotes.rows.filter(row => row.scheduled_date?.slice(0, 10) === state.day && !(row as OperationRow).scheduled_start),
    [quotes.rows, state.day]);
  const workAddresses = useMemo(() => new Map(quotes.rows.map(row => [row.id, row.location_address])), [quotes.rows]);
  const points = useMemo(() => {
    const scheduled = new Set(legacy.map(row => row.id));
    for (const row of agenda?.events ?? []) if (row.kind === 'quote') scheduled.add(row.quote_id || row.id);
    return quotes.rows.filter(row => scheduled.has(row.id)).flatMap(row => {
      const point = mapCoordinate(row.location_lat, row.location_lng);
      return point ? [{
        id: row.id, title: row.client_name || 'Obra', address: row.location_address || row.address || 'Dirección de obra no informada',
        createdAt: row.created_at, amount: Number(row.total_amount || 0), lat: point.lat, lng: point.lng,
        status: { key: 'scheduled', label: 'Agendado', color: '#007b80' },
      }] : [];
    });
  }, [agenda, legacy, quotes.rows]);
  const open = (row: OperationRow) => {
    if (row.kind === 'request') setSelected(row.request_id || row.id);
    else if (row.kind === 'manual') setTarget({ kind: row.kind, id: row.id });
    else navigation.navigate('JobDetail', { jobId: row.quote_id || row.id });
  };
  const isActive = state.filter === 'active';
  const showScheduledDay = (startsAt: string) => {
    setSection('events');
    changeDay(operationLocalTime(startsAt).slice(0, 10));
    setState(current => ({ ...current, pending_page: 1 }));
    scroll.current?.scrollTo({ y: 0, animated: false });
    resource.refresh();
  };

  return <View style={ui.root}>
    <ProjectHeader action={<IconButton name="refresh-outline" label="Actualizar agenda" onPress={refresh} disabled={resource.loading} header />} />
    <BrandScrollView ref={scroll} contentContainerStyle={[ui.content, styles.content]} onScroll={onScroll} scrollEventThrottle={16}>
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.heading}>Agenda</Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Nuevo turno"
          accessibilityState={{ disabled: cachedOnly || resource.saved }} disabled={cachedOnly || resource.saved}
          style={[styles.create, (cachedOnly || resource.saved) && styles.disabled]} onPress={() => setCreating(true)}>
          <Ionicons name="add" size={20} color={COLORS.brand} />
          <Text style={styles.createLabel}>Nuevo turno</Text>
        </Pressable>
      </View>
      <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="Secciones de la agenda">
        {sections.map(({ key, label, count }) => {
          const active = section === key;
          return <Pressable key={key} accessibilityRole="tab" accessibilityLabel={label} accessibilityState={{ selected: active }}
            aria-selected={active} style={[styles.tab, active && styles.activeTab]} onPress={() => setSection(key)}>
            <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.tabLabel, active && styles.activeTabLabel]}>{label}</Text>
            {agenda && agenda[count] > 0 ? <Text style={[styles.count, active && styles.activeCount]}>{agenda[count]}</Text> : null}
          </Pressable>;
        })}
      </View>
      {section !== 'pending' ? <AgendaDayPicker day={state.day} month={state.month} today={today} activity={agenda?.days}
        onDay={changeDay} onMonth={changeMonth} onToday={goToToday} /> : null}
      <OperationState resource={resource} />
      {agenda && section === 'events' ? <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>{agendaDayLabel(state.day)}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={isActive ? 'Mostrar todos los estados' : 'Mostrar solo actividad vigente'}
            accessibilityState={{ selected: isActive }} style={[styles.statusFilter, isActive && styles.statusFilterActive]}
            onPress={() => setState(current => ({ ...current, filter: isActive ? 'all' : 'active', page: 1 }))}>
            <Ionicons name="options-outline" size={16} color={COLORS.brand} />
            <Text style={styles.statusFilterText}>{isActive ? 'Vigentes' : 'Todos'}</Text>
          </Pressable>
        </View>
        {agenda.events.length === 0 ? <Text style={styles.empty}>{isActive ? 'Sin turnos vigentes para este día.' : 'Sin turnos para este día.'}</Text> : null}
        {agenda.events.map((row: OperationRow) => <AgendaEventCard key={eventKey(row)} row={row} day={state.day}
          address={row.kind === 'quote' ? workAddresses.get(row.quote_id || row.id) : row.address}
          next={row === next} saved={resource.saved} onOpen={() => open(row)}
          onSchedule={() => setTarget({ kind: row.kind, id: row.kind === 'request' ? row.request_id : row.id })} />)}
        {agenda.total > 20 ? <OperationPager page={state.page} total={agenda.total} change={page => setState(current => ({ ...current, page }))} /> : null}
      </View> : null}
      {agenda && section === 'pending' ? <View style={styles.section}>
        {agenda.pending.length === 0 ? <Text style={styles.empty}>Sin visitas ni trabajos por coordinar.</Text> : null}
        {agenda.pending.length > 0 ? <View style={styles.card}>
          {agenda.pending.map((row: OperationRow, index: number) => {
            const name = row.client_name?.trim();
            const title = row.title.trim() || (row.kind === 'quote' ? 'Presupuesto' : 'Trabajo');
            return <Pressable key={eventKey(row)} accessibilityRole="button" accessibilityLabel={`Agendar ${title}${name && name !== title ? ` para ${name}` : ''}`}
              disabled={resource.saved} accessibilityState={{ disabled: resource.saved }}
              onPress={() => setTarget({ kind: row.kind, id: row.id })}
              style={({ pressed }) => [styles.pendingRow, index > 0 && styles.pendingDivider, pressed && styles.pendingPressed, resource.saved && styles.disabled]}>
              <View style={styles.eventCopy}>
                <Text style={styles.cardTitle} numberOfLines={2}>{name || title}</Text>
                {name && name !== title ? <Text style={styles.detail} numberOfLines={2}>{title}</Text> : null}
              </View>
              <View style={styles.book}>
                <Ionicons name="calendar-outline" size={15} color={COLORS.brand} />
                <Text style={styles.rescheduleText}>Agendar</Text>
              </View>
            </Pressable>;
          })}
        </View> : null}
        {agenda.pending_total > 20 ? <OperationPager page={state.pending_page} total={agenda.pending_total}
          change={pending_page => {
            setState(current => ({ ...current, pending_page }));
            scroll.current?.scrollTo({ y: 0, animated: false });
          }} /> : null}
      </View> : null}
      {agenda && section === 'tasks' ? <View style={styles.section}>
        <Text accessibilityRole="header" style={styles.sectionTitle}>{agendaDayLabel(state.day)}</Text>
        {agenda.tasks.length === 0 ? <Text style={styles.empty}>Sin tareas para este día.</Text> : null}
        {agenda.tasks.map((row: OperationRow) => <View key={row.id} style={[styles.card, styles.simpleCard]}>
          <Text style={styles.cardTitle}>{row.title}</Text>
          {taskStates[row.status] ? <Text style={styles.detail}>{taskStates[row.status]}</Text> : null}
        </View>)}
        {agenda.task_total > 20 ? <OperationPager page={state.task_page} total={agenda.task_total}
          change={task_page => setState(current => ({ ...current, task_page }))} /> : null}
        {agenda.undated_tasks > 0 ? <Text style={styles.detail}>{agenda.undated_tasks} {agenda.undated_tasks === 1 ? 'tarea sin fecha' : 'tareas sin fecha'}</Text> : null}
      </View> : null}
      {section === 'events' && legacy.length > 0 ? <View style={styles.section}>
        <Text style={styles.sectionTitle}>Fechas de versiones anteriores</Text>
        <Notice text="Estas fechas no tienen un horario de visita confirmado. Revisalas antes de reprogramar." />
        {legacy.map(row => <Action key={row.id} title={row.client_name || 'Presupuesto anterior'}
          onPress={() => navigation.navigate('JobDetail', { jobId: row.id })} />)}
      </View> : null}
      {section === 'events' && points.length > 0 ? <View style={styles.section}>
        <Text style={styles.sectionTitle}>Ubicaciones del día</Text>
        <MapCanvas points={points} region={mapRegionForPoints(points)} formatMoney={value => value.toLocaleString('es-AR')}
          onSelect={point => navigation.navigate('JobDetail', { jobId: point.id })} />
        <Text style={styles.detail}>El mapa usa las coordenadas guardadas. Los trabajos sin ubicación de obra quedan fuera del mapa.</Text>
      </View> : null}
      {section === 'events' ? <Text style={styles.detail}>Zona horaria del teléfono: {state.timezone}</Text> : null}
    </BrandScrollView>
    {creating ? <NewAgendaVisit owner={owner} initialDay={state.day} close={() => setCreating(false)} onSaved={startsAt => {
      setCreating(false);
      showScheduledDay(startsAt);
    }} /> : null}
    {target ? <ProfessionalSchedule key={`${owner}:${target.kind}:${target.id}`} owner={owner} kind={target.kind} id={target.id}
      close={() => setTarget(null)} onSaved={startsAt => { setTarget(null); showScheduledDay(startsAt); void quotes.refetch(); }} /> : null}
    {selected ? <ProfessionalJob owner={owner} id={selected} close={() => { setSelected(''); refresh(); }} /> : null}
  </View>;
}

function displayTime(value: unknown, day: string) {
  const local = operationLocalTime(value);
  if (!local) return '';
  const hour = local.slice(11);
  const date = local.slice(0, 10);
  return date === day ? hour : `${hour} · ${date.slice(8)}/${date.slice(5, 7)}`;
}

function AgendaEventCard({ row, day, address, next, saved, onOpen, onSchedule }: {
  row: OperationRow; day: string; address?: string | null; next: boolean; saved: boolean;
  onOpen: () => void; onSchedule: () => void;
}) {
  const start = displayTime(row.starts_at, day);
  const end = displayTime(row.ends_at, day);
  const status = eventStates[row.status];
  return <View style={[styles.card, next && styles.nextCard]}>
    <Pressable accessibilityRole="button" accessibilityLabel={`Abrir detalle de agenda de ${row.title}`} onPress={onOpen} style={styles.event}>
      <View style={[styles.time, next && styles.nextTime]}>
        <Text style={styles.start}>{start}</Text>
        {end ? <Text style={styles.end}>hasta {end}</Text> : null}
      </View>
      <View style={styles.eventCopy}>
        {next || status ? <Text style={[styles.badge, next && styles.nextBadge]}>
          {[next ? 'Próximo turno' : '', status].filter(Boolean).join(' · ')}
        </Text> : null}
        <Text style={styles.cardTitle}>{row.title}</Text>
        {row.client_name ? <Text style={styles.detail}>{row.client_name}</Text> : null}
        {address ? <View style={styles.location}>
          <Ionicons name="location-outline" size={15} color={COLORS.textLight} />
          <Text style={[styles.detail, styles.address]}>{address}</Text>
        </View> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={COLORS.brand} />
    </Pressable>
    <Pressable accessibilityRole="button" accessibilityLabel={`Cambiar horario de ${row.title}`}
      accessibilityState={{ disabled: saved }} disabled={saved} onPress={onSchedule} style={[styles.reschedule, saved && styles.disabled]}>
      <Ionicons name="calendar-outline" size={16} color={COLORS.brand} />
      <Text style={styles.rescheduleText}>Cambiar horario</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  content: { gap: 10 },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 23, lineHeight: 30 },
  create: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 10, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.primary },
  createLabel: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 12 },
  tabs: { flexDirection: 'row', gap: 2, padding: 2, borderRadius: 13,
    backgroundColor: COLORS.surfaceMuted, borderWidth: 1, borderColor: COLORS.border },
  tab: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, flexDirection: 'row',
    alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 3, borderRadius: 10 },
  activeTab: { backgroundColor: COLORS.brand },
  tabLabel: { flexShrink: 1, fontSize: 11, fontFamily: FONTS.subtitle, color: COLORS.brand },
  activeTabLabel: { color: COLORS.white, fontFamily: FONTS.title },
  count: { color: COLORS.textLight, fontFamily: FONTS.title, fontSize: 10, fontVariant: ['tabular-nums'] },
  activeCount: { color: COLORS.accentSoft },
  section: { gap: 8 },
  sectionHeader: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  sectionTitle: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, lineHeight: 21 },
  statusFilter: { minHeight: LAYOUT.touchTarget, marginLeft: 'auto', flexDirection: 'row', alignItems: 'center', gap: 5,
    paddingHorizontal: 8, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: COLORS.card },
  statusFilterActive: { borderColor: COLORS.primary, backgroundColor: COLORS.accentSoft },
  statusFilterText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
  empty: { padding: 14, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.card, color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 13 },
  card: { backgroundColor: COLORS.card, borderRadius: 15, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  nextCard: { borderColor: '#E8AA6B' },
  simpleCard: { padding: 12, gap: 7 },
  pendingRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingVertical: 10, minHeight: 60 },
  pendingDivider: { borderTopWidth: 1, borderTopColor: COLORS.border },
  pendingPressed: { backgroundColor: COLORS.surfaceMuted },
  book: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 9, paddingVertical: 8,
    backgroundColor: COLORS.accentSoft, borderRadius: LAYOUT.controlRadius },
  event: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10 },
  time: { width: 69, minHeight: 58, alignSelf: 'stretch', gap: 3, padding: 4, justifyContent: 'center',
    alignItems: 'center', borderRadius: 10, backgroundColor: COLORS.surfaceMuted },
  nextTime: { backgroundColor: COLORS.accentSoft },
  start: { textAlign: 'center', color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, fontVariant: ['tabular-nums'] },
  end: { textAlign: 'center', color: COLORS.textLight, fontFamily: FONTS.subtitle, fontSize: 10 },
  eventCopy: { flex: 1, minWidth: 0, gap: 4 },
  cardTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 19 },
  detail: { color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  badge: { alignSelf: 'flex-start', borderRadius: 6, backgroundColor: COLORS.surfaceMuted, color: COLORS.brand,
    paddingHorizontal: 6, paddingVertical: 3, fontFamily: FONTS.subtitle, fontSize: 10 },
  nextBadge: { color: '#804200', backgroundColor: COLORS.accentSoft },
  location: { flexDirection: 'row', alignItems: 'flex-start', gap: 4 },
  address: { flex: 1 },
  reschedule: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center',
    paddingHorizontal: 12, gap: 6, borderTopWidth: 1, borderTopColor: COLORS.border },
  rescheduleText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
  disabled: { opacity: 0.45 },
});
