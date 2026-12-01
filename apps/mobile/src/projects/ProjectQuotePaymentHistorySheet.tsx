import React, { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import {
  cashReceiptAmount, cashReceiptCents, cashReceiptDate, cashReceiptDisplayDate, cashReceiptToday,
  type CashReceiptAdjustment,
} from '../services/cashReceiptFields';
import { professionalOperations } from '../services/professionalOperations';
import { operationMoney } from '../services/professionalOperationFields';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';
import ProjectQuoteSheet from './ProjectQuoteSheet';
import { Action, Field, Notice, TEAL, ui } from './ProjectUI';
import {
  projectQuoteReceiptsKey, readProjectQuoteReceipts, type ProjectQuoteReceipt, type ProjectQuoteSummary,
} from './projectQuoteLinks';

type Edit = { receipt: ProjectQuoteReceipt; kind: CashReceiptAdjustment['kind'] };
const money = (cents: number) => operationMoney(cents / 100);

export default function ProjectQuotePaymentHistorySheet({ quote, title, onClose, onChanged, onRefresh }: {
  quote: ProjectQuoteSummary;
  title: string;
  onClose: () => void;
  onChanged: (kind: Edit['kind']) => void;
  onRefresh: () => void;
}) {
  const [edit, setEdit] = useState<Edit>();
  const [message, setMessage] = useState('');
  const history = useInfiniteQuery({
    queryKey: projectQuoteReceiptsKey(quote.user_id, quote.id),
    queryFn: ({ pageParam, signal }) => readProjectQuoteReceipts(quote.user_id, quote.id, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: page => page.nextOffset,
    retry: false,
  });
  const rows = [...new Map((history.data?.pages.flatMap(page => page.receipts) ?? []).map(receipt => [receipt.id, receipt])).values()];
  const canAdjust = history.data?.pages.every(page => page.canAdjust) ?? false;
  let undated: number | null = null;
  if (history.isSuccess && !history.hasNextPage && !history.isFetching) {
    // Once adjusted, the ledger retains the original undated balance explicitly.
    undated = rows.length ? rows.find(row => row.baseline !== null)?.baseline
      ?? rows.reduce((prior, row) => Math.min(prior, row.accumulated - row.amount), Infinity)
      : cashReceiptCents(quote.paid_amount);
  }

  if (edit) return <EditReceipt edit={edit} quote={quote} title={title} onBack={() => setEdit(undefined)}
    onRefresh={onRefresh} onSaved={kind => {
      setEdit(undefined);
      setMessage(kind === 'void' ? 'Cobro anulado.' : 'Cobro corregido.');
      onChanged(kind);
    }} />;

  return <ProjectQuoteSheet title="Historial de cobros" busy={false} close={onClose}>
    <View style={styles.heading}>
      <Text style={styles.title}>{title}</Text>
      {quote.quote_number ? <Text style={ui.muted}>{quote.quote_number}</Text> : null}
    </View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
      {message ? <Text style={styles.feedback} accessibilityLiveRegion="polite">{message}</Text> : null}
      {history.isPending ? <ActivityIndicator accessibilityLabel="Cargando historial de cobros" color={TEAL} /> : null}
      {history.isError ? <>
        <Notice text={history.error.message} />
        <Action title="Actualizar historial de cobros" busy={history.isFetching} onPress={() => void history.refetch()} />
      </> : null}
      {history.isSuccess && !rows.length ? <Text style={ui.text}>Todavía no hay cobros con fecha registrada.</Text> : null}
      {history.isSuccess && rows.length > 0 && !canAdjust ? <Text style={ui.muted}>Los cambios de cobros todavía no están disponibles.</Text> : null}
      {rows.map(receipt => <View key={receipt.id} style={styles.card}>
        <View style={styles.row}>
          <View style={[ui.row, styles.date]}>
            <Ionicons name="calendar-outline" size={17} color={TEAL} />
            <Text style={ui.text}>{cashReceiptDisplayDate(receipt.date)}</Text>
          </View>
          <Text style={[styles.amount, receipt.voided && styles.voidedAmount]}>{money(receipt.amount)}</Text>
        </View>
        {receipt.voided ? <Text style={styles.voidLabel}>Anulado</Text> : <>
          {receipt.revision > 0 ? <Text style={styles.feedback}>Corregido</Text> : null}
          {canAdjust ? <View style={styles.actions}>
            <ReceiptAction kind="correct" date={receipt.date} disabled={history.isFetching || history.isError}
              onPress={() => { setMessage(''); setEdit({ receipt, kind: 'correct' }); }} />
            <ReceiptAction kind="void" date={receipt.date} disabled={history.isFetching || history.isError}
              onPress={() => { setMessage(''); setEdit({ receipt, kind: 'void' }); }} />
          </View> : null}
        </>}
      </View>)}
      {history.hasNextPage && !history.isError ? <Action title="Ver más cobros" busy={history.isFetchingNextPage}
        disabled={history.isFetching && !history.isFetchingNextPage} onPress={() => void history.fetchNextPage()} /> : null}
      {undated !== null && undated > 0 ? <View style={[styles.card, styles.row, styles.undated]}>
        <Text style={[ui.text, styles.date]}>Importe histórico sin fecha</Text>
        <Text style={styles.amount}>{operationMoney(undated / 100)}</Text>
      </View> : null}
    </ScrollView>
  </ProjectQuoteSheet>;
}

function ReceiptAction({ kind, date, disabled, onPress }: {
  kind: Edit['kind']; date: string; disabled: boolean; onPress: () => void;
}) {
  const voiding = kind === 'void', label = voiding ? 'Anular' : 'Corregir';
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label} cobro del ${cashReceiptDisplayDate(date)}`}
    disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.action, voiding && styles.voidAction, pressed && ui.pressed, disabled && ui.disabled]}>
    <Ionicons name={voiding ? 'close-circle-outline' : 'pencil-outline'} color={voiding ? '#8C2A38' : TEAL} size={17} />
    <Text style={[ui.actionText, voiding && styles.voidLabel]}>{label}</Text>
  </Pressable>;
}

function EditReceipt({ edit, quote, title, onBack, onSaved, onRefresh }: {
  edit: Edit; quote: ProjectQuoteSummary; title: string; onBack: () => void;
  onSaved: (kind: Edit['kind']) => void; onRefresh: () => void;
}) {
  const { receipt, kind } = edit;
  const voiding = kind === 'void';
  const [amount, setAmount] = useState(() => (receipt.amount / 100).toLocaleString('es-AR', { useGrouping: false }));
  const [date, setDate] = useState(() => cashReceiptDisplayDate(receipt.date));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [blocked, setBlocked] = useState(false);
  const [pending, setPending] = useState<CashReceiptAdjustment>();
  const saving = useRef(false);
  const newAmount = voiding ? 0 : cashReceiptAmount(amount);
  const newDate = cashReceiptDate(date, cashReceiptToday());
  const total = cashReceiptCents(quote.total_amount), paid = cashReceiptCents(quote.paid_amount);
  const resultingBalance = total !== null && paid !== null && newAmount !== null
    ? total - paid + receipt.amount - newAmount : null;
  const save = async () => {
    if (saving.current || blocked) return;
    if (!pending && !voiding) {
      if (!newDate || newAmount === null || resultingBalance !== null && resultingBalance < 0) {
        setMessage(!newDate ? 'Ingresá una fecha válida, hasta hoy.' : 'Revisá el importe y el saldo del presupuesto.');
        return;
      }
      if (newAmount === receipt.amount && newDate === receipt.date) {
        setMessage('Cambiá el importe o la fecha del cobro.');
        return;
      }
    }
    saving.current = true;
    setBusy(true);
    setMessage('');
    const request = pending ?? {
      request_id: randomUUID(), quote_id: quote.id, receipt_id: receipt.id, expected_revision: receipt.revision,
      ...(voiding ? { kind: 'void' as const } : { kind: 'correct' as const, amount: newAmount! / 100, received_on: newDate! }),
    };
    setPending(request);
    try {
      await professionalOperations.adjustReceipt(quote.user_id, request);
      onSaved(kind);
    } catch (error) {
      const status = (error as { status?: number } | null)?.status;
      if (status === 400) {
        setPending(undefined);
        setMessage(error instanceof Error ? error.message : 'Revisá los datos del cambio.');
      } else if (status === 403 || status === 404 || status === 409) {
        setBlocked(true);
        setMessage('Volvé al historial y revisá el cobro actualizado antes de continuar.');
      } else {
        setMessage('El cambio todavía no se confirmó. Podés reintentar el mismo cambio.');
      }
      onRefresh();
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return <ProjectQuoteSheet title={voiding ? 'Anular cobro' : 'Corregir cobro'} busy={busy} close={onBack}>
    <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{title}</Text>
      <View style={[styles.card, styles.row, styles.undated]}>
        <Text style={ui.muted}>Cobro del {cashReceiptDisplayDate(receipt.date)}</Text>
        <Text style={styles.amount}>{money(receipt.amount)}</Text>
      </View>
      {voiding ? <Text style={ui.text}>El cobro quedará como anulado en el historial y se descontará del total cobrado.</Text> : <>
        <Field label="Importe corregido" keyboardType="decimal-pad" inputMode="decimal" maxLength={18}
          editable={!busy && !pending} value={amount} onChangeText={setAmount} />
        <Field label="Fecha del cobro" keyboardType="numbers-and-punctuation" maxLength={10}
          editable={!busy && !pending} value={date} onChangeText={setDate} />
      </>}
      {resultingBalance !== null && resultingBalance >= 0 ? <View style={[styles.card, styles.row, styles.preview]}>
        <Text style={ui.muted}>Saldo pendiente después del cambio</Text>
        <Text style={styles.amount}>{money(resultingBalance)}</Text>
      </View> : null}
      <Notice text={message} />
    </ScrollView>
    <Action title={pending && !blocked ? 'Reintentar el mismo cambio' : voiding ? 'Confirmar anulación' : 'Guardar corrección'}
      icon={voiding ? 'close-circle-outline' : 'checkmark'} primary busy={busy} disabled={blocked} onPress={() => void save()} />
    <Action title="Volver al historial" disabled={busy} onPress={onBack} />
  </ProjectQuoteSheet>;
}

const styles = StyleSheet.create({
  heading: { gap: 3 },
  title: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 17 },
  scroll: { flexShrink: 1 },
  content: { gap: 8, paddingBottom: 8 },
  card: { padding: 12, borderRadius: LAYOUT.controlRadius, borderWidth: 1,
    borderColor: COLORS.border, backgroundColor: COLORS.card, gap: 8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  date: { flexShrink: 1 },
  amount: { fontFamily: FONTS.title, fontSize: 15, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  undated: { backgroundColor: COLORS.accentSoft },
  preview: { backgroundColor: '#EDF6F0' },
  feedback: { fontFamily: FONTS.subtitle, fontSize: 12, color: '#176347' },
  voidedAmount: { textDecorationLine: 'line-through', color: COLORS.textSecondary },
  voidLabel: { fontFamily: FONTS.subtitle, color: '#8C2A38', fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  action: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', gap: 6, alignItems: 'center',
    paddingHorizontal: 12, backgroundColor: COLORS.accentSoft, borderRadius: LAYOUT.controlRadius },
  voidAction: { backgroundColor: '#FBE7E9' },
});
