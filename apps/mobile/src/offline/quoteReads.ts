import { supabase } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { sessionAllowsSavedRead } from './ownedReadCache';

export type QuoteListItem = {
  id: string; user_id: string; created_at: string;
  client_name?: string | null; client_address?: string | null; address?: string | null;
  location_address?: string | null; location_lat?: number | null; location_lng?: number | null;
  total_amount?: number | null; status?: string | null; paid_at?: string | null;
  scheduled_date?: string | null; archived_at?: string | null; deleted_at?: string | null;
  paid_amount?: number | null; completed_at?: string | null; scheduled_start?: string | null; title?: string | null;
};
export const validQuotes = (owner: string) => (value: unknown): value is QuoteListItem[] => Array.isArray(value)
  && new Set(value.map(row => row?.id)).size === value.length
  && value.every(row => row && typeof row.id === 'string' && row.user_id === owner && typeof row.created_at === 'string'
    && (row.status == null || typeof row.status === 'string')
    && ['total_amount', 'paid_amount'].every(key => row[key] == null || typeof row[key] === 'number' && Number.isFinite(row[key]) && row[key] >= 0));

export async function assertQuoteOwner(owner: string) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !sessionAllowsSavedRead(data.session, owner)) throw new Error('Volvé a iniciar sesión para consultar esta cuenta.');
}

export async function fetchOwnedQuotes(owner: string, includeArchived = false, signal?: AbortSignal): Promise<QuoteListItem[]> {
  return withStartupDeadline(async requestSignal => {
    let columns = 'id,user_id,title,client_name,client_address,address,location_address,location_lat,location_lng,total_amount,paid_amount,status,created_at,completed_at,paid_at,scheduled_date,scheduled_start,archived_at,deleted_at';
    for (let attempt = 0; attempt < 3; attempt++) {
      const rows: QuoteListItem[] = [];
      let expectedTotal: number | null = null;
      for (let offset = 0; ;) {
        let query = supabase.from('quotes').select(columns, { count: 'exact' }).eq('user_id', owner).is('deleted_at', null)
          .order('created_at', { ascending: false }).order('id', { ascending: false }).range(offset, offset + 199).abortSignal(requestSignal);
        if (!includeArchived && columns.includes('archived_at')) query = query.is('archived_at', null);
        const { data, error, count } = await query;
        if (error) {
          // Only known absent optional columns allow compatibility retries.
          const missing = ['archived_at', 'paid_at'].find(column => columns.split(',').includes(column)
            && (error.code === '42703' || error.code === 'PGRST204') && error.message.includes(column));
          if (!missing) throw error;
          columns = columns.split(',').filter(column => column !== missing).join(',');
          break;
        }
        if (!validQuotes(owner)(data)) throw new Error('La respuesta no contiene presupuestos válidos de esta cuenta.');
        if (!Number.isSafeInteger(count) || count! < 0 || expectedTotal !== null && expectedTotal !== count) throw Error('El listado cambió o está incompleto. Volvé a actualizar.');
        expectedTotal = count!;
        rows.push(...data);
        if (new Set(rows.map(row => row.id)).size !== rows.length || rows.length > expectedTotal) throw Error('No pudimos confirmar todos los presupuestos sin duplicados.');
        if (rows.length === expectedTotal) return rows;
        if (!data.length) throw Error('La consulta está incompleta. Actualizá antes de usar sus totales.');
        offset += data.length;
      }
    }
    throw new Error('No pudimos consultar los presupuestos de esta cuenta.');
  }, { signal });
}

export async function saveQuoteSchedule(owner: string, jobId: string, date: string) {
  await assertQuoteOwner(owner);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !jobId) throw new Error('Revisá la fecha y el presupuesto.');
  await withStartupDeadline(async signal => {
    const { data, error } = await supabase.from('quotes').update({ scheduled_date: date })
      .eq('id', jobId).eq('user_id', owner).is('deleted_at', null).is('archived_at', null).select('id').abortSignal(signal).single();
    if (error) throw error;
    if (!data?.id) throw new Error('No se confirmó el cambio de fecha.');
    await assertQuoteOwner(owner);
  });
}

export async function fetchOwnedQuote(owner: string, id: string, signal?: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    const { data, error } = await supabase.from('quotes').select('*, quote_items(*)')
      .eq('id', id).eq('user_id', owner).is('deleted_at', null).abortSignal(requestSignal).single();
    if (error) throw error;
    if (!data || data.id !== id || data.user_id !== owner || !Array.isArray(data.quote_items) || data.quote_items.some((item: any) => !item || item.quote_id !== id)) throw Error('No pudimos validar las partidas de este presupuesto.');
    return data;
  }, { signal });
}

export async function fetchQuoteHistory(owner: string, id: string, page = 1) {
  await assertQuoteOwner(owner);
  // Confirm ownership before the secondary table, even when its policies also restrict access.
  await fetchOwnedQuote(owner, id);
  return withStartupDeadline(async signal => {
    const result = await supabase.from('quote_status_history').select('id,quote_id,from_status,to_status,note,created_at', { count: 'exact' })
      .eq('quote_id', id).order('created_at', { ascending: false }).order('id', { ascending: false }).range((page - 1) * 20, page * 20 - 1).abortSignal(signal);
    if (result.error) throw result.error;
    if (!Number.isSafeInteger(result.count) || result.count! < 0 || !Array.isArray(result.data) || result.data.some((row: any) => row.quote_id !== id)) throw Error('No pudimos confirmar el historial del presupuesto.');
    await assertQuoteOwner(owner); return { rows: result.data, total: result.count! };
  });
}
