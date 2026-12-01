import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useIsFocused } from '@react-navigation/native';
import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { getStatusLabelEs, getStatusUiKey } from '../utils/status';
import { operationMoney } from '../services/professionalOperationFields';
import { cashReceiptBalance, cashReceiptCents } from '../services/cashReceiptFields';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';
import { Action, Field, Notice, TEAL, ui } from './ProjectUI';
import ProjectQuoteReceiptSheet from './ProjectQuoteReceiptSheet';
import ProjectQuotePaymentHistorySheet from './ProjectQuotePaymentHistorySheet';
import QuoteSheet from './ProjectQuoteSheet';
import {
  AVAILABLE_PAGE_SIZE, LINK_PAGE_SIZE, availableQuotesKey, linkProjectQuote, projectQuoteReceiptsKey, projectQuotesKey, projectQuoteTotalsKey,
  readAvailableProjectQuotes, readProjectQuoteLinks, readProjectQuoteTotals, unlinkProjectQuote,
  type ProjectQuoteLink, type ProjectQuoteSummary, type ProjectQuoteTotals,
} from './projectQuoteLinks';
import type { ProjectMeta } from './projectWorkspace';

const quoteTitle = (quote: ProjectQuoteSummary) => quote.title?.trim() || quote.quote_number || 'Presupuesto';
const statusColors = {
  approved: ['#E2F5E8', '#176347'],
  paid: ['#E2F5E8', '#176347'],
  presented: ['#E5EEFF', '#2556A5'],
  cancelled: ['#FBE7E9', '#8C2A38'],
} as const;

export default function ProjectLinkedQuotes({ project, onOpen }: { project: ProjectMeta; onOpen: (id: string) => void }) {
  const focused = useIsFocused();
  const cache = useQueryClient();
  const [dialog, setDialog] = useState<'link' | ProjectQuoteLink>();
  const [collecting, setCollecting] = useState<ProjectQuoteSummary>();
  const [viewingPayments, setViewingPayments] = useState<ProjectQuoteSummary>();
  const [message, setMessage] = useState('');
  const { data, error, isPending, isFetching, isFetchingNextPage, hasNextPage, fetchNextPage, refetch } = useInfiniteQuery({
    queryKey: projectQuotesKey(project),
    queryFn: ({ pageParam, signal }) => readProjectQuoteLinks(project, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _all, offset) => lastPage.length === LINK_PAGE_SIZE ? offset + lastPage.length : undefined,
    enabled: focused,
    staleTime: 0,
    retry: false,
  });
  const summary = useQuery({
    queryKey: projectQuoteTotalsKey(project),
    queryFn: ({ signal }) => readProjectQuoteTotals(project, signal),
    enabled: focused,
    staleTime: 0,
    retry: false,
  });
  const refreshLists = () => Promise.all([
    cache.invalidateQueries({ queryKey: projectQuotesKey(project) }),
    cache.invalidateQueries({ queryKey: availableQuotesKey(project.owner) }),
  ]);
  const refreshPayments = (id: string) => Promise.all([
    refreshLists(),
    cache.invalidateQueries({ queryKey: projectQuoteReceiptsKey(project.owner, id) }),
    ...[['quote', id], ['quote-history', project.owner, id], ['quotes-list'], ['quotes-list-all'],
      ['professional-home', project.owner], ['professional-cash', project.owner]]
      .map(queryKey => cache.invalidateQueries({ queryKey })),
  ]);
  const change = useMutation({
    mutationFn: (action: string | ProjectQuoteLink) => typeof action === 'string'
      ? linkProjectQuote(project, action) : unlinkProjectQuote(project, action),
    onSuccess: async (_, action) => {
      setDialog(undefined);
      setMessage(typeof action === 'string' ? 'Presupuesto vinculado.' : 'Presupuesto desvinculado.');
      await refreshLists();
    },
    onError: () => { void refreshLists(); },
  });
  const showDialog = (next: 'link' | ProjectQuoteLink) => {
    setMessage('');
    change.reset();
    setDialog(next);
  };
  const closeDialog = () => { if (!change.isPending) setDialog(undefined); };
  const rows = [...new Map((data?.pages.flat() ?? []).map(link => [link.quote.id, link])).values()];
  const paymentQuote = rows.find(link => link.quote.id === viewingPayments?.id)?.quote ?? viewingPayments;
  return <View style={styles.section}>
    <View style={ui.row}>
      <Ionicons name="document-text-outline" size={20} color={TEAL} />
      <Text accessibilityRole="header" style={[ui.heading, styles.heading]}>Presupuestos del proyecto</Text>
    </View>
    {summary.data && !summary.isError ? <QuoteTotals totals={summary.data} /> : null}
    {summary.isPending && focused ? <ActivityIndicator accessibilityLabel="Calculando importes del proyecto" color={TEAL} /> : null}
    <Action title="Vincular presupuesto" icon="link-outline" disabled={change.isPending} onPress={() => showDialog('link')} />
    {message ? <Text style={[ui.muted, styles.feedback]} accessibilityLiveRegion="polite">{message}</Text> : null}
    {isPending && !error ? <ActivityIndicator accessibilityLabel="Cargando presupuestos vinculados" color={TEAL} /> : null}
    {error || summary.error ? <>
      <Notice text={error?.message ?? summary.error?.message} />
      <Action title="Actualizar presupuestos" busy={isFetching || summary.isFetching}
        onPress={() => void Promise.all([refetch(), summary.refetch()])} />
    </> : null}
    {data && !rows.length ? <Text style={ui.muted}>Todavía no hay presupuestos vinculados.</Text> : null}
    {rows.map(link => <View key={link.quote.id} style={styles.card}>
      <QuoteRow quote={link.quote} verb="Abrir presupuesto" onPress={() => onOpen(link.quote.id)} />
      <QuotePaymentBalance quote={link.quote} />
      <View style={styles.cardActions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`Historial de cobros de ${quoteTitle(link.quote)}`}
          onPress={() => setViewingPayments(link.quote)} style={({ pressed }) => [styles.cardAction, pressed && ui.pressed]}>
          <Ionicons name="time-outline" size={16} color={TEAL} /><Text style={styles.linkLabel}>Ver cobros</Text>
        </Pressable>
        {cashReceiptBalance(link.quote) ? <Pressable accessibilityRole="button"
          accessibilityLabel={`Registrar cobro de ${quoteTitle(link.quote)}`} disabled={change.isPending}
          onPress={() => { setMessage(''); setCollecting(link.quote); }}
          style={({ pressed }) => [styles.cardAction, pressed && ui.pressed]}>
          <Ionicons name="wallet-outline" size={16} color={TEAL} /><Text style={styles.linkLabel}>Registrar cobro</Text>
        </Pressable> : null}
        <Pressable accessibilityRole="button" accessibilityLabel={`Desvincular presupuesto ${quoteTitle(link.quote)}`}
          disabled={change.isPending} onPress={() => showDialog(link)} style={({ pressed }) => [styles.cardAction, pressed && ui.pressed]}>
          <Ionicons name="unlink-outline" size={16} color={TEAL} /><Text style={styles.linkLabel}>Desvincular</Text>
        </Pressable>
      </View>
    </View>)}
    {hasNextPage && !error ? <Action title="Ver más presupuestos" busy={isFetchingNextPage}
      disabled={isFetching && !isFetchingNextPage} onPress={() => void fetchNextPage()} /> : null}
    {dialog === 'link' ? <QuotePicker owner={project.owner} close={closeDialog} busy={change.isPending}
      error={change.error?.message} onLink={id => change.mutate(id)} /> : null}
    {dialog && dialog !== 'link' ? <QuoteSheet title="Desvincular presupuesto" close={closeDialog} busy={change.isPending}>
      <Text style={[ui.actionText, styles.dialogQuote]}>{quoteTitle(dialog.quote)}</Text>
      <Text style={ui.text}>Va a salir de la ficha del proyecto y seguirá disponible en Presupuestos.</Text>
      <Notice text={change.error?.message} />
      <View style={styles.dialogActions}>
        <View style={styles.cancelAction}><Action title="Cancelar" disabled={change.isPending} onPress={closeDialog} /></View>
        <View style={styles.confirmAction}><Action title="Desvincular" primary busy={change.isPending} onPress={() => change.mutate(dialog)} /></View>
      </View>
    </QuoteSheet> : null}
    {collecting ? <ProjectQuoteReceiptSheet key={collecting.id} quote={collecting} title={quoteTitle(collecting)}
      onClose={() => setCollecting(undefined)} onRefresh={() => { void refreshLists(); }}
      onSaved={() => {
        setCollecting(undefined);
        setMessage('Cobro registrado en Caja.');
        void refreshPayments(collecting.id);
      }} /> : null}
    {paymentQuote ? <ProjectQuotePaymentHistorySheet key={paymentQuote.id} quote={paymentQuote}
      title={quoteTitle(paymentQuote)} onClose={() => setViewingPayments(undefined)}
      onRefresh={() => { void refreshPayments(paymentQuote.id); }}
      onChanged={kind => {
        setMessage(kind === 'void' ? 'Cobro anulado en Caja.' : 'Cobro corregido en Caja.');
        void refreshPayments(paymentQuote.id);
      }} /> : null}
  </View>;
}

function QuotePaymentBalance({ quote }: { quote: ProjectQuoteSummary }) {
  const total = cashReceiptCents(quote.total_amount), paid = cashReceiptCents(quote.paid_amount);
  if (total === null || paid === null || (!cashReceiptBalance({ ...quote, archived_at: null }) && quote.status !== 'paid')) return null;
  return <Text style={[ui.muted, styles.paymentBalance]}>Saldo del presupuesto · {operationMoney(Math.max(0, total - paid) / 100)}</Text>;
}

function QuoteTotals({ totals }: { totals: ProjectQuoteTotals }) {
  return <View style={styles.totals} accessibilityLabel="Resumen de importes">
    <View style={styles.totalRow}>
      <TotalTile title="Total presupuestado" amount={totals.quoted} tone="total" />
      <TotalTile title="Aprobado" amount={totals.approved} />
    </View>
    <View style={styles.totalRow}>
      <TotalTile title="Cobrado" amount={totals.collected} tone="collected" />
      <TotalTile title="Pendiente de cobro" amount={totals.outstanding} tone="outstanding" />
    </View>
    {totals.linked_count > 0 ? <Text style={ui.muted}>El pendiente es el saldo de los presupuestos aprobados.</Text> : null}
  </View>;
}

function TotalTile({ title, amount, tone }: {
  title: string; amount: number | null; tone?: 'total' | 'collected' | 'outstanding';
}) {
  const text = amount === null ? 'Sin confirmar' : operationMoney(amount);
  return <View style={[styles.totalTile, tone ? styles[tone] : undefined]} accessibilityLabel={`${title}, ${text}`}>
    <Text style={ui.label}>{title}</Text>
    <Text style={[styles.totalValue, tone === 'collected' && styles.collectedValue,
      tone === 'outstanding' && styles.outstandingValue, amount === null && styles.unknownValue]}>{text}</Text>
  </View>;
}

function QuotePicker({ owner, close, busy, error, onLink }: {
  owner: string; close: () => void; busy: boolean; error?: string; onLink: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [term, setTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setTerm(search.trim()), 220);
    return () => clearTimeout(timer);
  }, [search]);
  const { data, isError, isPending, isFetching, hasNextPage, isFetchingNextPage, fetchNextPage, refetch } = useInfiniteQuery({
    queryKey: [...availableQuotesKey(owner), term],
    queryFn: ({ pageParam, signal }) => readAvailableProjectQuotes(owner, term, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (lastPage, _all, offset) => lastPage.more ? offset + AVAILABLE_PAGE_SIZE : undefined,
    retry: false,
  });
  const rows = [...new Map((data?.pages.flatMap(page => page.quotes) ?? []).map(quote => [quote.id, quote])).values()];
  return <QuoteSheet title="Vincular presupuesto" close={close} busy={busy}>
    <Field label="Buscar presupuesto" placeholder="Título, cliente o número" maxLength={120} editable={!busy}
      style={styles.search} value={search} onChangeText={setSearch} />
    <Notice text={error} />
    {isPending || search.trim() !== term ? <ActivityIndicator accessibilityLabel="Buscando presupuestos" color={TEAL} />
      : <ScrollView style={styles.options} contentContainerStyle={styles.optionContent} keyboardShouldPersistTaps="handled">
        {isError ? <>
          <Notice text="No pudimos consultar los presupuestos disponibles." />
          <Action title="Reintentar búsqueda" busy={isFetching} disabled={busy} onPress={() => void refetch()} />
        </> : null}
        {data && !rows.length && !isError ? <Text style={ui.muted}>
          {term ? 'No encontramos presupuestos disponibles para esa búsqueda.' : 'No tenés presupuestos disponibles para vincular.'}
        </Text> : null}
        {rows.map(quote => <View key={quote.id} style={styles.card}>
          <QuoteRow quote={quote} verb="Vincular presupuesto" showClient disabled={busy} onPress={() => onLink(quote.id)} />
        </View>)}
        {hasNextPage && !isError ? <Action title="Cargar más presupuestos" busy={isFetchingNextPage}
          disabled={busy || isFetching && !isFetchingNextPage} onPress={() => void fetchNextPage()} /> : null}
      </ScrollView>}
  </QuoteSheet>;
}

function QuoteRow({ quote, verb, onPress, showClient = false, disabled = false }: {
  quote: ProjectQuoteSummary; verb: string; onPress: () => void; showClient?: boolean; disabled?: boolean;
}) {
  const title = quoteTitle(quote);
  const status = getStatusLabelEs(quote.status);
  const statusKey = getStatusUiKey(quote.status);
  const [backgroundColor, color] = statusKey in statusColors ? statusColors[statusKey as keyof typeof statusColors]
    : [COLORS.accentSoft, TEAL];
  const amount = operationMoney(quote.total_amount);
  const reference = [quote.quote_number, showClient ? quote.client_name : null].filter(Boolean).join(' · ');
  return <Pressable accessibilityRole="button" accessibilityLabel={`${verb} ${title}`}
    accessibilityHint={[`${status}, ${amount}`, quote.quote_number, quote.archived_at ? 'Archivado' : null].filter(Boolean).join(', ')}
    onPress={onPress} disabled={disabled} style={({ pressed }) => [styles.open, pressed && ui.pressed, disabled && ui.disabled]}>
    <View style={styles.body}>
      <View style={[ui.row, styles.top]}>
        <Text style={[ui.actionText, styles.title]}>{title}</Text>
        <Ionicons name={showClient ? 'add-circle-outline' : 'chevron-forward'} size={showClient ? 21 : 18} color={TEAL} />
      </View>
      {reference ? <Text style={ui.muted}>{reference}</Text> : null}
      <View style={styles.details}>
        <Text style={[styles.status, { backgroundColor, color }]}>{status}</Text>
        {quote.archived_at ? <Text style={ui.muted}>Archivado</Text> : null}
        <Text style={styles.amount}>{amount}</Text>
      </View>
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  section: { gap: 9, paddingVertical: 8 },
  heading: { flex: 1, marginBottom: 0 },
  totals: { gap: 7 },
  totalRow: { flexDirection: 'row', gap: 7 },
  totalTile: {
    flex: 1, minWidth: 0, justifyContent: 'space-between', padding: 10, borderRadius: LAYOUT.controlRadius,
    backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border,
  },
  total: { backgroundColor: COLORS.accentSoft },
  collected: { backgroundColor: '#EDF6F0', borderColor: '#D5E8DA' },
  outstanding: { backgroundColor: '#FBF0DF', borderColor: '#EBDDC6' },
  totalValue: { fontFamily: FONTS.title, fontSize: 16, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  collectedValue: { color: '#176347' },
  outstandingValue: { color: '#80521F' },
  unknownValue: { fontSize: 13 },
  card: { borderWidth: 1, borderColor: COLORS.border,
    backgroundColor: COLORS.card, borderRadius: LAYOUT.controlRadius },
  open: { minHeight: LAYOUT.touchTarget, padding: 12 },
  body: { gap: 8 },
  top: { justifyContent: 'space-between' },
  title: { flex: 1, fontFamily: FONTS.title },
  details: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 7 },
  status: { fontFamily: FONTS.subtitle, fontSize: 11, paddingHorizontal: 8, paddingVertical: 5, borderRadius: 7 },
  amount: { marginLeft: 'auto', color: COLORS.brand, fontSize: 16, fontFamily: FONTS.title, fontVariant: ['tabular-nums'] },
  paymentBalance: { paddingHorizontal: 12, paddingBottom: 8 },
  cardActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', borderTopWidth: 1, borderTopColor: COLORS.border },
  cardAction: { minHeight: LAYOUT.touchTarget, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', gap: 6 },
  linkLabel: { fontFamily: FONTS.subtitle, fontSize: 12, color: TEAL },
  search: { backgroundColor: COLORS.card },
  options: { flexShrink: 1 },
  optionContent: { gap: 8, paddingBottom: 8 },
  feedback: { color: '#176347' },
  dialogQuote: { fontFamily: FONTS.title, fontSize: 15 },
  dialogActions: { flexDirection: 'row', gap: 8 },
  cancelAction: { flex: 1 },
  confirmAction: { flex: 1.4 },
});
