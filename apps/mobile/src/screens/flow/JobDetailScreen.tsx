import { quoteWorkMapLinks } from '../../utils/quoteMap';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Share,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { OfixBottomControls } from '../../navigation/OfixBottomControls';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchQuoteFeedbackLink } from '../../api/marketplace';
import { ScreenHeader, HeaderIconButton } from '../../components/molecules/ScreenHeader';
import { supabase } from '../../lib/supabase';
import { getPublicQuoteUrl } from '../../utils/config';
import { getStatusLabelEs, getStatusUiKey } from '../../utils/status';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { useProjectOwner } from '../../projects/ProjectSession';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { readOwnedResource } from '../../offline/readOwnedResource';
import { assertQuoteOwner, fetchOwnedQuote } from '../../offline/quoteReads';
import SavedReadNotice from '../../offline/SavedReadNotice';
import { professionalOperations, operationMoney } from '../../services/professionalOperations';
import { useOperationAction, OperationPager, confirmOperation } from '../operations/OperationUI';
import { fetchQuoteHistory } from '../../offline/quoteReads';
import { quoteBreakdown } from '../../services/professionalFinance';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { changeOwnedQuoteStatus, editableQuoteStatuses, type ManualQuoteStatus } from '../../services/quoteStatusChanges';
import { readSurfaceMeasurements } from '../../utils/surfaceMeasurements';
import { QuoteItemMeasurements } from '../../components/organisms/QuoteItemMeasurements';
import { QuotePdfActions } from '../../components/organisms/QuotePdfActions';
import { QuoteReuseActions } from '../../components/organisms/QuoteReuseActions';
import { quoteTaxRate } from '../../utils/quoteReuse';
import { formatSurfaceArea } from '../../components/organisms/SurfaceMeasurements';

type RevisionRequest = {
  id: string;
  created_at: string;
  data: {
    quote_id?: string;
    client_name?: string;
    requested_at?: string;
    items?: Array<{
      id?: string;
      description?: string;
      quantity?: number;
      unit_price?: number;
      total?: number;
      type?: string;
      note?: string;
    }>;
  };
};

async function getRevisionRequests(owner: string, quoteId: string): Promise<RevisionRequest[]> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.id !== owner) throw Error('La sesión cambió.');

  const { data, error } = await supabase
    .from('notifications')
    .select('id,user_id,created_at,data')
    .eq('user_id', user.id)
    .eq('type', 'quote_revision_request')
    .eq('data->>quote_id', quoteId)
    .order('created_at', { ascending: false });

  if (error) throw error;
  await assertQuoteOwner(owner);
  if (!Array.isArray(data) || data.some(row=>row.user_id!==owner||row.data?.quote_id!==quoteId)) throw Error('No pudimos validar las revisiones.');
  return data as RevisionRequest[];
}

const formatDate = (value?: string | null) => {
  if (!value) return 'Fecha sin informar';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Fecha sin informar';
  return date.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
};

const formatDateTime = (value?: string | null) => {
  if (!value) return '-';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '-';
  return date.toLocaleString('es-AR');
};

const getStatusMeta = (status?: string | null) => {
  const label = getStatusLabelEs(status);
  const statusKey = getStatusUiKey(status);

  if (statusKey === 'approved') {
    return { label, bg: '#DCFCE7', text: '#166534', icon: 'thumbs-up-outline' as const };
  }
  if (statusKey === 'presented') {
    return { label, bg: '#DBEAFE', text: '#1D4ED8', icon: 'paper-plane-outline' as const };
  }
  if (statusKey === 'paid') {
    return { label, bg: '#D1FAE5', text: '#047857', icon: 'wallet-outline' as const };
  }
  if (statusKey === 'completed') {
    return { label, bg: '#E0E7FF', text: '#4338CA', icon: 'checkmark-done-circle-outline' as const };
  }
  if (statusKey === 'draft' || statusKey === 'pending') {
    return { label, bg: '#FEF3C7', text: '#B45309', icon: 'time-outline' as const };
  }
  if (statusKey === 'cancelled') {
    return { label, bg: '#FFE4E6', text: '#BE123C', icon: 'close-circle-outline' as const };
  }
  return { label, bg: '#E2E8F0', text: '#475569', icon: 'information-circle-outline' as const };
};

type InfoRowProps = {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  valueMuted?: boolean;
};

const InfoRow = ({ icon, label, value, valueMuted }: InfoRowProps) => (
  <View style={styles.infoRow}>
    <View style={styles.infoIconWrap}>
      <Ionicons name={icon} size={18} color={COLORS.secondary} />
    </View>
    <View style={styles.infoCopy}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, valueMuted && styles.infoValueMuted]}>{value}</Text>
    </View>
  </View>
);

const showPlatformAlert = (title: string, message: string) => {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined') {
      window.alert(`${title}\n\n${message}`);
    }
    return;
  }

  Alert.alert(title, message);
};

const shareOrCopyLink = async (link: string, options?: { title?: string; message?: string; copiedLabel?: string }) => {
  const title = options?.title || 'UrbanFix';
  const message = options?.message || link;
  const promptLabel = options?.copiedLabel || 'Link listo para copiar';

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

  await Share.share({ title, message, url: link });
};

export default function JobDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute();
  const params = route.params as any;
  const jobId = params?.jobId as string;
  const queryClient = useQueryClient();
  const [isPreparingFeedbackLink, setIsPreparingFeedbackLink] = useState(false);
  const [historyOpenFor, setHistoryOpenFor] = useState<string>();
  const [mapOpenFor, setMapOpenFor] = useState<string>();
  const [statusDraft, setStatusDraft] = useState<{ scope: string; next: ManualQuoteStatus | null }>();
  const [statusSavedFor, setStatusSavedFor] = useState<string>();

  const owner = useProjectOwner(), cachedOnly = useSavedAccount();
  const detail = useQuery({
    queryKey: ['quote', jobId, owner, cachedOnly ? 'saved' : 'live'],
    enabled: Boolean(jobId),
    queryFn: ({ signal }) => readOwnedResource<any>({ owner, resource: `quote:${jobId}`, signal, cachedOnly,
      load: () => fetchOwnedQuote(owner, jobId, signal), assertCurrent: () => assertQuoteOwner(owner),
      valid: (value: any): value is any => Boolean(value && value.id === jobId && value.user_id === owner && Array.isArray(value.quote_items)) }),
    staleTime: 60000, retry: false, networkMode: 'always',
  });
  const { isLoading, error } = detail;
  const data = error ? undefined : detail.data?.data;
  const saved = detail.data?.saved;
  const readOnly = Boolean(saved) || cachedOnly;
  const historyOpen = Boolean(jobId) && historyOpenFor === jobId;
  const mapOpen = Boolean(jobId) && mapOpenFor === jobId;

  const revisions = useQuery({
    queryKey: ['quote-revision-requests', jobId, owner],
    queryFn: () => getRevisionRequests(owner,jobId),
    enabled: !!jobId && !cachedOnly && !saved,
    staleTime: 30000,
  });

  const revisionRequests = revisions.error ? [] : revisions.data || [];
  const [historyPage,setHistoryPage]=useState(1);
  const history=useQuery({ queryKey:['quote-history',owner,jobId,historyPage], queryFn:()=>fetchQuoteHistory(owner,jobId,historyPage), enabled:Boolean(data)&&!readOnly&&historyOpen, retry:false });
  const action=useOperationAction(owner+':quote:'+jobId,readOnly);
  const refreshQuote = async () => {
    const keys = [
      ['quote', jobId], ['quotes-list'], ['quotes-list-all'],
      ['quote-history', owner, jobId], ['professional-home', owner], ['professional-cash', owner],
    ];
    await Promise.all(keys.map(queryKey => queryClient.invalidateQueries({ queryKey })));
  };
  const { processedQuote: quote, breakdown } = useMemo(() => {
    if (!data) {
      return {
        processedQuote: null,
        breakdown: { subtotal: 0, discountPercent: 0, discountAmount: 0, tax: 0, total: 0 },
      };
    }

    const processedQuote = {
      ...data,
      client_address: data.client_address || data.address || data.location_address || '',
      location_lat: data.location_lat,
      location_lng: data.location_lng,
    };

    return { processedQuote, breakdown: quoteBreakdown(processedQuote) };
  }, [data, params]);

  const mapData = useMemo(() => quote ? quoteWorkMapLinks(quote) : null, [quote]);

  const handleEdit = () => navigation.navigate('JobConfig', { quote });

  const confirmChange = (title: string, message: string, work: () => void) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`${title}\n\n${message}`)) work();
      return;
    }
    confirmOperation(title, message, work);
  };

  const handleDelete=()=>confirmChange('Mover a la papelera','El presupuesto saldrá de la lista activa y quedará en la papelera.',()=>void action.run(async()=>{await professionalOperations.quoteAction(owner,jobId,'trash_quote');if(action.isCurrent()){await refreshQuote();navigation.goBack();}}));

  const handleShare = async () => {
    try {
      await assertQuoteOwner(owner);
      const link = getPublicQuoteUrl(jobId, quote?.public_token);
      const shareLink = `${link}&share=${Date.now()}`;
      const quoteReference = `#${String(jobId || '').slice(0, 8).toUpperCase()}`;
      const totalLabel = operationMoney(quote?.total_amount);
      const clientLabel = String(quote?.client_name || '').trim();
      const intro = clientLabel ? `Hola ${clientLabel},` : 'Hola,';
      const message = `${intro} te comparto tu presupuesto ${quoteReference} por ${totalLabel} para revisarlo online: ${shareLink}`;
      await shareOrCopyLink(shareLink, {
        title: `Presupuesto ${quoteReference}`,
        message,
        copiedLabel: 'Link del presupuesto listo para copiar o compartir',
      });
    } catch (error) {
      showPlatformAlert('No pudimos compartir el presupuesto', error instanceof Error ? error.message : 'Volvé a intentar.');
    }
  };

  const handleShareFeedbackLink = async () => {
    if (isPreparingFeedbackLink) return;

    try {
      setIsPreparingFeedbackLink(true);
      const payload = await fetchQuoteFeedbackLink(jobId);
      const message = payload.alreadyReviewed
        ? `EDITA TU CALIFICACION de mi trabajo en UrbanFix: ${payload.url}`
        : `CALIFICA MI TRABAJO en UrbanFix: ${payload.url}`;

      await shareOrCopyLink(payload.url, {
        title: 'Calificacion UrbanFix',
        message,
        copiedLabel: payload.alreadyReviewed
          ? 'Link de calificacion listo. El cliente puede editar su resena con este mismo link.'
          : 'Link de calificacion listo para copiar o compartir',
      });
    } catch (shareErr: any) {
      showPlatformAlert('No pudimos generar el link', shareErr?.message || 'Intenta nuevamente.');
    } finally {
      setIsPreparingFeedbackLink(false);
    }
  };

  const handleConfirmQuote=()=>confirmChange('Presentar presupuesto','El cliente podrá consultar el presupuesto cuando lo compartas.',()=>void action.run(async()=>{await professionalOperations.quoteAction(owner,jobId,'present_quote');if(action.isCurrent())await refreshQuote();}));
  const quoteScope = owner + ':quote:' + jobId;
  const saveStatus = (next: ManualQuoteStatus) => void action.run(async () => {
    setStatusSavedFor(undefined);
    await changeOwnedQuoteStatus(owner, jobId, quote.status ?? null, next);
    if (!action.isCurrent()) return;
    setStatusDraft(undefined);
    setHistoryPage(1);
    setHistoryOpenFor(jobId);
    await refreshQuote();
    if (action.isCurrent()) setStatusSavedFor(quoteScope);
  });
  const handleFinalize = () => confirmChange(
    'Finalizar presupuesto',
    'El trabajo quedará marcado como finalizado.',
    () => saveStatus('completed'),
  );

  if (isLoading && !quote) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="transparent" />
        <ScreenHeader showBack />
        <ScreenTitle title="Detalle del presupuesto" subtitle="Cargando datos" inset />
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      </View>
    );
  }

  if (error) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="transparent" />
        <ScreenHeader showBack />
        <ScreenTitle title="Detalle del presupuesto" inset />
        <View style={styles.center}>
          <Ionicons name="alert-circle-outline" size={40} color={COLORS.danger} />
          <Text accessibilityRole="alert" style={styles.errorText}>No pudimos cargar el presupuesto. Si estás sin conexión, podés consultar los que ya abriste con Internet.</Text>
          <TouchableOpacity accessibilityRole="button" onPress={() => void detail.refetch()} style={{ minHeight: 44, justifyContent: 'center' }}><Text>Reintentar</Text></TouchableOpacity>
        </View>
      </View>
    );
  }

  if (!quote) {
    return (
      <View style={styles.container}>
        <StatusBar barStyle="dark-content" backgroundColor="transparent" />
        <ScreenHeader showBack />
        <ScreenTitle title="Detalle del presupuesto" inset />
        <View style={styles.center}>
          <Text style={styles.errorText}>No encontramos el presupuesto.</Text>
        </View>
      </View>
    );
  }

  const statusMeta = getStatusMeta(quote.status);
  const items = Array.isArray(quote.quote_items) ? quote.quote_items : [];
  const itemCount = items.length;
  const statusKey = getStatusUiKey(quote.status);
  const statusOptions = readOnly ? [] : editableQuoteStatuses(quote);
  const statusScope = quoteScope + ':' + (quote.status ?? '');
  const activeStatusDraft = statusDraft?.scope === statusScope ? statusDraft : undefined;
  const canFinalize = statusOptions.includes('completed') && ['approved', 'accepted', 'in_progress'].includes(String(quote.status || '').toLowerCase());
  const isDraft = statusKey === 'draft';
  const isClosedJob = statusKey === 'completed' || statusKey === 'paid';
  const canEdit = !readOnly && statusKey !== 'completed' && statusKey !== 'paid';
  const clientName = typeof quote.client_name === 'string' ? quote.client_name.trim() : '';
  const quoteTitle = typeof quote.title === 'string' ? quote.title.trim() : '';
  const quoteNumber = typeof quote.quote_number === 'string' ? quote.quote_number.trim() : '';
  const clientAddress = typeof data?.client_address === 'string' ? data.client_address.trim() : '';
  const workAddress = (typeof quote.location_address === 'string' ? quote.location_address.trim() : '')
    || (typeof quote.address === 'string' ? quote.address.trim() : '');
  const totalDisplay = operationMoney(breakdown.total);
  const subtotalDisplay = operationMoney(breakdown.subtotal);
  const hasDiscount = (breakdown.discountAmount ?? 0) > 0;
  const hasTax = (breakdown.tax ?? 0) > 0;
  const showBreakdown = hasDiscount || hasTax || (breakdown.subtotal !== null && subtotalDisplay !== totalDisplay);
  const mapButtonLabel = Platform.OS === 'web' ? (mapOpen ? 'Ocultar mapa' : 'Ver mapa') : 'Abrir en Google Maps';
  const footerDisabled = isPreparingFeedbackLink || action.busy || action.blocked;

  const primaryAction = isDraft
    ? { label: 'Presentar', icon: 'checkmark-outline' as const, onPress: handleConfirmQuote }
    : isClosedJob
      ? {
          label: 'Pedir calificación',
          icon: 'star-outline' as const,
          onPress: handleShareFeedbackLink,
        }
      : { label: 'Compartir', icon: 'share-social-outline' as const, onPress: handleShare };

  const secondaryAction = canFinalize
    ? {
        label: 'Finalizar',
        icon: 'checkmark-done-circle-outline' as const,
        onPress: handleFinalize,
        style: styles.footerSuccessBtn,
        textStyle: styles.footerSuccessText,
      }
    : isClosedJob
      ? {
        label: 'Compartir presupuesto',
        icon: 'paper-plane-outline' as const,
        onPress: handleShare,
        style: styles.footerGhostBtn,
        textStyle: styles.footerGhostText,
      }
    : canEdit
      ? {
        label: 'Editar',
        icon: 'pencil-outline' as const,
        onPress: handleEdit,
        style: styles.footerGhostBtn,
        textStyle: styles.footerGhostText,
      }
      : null;

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" />
      <ScreenHeader
        showBack
        rightAction={canEdit && canFinalize ? (
          <HeaderIconButton name="pencil-outline" label="Editar presupuesto" disabled={footerDisabled} onPress={handleEdit} />
        ) : undefined}
      />

      <BrandScrollView style={styles.scroll} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <ScreenTitle title="Detalle del presupuesto" subtitle={quoteNumber || undefined} />
        {saved ? <SavedReadNotice savedAt={detail.data?.savedAt ?? null} /> : null}
        {action.error ? <Text accessibilityRole="alert" style={styles.notice}>{action.error}</Text> : null}
        {action.blocked ? <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
          disabled={detail.isFetching} onPress={() => {
            void detail.refetch().then(result => {
              if (result.isError || !action.isCurrent()) return;
              setStatusDraft(undefined);
              action.reset();
              void queryClient.invalidateQueries({ queryKey: ['quote-history', owner, jobId] });
            });
          }}>
          <Text style={styles.secondaryText}>Actualizar antes de reintentar</Text>
        </TouchableOpacity> : null}

        <View style={[styles.card, styles.overview]} testID="quote-overview">
          <View style={styles.identity}>
            <View style={styles.identityIcon}>
              <Ionicons name="document-text-outline" size={20} color={COLORS.brand} />
            </View>
            <View style={styles.identityCopy}>
              <Text accessibilityRole="header" style={styles.clientName}>{clientName || 'Cliente sin nombre'}</Text>
              {quoteTitle && quoteTitle !== clientName ? <Text style={styles.quoteTitle}>{quoteTitle}</Text> : null}
              <View style={styles.date}>
                <Ionicons name="calendar-outline" size={14} color={COLORS.textSecondary} />
                <Text style={styles.detail}>{formatDate(quote.created_at)}</Text>
              </View>
            </View>
          </View>
          <View style={styles.statusRow}>
            <View style={[styles.statusPill, { backgroundColor: statusMeta.bg }]}>
              <Ionicons name={statusMeta.icon} size={14} color={statusMeta.text} />
              <Text style={[styles.statusText, { color: statusMeta.text }]}>{statusMeta.label}</Text>
            </View>
            {statusOptions.length > 0 ? <TouchableOpacity
              accessibilityRole="button" accessibilityLabel="Cambiar estado"
              accessibilityState={{ expanded: Boolean(activeStatusDraft), disabled: footerDisabled }}
              aria-expanded={Boolean(activeStatusDraft)} disabled={footerDisabled}
              style={[styles.statusChangeButton, activeStatusDraft && styles.statusChangeActive, footerDisabled && styles.footerDisabled]}
              onPress={() => setStatusDraft(activeStatusDraft ? undefined : { scope: statusScope, next: null })}>
              <Text style={styles.secondaryText}>Cambiar estado</Text>
              <Ionicons name={activeStatusDraft ? 'chevron-up' : 'chevron-down'} size={14} color={COLORS.brand} />
            </TouchableOpacity> : null}
          </View>

          {activeStatusDraft && statusOptions.length > 0 ? <View style={styles.statusEditor}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Nuevo estado</Text>
            <View accessibilityRole="radiogroup" accessibilityLabel="Nuevo estado del presupuesto" style={styles.statusOptions}>
              {statusOptions.map(next => {
                const checked = activeStatusDraft.next === next;
                const label = getStatusLabelEs(next);
                return <TouchableOpacity key={next} accessibilityRole="radio" accessibilityLabel={label}
                  accessibilityState={{ checked, disabled: footerDisabled }}
                  aria-checked={checked} disabled={footerDisabled}
                  style={[styles.statusOption, checked && styles.statusOptionSelected]}
                  onPress={() => setStatusDraft({ scope: statusScope, next })}>
                  <Ionicons name={checked ? 'radio-button-on' : 'radio-button-off'} size={16} color={COLORS.brand} />
                  <Text style={styles.secondaryText}>{label}</Text>
                </TouchableOpacity>;
              })}
            </View>
            <View style={styles.statusEditorActions}>
              <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton} disabled={action.busy}
                onPress={() => setStatusDraft(undefined)}>
                <Text style={styles.secondaryText}>Cancelar cambio</Text>
              </TouchableOpacity>
              <TouchableOpacity accessibilityRole="button" accessibilityLabel="Guardar estado"
                style={[styles.footerPrimaryBtn, (footerDisabled || !activeStatusDraft.next) && styles.footerDisabled]}
                disabled={footerDisabled || !activeStatusDraft.next}
                onPress={() => { if (activeStatusDraft.next) saveStatus(activeStatusDraft.next); }}>
                {action.busy ? <ActivityIndicator size="small" color={COLORS.brand} /> : null}
                <Text style={styles.footerPrimaryText}>Guardar estado</Text>
              </TouchableOpacity>
            </View>
          </View> : null}
          {statusSavedFor === quoteScope && !activeStatusDraft ? (
            <Text accessibilityLiveRegion="polite" style={styles.statusConfirmation}>Cambio registrado en el historial.</Text>
          ) : null}

          <View style={styles.amountPanel}>
            {showBreakdown ? <View style={styles.financialLines}>
              <View style={styles.summaryLine}>
                <Text style={styles.detail}>Subtotal</Text>
                <Text style={styles.summaryValue}>{subtotalDisplay}</Text>
              </View>
              {hasDiscount ? <View style={styles.summaryLine}>
                <Text style={styles.detail}>Descuento ({breakdown.discountPercent.toFixed(0)}%)</Text>
                <Text style={styles.summaryValue}>- {operationMoney(breakdown.discountAmount)}</Text>
              </View> : null}
              {hasTax ? <View style={styles.summaryLine}>
                <Text style={styles.detail}>IVA ({(quoteTaxRate(quote) * 100).toLocaleString('es-AR', { maximumFractionDigits: 2 })}%)</Text>
                <Text style={styles.summaryValue}>+ {operationMoney(breakdown.tax)}</Text>
              </View> : null}
            </View> : null}
            <View style={styles.totalBand}>
              <Text accessibilityRole="header" style={styles.totalLabel}>Total del presupuesto</Text>
              <Text style={[styles.totalValue, breakdown.total === null && styles.unknownTotal]}>{totalDisplay}</Text>
            </View>
          </View>
        </View>

        {!readOnly && itemCount > 0 ? (
          <>
            <QuotePdfActions key={quoteScope} owner={owner} quoteId={jobId} disabled={footerDisabled} />
            <QuoteReuseActions key={quoteScope + ':reuse'} owner={owner} quoteId={jobId} title={quoteTitle}
              disabled={footerDisabled} onDuplicate={() => navigation.navigate('JobConfig', { duplicateQuoteId: jobId })} />
          </>
        ) : null}

        {quote.request_id || quote.client_request_id ? <TouchableOpacity accessibilityRole="button" style={styles.secondaryButton}
          onPress={() => navigation.navigate('ProfessionalWork', { section: 'jobs' })}>
          <Ionicons name="briefcase-outline" size={17} color={COLORS.brand} />
          <Text style={styles.secondaryText}>Ver estado coordinado en Mis trabajos</Text>
          <Ionicons name="chevron-forward" size={15} color={COLORS.brand} />
        </TouchableOpacity> : null}

        <View style={styles.card}>
          <View style={styles.sectionHeader}>
            <Text accessibilityRole="header" style={styles.sectionTitle}>Partidas</Text>
            <Text style={styles.detail}>{itemCount} {itemCount === 1 ? 'partida' : 'partidas'}</Text>
          </View>
          {items.length > 0 ? (
            <View style={styles.lineItems}>
              {items.map((item: any, index: number) => {
                const measurements = readSurfaceMeasurements(item.metadata?.surfaceMeasurements);
                const measuredQuantity = Number(item.quantity);
                const quantityLabel = measurements && item.quantity != null && Number.isFinite(measuredQuantity)
                  ? formatSurfaceArea(measuredQuantity) : item.quantity ?? '—';
                const total = typeof item.total_price === 'number' ? item.total_price
                  : typeof item.unit_price === 'number' && typeof item.quantity === 'number' ? item.unit_price * item.quantity : null;
                return (
                  <View key={item.id || `${jobId}-item-${index}`} style={[styles.lineItem, index > 0 && styles.divided]}>
                    <Text style={styles.lineItemTitle}>{item.description || 'Partida sin descripción'}</Text>
                    <View style={styles.summaryLine}>
                      <Text style={styles.detail}>{quantityLabel} × {operationMoney(item.unit_price)}</Text>
                      <Text style={styles.summaryValue}>{operationMoney(total)}</Text>
                    </View>
                    {measurements ? (
                      <QuoteItemMeasurements measurements={measurements} position={index + 1}
                        onEdit={canEdit && !footerDisabled && item.id
                          ? () => navigation.navigate('JobConfig', { quote, measurementItemId: String(item.id) })
                          : undefined} />
                    ) : null}
                  </View>
                );
              })}
            </View>
          ) : (
            <View style={styles.emptyCard}>
              <Ionicons name="document-text-outline" size={22} color={COLORS.brand} />
              <Text style={styles.detail}>Todavía no se cargaron partidas.</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.sectionTitle}>Direcciones</Text>
          <InfoRow icon="person-outline" label="Dirección del cliente" value={clientAddress || 'Sin dirección cargada'}
            valueMuted={!clientAddress} />
          <InfoRow icon="location-outline" label="Ubicación de la obra"
            value={workAddress || (mapData ? 'Ubicación guardada en el mapa' : 'Sin ubicación cargada')}
            valueMuted={!workAddress && !mapData} />
          {mapData ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={mapButtonLabel}
              accessibilityState={Platform.OS === 'web' ? { expanded: mapOpen } : undefined}
              aria-expanded={Platform.OS === 'web' ? mapOpen : undefined}
              style={styles.secondaryButton} onPress={() => {
                if (Platform.OS === 'web') setMapOpenFor(mapOpen ? undefined : jobId);
                else void Linking.openURL(mapData.externalUrl).catch(() => showPlatformAlert('Mapa no disponible', 'Volvé a intentar.'));
              }}>
              <Ionicons name="navigate-outline" size={17} color={COLORS.brand} />
              <Text style={styles.secondaryText}>{mapButtonLabel}</Text>
            </TouchableOpacity>
          ) : null}
          {mapData && mapOpen && Platform.OS === 'web' ? <View style={styles.mapFrame}>
            <iframe title="Ubicación de la obra" width="100%" height="100%" style={{ border: 0 }} loading="lazy"
              allowFullScreen src={mapData.embedUrl} />
          </View> : null}
        </View>

        {revisions.error ? <Text accessibilityRole="alert" style={styles.notice}>No pudimos consultar las revisiones. Actualizá antes de continuar.</Text> : null}
        {revisionRequests.length > 0 ? (
          <View style={styles.card}>
            <View style={styles.sectionHeader}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>Revisiones solicitadas</Text>
              <Text style={styles.detail}>{revisionRequests.length} {revisionRequests.length === 1 ? 'solicitud' : 'solicitudes'}</Text>
            </View>
            {revisionRequests.map(request => {
              const requestItems = request.data?.items || [];
              return (
                <View key={request.id} style={styles.revisionCard}>
                  <Text style={styles.lineItemTitle}>{request.data?.client_name || 'Solicitud del cliente'}</Text>
                  <Text style={styles.detail}>{formatDateTime(request.created_at)}</Text>
                  {requestItems.length > 0 ? requestItems.map((item, itemIndex) => (
                    <View key={item.id || `${request.id}-${itemIndex}`} style={styles.revisionItem}>
                      <Text style={styles.lineItemTitle}>{item.description || 'Partida sin descripción'}</Text>
                      <Text style={styles.detail}>{item.quantity ?? '—'} × {operationMoney(item.unit_price)}</Text>
                      {item.note ? <Text style={styles.revisionNote}>{item.note}</Text> : null}
                    </View>
                  )) : <Text style={styles.detail}>Esta revisión no detalla partidas.</Text>}
                </View>
              );
            })}
          </View>
        ) : null}

        <View style={styles.historyCard}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Historial del presupuesto" accessibilityState={{ expanded: historyOpen }}
            aria-expanded={historyOpen} style={styles.historyButton}
            onPress={() => setHistoryOpenFor(historyOpen ? undefined : jobId)}>
            <Ionicons name="time-outline" size={20} color={COLORS.brand} />
            <Text style={styles.historyTitle}>Historial del presupuesto</Text>
            <Ionicons name={historyOpen ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.brand} />
          </TouchableOpacity>
          {historyOpen ? <View style={styles.historyBody}>
            {readOnly || history.isPaused ? <Text style={styles.detail}>Conectate para consultar el historial.</Text>
              : history.isLoading ? <ActivityIndicator color={COLORS.primary} accessibilityLabel="Cargando historial" />
              : history.error ? <Text accessibilityRole="alert" style={styles.detail}>No pudimos consultar el historial.</Text>
              : history.data?.rows.length ? history.data.rows.map((event: any) => (
                <View key={event.id} style={styles.historyEvent}>
                  <View style={styles.historyDot} />
                  <View style={styles.historyCopy}>
                    <Text style={styles.lineItemTitle}>{getStatusLabelEs(event.from_status)} → {getStatusLabelEs(event.to_status)}</Text>
                    <Text style={styles.detail}>{formatDateTime(event.created_at)}</Text>
                    {event.note ? <Text style={styles.detail}>{event.note}</Text> : null}
                  </View>
                </View>
              )) : <Text style={styles.detail}>Todavía no hay cambios registrados.</Text>}
            {!history.error && !readOnly && history.data && history.data.total > 20
              ? <OperationPager page={historyPage} total={history.data.total} change={setHistoryPage} /> : null}
          </View> : null}
        </View>
      </BrandScrollView>

      {!readOnly ? <OfixBottomControls safeArea="include" style={styles.footerWrap}>
        <View style={styles.footerBar}>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Mover a la papelera"
            disabled={footerDisabled} style={[styles.footerIconBtn, footerDisabled && styles.footerDisabled]} onPress={handleDelete}>
            <Ionicons name="trash-outline" size={20} color="#9C2639" />
          </TouchableOpacity>
          <TouchableOpacity accessibilityRole="button" accessibilityLabel={primaryAction.label}
            style={[styles.footerPrimaryBtn, footerDisabled && styles.footerDisabled]}
            onPress={primaryAction.onPress} disabled={footerDisabled}>
            {isPreparingFeedbackLink || action.busy
              ? <ActivityIndicator size="small" color={COLORS.brand} />
              : <Ionicons name={primaryAction.icon} size={17} color={COLORS.brand} />}
            <Text style={styles.footerPrimaryText}>{primaryAction.label}</Text>
          </TouchableOpacity>
          {secondaryAction ? (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={secondaryAction.label}
              disabled={footerDisabled} style={[styles.footerSecondaryBtn, secondaryAction.style, footerDisabled && styles.footerDisabled]}
              onPress={secondaryAction.onPress}>
              <Ionicons name={secondaryAction.icon} size={17} color={secondaryAction.textStyle.color} />
              <Text style={[styles.footerSecondaryText, secondaryAction.textStyle]}>{secondaryAction.label}</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      </OfixBottomControls> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scroll: { flex: 1 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24 },
  errorText: { marginTop: 12, fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.text, textAlign: 'center' },
  notice: { borderRadius: 12, padding: 12, fontFamily: FONTS.body, fontSize: 13, lineHeight: 19, color: COLORS.brand, backgroundColor: COLORS.accentSoft },
  content: { width: '100%', maxWidth: 760, alignSelf: 'center', padding: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom, gap: 12 },
  card: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, padding: 14, gap: 12 },
  overview: { gap: 9 },
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingBottom: 3 },
  identityIcon: { width: 38, height: 38, borderRadius: 11, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  identityCopy: { flex: 1, minWidth: 0, gap: 3 },
  clientName: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 19, lineHeight: 24 },
  quoteTitle: { color: COLORS.textSecondary, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  statusRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6,
    paddingTop: 3, borderTopWidth: 1, borderTopColor: COLORS.border },
  statusPill: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 5, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  statusText: { flexShrink: 1, fontFamily: FONTS.title, fontSize: 11, lineHeight: 15 },
  statusChangeButton: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    minHeight: LAYOUT.touchTarget, maxWidth: '100%', paddingHorizontal: 7, borderRadius: 9 },
  statusChangeActive: { backgroundColor: COLORS.surfaceMuted },
  statusEditor: { backgroundColor: COLORS.background, borderRadius: 12, padding: 10, gap: 10 },
  statusOptions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statusOption: { minHeight: LAYOUT.touchTarget, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 10, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  statusOptionSelected: { borderColor: COLORS.brand, backgroundColor: COLORS.accentSoft },
  statusEditorActions: { flexDirection: 'row', gap: 6, alignItems: 'stretch' },
  statusConfirmation: { color: '#166534', fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17 },
  date: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%', gap: 5, marginTop: 3 },
  detail: { flexShrink: 1, color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  amountPanel: { paddingHorizontal: 13, paddingVertical: 11, borderRadius: 12, backgroundColor: '#F5EDF7',
    borderWidth: 1, borderColor: '#EEE2F0', gap: 9 },
  totalBand: { gap: 2 },
  totalLabel: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17 },
  totalValue: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 28, lineHeight: 35, fontVariant: ['tabular-nums'] },
  unknownTotal: { fontSize: 16, lineHeight: 23 },
  financialLines: { gap: 4, paddingBottom: 7, borderBottomWidth: 1, borderBottomColor: '#E4D6E7' },
  summaryLine: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', columnGap: 10, rowGap: 3 },
  summaryValue: { maxWidth: '100%', marginLeft: 'auto', color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18, fontVariant: ['tabular-nums'] },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 5 },
  sectionTitle: { fontFamily: FONTS.title, color: COLORS.brand, fontSize: 16, lineHeight: 21 },
  lineItems: { backgroundColor: COLORS.background, borderRadius: 12, overflow: 'hidden' },
  lineItem: { paddingHorizontal: 11, paddingVertical: 9, gap: 4 },
  divided: { borderTopWidth: 1, borderTopColor: COLORS.border },
  lineItemTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18 },
  emptyCard: { flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.background, padding: 11, borderRadius: 12, gap: 8 },
  infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 9 },
  infoIconWrap: { width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  infoCopy: { flex: 1, minWidth: 0, gap: 2 },
  infoLabel: { color: COLORS.textSecondary, fontFamily: FONTS.subtitle, fontSize: 11, lineHeight: 15 },
  infoValue: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18 },
  infoValueMuted: { color: COLORS.textSecondary, fontFamily: FONTS.body },
  secondaryButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, borderWidth: 1, borderColor: COLORS.border, borderRadius: 10, backgroundColor: COLORS.card, paddingHorizontal: 10, paddingVertical: 8 },
  secondaryText: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 12, lineHeight: 17 },
  mapFrame: { width: '100%', height: 220, borderRadius: 12, overflow: 'hidden', backgroundColor: COLORS.background },
  revisionCard: { padding: 11, borderRadius: 12, backgroundColor: COLORS.background, gap: 5 },
  revisionItem: { paddingTop: 8, borderTopWidth: 1, borderTopColor: COLORS.border, gap: 4 },
  revisionNote: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17, backgroundColor: COLORS.card, padding: 8, borderRadius: 8 },
  historyCard: { backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, overflow: 'hidden' },
  historyButton: { minHeight: 54, flexDirection: 'row', alignItems: 'center', padding: 12, gap: 8 },
  historyTitle: { flex: 1, minWidth: 0, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 19 },
  historyBody: { borderTopWidth: 1, borderTopColor: COLORS.border, padding: 12, gap: 12 },
  historyEvent: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  historyDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: COLORS.primary, marginTop: 5 },
  historyCopy: { flex: 1, minWidth: 0, gap: 3 },
  footerWrap: { backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border },
  footerBar: { width: '100%', maxWidth: 760, alignSelf: 'center', flexDirection: 'row', alignItems: 'stretch', paddingHorizontal: 12, paddingVertical: 8, gap: 7 },
  footerIconBtn: { width: LAYOUT.touchTarget, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FCECEF', borderWidth: 1, borderColor: '#F1CED3' },
  footerPrimaryBtn: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 7, paddingVertical: 7, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: COLORS.primary },
  footerPrimaryText: { flexShrink: 1, textAlign: 'center', fontFamily: FONTS.title, color: COLORS.brand, fontSize: 12, lineHeight: 17 },
  footerSecondaryBtn: { flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 7, paddingVertical: 7, borderRadius: 11, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, borderWidth: 1 },
  footerGhostBtn: { backgroundColor: COLORS.background, borderColor: COLORS.border },
  footerSuccessBtn: { backgroundColor: '#EAF5EF', borderColor: '#D8EADF' },
  footerSecondaryText: { flexShrink: 1, textAlign: 'center', fontFamily: FONTS.title, fontSize: 12, lineHeight: 17 },
  footerGhostText: { color: COLORS.brand },
  footerSuccessText: { color: '#075A47' },
  footerDisabled: { opacity: .58 },
});
