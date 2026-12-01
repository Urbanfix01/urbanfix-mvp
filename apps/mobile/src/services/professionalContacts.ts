import { workflowRequest } from '../api/workflows';
import { supabase } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { assertQuoteOwner } from '../offline/quoteReads';
import { operationId } from './professionalOperationFields';

export type ContactFields = { name: string; email: string; phone: string; address: string; notes: string };
export type ProfessionalContact = ContactFields & { id: string; updatedAt: string };
export type ContactQuote = {
  id: string; title: string | null; quote_number: string | null; status: string | null;
  total_amount: number | null; created_at: string; archived_at: string | null;
};
const columns = 'id,technician_user_id,name,email,phone,address,notes,updated_at';
export const contactHistorySize = 15;
const fields = { name: 180, email: 220, phone: 80, address: 300, notes: 1500 } satisfies Record<keyof ContactFields, number>;
const asText = (value: unknown) => typeof value === 'string' ? value : '';
const isDate = (value: unknown): value is string => typeof value === 'string' && Number.isFinite(Date.parse(value));

function contactFromRow(row: Record<string, unknown> | null, owner: string): ProfessionalContact {
  if (!row || row.technician_user_id !== owner || !operationId(row.id) || !asText(row.name).trim() || !isDate(row.updated_at)) {
    throw new Error('No pudimos confirmar el contacto de esta cuenta.');
  }
  return { id: row.id, updatedAt: row.updated_at, name: asText(row.name), email: asText(row.email),
    phone: asText(row.phone), address: asText(row.address), notes: asText(row.notes) };
}

export async function readProfessionalContacts(owner: string, signal?: AbortSignal) {
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(owner);
    const contacts: ProfessionalContact[] = [], seen = new Set<string>();
    let total: number | null = null;
    do {
      const { data, error, count } = await supabase.from('technician_clients').select(columns, { count: 'exact' })
        .eq('technician_user_id', owner).order('name').order('id').range(contacts.length, contacts.length + 99).abortSignal(requestSignal);
      if (error || count === null || !Number.isSafeInteger(count) || count < 0 || total !== null && total !== count || !data) {
        throw new Error('No pudimos consultar todos los contactos. Volvé a actualizar.');
      }
      total = count;
      for (const row of data) {
        const contact = contactFromRow(row, owner);
        if (seen.has(contact.id)) throw new Error('La lista cambió. Volvé a actualizar.');
        seen.add(contact.id);
        contacts.push(contact);
      }
      if (contacts.length > total || contacts.length < total && data.length === 0) throw new Error('El listado quedó incompleto.');
    } while (contacts.length < total);
    await assertQuoteOwner(owner);
    return contacts;
  }, { signal, timeout: 15000 });
}

export async function readContactQuotes(owner: string, contactId: string, page: number, signal?: AbortSignal) {
  if (!operationId(contactId)) throw new Error('Contacto no disponible.');
  return withStartupDeadline(async requestSignal => {
    await assertQuoteOwner(owner);
    const start = (page - 1) * contactHistorySize;
    const { data, count, error } = await supabase.from('quotes')
      .select('id,user_id,client_contact_id,title,quote_number,status,total_amount,archived_at,created_at', { count: 'exact' })
      .eq('user_id', owner).eq('client_contact_id', contactId).is('deleted_at', null)
      .order('created_at', { ascending: false }).order('id').range(start, start + contactHistorySize - 1).abortSignal(requestSignal);
    if (error || count === null || !Number.isSafeInteger(count) || count < 0 || !data || data.length > count ||
      data.some(quote => quote.user_id !== owner || quote.client_contact_id !== contactId || !operationId(quote.id) ||
        !isDate(quote.created_at) || quote.total_amount !== null && (!Number.isFinite(quote.total_amount) || quote.total_amount < 0))) {
      throw new Error('No pudimos confirmar el historial del cliente.');
    }
    await assertQuoteOwner(owner);
    return { rows: data as ContactQuote[], total: count };
  }, { signal });
}

export async function saveProfessionalContact(owner: string, input: ContactFields, contact?: ProfessionalContact) {
  const values = { name: input.name.trim(), email: input.email.trim(), phone: input.phone.trim(),
    address: input.address.trim(), notes: input.notes.trim() };
  if (!values.name || (Object.keys(fields) as (keyof ContactFields)[]).some(key => values[key].length > fields[key])) {
    throw Object.assign(new Error('Completá el nombre y revisá la longitud de los campos.'), { status: 400 });
  }
  if (!contact) {
    const response = await workflowRequest({ owner }, 'quote-workflow', { action: 'save_client', data: values });
    return contactFromRow(response.client, owner);
  }
  return withStartupDeadline(async signal => {
    await assertQuoteOwner(owner);
    const { data, error } = await supabase.from('technician_clients').update({
      name: values.name, email: values.email || null, phone: values.phone || null,
      address: values.address || null, notes: values.notes || null, updated_at: new Date().toISOString(),
    }).eq('technician_user_id', owner).eq('id', contact.id).eq('updated_at', contact.updatedAt).select(columns).abortSignal(signal).maybeSingle();
    if (error) throw new Error(error.code === '23505' ? 'Estos datos ya corresponden a otro contacto tuyo.' : 'No pudimos confirmar el cambio.');
    if (!data) throw Object.assign(new Error('El contacto cambió. Volvé a abrirlo para revisar la versión guardada.'), { status: 409 });
    await assertQuoteOwner(owner);
    return contactFromRow(data, owner);
  });
}
