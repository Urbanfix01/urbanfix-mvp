import { ONGOING_WORK_COLOR, quoteMapData } from '../../utils/quoteMap';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, 
  ActivityIndicator, Alert, Share, Platform, Modal, Pressable, LayoutAnimation, UIManager, FlatList,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import DashboardBrandHeader, { DASHBOARD_BRAND_HEADER_HEIGHT } from './DashboardBrandHeader';
import { useProfessionalTabScroll } from '../../navigation/professionalTabScroll';
import { useBrandBottomClearance, useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import DashboardOverview from './DashboardOverview';
import QuoteListControls from './QuoteListControls';
import { Ionicons } from '@expo/vector-icons';
import DashboardTrend, { type DashboardTrendPoint } from './DashboardTrend';
import { FlashList } from '@shopify/flash-list';
import { useNavigation } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuoteReads } from '../../offline/useQuoteReads';
import { useProfessionalCash } from '../../hooks/useProfessionalCash';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import SavedReadNotice from '../../offline/SavedReadNotice';
import { assertQuoteOwner, fetchOwnedQuote, type QuoteListItem } from '../../offline/quoteReads';
import {
  fetchQuoteFeedbackLink,
} from '../../api/marketplace';
import { COLORS, FONTS } from '../../utils/theme';
import { professionalOperations, operationDay, operationMoney } from '../../services/professionalOperations';
import { professionalFinancials, operationApproved } from '../../services/professionalFinance';
import { ServiceBlueprint } from '../../types/database';
import MapCanvas from '../../components/molecules/MapCanvas';
import JobListCard from '../../components/molecules/JobListCard';
import { MapPoint } from '../../types/maps';

import { getPublicQuoteUrl } from '../../utils/config';
import {
  getStatusLabelEs,
  getStatusUiKey,
  isApproved,
  isClosed,
  isDraft,
  isPaid,
  isPending,
  isPresented,
  normalizeStatus,
} from '../../utils/status';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

type DashboardFinancialItem = Pick<
  QuoteListItem,
  'id' | 'total_amount' | 'status' | 'created_at' | 'paid_at' | 'scheduled_date'
>;

type DashboardFilter = 'total' | 'pending' | 'approved' | 'paid';
type QuoteListFilter = DashboardFilter | 'draft' | 'presented';
type DashboardSectionKey = 'summary' | 'billing' | 'trend';
const LEGACY_DASHBOARD_CACHE_KEY = 'dashboard_quotes_cache_v1';

const StatusChart = React.memo(
  ({ data, max }: { data: { key: string; label: string; value: number; color: string }[]; max: number }) => (
    <View style={styles.statusChart}>
      {data.map(item => (
        <View key={item.key} style={styles.statusItem}>
          <View style={styles.metricRow}>
            <Text style={styles.statusLabel}>{item.label}</Text>
            <Text style={styles.statusValue}>{item.value}</Text>
          </View>
          <View style={styles.statusTrack}>
            <View style={[styles.statusBar, { width: `${item.value / max * 100}%`, backgroundColor: item.color }]} />
          </View>
        </View>
      ))}
    </View>
  )
);

const STATUS_COLORS = {
  pending: '#F59E0B',
  approved: '#10B981',
  closed: '#059669',
};

const FILTER_LABELS: Record<QuoteListFilter, string> = {
  total: 'Todos',
  pending: 'Pendientes',
  approved: 'Aprobados',
  paid: 'Con cobros',
  draft: 'Borradores',
  presented: 'Presentados',
};
const DASHBOARD_FILTERS: DashboardFilter[] = ['total', 'pending', 'approved', 'paid'];
const QUOTE_FILTERS = (['total', 'draft', 'presented', 'pending', 'approved', 'paid'] as const)
  .map(key => ({ key, label: FILTER_LABELS[key] }));
const quoteDateFormat = new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });

const normalizeSearch = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es');

const createCollapsedDashboardSections = (): Record<DashboardSectionKey, boolean> => ({
  summary: false,
  billing: false,
  trend: false,
});

const showPlatformAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }

  Alert.alert(title, message);
};

const shareOrCopyLink = async (link: string, options?: { title?: string; message?: string; promptLabel?: string }) => {
  const title = options?.title || 'UrbanFix';
  const message = options?.message || link;
  const promptLabel = options?.promptLabel || 'Link listo para copiar';

  if (Platform.OS === 'web') {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      }
    } catch (_err) {
      // fallback below
    }

    if (typeof window !== 'undefined') {
      window.prompt(promptLabel, link);
    }
    return;
  }

  await Share.share({ message, title, url: link });
};

const DashboardAccordion = ({
  title,
  subtitle,
  expanded,
  icon,
  accent,
  onPress,
  children,
}: {
  title: string;
  subtitle?: string;
  expanded: boolean;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  accent: string;
  onPress: () => void;
  children: React.ReactNode;
}) => (
  <View style={[styles.accordionSection, expanded && styles.accordionSectionExpanded]}>
    <TouchableOpacity
      style={[styles.accordionTrigger, expanded && styles.accordionTriggerExpanded]}
      onPress={onPress}
      activeOpacity={0.85}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityHint={subtitle}
      accessibilityState={{ expanded }}
      aria-expanded={expanded}
    >
      <View style={[styles.accordionIcon, { backgroundColor: `${accent}14` }]}>
        <Ionicons name={icon} size={20} color={accent} />
      </View>
      <View style={styles.accordionCopy}>
        <Text style={styles.accordionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.accordionSubtitle}>{subtitle}</Text> : null}
      </View>
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={COLORS.brand} />
    </TouchableOpacity>
    {expanded ? <View style={styles.accordionBody}>{children}</View> : null}
  </View>
);

export default function JobsScreen({ quoteListOnly = false }: { quoteListOnly?: boolean } = {}) {
  const navigation = useNavigation();
  const { onScroll } = useProfessionalTabScroll();
  const bottomSpace = useBrandBottomClearance();
  const brandList = useBrandScrollProps();
  const insets = useSafeAreaInsets();
  const headerSpace = insets.top + DASHBOARD_BRAND_HEADER_HEIGHT;
  const quotes = useQuoteReads();
  const allQuotes = useQuoteReads(true);
  const authUserId = quotes.owner;
  const savedAccount = useSavedAccount();
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [batchBusy, setBatchBusy] = useState(false);
  const batchInFlight = useRef(false);
  const [mapSelection, setMapSelection] = useState<MapPoint | null>(null);
  const [activeFilter, setActiveFilter] = useState<QuoteListFilter>('total');
  const [search, setSearch] = useState('');
  const [listAnchor, setListAnchor] = useState(0);
  const listRef = useRef<any>(null);
  const [expandedSections, setExpandedSections] = useState<Record<DashboardSectionKey, boolean>>(
    createCollapsedDashboardSections
  );
  const queryClient = useQueryClient();
  const { rows: jobs, isLoading, error, refetch, isFetching } = quotes;
  const allJobs: QuoteListItem[] = allQuotes.data && !allQuotes.error ? allQuotes.rows : jobs;
  const lastUpdatedAt = useMemo(() => quotes.savedAt ? new Date(quotes.savedAt) : null, [quotes.savedAt]);
  const cashQuery = useProfessionalCash(authUserId, !quoteListOnly && !savedAccount && !quotes.saved);
  const homeQuery = useQuery({ queryKey: ['professional-home', authUserId, operationDay()], queryFn: () => professionalOperations.home(authUserId, operationDay()), enabled: !quoteListOnly && !savedAccount && !quotes.saved && Boolean(authUserId), retry: false, staleTime: 60000 });
  const isDashboardLoading = isLoading;
  const isDashboardFetching = isFetching;

  useEffect(() => {
    void AsyncStorage.removeItem(LEGACY_DASHBOARD_CACHE_KEY).catch(() => undefined);
    void AsyncStorage.removeItem(`dashboard_quotes_cache_v1:${authUserId}`).catch(() => undefined);
    setSelectionMode(false);
    setSelectedIds([]);
    setSearch('');
  }, [authUserId]);

  useEffect(() => {
    if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(true);
    }
  }, []);

  const visibleJobs = useMemo(() => {
    const terms = normalizeSearch(search).trim().split(/\s+/).filter(Boolean);
    return jobs.filter((job) => {
      if (terms.length > 0) {
        const indexed = normalizeSearch(`${job.client_name || ''} ${job.title || ''}`);
        if (!terms.every(term => indexed.includes(term))) return false;
      }
      const status = job.status;
      if (activeFilter === 'total') return true;
      if (activeFilter === 'draft') return isDraft(status);
      if (activeFilter === 'presented') return isPresented(status);
      if (activeFilter === 'pending') return isPending(status);
      if (activeFilter === 'approved') return operationApproved(status);
      if (activeFilter === 'paid') return typeof job.paid_amount === 'number' && job.paid_amount > 0;
      return true;
    });
  }, [jobs, activeFilter, search]);

  // --- FIX 1: ESTADISTICAS ROBUSTAS (Suma todo lo que sea similar) ---
  const stats = useMemo(() => {
    let totalCount = 0;
    let pendingCount = 0;
    let approvedCount = 0;
    let paidCount = 0;
    let totalAmount = 0;
    let pendingAmount = 0;
    let approvedAmount = 0;
    let paidAmount = 0;

    jobs.forEach((job) => {
      const status = job.status;
      const amount = job.total_amount || 0;

      totalCount += 1;
      totalAmount += amount;
      if (isPending(status)) {
        pendingCount += 1;
        pendingAmount += amount;
      }
      if (operationApproved(status)) {
        approvedCount += 1;
        approvedAmount += amount;
      }
      if (typeof job.paid_amount === 'number' && job.paid_amount > 0) {
        paidCount += 1;
        paidAmount += job.paid_amount;
      }
    });

    return {
      totalCount,
      pendingCount,
      approvedCount,
      paidCount,
      totalAmount,
      pendingAmount,
      approvedAmount,
      paidAmount,
    };
  }, [jobs]);

  const financialEntries = useMemo<DashboardFinancialItem[]>(
    () => [
      ...allJobs.map((job) => ({
        id: job.id,
        total_amount: job.total_amount,
        status: job.status ?? null,
        created_at: job.created_at,
        paid_at: job.paid_at ?? null,
        scheduled_date: job.scheduled_date ?? null,
      })),
    ],
    [allJobs]
  );

  const monthStats = useMemo(() => {
    try { return { ...professionalFinancials(jobs, cashQuery.error || quotes.saved || savedAccount ? null : cashQuery.data || null), error: '' }; }
    catch { return { pendingAmount: null, approvedAmount: null, totalAmount: null, paidAmount: null, receipts: [], cashAvailable: false, error: 'Los cobros no coinciden. Actualizá el resumen antes de usar estos importes.' }; }
  }, [jobs, cashQuery.data, cashQuery.error, quotes.saved, savedAccount]);
  const financialLabel = (value: number | null) => value === null ? 'Sin confirmar' : operationMoney(value);
  const monthReceiptsConfirmed = monthStats.paidAmount !== null;

  const formatNumberSafe = useCallback((value: number) => {
    const safe = Number(value || 0);
    try {
      // Intl puede fallar en Android si falta el locale; usamos fallback.
      return new Intl.NumberFormat('es-AR').format(safe);
    } catch (_err) {
      const [intPart, decPart] = safe.toString().split('.');
      const withSeparators = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
      if (decPart) return `${withSeparators},${decPart}`;
      return withSeparators;
    }
  }, []);
  const formatMoney = useCallback((value: number) => formatNumberSafe(value), [formatNumberSafe]);
  const dashboardCards = [
    { filter: 'total', label: 'Presupuestos', value: stats.totalCount, icon: 'documents-outline' },
    { filter: 'pending', label: 'Pendientes', value: stats.pendingCount, icon: 'time-outline' },
    { filter: 'approved', label: 'Aprobados', value: stats.approvedCount, icon: 'checkmark-circle-outline' },
    { filter: 'paid', label: 'Con cobros', value: stats.paidCount, icon: 'wallet-outline' },
  ] as const;

  const billingRows = [
    { label: 'Pendientes de aprobación', value: monthStats.pendingAmount, color: '#A45A0B' },
    { label: 'Aprobados en actividad', value: monthStats.approvedAmount, color: '#04765B' },
  ];

  const statusCounts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let closed = 0;

    jobs.forEach((job) => {
      const status = job.status;
      if (isPending(status)) pending += 1;
      if (operationApproved(status)) approved += 1;
      if (isClosed(status)) closed += 1;
    });

    return { pending, approved, closed };
  }, [jobs]);

  const statusChart = useMemo(
    () => [
      { key: 'pending', label: 'Pendientes', value: statusCounts.pending, color: STATUS_COLORS.pending },
      { key: 'approved', label: 'Aprobados', value: statusCounts.approved, color: STATUS_COLORS.approved },
      { key: 'closed', label: 'Cerrados', value: statusCounts.closed, color: STATUS_COLORS.closed },
    ],
    [statusCounts]
  );

  const maxStatusCount = useMemo(
    () => Math.max(1, ...statusChart.map((item) => item.value)),
    [statusChart]
  );

  const { points: mapPoints, missingLocationCount, region: mapRegion } = useMemo(() => quoteMapData(jobs), [jobs]);

  const mapCounts = useMemo(() => {
    return mapPoints.reduce(
      (acc, point) => {
        if (point.status.key === 'pending') acc.pending += 1;
        if (point.status.key === 'approved') acc.approved += 1;
        if (point.status.key === 'scheduled' || point.status.key === 'in_progress') acc.ongoing += 1;
        if (point.status.key === 'closed') acc.closed += 1;
        return acc;
      },
      { pending: 0, approved: 0, ongoing: 0, closed: 0 }
    );
  }, [mapPoints]);

  const mapKey = [
    mapPoints.length,
    mapRegion.latitude.toFixed(4),
    mapRegion.longitude.toFixed(4),
    mapRegion.latitudeDelta.toFixed(4),
    mapRegion.longitudeDelta.toFixed(4),
  ].join('-');

  const handleOpenMapDetail = (point: MapPoint) => {
    setMapSelection(point);
  };

  const handleCloseMapDetail = () => setMapSelection(null);

  const trendData = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const monthLabels = [
      'Ene',
      'Feb',
      'Mar',
      'Abr',
      'May',
      'Jun',
      'Jul',
      'Ago',
      'Sep',
      'Oct',
      'Nov',
      'Dic',
    ];
    const formatDateKey = (date: Date) =>
      `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    const formatDateLabel = (date: Date) => `${date.getDate()} ${monthLabels[date.getMonth()]}`;

    const timeline = new Map<string, DashboardTrendPoint>();

    const ensureBucket = (value: string | null | undefined) => {
      if (!value) return null;
      const date = new Date(value);
      if (Number.isNaN(date.getTime()) || date.getFullYear() !== year) return null;
      const key = formatDateKey(date);
      const existing = timeline.get(key);
      if (existing) return existing;
      const next = {
        key,
        label: formatDateLabel(date),
        timestamp: date.getTime(),
        total: 0,
        pending: 0,
        paid: 0,
        paidCumulative: 0,
      };
      timeline.set(key, next);
      return next;
    };

    financialEntries.forEach((entry) => {
      const amount = typeof entry.total_amount === 'number' ? entry.total_amount : 0;
      const createdBucket = ensureBucket(entry.created_at);
      if (createdBucket) {
        createdBucket.total += amount;
        if (isPending(entry.status)) {
          createdBucket.pending += amount;
        }
      }


    });

    monthStats.receipts.forEach((receipt) => {
      const paidBucket = ensureBucket(receipt.received_on + 'T12:00:00');
      if (paidBucket) paidBucket.paid += receipt.amount;
    });

    const points = Array.from(timeline.values()).sort((a, b) => a.timestamp - b.timestamp);
    let runningPaid = 0;
    const pointsWithCumulative = points.map((point) => {
      runningPaid += point.paid;
      return {
        ...point,
        paidCumulative: runningPaid,
      };
    });
    if (pointsWithCumulative.length > 0) return pointsWithCumulative;

    return monthLabels.map((label, index) => ({
      key: `${year}-${String(index + 1).padStart(2, '0')}`,
      label,
      timestamp: new Date(year, index, 1).getTime(),
      total: 0,
      pending: 0,
      paid: 0,
      paidCumulative: 0,
    }));
  }, [financialEntries, monthStats.receipts]);

  const trendSummary = useMemo(() => {
    const lastIndex = trendData.reduce((acc, entry, index) => {
      if (entry.total > 0 || entry.pending > 0 || entry.paid > 0 || entry.paidCumulative > 0) return index;
      return acc;
    }, -1);
    const finalIndex = lastIndex === -1 ? trendData.length - 1 : lastIndex;
    const startIndex = Math.max(0, finalIndex - 5);
    return trendData.slice(startIndex, finalIndex + 1);
  }, [trendData]);

  // --- ACCIONES ---
  const handleCreateJob = () => {
    const blankBlueprint: ServiceBlueprint = {
      id: 'custom',
      name: 'Trabajo a Medida',
      description: 'Empieza con un presupuesto vacío',
      blueprint_components: [],
    };
    // @ts-ignore
    navigation.navigate('JobConfig', { blueprint: blankBlueprint });
  };
  const openQuoteList = () => {
    if (!batchInFlight.current) navigation.navigate('Quotes' as never);
  };

  const ensureShareableStatus = useCallback(async (job: QuoteListItem) => {
    const normalizedStatus = (job.status || '').toLowerCase().trim();
    const isDraft = ['draft', 'borrador'].includes(normalizedStatus);
    if (!isDraft) return;

      const result = await professionalOperations.quoteAction(authUserId,job.id,'present_quote');
      await queryClient.invalidateQueries({ queryKey: ['quotes-list'] });
      await queryClient.invalidateQueries({ queryKey: ['quotes-list-all'] });
      return result.quote;
  }, [queryClient,authUserId]);

  const handleShareJob = useCallback(async (job: QuoteListItem) => {
    if (quotes.saved || savedAccount) {
      showPlatformAlert('Solo consulta', 'Conectate y actualizá antes de enviar un presupuesto.');
      return;
    }
    const closedJob = isClosed(job.status);

    try {
      const presented = await ensureShareableStatus(job);
      if (closedJob) {
        const payload = await fetchQuoteFeedbackLink(job.id);
        const message = payload.alreadyReviewed
          ? `EDITA TU CALIFICACION de mi trabajo en UrbanFix: ${payload.url}`
          : `CALIFICA MI TRABAJO en UrbanFix: ${payload.url}`;
        await shareOrCopyLink(payload.url, {
          message,
          title: 'Calificacion UrbanFix',
          promptLabel: payload.alreadyReviewed
            ? 'Link de calificacion listo. El cliente puede editar su resena con este mismo link.'
            : 'Link de calificacion listo para copiar o compartir',
        });
        return;
      }

      const quote = presented ?? await fetchOwnedQuote(authUserId, job.id);
      await assertQuoteOwner(authUserId);
      const link = getPublicQuoteUrl(job.id, quote.public_token);
      const shareLink = `${link}&share=${Date.now()}`;
      const safeTotal = formatMoney(job.total_amount || 0);
      const quoteReference = `#${String(job.id || '').slice(0, 8).toUpperCase()}`;
      const clientLabel = String(job.client_name || '').trim();
      const intro = clientLabel ? `Hola ${clientLabel},` : 'Hola,';
      const message = `${intro} te comparto tu presupuesto ${quoteReference} por $${safeTotal} para revisarlo online: ${shareLink}`;
      await shareOrCopyLink(shareLink, {
        message,
        title: `Presupuesto ${quoteReference}`,
        promptLabel: 'Link del presupuesto listo para copiar o compartir',
      });
    } catch (err: any) {
      showPlatformAlert('Error', err?.message || 'No se pudo compartir.');
    }
  }, [authUserId, ensureShareableStatus, formatMoney, quotes.saved, savedAccount]);

  // --- FIX 2: NORMALIZADOR VISUAL DE ESTADOS ---
  const getStatusConfig = useCallback((status?: string | null) => {
    const label = getStatusLabelEs(status);
    const statusKey = getStatusUiKey(status);

    if (statusKey === 'paid') {
      return { label, color: '#075A47', bg: '#E4F4EC' };
    }

    if (statusKey === 'completed') {
      return { label, color: '#4F46E5', bg: '#E0E7FF' };
    }

    if (statusKey === 'approved') {
      return { label, color: '#06634C', bg: '#E4F4EC' };
    }

    if (statusKey === 'presented') {
      return { label, color: '#244E89', bg: '#E7F0FC' };
    }

    if (statusKey === 'draft' || statusKey === 'pending') {
      return { label, color: '#884712', bg: COLORS.accentSoft };
    }

    if (statusKey === 'cancelled') {
      return { label, color: '#BE123C', bg: '#FFE4E6' };
    }

    return { label, color: '#6B7280', bg: '#E5E7EB' };
  }, []);

  const toggleSelect = useCallback((id: string) => {
    setSelectedIds(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedIds([]);
    setSelectionMode(false);
  }, []);

  const handleDashboardFilter = useCallback((filter: DashboardFilter) => {
    if (batchInFlight.current) return;
    setActiveFilter(filter);
    setSelectionMode(false);
    setSelectedIds([]);
    requestAnimationFrame(() => {
      listRef.current?.scrollToOffset({ offset: listAnchor, animated: true });
    });
  }, [listAnchor]);

  const toggleDashboardSection = useCallback((section: DashboardSectionKey) => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setExpandedSections((current) => {
      return {
        ...current,
        [section]: !current[section],
      };
    });
  }, []);

  const confirmBatchChange = (action: 'archive' | 'trash') => {
    if (!selectedIds.length || batchInFlight.current) return;
    const archive = action === 'archive';
    const label = archive ? 'Archivar' : 'Mover a papelera';
    const count = `${selectedIds.length} ${selectedIds.length === 1 ? 'presupuesto' : 'presupuestos'}`;
    const title = archive ? `¿Archivar ${count}?` : `¿Mover ${count} a la papelera?`;
    const description = 'Se quitarán de la lista activa.';

    const apply = async () => {
      if (batchInFlight.current) return;
      if (quotes.saved || savedAccount) {
        showPlatformAlert('Solo consulta', 'Conectate y actualizá antes de modificar tus presupuestos.');
        return;
      }
      batchInFlight.current = true;
      setBatchBusy(true);
      const completed = new Set<string>();
      try {
        for (const id of selectedIds) {
          await professionalOperations.quoteAction(authUserId, id, archive ? 'archive_quote' : 'trash_quote');
          completed.add(id);
        }
        clearSelection();
      } catch (error) {
        setSelectedIds(current => current.filter(id => !completed.has(id)));
        showPlatformAlert('No pudimos completar el cambio', error instanceof Error ? error.message : 'Volvé a intentar.');
      } finally {
        await Promise.allSettled([
          queryClient.invalidateQueries({ queryKey: ['quotes-list'] }),
          queryClient.invalidateQueries({ queryKey: ['quotes-list-all'] }),
        ]);
        batchInFlight.current = false;
        setBatchBusy(false);
      }
    };

    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${description}`)) void apply();
      return;
    }
    Alert.alert(title, description, [
      { text: 'Cancelar', style: 'cancel' },
      { text: label, style: archive ? 'default' : 'destructive', onPress: () => void apply() },
    ]);
  };

  const emptyMessage = search.trim()
    ? 'No encontramos presupuestos con esa búsqueda y filtro.'
    : activeFilter === 'total'
      ? 'Todavía no tenés presupuestos. Tocá + para crear el primero.'
      : `No hay presupuestos ${FILTER_LABELS[activeFilter].toLowerCase()}.`;
  const lastUpdatedLabel = useMemo(() => {
    if (!lastUpdatedAt) return null;
    try {
      return lastUpdatedAt.toLocaleString('es-AR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_err) {
      return lastUpdatedAt.toISOString();
    }
  }, [lastUpdatedAt]);

  // --- RENDER ITEM ---
  const renderItem = useCallback(({ item }: { item: QuoteListItem }) => {
    const status = getStatusConfig(item.status);
    const isSelected = selectedIds.includes(item.id);
    const title = typeof item.title === 'string' ? item.title.trim() : '';
    const client = typeof item.client_name === 'string' ? item.client_name.trim() : '';
    const clientName = client || title || `Presupuesto #${item.id.slice(0,4).toUpperCase()}`;
    const date = Date.parse(item.created_at);

    return (
      <JobListCard
        clientName={clientName}
        title={title && title !== clientName ? title : undefined}
        amountText={operationMoney(item.total_amount)}
        amountKnown={typeof item.total_amount === 'number'}
        dateText={Number.isFinite(date) ? quoteDateFormat.format(date) : 'Fecha sin informar'}
        statusLabel={status.label}
        statusColor={status.color}
        statusBg={status.bg}
        isSelected={isSelected}
        selectionMode={selectionMode}
        onPress={() => {
          if (batchInFlight.current) return;
          if (selectionMode) {
            toggleSelect(item.id);
            return;
          }
          // @ts-ignore
          navigation.navigate('JobDetail', { 
            jobId: item.id,
            quote: item,
            client_address: item.client_address || item.address || item.location_address,
            location_lat: item.location_lat,
            location_lng: item.location_lng,
          });
        }}
        onLongPress={() => {
          if (batchInFlight.current) return;
          setSelectionMode(true);
          toggleSelect(item.id);
        }}
        onShare={() => handleShareJob(item)}
      />
    );
  }, [getStatusConfig, handleShareJob, navigation, selectedIds, selectionMode, toggleSelect]);

  const keyExtractor = useCallback((item: QuoteListItem) => item.id, []);
  const quoteListScroll = brandList({ contentContainerStyle: [
    styles.listContent, { paddingBottom: (selectionMode ? 124 : 22) + insets.bottom },
  ] });
  const listProps = {
    data: isDashboardLoading || error ? [] : visibleJobs,
    keyExtractor,
    renderItem,
    extraData: { selectionMode, selectedIds },
    keyboardShouldPersistTaps: 'handled' as const,
    refreshing: isDashboardFetching && !isDashboardLoading,
    ListEmptyComponent: !isDashboardLoading && !error ? (
      <View style={styles.emptyList}>
        <Ionicons name="file-tray-outline" size={28} color={COLORS.brand} />
        <Text style={styles.emptyListText}>{emptyMessage}</Text>
      </View>
    ) : null,
  };
  const listHeader = quoteListOnly ? (
    <>
      <ScreenTitle title="Presupuestos" subtitle="Listado activo" />
      <View style={styles.quoteToolbar}>
        {quotes.saved && !error ? <SavedReadNotice savedAt={quotes.savedAt} /> : null}
        {isDashboardLoading ? <ActivityIndicator color={COLORS.primary} /> : error ? (
          <View style={styles.emptyList}>
            <Text style={styles.emptyListText}>No pudimos cargar tus presupuestos.</Text>
            <TouchableOpacity accessibilityRole="button" style={styles.listAction} onPress={() => void refetch()}>
              <Text style={styles.listActionText}>Reintentar</Text>
            </TouchableOpacity>
          </View>
        ) : <>
          {!selectionMode ? <QuoteListControls search={search} onSearch={setSearch}
            filter={activeFilter} filters={QUOTE_FILTERS} onFilter={setActiveFilter} /> : null}
          <View style={styles.quoteToolbarActions}>
            <Text style={[styles.resultCount, styles.quoteResultCount]} accessibilityLiveRegion="polite">
              {selectionMode ? 'Tocá los presupuestos que querés seleccionar.' :
                `${visibleJobs.length} ${visibleJobs.length === 1 ? 'presupuesto' : 'presupuestos'}`}
            </Text>
            <View style={styles.quoteToolbarButtons}>
              {!selectionMode ? (
                <TouchableOpacity accessibilityRole="button" accessibilityLabel="Historial" style={[styles.listAction, styles.quoteToolbarButton]} onPress={() => navigation.navigate('History' as never)}>
                  <Ionicons name="time-outline" size={14} color={COLORS.brand} />
                  <Text style={styles.listActionText}>Historial</Text>
                </TouchableOpacity>
              ) : null}
              {visibleJobs.length || selectionMode ? (
                <TouchableOpacity accessibilityRole="button" disabled={batchBusy}
                  accessibilityLabel={selectionMode ? 'Salir de la selección' : 'Seleccionar presupuestos'}
                  style={[styles.listAction, styles.quoteToolbarButton]}
                  onPress={selectionMode ? clearSelection : () => setSelectionMode(true)}>
                  <Ionicons name={selectionMode ? 'close-outline' : 'checkbox-outline'} size={14} color={COLORS.brand} />
                  <Text style={styles.listActionText}>{selectionMode ? 'Salir' : 'Seleccionar'}</Text>
                </TouchableOpacity>
              ) : null}
            </View>
          </View>
        </>}
      </View>
    </>
            ) : (
                <View>
                  {quotes.saved && !error ? <SavedReadNotice savedAt={quotes.savedAt} /> : null}
                  <DashboardOverview
                    owner={authUserId} offline={Boolean(savedAccount || quotes.saved)}
                    summary={!homeQuery.error && !savedAccount && !quotes.saved ? homeQuery.data?.summary : undefined}
                    quoteCount={isDashboardLoading || error ? null : stats.totalCount}
                    pendingQuotes={stats.pendingCount} collected={financialLabel(monthStats.paidAmount)}
                    onQuotes={openQuoteList}
                    onCreateQuote={handleCreateJob}
                  />
                  {isDashboardLoading || error ? (
                    <View style={styles.center} onLayout={(event) => setListAnchor(event.nativeEvent.layout.y)}>
                      {isDashboardLoading ? <ActivityIndicator size="large" color={COLORS.primary} /> : <>
                        <Ionicons name="alert-circle-outline" size={40} color={COLORS.danger} />
                        <Text style={styles.emptyText}>No pudimos cargar tus presupuestos. Revisá la conexión y volvé a intentar.</Text>
                        <TouchableOpacity accessibilityRole="button" style={styles.selectBtn} onPress={() => refetch()}>
                          <Text style={styles.selectBtnText}>Reintentar</Text>
                        </TouchableOpacity>
                      </>}
                    </View>
                  ) : <>
                  <View style={styles.dashboardWarnings}>
                    {monthStats.error || cashQuery.error ? <Text accessibilityRole="alert" style={styles.dashboardPanelHint}>{monthStats.error || 'No se confirmaron los cobros. Actualizá el resumen; no se muestran como cero.'}</Text> : null}
                    {allQuotes.error ? <Text accessibilityRole="alert" style={styles.dashboardPanelHint}>No se confirmó el historial completo. El gráfico de presupuestos usa solo la lista activa disponible.</Text> : null}
                    {jobs.some(job => job.total_amount == null) ? <Text style={styles.dashboardPanelHint}>Los importes no informados quedan pendientes; el gráfico solo suma importes conocidos.</Text> : null}
                  </View>
                  <View style={styles.dashboardWrapper}>
                    <DashboardAccordion
                      title="Resumen rápido"
                      subtitle={`${stats.totalCount} ${stats.totalCount === 1 ? 'presupuesto' : 'presupuestos'}`}
                      icon="grid-outline"
                      accent={COLORS.brand}
                      expanded={expandedSections.summary}
                      onPress={() => toggleDashboardSection('summary')}
                    >
                      <Text style={styles.dashboardPanelHint}>Tocá una tarjeta para filtrar la lista.</Text>
                      <View style={styles.dashboardGrid}>
                        {dashboardCards.map(card => {
                          const selected = activeFilter === card.filter;
                          return (
                            <TouchableOpacity
                              key={card.filter}
                              accessibilityRole="button"
                              accessibilityState={{ selected }}
                              aria-pressed={selected}
                              accessibilityLabel={`${card.label}, ${card.value}`}
                              activeOpacity={0.84}
                              style={[styles.dashboardCard, selected && styles.dashboardCardActive]}
                              onPress={() => handleDashboardFilter(card.filter)}
                            >
                              <View style={styles.metricRow}>
                                <Ionicons name={card.icon} size={18} color={COLORS.brand} />
                                {selected ? <Ionicons name="checkmark-circle" size={18} color={COLORS.brand} /> : null}
                              </View>
                              <Text style={styles.dashboardValue}>{card.value}</Text>
                              <Text style={styles.dashboardLabel}>{card.label}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>

                      <View style={styles.summarySection}>
                        <Text accessibilityRole="header" style={styles.panelTitle}>Trabajos por estado</Text>
                        <StatusChart data={statusChart} max={maxStatusCount} />
                      </View>

                      <View style={styles.summarySection}>
                        <View style={styles.metricRow}>
                          <Text accessibilityRole="header" style={styles.panelTitle}>Mapa de trabajos</Text>
                          <Text style={styles.dashboardPanelHint}>Últimos 3 meses</Text>
                        </View>
                        {mapPoints.length > 0 ? <>
                          <View style={styles.mapPills}>
                            <View style={styles.mapPill}>
                              <View style={[styles.mapPillDot, { backgroundColor: STATUS_COLORS.pending }]} />
                              <Text style={styles.mapPillText}>Presupuestados {mapCounts.pending}</Text>
                            </View>
                            <View style={styles.mapPill}>
                              <View style={[styles.mapPillDot, { backgroundColor: STATUS_COLORS.approved }]} />
                              <Text style={styles.mapPillText}>Aprobados {mapCounts.approved}</Text>
                            </View>
                            {mapCounts.ongoing > 0 ? <View style={styles.mapPill}>
                              <View style={[styles.mapPillDot, { backgroundColor: ONGOING_WORK_COLOR }]} />
                              <Text style={styles.mapPillText}>Agendados y en curso {mapCounts.ongoing}</Text>
                            </View> : null}
                            <View style={styles.mapPill}>
                              <View style={[styles.mapPillDot, { backgroundColor: STATUS_COLORS.closed }]} />
                              <Text style={styles.mapPillText}>Cerrados {mapCounts.closed}</Text>
                            </View>
                          </View>
                          <View style={styles.mapFrame}>
                            <MapCanvas
                              key={mapKey}
                              points={mapPoints}
                              region={mapRegion}
                              onSelect={handleOpenMapDetail}
                              formatMoney={formatMoney}
                              height={260}
                            />
                          </View>
                        </> : null}
                        {mapPoints.length > 0 || missingLocationCount === 0 ? <Text style={styles.dashboardPanelHint}>
                          {mapPoints.length === 0 ? 'No hay trabajos con ubicación en este período.'
                            : `${mapPoints.length} ${mapPoints.length === 1 ? 'trabajo ubicado' : 'trabajos ubicados'}`}
                        </Text> : null}
                        {missingLocationCount > 0 && <Text style={styles.dashboardPanelHint}>{missingLocationCount} {missingLocationCount === 1 ? 'trabajo sin ubicación de obra válida' : 'trabajos sin ubicación de obra válida'}. Guardá la ubicación de la obra en cada presupuesto para marcarlos.</Text>}
                        <TouchableOpacity
                          accessibilityRole="button"
                          style={styles.mapCta}
                          onPress={() => navigation.navigate('Mapa' as never)}
                        >
                          <Text style={styles.mapCtaText}>Ver mapa completo</Text>
                          <Ionicons name="arrow-forward" size={16} color={COLORS.white} />
                        </TouchableOpacity>
                      </View>
                    </DashboardAccordion>

                    <DashboardAccordion
                      title="Facturación estimada"
                      subtitle={expandedSections.billing ? undefined : `Estimación activa · ${financialLabel(monthStats.totalAmount)}`}
                      icon="wallet-outline"
                      accent="#04765B"
                      expanded={expandedSections.billing}
                      onPress={() => toggleDashboardSection('billing')}
                    >
                      <View style={styles.billingHero}>
                        <Text style={styles.billingHeroLabel}>Estimación activa</Text>
                        <Text style={styles.billingHeroValue}>{financialLabel(monthStats.totalAmount)}</Text>
                      </View>
                      <View style={styles.billingRows}>
                        {billingRows.map(row => (
                          <View key={row.label} style={styles.billingRow}>
                            <View style={[styles.billingDot, { backgroundColor: row.color }]} />
                            <Text style={styles.billingLabel}>{row.label}</Text>
                            <Text style={styles.billingValue}>{financialLabel(row.value)}</Text>
                          </View>
                        ))}
                      </View>
                      <View style={[styles.billingReceived, monthReceiptsConfirmed && styles.billingReceivedConfirmed]}>
                        <Ionicons name="wallet-outline" size={20} color={monthReceiptsConfirmed ? '#04765B' : COLORS.brand} />
                        <View style={styles.billingReceivedCopy}>
                          <Text style={styles.billingLabel}>Cobrado este mes</Text>
                          <Text style={[styles.billingReceivedValue, monthReceiptsConfirmed && styles.billingReceivedValueConfirmed]}>{financialLabel(monthStats.paidAmount)}</Text>
                        </View>
                      </View>
                    </DashboardAccordion>

                    <DashboardAccordion
                      title="Tendencia anual"
                      subtitle="Importes y cobros por fecha"
                      icon="trending-up-outline"
                      accent={COLORS.brand}
                      expanded={expandedSections.trend}
                      onPress={() => toggleDashboardSection('trend')}
                    >
                      <DashboardTrend points={trendData} recent={trendSummary} cashAvailable={monthStats.cashAvailable} />
                    </DashboardAccordion>
                  </View>

                  <View style={styles.latestHeader} onLayout={(event) => setListAnchor(event.nativeEvent.layout.y)}>
                    <View style={styles.latestTop}>
                      <View style={styles.latestCopy}>
                        <Text accessibilityRole="header" style={styles.sectionTitle}>Últimos presupuestos</Text>
                        <Text style={styles.resultCount} accessibilityLiveRegion="polite">
                          {selectionMode && selectedIds.length === 0
                            ? 'Tocá los presupuestos que querés seleccionar.'
                            : `${visibleJobs.length} ${visibleJobs.length === 1 ? 'presupuesto' : 'presupuestos'}`}
                        </Text>
                      </View>
                      {!selectionMode ? (
                        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver todos los presupuestos"
                          style={styles.listAction} onPress={openQuoteList}>
                          <Text style={styles.listActionText}>Ver todos</Text>
                        </TouchableOpacity>
                      ) : null}
                      {visibleJobs.length > 0 || selectionMode ? (
                        <TouchableOpacity accessibilityRole="button" disabled={batchBusy}
                          accessibilityLabel={selectionMode ? 'Salir de la selección' : 'Seleccionar presupuestos'}
                          style={styles.listAction}
                          onPress={selectionMode ? clearSelection : () => setSelectionMode(true)}>
                          <Ionicons name={selectionMode ? 'close-outline' : 'checkbox-outline'} size={16} color={COLORS.brand} />
                          <Text style={styles.listActionText}>{selectionMode ? 'Salir' : 'Seleccionar'}</Text>
                        </TouchableOpacity>
                      ) : null}
                    </View>
                    {!selectionMode ? (
                      <View style={styles.filterBar} accessibilityLabel="Filtrar presupuestos">
                        {DASHBOARD_FILTERS.map(filter => {
                          const selected = activeFilter === filter;
                          return (
                            <TouchableOpacity key={filter} accessibilityRole="button" accessibilityState={{ selected }}
                              aria-pressed={selected}
                              onPress={() => handleDashboardFilter(filter)}
                              style={[styles.filterPill, selected && styles.filterPillActive]}>
                              <Text style={[styles.filterPillText, selected && styles.filterPillTextActive]}>{FILTER_LABELS[filter]}</Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                  </>}
                </View>
  );

  return (
    <View style={styles.container} testID={quoteListOnly ? 'quotes-screen' : undefined}>
      {quoteListOnly ? <ScreenHeader showBack
        rightAction={<HeaderIconButton name="add" label="Nuevo presupuesto" onPress={handleCreateJob} />} /> : <DashboardBrandHeader
        freshness={lastUpdatedLabel ? `${quotes.saved ? 'Guardado' : 'Actualizado'} ${lastUpdatedLabel}` : undefined}
        onCreate={handleCreateJob}
      />}

      {quoteListOnly ? (
        <FlatList {...listProps} {...quoteListScroll} ListHeaderComponent={listHeader} onRefresh={refetch} />
      ) : (
        <FlashList
          ref={listRef}
          {...listProps}
          ListHeaderComponent={listHeader}
          contentContainerStyle={{ ...styles.listContent, paddingTop: headerSpace + styles.listContent.padding, paddingBottom: 110 + bottomSpace }}
          progressViewOffset={headerSpace}
          onScroll={onScroll}
          scrollEventThrottle={16}
          estimatedItemSize={150}
          removeClippedSubviews={Platform.OS === 'android'}
          onRefresh={() => {
            void refetch();
            void allQuotes.refetch();
            void queryClient.invalidateQueries({ queryKey: ['dashboard-project-count', authUserId] });
            if (!quotes.saved && !savedAccount) {
              void queryClient.invalidateQueries({ queryKey: ['dashboard-profile', authUserId] });
              void cashQuery.refetch();
              void homeQuery.refetch();
            }
          }}
        />
      )}

      {selectionMode && selectedIds.length > 0 && (
        <View style={[styles.selectionBar, { bottom: Math.max(insets.bottom, bottomSpace) + 6 }]}>
          <View style={styles.selectionHeader}>
            <Text accessibilityLiveRegion="polite" style={styles.selectionCount}>
              {batchBusy ? 'Aplicando cambios…' : `${selectedIds.length} ${selectedIds.length === 1 ? 'seleccionado' : 'seleccionados'}`}
            </Text>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Cerrar selección" disabled={batchBusy} onPress={clearSelection} style={styles.closeSelection}>
              <Ionicons name="close-outline" size={20} color={COLORS.brand} />
            </TouchableOpacity>
          </View>
          <View style={styles.selectionActions}>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Archivar" disabled={batchBusy}
              onPress={() => confirmBatchChange('archive')} style={[styles.listAction, styles.selectionAction]}>
              <Ionicons name="archive-outline" size={17} color={COLORS.brand} />
              <Text style={styles.listActionText}>Archivar</Text>
            </TouchableOpacity>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mover a papelera" disabled={batchBusy}
              onPress={() => confirmBatchChange('trash')} style={[styles.listAction, styles.selectionAction, styles.trashAction]}>
              <Ionicons name="trash-outline" size={17} color="#9C2639" />
              <Text style={[styles.listActionText, styles.trashText]}>Mover a papelera</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {mapSelection && (
        <MapDetailSheet
          point={mapSelection}
          formatMoney={formatMoney}
          onClose={handleCloseMapDetail}
          onOpen={(id) => {
            handleCloseMapDetail();
            // @ts-ignore
            navigation.navigate('JobDetail', { jobId: id });
          }}
        />
      )}

    </View>
  );
}

const MapDetailSheet = ({
  point,
  formatMoney,
  onClose,
  onOpen,
}: {
  point: MapPoint;
  formatMoney: (value: number) => string;
  onClose: () => void;
  onOpen: (id: string) => void;
}) => (
  <Modal transparent animationType="fade" visible onRequestClose={onClose}>
    <Pressable style={styles.sheetOverlay} onPress={onClose}>
      <Pressable style={styles.sheetContainer} onPress={() => null}>
        <View style={styles.sheetHandle} />
        <Text style={styles.sheetTitle}>{point.title}</Text>
        {!!point.address && <Text style={styles.sheetAddress}>{point.address}</Text>}
        <Text style={styles.sheetMeta}>
          {point.status.label} · ${formatMoney(Number(point.amount || 0))}
        </Text>
        <Text style={styles.sheetDate}>
          {new Date(point.createdAt).toLocaleDateString()}
        </Text>
        <View style={styles.sheetActions}>
          <TouchableOpacity style={styles.sheetBtnGhost} onPress={onClose}>
            <Text style={styles.sheetBtnGhostText}>Cerrar</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.sheetBtnPrimary} onPress={() => onOpen(point.id)}>
            <Text style={styles.sheetBtnPrimaryText}>Ver detalle</Text>
            <Ionicons name="arrow-forward" size={16} color="#FFF" />
          </TouchableOpacity>
        </View>
      </Pressable>
    </Pressable>
  </Modal>
);

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 50 },
  
  dashboardWarnings: { gap: 6 },
  dashboardWrapper: { gap: 10, marginBottom: 14 },
  accordionSection: { backgroundColor: COLORS.card, borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  accordionSectionExpanded: { borderColor: '#CEBACF' },
  accordionTrigger: {
    minHeight: 70,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  accordionTriggerExpanded: { backgroundColor: COLORS.background, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  accordionIcon: { width: 38, height: 38, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  accordionCopy: { flex: 1, minWidth: 0, gap: 4 },
  accordionTitle: { fontSize: 15, lineHeight: 20, fontFamily: FONTS.title, color: COLORS.brand },
  accordionSubtitle: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.body, color: COLORS.textSecondary },
  accordionBody: { padding: 12, gap: 12 },
  dashboardPanelHint: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.body, color: COLORS.textSecondary },
  panelTitle: { fontSize: 14, lineHeight: 19, fontFamily: FONTS.title, color: COLORS.brand },
  metricRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 },
  dashboardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dashboardCard: {
    flexBasis: '45%',
    flexGrow: 1,
    minWidth: 106,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 10,
    gap: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  dashboardCardActive: { borderColor: COLORS.brand, backgroundColor: COLORS.accentSoft },
  dashboardLabel: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.subtitle, color: COLORS.textSecondary },
  dashboardValue: { fontSize: 24, lineHeight: 29, fontFamily: FONTS.title, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  summarySection: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 12, gap: 9 },
  statusChart: { gap: 9 },
  statusItem: { gap: 4 },
  statusLabel: { fontSize: 12, lineHeight: 16, fontFamily: FONTS.subtitle, color: COLORS.textSecondary },
  statusValue: { fontSize: 13, lineHeight: 17, fontFamily: FONTS.title, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  statusTrack: { height: 5, backgroundColor: COLORS.surfaceMuted, borderRadius: 3, overflow: 'hidden' },
  statusBar: { height: '100%', borderRadius: 3 },
  mapFrame: { borderRadius: 12, overflow: 'hidden' },
  mapPills: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  mapPill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 8, paddingHorizontal: 7, paddingVertical: 4, backgroundColor: COLORS.background },
  mapPillDot: { width: 6, height: 6, borderRadius: 3 },
  mapPillText: { fontSize: 11, fontFamily: FONTS.subtitle, color: COLORS.textSecondary },
  mapCta: { minHeight: 44, borderRadius: 10, backgroundColor: COLORS.secondary, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  mapCtaText: { fontSize: 12, fontFamily: FONTS.title, color: COLORS.white },
  billingHero: { backgroundColor: COLORS.brand, borderRadius: 14, padding: 14, gap: 5 },
  billingHeroLabel: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.subtitle, color: COLORS.accentSoft },
  billingHeroValue: { fontSize: 25, lineHeight: 31, fontFamily: FONTS.title, color: COLORS.white, fontVariant: ['tabular-nums'] },
  billingRows: { gap: 8 },
  billingRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7, borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingBottom: 8 },
  billingDot: { width: 7, height: 7, borderRadius: 4 },
  billingLabel: { flexShrink: 1, fontSize: 12, lineHeight: 17, fontFamily: FONTS.subtitle, color: COLORS.textSecondary },
  billingValue: { marginLeft: 'auto', maxWidth: '100%', fontSize: 14, lineHeight: 19, fontFamily: FONTS.title, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  billingReceived: { flexDirection: 'row', alignItems: 'flex-start', padding: 12, gap: 8, borderRadius: 12, backgroundColor: COLORS.background },
  billingReceivedConfirmed: { backgroundColor: '#EAF5EF' },
  billingReceivedCopy: { flex: 1, minWidth: 0, gap: 3 },
  billingReceivedValue: { fontSize: 18, lineHeight: 23, fontFamily: FONTS.title, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  billingReceivedValueConfirmed: { color: '#075A47' },
  sheetOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
    justifyContent: 'flex-end',
  },
  sheetContainer: {
    backgroundColor: '#FFFFFF',
    padding: 16,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  sheetHandle: {
    width: 42,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
    alignSelf: 'center',
    marginBottom: 12,
  },
  sheetTitle: { fontSize: 16, fontFamily: FONTS.title, color: '#0F172A' },
  sheetAddress: { fontSize: 12, fontFamily: FONTS.body, color: '#64748B', marginTop: 4 },
  sheetMeta: { fontSize: 13, fontFamily: FONTS.subtitle, color: '#0F172A', marginTop: 8 },
  sheetDate: { fontSize: 11, fontFamily: FONTS.body, color: '#94A3B8', marginTop: 4 },
  sheetActions: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, marginTop: 16 },
  sheetBtnGhost: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
  },
  sheetBtnGhostText: { fontSize: 12, fontFamily: FONTS.subtitle, color: '#475569', letterSpacing: 0.4 },
  sheetBtnPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 999,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
  sheetBtnPrimaryText: { fontSize: 12, fontFamily: FONTS.subtitle, color: '#FFF', letterSpacing: 0.4 },
  latestHeader: { marginTop: 6, marginBottom: 12, gap: 10 },
  latestTop: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quoteToolbar: { gap: 12, marginBottom: 12 },
  quoteToolbarActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  quoteResultCount: { flex: 1, minWidth: 0 },
  quoteToolbarButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', maxWidth: '75%', gap: 6 },
  quoteToolbarButton: { paddingHorizontal: 6, gap: 4 },
  latestCopy: { flex: 1, minWidth: 0, gap: 4 },
  sectionTitle: { fontSize: 18, lineHeight: 24, fontFamily: FONTS.title, color: COLORS.brand },
  resultCount: { fontSize: 12, lineHeight: 17, fontFamily: FONTS.body, color: COLORS.textSecondary },
  filterBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filterPill: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 8, borderRadius: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  filterPillActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  filterPillText: { fontSize: 11, fontFamily: FONTS.title, color: COLORS.brand },
  filterPillTextActive: { color: COLORS.white },
  listContent: { padding: 18, paddingBottom: 110 },
  listAction: { minHeight: 44, paddingHorizontal: 9, paddingVertical: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderRadius: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  listActionText: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 11, lineHeight: 15 },
  emptyList: { padding: 18, borderRadius: 16, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', gap: 8 },
  emptyListText: { textAlign: 'center', color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 19 },
  emptyText: { textAlign: 'center', marginTop: 16, color: COLORS.textLight, fontFamily: FONTS.body, fontSize: 12 },
  selectBtn: { paddingHorizontal: 14, paddingVertical: 6, backgroundColor: COLORS.primary, borderRadius: 999 },
  selectBtnText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
  selectionBar: { position: 'absolute', left: 16, right: 16, paddingHorizontal: 10, paddingBottom: 8, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 14, elevation: 5, shadowColor: COLORS.brand, shadowOffset: { width: 0, height: 2 }, shadowOpacity: .16, shadowRadius: 5 },
  selectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectionCount: { fontFamily: FONTS.title, color: COLORS.brand, fontSize: 13 },
  closeSelection: { height: 44, width: 44, alignItems: 'center', justifyContent: 'center' },
  selectionActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  selectionAction: { flexGrow: 1, flexBasis: '45%', backgroundColor: COLORS.background },
  trashAction: { backgroundColor: '#FCECEF', borderColor: '#F1CED3' },
  trashText: { color: '#9C2639' },
});
