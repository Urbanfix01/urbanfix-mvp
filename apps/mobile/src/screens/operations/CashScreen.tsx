import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useQueryClient } from '@tanstack/react-query';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { useProfessionalCash } from '../../hooks/useProfessionalCash';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import ProjectQuoteReceiptSheet from '../../projects/ProjectQuoteReceiptSheet';
import ProjectQuotePaymentHistorySheet from '../../projects/ProjectQuotePaymentHistorySheet';
import { projectQuoteReceiptsKey, type ProjectQuoteSummary } from '../../projects/projectQuoteLinks';
import { Action, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { cashReceiptBalance, cashReceiptCents, cashReceiptDisplayDate, cashReceiptToday, isCashCollectable } from '../../services/cashReceiptFields';
import { professionalFinancials } from '../../services/professionalFinance';
import { operationMoney, type OperationRow } from '../../services/professionalOperationFields';
import { normalizeRubroText } from '../../utils/rubros';
import QuoteListControls from '../tabs/QuoteListControls';
import { CommercialMetric, MonthControl, commercial } from './CommercialUI';

const views = [{ key: 'summary', label: 'Resumen' }, { key: 'pending', label: 'Pendientes' },
  { key: 'history', label: 'Historial' }] as const;
type CashView = typeof views[number]['key'];
const labels = { search: 'Buscar en Caja', hint: 'Buscá por cliente o presupuesto', placeholder: 'Cliente o presupuesto',
  filter: 'Vista', filterTitle: 'Cambiar vista de Caja', group: 'Vistas de Caja' };
const money = (cents: number) => operationMoney(cents / 100);
const title = (quote: ProjectQuoteSummary) => quote.title?.trim() || quote.quote_number || 'Presupuesto';
const pageSize = 12;

function readPeriod(cash: OperationRow | undefined, owner: string, month: string) {
  if (!cash) return null;
  try {
    const totals = professionalFinancials([], cash, new Date(month + '-15T12:00:00'));
    const quotes: ProjectQuoteSummary[] = cash.quotes.map((quote: ProjectQuoteSummary) => ({ ...quote, user_id: owner }));
    const byId = new Map(quotes.map(row => [row.id, row]));
    const pending = quotes.filter(quote => isCashCollectable(quote) && (
      !!cashReceiptBalance(quote) || cashReceiptCents(quote.total_amount) === null || cashReceiptCents(quote.paid_amount) === null));
    const balance = pending.reduce<number | null>((sum, quote) => {
      const remaining = cashReceiptBalance(quote)?.remaining;
      return sum === null || remaining === undefined ? null : sum + remaining;
    }, 0);
    const receipts = totals.receipts.filter(row => row.received_on.slice(0, 7) === month)
      .map(row => ({ id: String(row.id), date: String(row.received_on), amount: Number(row.amount), quote: byId.get(row.quote_id)! }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
    return { totals, pending, balance, receipts, byId };
  } catch {
    return null;
  }
}

export default function CashScreen() {
  const owner = useProjectOwner(), saved = useSavedAccount(), navigation = useNavigation<any>(), cache = useQueryClient();
  const currentMonth = cashReceiptToday().slice(0, 7);
  const [month, setMonth] = useState(currentMonth), [search, setSearch] = useState('');
  const [view, setView] = useState<CashView>('summary'), [limit, setLimit] = useState(pageSize);
  const [sheet, setSheet] = useState<{ kind: 'collect' | 'history'; quote: ProjectQuoteSummary }>();
  const [feedback, setFeedback] = useState('');
  const cash = useProfessionalCash(owner, !saved);
  const data = useMemo(() => readPeriod(saved || cash.isError ? undefined : cash.data, owner, month), [cash.data, cash.isError, month, owner, saved]);
  const term = normalizeRubroText(search);
  const matches = (quote: ProjectQuoteSummary) => !term || term.split(' ').every(word =>
    normalizeRubroText([quote.client_name, quote.title, quote.quote_number].join(' ')).includes(word));
  const pending = data?.pending.filter(matches) ?? [];
  const receipts = data?.receipts.filter(row => matches(row.quote)) ?? [];
  const refresh = () => { if (!saved) void cash.refetch(); };
  const show = (next: CashView) => { setView(next); setLimit(pageSize); };
  const resetPeriod = (next: string) => { setMonth(next); setLimit(pageSize); };
  const refreshPayments = (id: string) => {
    const keys = [['professional-cash', owner], ['quotes-list', owner], ['quotes-list-all', owner], ['quote', id],
      ['professional-home', owner], ['project-quotes', owner], ['available-project-quotes', owner], projectQuoteReceiptsKey(owner, id)];
    void Promise.all(keys.map(queryKey => cache.invalidateQueries({ queryKey })));
  };
  const activeQuote = sheet ? data?.byId.get(sheet.quote.id) ?? sheet.quote : undefined;
  const message = saved ? 'Conectate para consultar el estado de Caja.' : cash.isError ? 'No pudimos consultar Caja. Actualizá para verificar los saldos.'
    : cash.data && !data ? 'Los importes de Caja no coinciden. Actualizá para confirmarlos.' : '';

  return <View style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()} action={<IconButton header name="refresh-outline" label="Actualizar Caja"
      disabled={cash.isFetching || saved} onPress={refresh} />} />
    <BrandScrollView contentContainerStyle={[ui.content, commercial.content]} keyboardShouldPersistTaps="handled">
      <ScreenTitle title="Caja" subtitle="Cobros de tus presupuestos" />
      <MonthControl month={month} onChange={resetPeriod} max={currentMonth} />
      <Notice text={message} />
      {!saved && cash.isPending ? <ActivityIndicator accessibilityLabel="Cargando Caja" /> : null}
      {feedback ? <Text style={commercial.feedback} accessibilityLiveRegion="polite">{feedback}</Text> : null}
      {data ? <>
        {view !== 'summary' ? <QuoteListControls labels={labels} search={search} onSearch={value => { setSearch(value); setLimit(pageSize); }}
          maxSearchLength={120} filter={view} filters={views} onFilter={show} /> : null}
        {view === 'summary' ? <>
          <View style={commercial.hero}>
            <Text style={commercial.heroLabel}>Cobrado en el mes</Text>
            <Text style={commercial.heroValue}>{operationMoney(data.totals.paidAmount)}</Text>
            <Text style={commercial.heroLabel}>{data.receipts.length} {data.receipts.length === 1 ? 'cobro fechado' : 'cobros fechados'}</Text>
          </View>
          <CommercialMetric label="Saldo pendiente al día" value={data.balance === null ? 'Importes por revisar' : money(data.balance)} />
          <View style={commercial.metricRow}>
            <View style={commercial.grow}><Action title="Ver pendientes" icon="time-outline" onPress={() => show('pending')} /></View>
            <View style={commercial.grow}><Action title="Ver historial" icon="receipt-outline" onPress={() => show('history')} /></View>
          </View>
          {(data.totals.undated ?? 0) > 0 ? <Text style={ui.muted}>
            {operationMoney(data.totals.undated)} en cobros históricos sin fecha confirmada.
          </Text> : null}
          {data.totals.unknownPaid ? <Text style={ui.muted}>{data.totals.unknownPaid} presupuestos con importes por revisar.</Text> : null}
        </> : null}
        {view === 'pending' ? <>
          <Text style={ui.muted}>Saldos vigentes de presupuestos aprobados o en ejecución.</Text>
          {pending.length === 0 ? <Text style={[commercial.surface, commercial.empty]}>Sin pendientes para esta búsqueda.</Text> : null}
          {pending.slice(0, limit).map(quote => {
            const balance = cashReceiptBalance(quote);
            return <View style={commercial.surface} key={quote.id}>
              <Text style={commercial.title}>{quote.client_name || title(quote)}</Text>
              {quote.client_name && quote.client_name !== title(quote) ? <Text style={ui.muted}>{title(quote)}</Text> : null}
              <Text style={commercial.amount}>{balance ? money(balance.remaining) + ' por cobrar' : 'Saldo por confirmar'}</Text>
              {balance ? <Action primary title="Registrar cobro" icon="wallet-outline" disabled={cash.isFetching}
                onPress={() => { setFeedback(''); setSheet({ kind: 'collect', quote }); }} /> : null}
              <Action title="Historial del presupuesto" icon="receipt-outline" onPress={() => setSheet({ kind: 'history', quote })} />
            </View>;
          })}
          {pending.length > limit ? <Action title="Ver más pendientes" onPress={() => setLimit(value => value + pageSize)} /> : null}
        </> : null}
        {view === 'history' ? <>
          {receipts.length === 0 ? <Text style={[commercial.surface, commercial.empty]}>Sin cobros fechados para esta búsqueda y mes.</Text> : null}
          {receipts.slice(0, limit).map(receipt => <View style={commercial.surface} key={receipt.id}>
            <View style={commercial.row}><Text style={[commercial.title, commercial.grow]}>{receipt.quote.client_name || title(receipt.quote)}</Text>
              <Text style={commercial.amount}>{operationMoney(receipt.amount)}</Text></View>
            <Text style={ui.muted}>{cashReceiptDisplayDate(receipt.date)} · {title(receipt.quote)}</Text>
            <Action title="Ver historial del presupuesto" icon="receipt-outline" onPress={() => setSheet({ kind: 'history', quote: receipt.quote })} />
          </View>)}
          {receipts.length > limit ? <Action title="Ver más cobros del mes" onPress={() => setLimit(value => value + pageSize)} /> : null}
        </> : null}
      </> : null}
    </BrandScrollView>
    {activeQuote && sheet?.kind === 'collect' ? <ProjectQuoteReceiptSheet key={activeQuote.id} quote={activeQuote} title={title(activeQuote)}
      onClose={() => setSheet(undefined)} onRefresh={() => refreshPayments(activeQuote.id)}
      onSaved={() => { refreshPayments(activeQuote.id); setSheet(undefined); setFeedback('Cobro registrado.'); }} /> : null}
    {activeQuote && sheet?.kind === 'history' ? <ProjectQuotePaymentHistorySheet key={activeQuote.id} quote={activeQuote} title={title(activeQuote)}
      onClose={() => setSheet(undefined)} onRefresh={() => refreshPayments(activeQuote.id)} onChanged={() => refreshPayments(activeQuote.id)} /> : null}
  </View>;
}
