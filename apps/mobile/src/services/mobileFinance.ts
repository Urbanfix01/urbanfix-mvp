import { supabase } from '../lib/supabase';
import { runAuthTransition } from '../lib/authTransitions';
import { withStartupDeadline } from '../navigation/accountBoot';
import { assertQuoteOwner } from '../offline/quoteReads';
import { cashReceiptToday } from './cashReceiptFields';
import { calendarDay, operationId, type OperationRow } from './professionalOperationFields';

export const financeEntries = { income: 'Ingreso', expense: 'Gasto', save: 'Aporte a ahorro', withdraw: 'Retiro de ahorro' };
export const financePlans = { debt: 'Deuda', saving: 'Ahorro', income: 'Meta de ingresos', expense_limit: 'Límite de gastos' };
export const financeCategories = { trabajos: 'Trabajos', materiales: 'Materiales', herramientas: 'Herramientas',
  transporte: 'Transporte', servicios: 'Servicios', impuestos: 'Impuestos', personal: 'Personal', otros: 'Otros', deuda: 'Pago de deuda', ahorro: 'Ahorro' };
export type EntryKind = keyof typeof financeEntries;
export type PlanKind = keyof typeof financePlans;
export type Category = keyof typeof financeCategories;
export const expenseCategories: Category[] = ['materiales', 'herramientas', 'transporte', 'servicios', 'impuestos', 'personal', 'otros'];
export type FinanceSection = 'entries' | 'debts' | 'goals' | 'fixed' | 'incomes';
export const financePageSize = 25;
type FinanceEntry = { type: 'entry'; id: string; kind: EntryKind; amount: number; description: string; date: string; category: Category; voided: boolean };
export type FinancePlan = { type: 'plan'; id: string; kind: PlanKind; title: string; target: number; monthly: number;
  progress: number; date: string | null; month: string | null; version: number };
export type FinanceSchedule = { type: 'schedule'; id: string; kind: 'fixed' | 'incomes'; title: string; wanted: number; actual: number;
  category: Category; due: number | null; version: number; debtId: string | null; repetitions: number };
export type FinanceRow = FinanceEntry | FinancePlan | FinanceSchedule;
const monthPattern = /^(20\d{2}|2100)-(0[1-9]|1[0-2])$/;
const sumFields = ['income_cents', 'expense_cents', 'allocated_cents', 'reserved_cents', 'debt_cents', 'fixed_pending_cents'] as const;
const invalid = () => new Error('No pudimos confirmar los datos financieros. Actualizá y volvé a intentar.');
const reject = (message: string) => Object.assign(new Error(message), { definitive: true });
const maxCents = 9000000000000;

const money = new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS' });
export const financeMoney = (cents: number) => money.format(cents / 100);
function cents(value: unknown) {
  if ((typeof value !== 'string' && typeof value !== 'number') || !/^-?\d+$/.test(String(value)) || !Number.isSafeInteger(Number(value))) throw invalid();
  return Number(value);
}
function parseAmount(value: string, allowBlank = false) {
  if (allowBlank && !value.trim()) return 0;
  const parts = /^(\d{1,12})(?:[.,](\d{1,2}))?$/.exec(value.trim());
  if (!parts) throw reject('Ingresá un importe sin separador de miles y con hasta dos decimales.');
  const result = Number(parts[1]) * 100 + Number((parts[2] ?? '').padEnd(2, '0'));
  if (result < (allowBlank ? 0 : 1) || result > maxCents) throw reject('El importe está fuera de rango.');
  return result;
}
function decodeRow(row: OperationRow, section: FinanceSection, month: string): FinanceRow {
  if (!operationId(row?.id)) throw invalid();
  if (section === 'entries') {
    const amount = cents(row.amount_cents);
    if (!Object.hasOwn(financeEntries, row.kind) || !Object.hasOwn(financeCategories, row.category) || amount <= 0 ||
      typeof row.description !== 'string' || !calendarDay(row.occurred_on) || row.occurred_on.slice(0, 7) !== month) throw invalid();
    return { type: 'entry', id: row.id, kind: row.kind, amount, description: row.description, date: row.occurred_on,
      category: row.category, voided: !!row.voided_at };
  }
  if (!Number.isSafeInteger(row.version) || row.version < 1 || typeof row.title !== 'string' || !row.title.trim()) throw invalid();
  if (section === 'fixed' || section === 'incomes') {
    const wanted = cents(row.expected_cents), actual = cents(section === 'fixed' ? row.paid_cents : row.received_cents);
    if (row.month !== month + '-01' || wanted <= 0 || actual < 0 || !Object.hasOwn(financeCategories, row.category) ||
      row.debt_plan_id && !operationId(row.debt_plan_id)) throw invalid();
    return { type: 'schedule', id: row.id, kind: section, title: row.title, wanted, actual, category: row.category,
      due: row.due_day ?? null, debtId: row.debt_plan_id ?? null, version: row.version, repetitions: row.repeat_months ?? 1 };
  }
  const target = cents(row.target_cents), progress = cents(row.progress_cents), monthly = cents(row.monthly_cents);
  if (!Object.hasOwn(financePlans, row.kind) || (section === 'debts') !== (row.kind === 'debt') || target <= 0 || progress < 0 || monthly < 0 ||
    row.target_date != null && !calendarDay(row.target_date) || row.target_month != null && !/^(20\d{2}|2100)-(0[1-9]|1[0-2])-01$/.test(row.target_month)) throw invalid();
  return { type: 'plan', id: row.id, kind: row.kind, title: row.title, target, monthly, progress,
    date: row.target_date ?? null, month: row.target_month?.slice(0, 7) ?? null, version: row.version };
}

function financeError(error: { code?: string; message?: string }) {
  if (['42501', '23503', '23505', '23514', '22023', '40001'].includes(error.code ?? '')) return reject(
    error.code === '40001' ? 'El registro cambió. Actualizá los datos antes de editarlo.' :
      error.code === '23503' ? 'Hay movimientos vinculados a este registro.' : error.message || 'Revisá los datos ingresados.');
  if (['PGRST202', 'PGRST205', '42P01', '42883'].includes(error.code ?? '')) return reject('Finanzas no está disponible en esta conexión.');
  return new Error('No pudimos confirmar la operación. Revisá la conexión.');
}
async function request(owner: string, name: string, values: Record<string, unknown>, signal?: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(owner);
    const { data, error } = await supabase.rpc(name, values).abortSignal(requestSignal);
    if (error) throw financeError(error);
    await assertQuoteOwner(owner);
    return data;
  }, { signal });
}
export async function readMobileFinance(owner: string, month: string, section: FinanceSection, page: number, signal?: AbortSignal) {
  if (!monthPattern.test(month) || !Number.isSafeInteger(page) || page < 0) throw invalid();
  const data = await request(owner, 'finance_snapshot_v4', { p_month: month + '-01', p_section: section, p_page: page }, signal);
  if (data?.version !== 4 || data.currency !== 'ARS' || data.month !== month || data.section !== section || data.page !== page ||
    !Array.isArray(data.rows) || data.rows.length > financePageSize || !Number.isSafeInteger(data.total) || data.total < 0 ||
    data.rows.length && page * financePageSize + data.rows.length > data.total ||
    !data.projection || data.projection.month !== month || !data.cash || data.cash.month !== month) throw invalid();
  const rows = data.rows.map((row: OperationRow) => decodeRow(row, section, month)) as FinanceRow[];
  if (new Set(rows.map(row => row.id)).size !== rows.length) throw invalid();
  const summary = Object.fromEntries(sumFields.map(key => [key, cents(data.summary?.[key])])) as Record<typeof sumFields[number], number>;
  for (const key of ['income_cents', 'expense_cents', 'allocated_cents', 'fixed_pending_cents'] as const) {
    if (summary[key] !== cents(data.projection[key])) throw invalid();
  }
  const pendingIncome = cents(data.projection.income_pending_cents);
  const balance = data.cash.closing_cents === null ? null : cents(data.cash.closing_cents);
  const monthlyBalance = cents(String(BigInt(summary.income_cents) - BigInt(summary.expense_cents) - BigInt(summary.allocated_cents)));
  return { rows, total: Number(data.total), summary, pendingIncome, balance, monthlyBalance };
}

type FinanceMutation = { name: string; id: string; values: Record<string, unknown> };
export function entryMutation(input: {
  id: string; kind: EntryKind; description: string; amount: string; date: string; category: Category;
  plan?: FinancePlan; schedule?: FinanceSchedule; expenseType?: 'unforeseen' | 'other';
}): FinanceMutation {
  const text = input.description.trim();
  const { plan, schedule, kind } = input;
  const planId = plan?.id ?? schedule?.debtId ?? null;
  const category = plan ? plan.kind === 'debt' ? 'deuda' : 'ahorro' : schedule?.category ?? input.category;
  const validCategory = kind === 'income' ? ['trabajos', 'otros'].includes(category)
    : kind === 'expense' ? expenseCategories.includes(category) || category === 'deuda' && !!planId : category === 'ahorro' && !!planId;
  if (!operationId(input.id) || !validCategory || !text || text.length > 200) throw reject('Completá el concepto y la categoría.');
  if (!calendarDay(input.date) || input.date > cashReceiptToday()) throw reject('Indicá la fecha real del movimiento hasta hoy.');
  return { name: 'finance_add_entry_v3', id: input.id, values: { p_id: input.id, p_kind: kind,
    p_amount_cents: parseAmount(input.amount), p_occurred_on: input.date, p_description: text, p_category: category,
    p_plan_id: planId, p_expense_type: kind === 'expense' ? schedule?.kind === 'fixed' ? 'fixed' : input.expenseType || 'other' : 'other',
    p_fixed_cost_id: schedule?.kind === 'fixed' ? schedule.id : null, p_expected_income_id: schedule?.kind === 'incomes' ? schedule.id : null } };
}
export function planMutation(input: { id: string; kind: PlanKind; title: string; amount: string; monthly: string; date: string; month: string; version?: number }): FinanceMutation {
  const title = input.title.trim(), recurring = input.kind === 'income' || input.kind === 'expense_limit';
  if (!operationId(input.id) || !Object.hasOwn(financePlans, input.kind) || !title || title.length > 160 ||
    !monthPattern.test(input.month) || input.date && !calendarDay(input.date)) throw reject('Completá el nombre, el período y la fecha del plan.');
  return { name: 'finance_save_plan', id: input.id, values: { p_id: input.id, p_version: input.version ?? 0, p_values: {
    kind: input.kind, title, target_cents: parseAmount(input.amount), monthly_cents: recurring ? 0 : parseAmount(input.monthly, true),
    target_date: recurring ? null : input.date || null, target_month: recurring ? input.month + '-01' : null,
  } } };
}

export function scheduleMutation(input: { id: string; kind: 'fixed' | 'incomes'; title: string; amount: string;
  month: string; category: Category; due: string; repetitions: string; saved?: FinanceSchedule }): FinanceMutation {
  const title = input.title.trim(), repetitions = Number(input.repetitions);
  const due = input.due.trim() ? Number(input.due) : null;
  const categories = input.kind === 'fixed' ? expenseCategories : ['trabajos', 'otros'];
  const category = input.saved?.category ?? input.category;
  if (!operationId(input.id) || !title || title.length > 160 || !monthPattern.test(input.month) ||
    !(categories.includes(category) || category === 'deuda' && input.saved?.debtId) ||
    due !== null && (!Number.isInteger(due) || due < 1 || due > 31) || !Number.isInteger(repetitions) || repetitions < 1 || repetitions > 24) {
    throw reject('Revisá el nombre, la categoría, el vencimiento y la repetición.');
  }
  const name = input.kind === 'fixed' ? 'finance_save_fixed_series' : 'finance_save_expected_income';
  return { name, id: input.id, values: { p_id: input.id, p_version: input.saved?.version ?? 0, p_values: {
    month: input.month + '-01', title, expected_cents: parseAmount(input.amount), category, due_day: due, repeat_months: repetitions,
    ...(input.kind === 'fixed' ? { debt_plan_id: input.saved?.debtId ?? null } : {}),
  } } };
}
export function runFinanceMutation(owner: string, mutation: FinanceMutation) {
  return runAuthTransition(async () => {
    const data = await request(owner, mutation.name, mutation.values);
    if (data?.id !== mutation.id || data.owner_id !== owner || mutation.name === 'finance_void_entry' && !data.voided_at) throw invalid();
  });
}
export function voidFinanceMovement(owner: string, id: string) {
  return runFinanceMutation(owner, { name: 'finance_void_entry', id, values: { p_id: id } });
}

export function deleteFinancePlan(owner: string, row: FinancePlan | FinanceSchedule) {
  if (!operationId(row.id) || !Number.isSafeInteger(row.version) || row.version < 1) throw invalid();
  const table = row.type === 'plan' ? 'technician_finance_plans'
    : row.kind === 'fixed' ? 'technician_finance_fixed_costs' : 'technician_finance_expected_income';
  return runAuthTransition(() => withStartupDeadline(async signal => {
    await assertQuoteOwner(owner);
    const { data, error } = await supabase.from(table).delete().eq('owner_id', owner)
      .eq('id', row.id).eq('version', row.version).select('id').abortSignal(signal).maybeSingle();
    if (error) throw financeError(error);
    await assertQuoteOwner(owner);
    if (data?.id !== row.id) throw reject('El registro cambió o ya no está disponible. Volvé a actualizar.');
  }));
}
