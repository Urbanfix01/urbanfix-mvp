import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';
import { operationMoney } from '../services/professionalOperationFields';
import { professionalOperations } from '../services/professionalOperations';
import {
  cashReceiptAmount, cashReceiptBalance, cashReceiptCents, cashReceiptDate, cashReceiptDisplayDate,
  cashReceiptToday, type CashReceiptRequest,
} from '../services/cashReceiptFields';
import { clearPendingQuoteReceipt, readPendingQuoteReceipt, savePendingQuoteReceipt } from '../services/pendingQuoteReceipts';
import { Action, Field, Notice, TEAL, ui } from './ProjectUI';
import ProjectQuoteSheet from './ProjectQuoteSheet';
import type { ProjectQuoteSummary } from './projectQuoteLinks';

const inputAmount = (amount: number) => amount.toLocaleString('es-AR', { useGrouping: false, maximumFractionDigits: 2 });
const receiptRefused = (error: unknown) => [400, 403, 404, 409].includes((error as { status?: number } | null)?.status ?? 0);

export default function ProjectQuoteReceiptSheet({ quote, title, onClose, onSaved, onRefresh }: {
  quote: ProjectQuoteSummary;
  title: string;
  onClose: () => void;
  onSaved: () => void;
  onRefresh: () => void;
}) {
  const owner = quote.user_id;
  const today = cashReceiptToday();
  const [date, setDate] = useState(() => cashReceiptDisplayDate(today));
  const [amount, setAmount] = useState('');
  const [pending, setPending] = useState<CashReceiptRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [message, setMessage] = useState('');
  const saving = useRef(false);
  useEffect(() => {
    let active = true;
    void readPendingQuoteReceipt(owner, quote.id).then(existing => {
      if (!active || !existing) return;
      setPending(existing);
      setAmount(inputAmount(existing.amount));
      setDate(cashReceiptDisplayDate(existing.received_on));
      setMessage('Hay un cobro pendiente de confirmación. Podés reintentar con estos datos.');
    }).catch(() => {
      if (active) { setBlocked(true); setMessage('No pudimos leer el cobro pendiente. Cerrá y volvé a abrir el formulario.'); }
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [owner, quote.id]);

  const balance = cashReceiptBalance(quote);
  const paid = pending ? cashReceiptCents(pending.expected_paid_amount) : balance?.paid ?? null;
  const total = cashReceiptCents(quote.total_amount);
  const remaining = total !== null && paid !== null ? Math.max(0, total - paid) : null;
  const amountCents = cashReceiptAmount(amount);
  const effectiveDate = cashReceiptDate(date, today);
  const canPreview = amountCents !== null && remaining !== null && amountCents <= remaining;
  const accept = async () => {
    if (saving.current || loading || blocked) return;
    if (!pending && (!balance || !canPreview || !effectiveDate || amountCents === null)) {
      setMessage(!effectiveDate ? 'Ingresá una fecha válida, hasta hoy.' :
        'Ingresá un importe positivo de hasta el saldo pendiente, con hasta dos decimales.');
      return;
    }
    saving.current = true;
    setBusy(true);
    setMessage('');
    try {
      const request = pending ?? await savePendingQuoteReceipt(owner, {
        request_id: randomUUID(), quote_id: quote.id, amount: amountCents! / 100,
        expected_paid_amount: balance!.paid / 100, received_on: effectiveDate!,
      });
      setPending(request);
      setAmount(inputAmount(request.amount));
      setDate(cashReceiptDisplayDate(request.received_on));
      try {
        await professionalOperations.recordReceipt(owner, request);
      } catch (error) {
        if (receiptRefused(error)) {
          await clearPendingQuoteReceipt(owner, request);
          setPending(null);
          setBlocked(true);
          setMessage('Caja rechazó el cobro. Cerrá el formulario y revisá el saldo antes de volver a intentarlo.');
          onRefresh();
        } else {
          setMessage('Todavía no se confirmó el cobro. Reintentá con estos mismos datos.');
          onRefresh();
        }
        return;
      }
      // A retry of a confirmed request returns the original receipt.
      await clearPendingQuoteReceipt(owner, request).catch(() => {});
      onSaved();
    } catch {
      setMessage('No pudimos guardar los datos del intento en este dispositivo. Volvé a intentar.');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  };
  return <ProjectQuoteSheet title="Registrar cobro" busy={busy} close={onClose}>
    <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.content}>
      <Text style={styles.title}>{title}</Text>
      <View style={styles.balance}>
        <View style={styles.valueBox}><Text style={ui.muted}>Cobrado hasta ahora</Text>
          <Text style={styles.value}>{paid === null ? 'Sin confirmar' : operationMoney(paid / 100)}</Text></View>
        <View style={styles.valueBox}><Text style={ui.muted}>Saldo antes del cobro</Text>
          <Text style={styles.value}>{remaining === null ? 'Sin confirmar' : operationMoney(remaining / 100)}</Text></View>
      </View>
      {loading ? <ActivityIndicator accessibilityLabel="Consultando cobro pendiente" color={TEAL} /> : <>
        <Field label="Importe recibido" placeholder="0,00" keyboardType="decimal-pad" inputMode="decimal"
          value={amount} maxLength={18} editable={!busy && !pending && !blocked}
          onChangeText={text => { setAmount(text); setMessage(''); }} />
        {!pending && remaining !== null && remaining > 0 ?
          <Action title="Usar saldo completo" icon="wallet-outline" disabled={busy || blocked}
            onPress={() => { setAmount(inputAmount(remaining / 100)); setMessage(''); }} /> : null}
        <Field label="Fecha del cobro" placeholder="DD/MM/AAAA" keyboardType="numbers-and-punctuation"
          value={date} maxLength={10} editable={!busy && !pending && !blocked}
          onChangeText={text => { setDate(text); setMessage(''); }} />
        {remaining !== null && amountCents !== null && canPreview ? <View style={styles.after}>
          <Text style={ui.muted}>Saldo después del cobro</Text><Text style={styles.value}>{operationMoney((remaining - amountCents) / 100)}</Text>
        </View> : null}
      </>}
      <Notice text={message} />
    </ScrollView>
    <Action title={pending ? 'Reintentar el mismo cobro' : 'Confirmar cobro'} icon="checkmark" primary
      busy={busy} disabled={loading || blocked} onPress={() => void accept()} />
  </ProjectQuoteSheet>;
}

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  content: { gap: 12, paddingBottom: 8 },
  title: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 16 },
  balance: { flexDirection: 'row', gap: 8 },
  valueBox: { flex: 1, minWidth: 0, borderRadius: LAYOUT.controlRadius, padding: 10, gap: 3, backgroundColor: COLORS.accentSoft },
  value: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15 },
  after: { padding: 10, borderRadius: LAYOUT.controlRadius, backgroundColor: '#EDF6F0', gap: 3 },
});
