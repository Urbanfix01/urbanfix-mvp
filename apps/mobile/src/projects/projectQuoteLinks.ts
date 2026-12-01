import { supabase } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { assertQuoteOwner } from '../offline/quoteReads';
import { calendarDay, operationId } from '../services/professionalOperationFields';
import { cashReceiptCents } from '../services/cashReceiptFields';
import type { ProjectMeta } from './projectWorkspace';

export type ProjectQuoteSummary = {
  id: string;
  user_id: string;
  title: string | null;
  quote_number: string | null;
  client_name: string | null;
  status: string | null;
  total_amount: number | null;
  paid_amount?: number | null;
  archived_at: string | null;
  deleted_at: string | null;
};
export type ProjectQuoteLink = { quote: ProjectQuoteSummary; linkedAt: string };
export type ProjectQuoteReceipt = {
  id: string; date: string; amount: number; accumulated: number;
  baseline: number | null; revision: number; voided: boolean;
};
export type ProjectQuoteTotals = {
  linked_count: number;
  quoted: number | null;
  approved: number | null;
  collected: number | null;
  outstanding: number | null;
};

const validQuote = (value: unknown, owner: string): value is ProjectQuoteSummary => {
  const quote = value as ProjectQuoteSummary | undefined;
  return Boolean(quote && operationId(quote.id) && quote.user_id === owner && quote.deleted_at == null
    && [quote.title, quote.quote_number, quote.client_name, quote.status].every(field => field == null || typeof field === 'string')
    && [quote.total_amount, quote.paid_amount].every(amount => amount == null || Number.isFinite(amount) && amount >= 0));
};

export const projectQuotesKey = (project: ProjectMeta) =>
  ['project-quotes', project.owner, project.countryCode, project.tool, project.projectKey];
export const projectQuoteTotalsKey = (project: ProjectMeta) => [...projectQuotesKey(project), 'totals'];
export const projectQuoteReceiptsKey = (owner: string, quoteId: string) => ['quote-receipts', owner, quoteId];
export const availableQuotesKey = (owner: string) => ['available-project-quotes', owner];
export const LINK_PAGE_SIZE = 12;
export const AVAILABLE_PAGE_SIZE = 16;
const RECEIPT_PAGE_SIZE = 20;

const linkScope = (project: ProjectMeta) => ({
  owner_user_id: project.owner, country_code: project.countryCode, tool: project.tool, project_key: project.projectKey,
});

export function readProjectQuoteTotals(project: ProjectMeta, signal: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(project.owner);
    const { data, error } = await supabase.rpc('read_project_quote_totals', {
      p_country_code: project.countryCode, p_tool: project.tool, p_project_key: project.projectKey,
    }).abortSignal(requestSignal);
    const totals = data as Partial<ProjectQuoteTotals> | null;
    const known = (value: unknown) => value === null || typeof value === 'number' && Number.isFinite(value) && value >= 0;
    if (error || !totals || typeof totals.linked_count !== 'number' || !Number.isSafeInteger(totals.linked_count)
      || totals.linked_count < 0 || ![totals.quoted, totals.approved, totals.collected, totals.outstanding].every(known)) {
      throw new Error('No pudimos confirmar el resumen de importes.');
    }
    await assertQuoteOwner(project.owner);
    return totals as ProjectQuoteTotals;
  }, { signal });
}

export function readProjectQuoteLinks(project: ProjectMeta, offset: number, signal: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(project.owner);
    const { data, error } = await supabase.from('project_quote_links')
      .select('quote_id, created_at, quote:quotes!inner(id,user_id,title,quote_number,client_name,status,total_amount,paid_amount,archived_at,deleted_at)')
      .match(linkScope(project)).eq('quote.user_id', project.owner).is('quote.deleted_at', null)
      .order('created_at', { ascending: false }).order('quote_id', { ascending: false })
      .range(offset, offset + LINK_PAGE_SIZE - 1).abortSignal(requestSignal);
    if (error || !data) throw new Error('No pudimos consultar los presupuestos vinculados.');
    const links = data.map(row => {
      const quote: unknown = row.quote;
      if (!validQuote(quote, project.owner) || quote.id !== row.quote_id || typeof row.created_at !== 'string'
        || !Number.isFinite(Date.parse(row.created_at))) throw new Error('No pudimos confirmar los presupuestos de este proyecto.');
      return { quote, linkedAt: row.created_at };
    });
    await assertQuoteOwner(project.owner);
    return links;
  }, { signal });
}

export function readProjectQuoteReceipts(owner: string, quoteId: string, offset: number, signal: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(owner);
    const columns = 'id, user_id, quote_id, received_on, amount, total_paid';
    const read = <Fields extends string>(table: string, fields: Fields) => supabase.from(table)
      .select(fields, { count: 'exact' }).eq('user_id', owner).eq('quote_id', quoteId)
      .order('received_on', { ascending: false }).order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + RECEIPT_PAGE_SIZE - 1).abortSignal(requestSignal);
    let { data, error, count } = await read('professional_cash_effective_receipts', `${columns}, baseline_amount, revision, voided`);
    const canAdjust = !['PGRST205', '42P01'].includes(error?.code ?? '');
    if (!canAdjust) {
      const original = await read('professional_cash_receipts', columns);
      ({ error, count } = original);
      data = original.data?.map(row => ({ ...row, baseline_amount: null, revision: 0, voided: false })) ?? null;
    }
    if (error || !data || count === null || !Number.isSafeInteger(count) || count < 0) {
      throw new Error('No pudimos cargar el historial de cobros.');
    }
    const end = offset + data.length;
    if (data.length ? end > count : offset < count) throw new Error('El historial cambió. Actualizá para consultar los cobros.');
    const receipts = data.map((row): ProjectQuoteReceipt => {
      const amount = cashReceiptCents(row.amount), accumulated = cashReceiptCents(row.total_paid);
      const baseline = cashReceiptCents(row.baseline_amount);
      if (row.user_id !== owner || row.quote_id !== quoteId || !operationId(row.id) || !calendarDay(row.received_on)
        || amount === null || amount <= 0 || accumulated === null || typeof row.voided !== 'boolean'
        || !Number.isSafeInteger(row.revision) || row.revision < 0
        || (row.revision > 0 ? baseline === null : row.baseline_amount !== null || row.voided || accumulated < amount)) {
        throw new Error('No pudimos confirmar los cobros de este presupuesto.');
      }
      return { id: row.id, date: row.received_on, amount, accumulated, baseline, revision: row.revision, voided: row.voided };
    });
    if (new Set(receipts.map(receipt => receipt.id)).size !== receipts.length) {
      throw new Error('El historial cambió. Actualizá para consultar los cobros.');
    }
    await assertQuoteOwner(owner);
    return { receipts, canAdjust, nextOffset: end < count ? end : undefined };
  }, { signal });
}

export function readAvailableProjectQuotes(owner: string, search: string, offset: number, signal: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(owner);
    const { data, error } = await supabase.rpc('list_available_project_quotes', { p_search: search, p_offset: offset })
      .abortSignal(requestSignal);
    if (error || !Array.isArray(data) || data.some(quote => !validQuote(quote, owner))) {
      throw new Error('No pudimos consultar los presupuestos disponibles.');
    }
    await assertQuoteOwner(owner);
    const quotes = data as ProjectQuoteSummary[];
    return { quotes: quotes.slice(0, AVAILABLE_PAGE_SIZE), more: quotes.length > AVAILABLE_PAGE_SIZE };
  }, { signal });
}

export function linkProjectQuote(project: ProjectMeta, quoteId: string) {
  return withStartupDeadline(async signal => {
    await assertQuoteOwner(project.owner);
    const scope = { ...linkScope(project), quote_id: quoteId };
    const { data, error } = await supabase.from('project_quote_links').insert(scope).select('quote_id').abortSignal(signal).single();
    if (error?.code === '23505') {
      const existing = await supabase.from('project_quote_links').select('quote_id').match(scope).abortSignal(signal).maybeSingle();
      if (existing.error) throw new Error('No se pudo confirmar el vínculo. Volvé a intentar.');
      if (!existing.data) throw new Error('El presupuesto ya está vinculado a otro proyecto.');
    } else if (error || data?.quote_id !== quoteId) {
      throw new Error('No se pudo confirmar el vínculo. Volvé a intentar.');
    }
    await assertQuoteOwner(project.owner);
  });
}

export function unlinkProjectQuote(project: ProjectMeta, link: ProjectQuoteLink) {
  return withStartupDeadline(async signal => {
    await assertQuoteOwner(project.owner);
    // Include the original timestamp so a stale confirmation cannot remove a replacement link.
    const scope = { ...linkScope(project), quote_id: link.quote.id };
    const { data, error } = await supabase.from('project_quote_links').delete()
      .match({ ...scope, created_at: link.linkedAt }).select('quote_id').abortSignal(signal).maybeSingle();
    if (error) throw new Error('No se pudo quitar el vínculo. Volvé a intentar.');
    if (!data) {
      const current = await supabase.from('project_quote_links').select('quote_id').match(scope).abortSignal(signal).maybeSingle();
      if (current.error) throw new Error('No se pudo confirmar el cambio. Volvé a intentar.');
      if (current.data) throw new Error('El vínculo cambió. Cerrá este aviso y volvé a abrirlo desde la ficha.');
    }
    await assertQuoteOwner(project.owner);
  });
}
