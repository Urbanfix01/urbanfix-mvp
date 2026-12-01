import { supabase } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { assertQuoteOwner, fetchOwnedQuote, type QuoteListItem } from '../offline/quoteReads';
import { getStatusLabelEs, getStatusUiKey, normalizeStatus } from '../utils/status';

const manualStatuses = ['draft', 'approved', 'in_progress', 'completed', 'cancelled'] as const;
export type ManualQuoteStatus = (typeof manualStatuses)[number];

type StatusContext = Pick<QuoteListItem, 'status' | 'paid_amount' | 'paid_at' | 'archived_at' | 'deleted_at'> & {
  request_id?: string | null;
  client_request_id?: string | null;
};

export function editableQuoteStatuses(quote: StatusContext): ManualQuoteStatus[] {
  const status = normalizeStatus(quote.status) || 'draft';
  const key = getStatusUiKey(status);
  if (quote.archived_at || quote.deleted_at || quote.request_id || quote.client_request_id
    || quote.paid_at || key === 'paid' || status === 'locked') return [];

  return manualStatuses.filter(next =>
    next !== status && next !== key && (next !== 'draft' || !(Number(quote.paid_amount) > 0)));
}

export async function changeOwnedQuoteStatus(
  owner: string,
  quoteId: string,
  expectedStatus: string | null,
  nextStatus: ManualQuoteStatus,
) {
  return withStartupDeadline(async signal => {
    await assertQuoteOwner(owner);
    const quote = await fetchOwnedQuote(owner, quoteId, signal);
    const previous = normalizeStatus(quote.status);
    if (previous !== normalizeStatus(expectedStatus)
      || !editableQuoteStatuses(quote).includes(nextStatus)) {
      throw new Error('El presupuesto cambió. Actualizá antes de elegir otro estado.');
    }

    // Preserve the displayed value when the database groups older statuses in its audit trail.
    const note = previous === 'pending' || previous === 'rejected'
      ? `Cambio manual desde la app. Estado anterior en el listado: ${getStatusLabelEs(previous)}.`
      : 'Cambio manual desde la app.';

    // This overload locks the quote and records its status change in the same transaction.
    await assertQuoteOwner(owner);
    const { data, error } = await supabase.rpc('update_quote_status', {
      quote_id: quoteId,
      next_status: nextStatus,
      mode: 'manual',
      note,
    }).abortSignal(signal).single<{ id: string; user_id: string; status: string }>();

    if (error || data?.id !== quoteId || data.user_id !== owner || data.status !== nextStatus) {
      throw new Error('No se confirmó el cambio de estado. Actualizá el presupuesto y revisá su historial.');
    }
    await assertQuoteOwner(owner);
  });
}
