import type { QuoteListItem } from '../offline/quoteReads';
import type { OperationRow } from './professionalOperationFields';
import { calendarDay, operationDay } from './professionalOperationFields';
import { isApproved, isPending } from '../utils/status';
import { quoteTaxRate } from '../utils/quoteReuse';

const cents = (value: number) => Math.round(value * 100);
const known = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;
export const operationApproved = (status?: string | null) => isApproved(status) || ['scheduled', 'in_progress'].includes(String(status || '').toLowerCase().trim());
export function professionalFinancials(quotes: QuoteListItem[], cash: OperationRow | null, now = new Date()) {
  const active = quotes.filter(row => !row.deleted_at && !row.archived_at);
  const sum = (values: unknown[]) => values.some(value => !known(value)) ? null : values.reduce<number>((total, value) => total + cents(value as number), 0) / 100;
  const pending = active.filter(row => isPending(row.status)), approved = active.filter(row => operationApproved(row.status));
  const month = operationDay(now).slice(0, 7);
  const receipts: OperationRow[] = cash?.receipts || [];
  const cashQuotes: OperationRow[] = cash?.quotes || [];
  const paidByQuote = new Map<string, number>();
  for (const row of receipts) {
    if (!known(row.amount) || !calendarDay(row.received_on)) throw Error('El historial de cobros no es válido.');
    paidByQuote.set(row.quote_id, (paidByQuote.get(row.quote_id) || 0) + cents(row.amount));
  }
  let undated = 0, unknownPaid = 0;
  for (const quote of cashQuotes) {
    if (!known(quote.paid_amount)) { unknownPaid++; continue; }
    const remainder = cents(quote.paid_amount) - (paidByQuote.get(quote.id) || 0);
    if (remainder < 0) throw Error('El acumulado de cobros cambió. Actualizá el resumen.');
    undated += remainder;
    if (quote.status === 'paid' && quote.paid_amount === 0 && Number(quote.total_amount) > 0) unknownPaid++;
  }
  const received = cash ? sum(receipts.filter(row => row.received_on.startsWith(month)).map(row => row.amount)) : null;
  return { pendingAmount: sum(pending.map(row => row.total_amount)), approvedAmount: sum(approved.map(row => row.total_amount)),
    totalAmount: sum([...pending, ...approved].map(row => row.total_amount)), paidAmount: received, undated: cash ? undated / 100 : null, unknownPaid,
    // Dated receipts are separate events, never a second quote or a made-up paid_at.
    receipts, cashAvailable: cash !== null };
}

export function quoteBreakdown(quote: OperationRow) {
  const items: OperationRow[] = Array.isArray(quote.quote_items) ? quote.quote_items : [];
  const subtotal = known(quote.subtotal_amount) ? quote.subtotal_amount : items.length && items.every(item => known(item.unit_price) && known(item.quantity)) ? items.reduce((total, item) => total + cents(item.unit_price * item.quantity), 0) / 100 : null;
  const discountPercent = known(quote.discount_percent) && quote.discount_percent <= 100 ? quote.discount_percent : 0;
  const discountAmount = known(quote.discount_amount) ? quote.discount_amount : subtotal === null ? null : Math.round(subtotal * discountPercent) / 100;
  const tax = known(quote.tax_amount) ? quote.tax_amount : subtotal === null || discountAmount === null || !known(quote.tax_rate) ? null : Math.round((subtotal - discountAmount) * quoteTaxRate(quote) * 100) / 100;
  return { subtotal, discountPercent, discountAmount, tax, total: known(quote.total_amount) ? quote.total_amount : null };
}
