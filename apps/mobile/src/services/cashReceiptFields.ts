import { parsePriceInput } from '../utils/number';
import { calendarDay, operationId } from './professionalOperationFields';

type CashQuote = {
  status?: string | null;
  total_amount?: number | null;
  paid_amount?: number | null;
  archived_at?: string | null;
  deleted_at?: string | null;
};
export type CashReceiptRequest = {
  request_id: string;
  quote_id: string;
  amount: number;
  expected_paid_amount: number;
  received_on: string;
};
export type CashReceiptAdjustment = {
  request_id: string;
  quote_id: string;
  receipt_id: string;
  expected_revision: number;
} & ({ kind: 'void' } | { kind: 'correct'; amount: number; received_on: string });

const collectable = new Set(['approved', 'scheduled', 'in_progress', 'completed']);
export const cashReceiptCents = (value: unknown) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 99999999.99) return null;
  const cents = Math.round(value * 100);
  return Math.abs(cents - value * 100) < 0.00001 ? cents : null;
};
export const cashReceiptAmount = (input: string) => {
  const cents = cashReceiptCents(parsePriceInput(input));
  return cents !== null && cents > 0 ? cents : null;
};
export const isCashCollectable = (quote: CashQuote) =>
  !quote.archived_at && !quote.deleted_at && collectable.has(quote.status ?? '');
export const cashReceiptBalance = (quote: CashQuote) => {
  if (!isCashCollectable(quote)) return null;
  const total = cashReceiptCents(quote.total_amount), paid = cashReceiptCents(quote.paid_amount);
  return total !== null && paid !== null && total > paid ? { paid, remaining: total - paid } : null;
};
export function cashReceiptToday(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Argentina/Buenos_Aires',
    day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(entry => entry.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}
export const cashReceiptDisplayDate = (iso: string) => iso.split('-').reverse().join('/');
export function cashReceiptDate(input: string, today: string) {
  const parts = /^(\d{2})\/(\d{2})\/(20\d{2})$/.exec(input.trim());
  const date = parts ? `${parts[3]}-${parts[2]}-${parts[1]}` : '';
  return calendarDay(date) && date <= today ? date : null;
}
export function validCashReceipt(value: unknown): value is CashReceiptRequest {
  const request = value as Partial<CashReceiptRequest> | null;
  return Boolean(request && operationId(request.request_id) && operationId(request.quote_id)
    && (cashReceiptCents(request.amount) ?? 0) > 0 && cashReceiptCents(request.expected_paid_amount) !== null
    && typeof request.received_on === 'string' && request.received_on.startsWith('20') && calendarDay(request.received_on));
}

export function validCashReceiptAdjustment(request: CashReceiptAdjustment) {
  return operationId(request.request_id) && operationId(request.quote_id) && operationId(request.receipt_id)
    && Number.isInteger(request.expected_revision) && request.expected_revision >= 0 && request.expected_revision <= 999999999
    && (request.kind === 'void' || request.kind === 'correct'
      && (cashReceiptCents(request.amount) ?? 0) > 0
      && typeof request.received_on === 'string' && request.received_on.startsWith('20') && calendarDay(request.received_on));
}
