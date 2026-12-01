import { workflowRequest } from '../api/workflows';
import { publicSupabaseUrl } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { mapCoordinate } from '../utils/mapGeometry';
import {
  cashReceiptCents, validCashReceipt, validCashReceiptAdjustment,
  type CashReceiptAdjustment, type CashReceiptRequest,
} from './cashReceiptFields';

import { operationId, calendarDay, JOB_STATES, offerFields, type OperationRow } from './professionalOperationFields';
export * from './professionalOperationFields';
const invalid = (): never => { throw Error('No pudimos validar los datos de esta cuenta. Actualizá antes de continuar.'); };
const count = (value: unknown) => Number.isSafeInteger(value) && Number(value) >= 0;
const version = (value: unknown) => count(value) && Number(value) > 0;
const texts = (row: OperationRow, keys: string[]) => keys.every(key => row[key] == null || typeof row[key] === 'string');
const amounts = (row: OperationRow, keys: string[]) => keys.every(key => row[key] === null || typeof row[key] === 'number' && Number.isFinite(row[key]) && row[key] >= 0);
const rows = (value: unknown): OperationRow[] => Array.isArray(value) && value.every(row => row && operationId(row.id)) && new Set(value.map(row => row.id)).size === value.length ? value : invalid();
const envelope = (value: OperationRow, owner: string) => { if (value?.ok !== true || value.supabase_user_id !== owner) invalid(); };
const pageResult = (value: OperationRow, page: number, field: string) => {
  if (value.page !== page || value.page_size !== 20 || !count(value.total)) invalid();
  const result = rows(value[field]); if (result.length > 20 || result.length > value.total) invalid(); return result;
};
const proposal = (row: OperationRow | null, owner: string, id: string) => row === null || row && operationId(row.id) && row.request_id === id && row.technician_id === owner && ['submitted', 'accepted', 'rejected'].includes(row.quote_status) && typeof row.response_message === 'string' && amounts(row, ['price_ars', 'visit_eta_hours', 'eta_hours']) && (!row.quote_id || operationId(row.quote_id));
const opportunity = (row: OperationRow, owner: string) => {
  if (!row || !operationId(row.id) || !version(row.version) || !count(row.photo_count) || !texts(row, ['title', 'description', 'category', 'city', 'province', 'status', 'urgency', 'preferred_window']) || typeof row.title !== 'string' || !['marketplace', 'direct'].includes(row.mode) || typeof row.can_offer !== 'boolean' || typeof row.files_allowed !== 'boolean' || !proposal(row.proposal, owner, row.id)) invalid(); return row;
};
const job = (row: OperationRow, owner: string) => { if (!row || !operationId(row.id) || row.assigned_technician_id !== owner || !Object.hasOwn(JOB_STATES, row.status) || !version(row.version) || !texts(row, ['title', 'category', 'city', 'client_name', 'description', 'address', 'client_phone', 'cancellation_reason'])) invalid(); return row; };
const agendaKinds = ['request', 'quote', 'manual'];
const agendaTarget = (row: OperationRow, owner: string) => row && operationId(row.id) && row.owner_id === owner && agendaKinds.includes(row.kind) && typeof row.title === 'string' && version(row.version);
export type OpportunityState = { page: number; view: 'available' | 'sent'; kind: 'all' | 'direct' | 'marketplace'; search: string };
export type AgendaState = { month: string; day: string; timezone: string; page: number; pending_page: number; task_page: number; filter: 'all' | 'active' };
type NewVisit = { id: string; startsAt: string } & (
  { contactId: string; clientName?: never } | { contactId?: never; clientName: string }
);

export function createProfessionalOperations(invoke: typeof workflowRequest = workflowRequest) {
  const call = async (owner: string, name: Parameters<typeof workflowRequest>[1], body: OperationRow) => {
    if (!operationId(owner)) invalid();
    const value = await withStartupDeadline(signal => invoke({ owner }, name, body, signal), { timeout: 22000 });
    if (value?.ok !== true) invalid(); return value as OperationRow;
  };
  const read = async (owner: string, op: string, data: OperationRow = {}) => { const value = await call(owner, 'supabase-technician-data', { ...data, op }); envelope(value, owner); return value; };
  return {
    async home(owner: string, day: string): Promise<OperationRow> {
      if (!calendarDay(day)) invalid(); const value = await read(owner, 'home', { day }), summary = value.summary;
      if (value.day !== day || !Number.isFinite(Date.parse(value.as_of)) || value.profile?.id !== owner || !summary || !['pending', 'overdue', 'today', 'active_jobs', 'unscheduled', 'quotes', 'upcoming', 'notifications', 'unread'].every(key => count(summary[key])) || !amounts(summary, ['receivable', 'collected']) || typeof summary.quote_totals_complete !== 'boolean') invalid();
      for (const [key, column] of [['tasks', 'user_id'], ['jobs', 'assigned_technician_id'], ['quotes', 'user_id'], ['appointments', 'technician_user_id'], ['notifications', 'user_id']]) if (rows(value[key]).some(row => row[column] !== owner)) invalid();
      rows(value.opportunities); if (!summary.quote_totals_complete && (summary.receivable !== null || summary.collected !== null)) invalid(); return { ...value, owner };
    },
    async opportunities(owner: string, state: OpportunityState) {
      const value = await read(owner, 'opportunities', state); if (['view', 'kind', 'search'].some(key => value[key] !== state[key as keyof OpportunityState]) || typeof value.profile_ready !== 'boolean') invalid();
      pageResult(value, state.page, 'requests').forEach(row => opportunity(row, owner)); return { ...value, owner };
    },
    async opportunity(owner: string, id: string) {
      if (!operationId(id)) invalid(); const value = await read(owner, 'opportunity_detail', { request_id: id });
      if (value.request_id !== id || opportunity(value.request, owner).id !== id) invalid(); return { ...value, owner };
    },
    async files(owner: string, id: string) {
      const value = await call(owner, 'request-workflow', { action: 'opportunity_files', data: { request_id: id } }); envelope(value, owner);
      if (value.request_id !== id || rows(value.attachments).length > 8) invalid();
      return value.attachments.map((file: OperationRow) => {
        if (file.request_id !== id || typeof file.file_name !== 'string') invalid(); let signed = '';
        try { const url = new URL(file.signed_url), path = decodeURIComponent(url.pathname); if (url.protocol === 'https:' && url.origin === new URL(publicSupabaseUrl).origin && !url.username && !url.password && path.startsWith('/storage/v1/object/sign/urbanfix-private/') && path.split('/').every(part => !['.', '..'].includes(part)) && url.searchParams.get('token')) signed = url.href; } catch { /* An unavailable file remains disabled. */ }
        return { id: file.id, name: file.file_name, signed_url: signed };
      });
    },
    async offer(owner: string, id: string, fields: OperationRow) {
      if (!operationId(id)) invalid();
      fields = offerFields(fields, fields.price_ars !== null);
      const value = await call(owner, 'request-workflow', { action: 'submit_offer', data: { ...fields, request_id: id } }); envelope(value, owner);
      if (value.request?.id !== id || !value.match || !proposal(value.match, owner, id) || ['message', 'price_ars', 'visit_eta_hours', 'eta_hours'].some(key => (key === 'message' ? value.match.response_message : value.match[key]) !== fields[key]) || fields.price_ars === null && (value.quote || value.match.quote_id)) invalid();
      return { ...value, owner };
    },
    async jobs(owner: string, state: { page: number; status: string; search: string }) {
      const value = await read(owner, 'jobs', { ...state, include_location: true });
      if (value.status !== state.status || value.search !== state.search) invalid();
      const jobs = pageResult(value, state.page, 'jobs').map(row => {
        job(row, owner);
        if (!Object.hasOwn(row, 'work_location')) return row;
        return { ...row, work_location: mapCoordinate(row.work_location?.lat, row.work_location?.lng) };
      });
      return { ...value, jobs, owner };
    },
    async legacyJobLocations(owner: string) {
      const value = await read(owner, 'dashboard');
      const locations = new Map<string, { version: number; point: ReturnType<typeof mapCoordinate> }>();
      for (const row of rows(value.jobs)) {
        if (row.assigned_technician_id === owner && version(row.version)) {
          locations.set(row.id, { version: row.version, point: mapCoordinate(row.location_lat, row.location_lng) });
        }
      }
      return locations;
    },
    async job(owner: string, id: string) {
      if (!operationId(id)) invalid(); const value = await read(owner, 'job_detail', { request_id: id });
      if (value.request_id !== id || job(value.job, owner).id !== id || value.quote && (value.quote.user_id !== owner || value.quote.request_id !== id || !operationId(value.quote.id) || !amounts(value.quote, ['total_amount', 'paid_amount'])) || value.appointment && (value.appointment.technician_user_id !== owner || value.appointment.request_id !== id || !operationId(value.appointment.id))) invalid(); return { ...value, owner };
    },
    async history(owner: string, id: string, page = 1) {
      const value = await read(owner, 'job_history', { request_id: id, page }); if (value.request_id !== id || pageResult(value, page, 'events').some(row => row.request_id !== id || typeof row.label !== 'string')) invalid(); return { ...value, owner };
    },
    async transition(owner: string, row: OperationRow, transition: string) {
      job(row, owner); const next = ({ start_work: 'in_progress', complete_work: 'completed' } as OperationRow)[transition];
      if (!next || transition === 'start_work' && !['selected', 'scheduled'].includes(row.status) || transition === 'complete_work' && row.status !== 'in_progress') invalid();
      const value = await call(owner, 'request-workflow', { action: 'professional_job_status', data: { request_id: row.id, transition, expected_version: row.version } }); envelope(value, owner);
      if (value.request?.id !== row.id || value.request.assigned_technician_id !== owner || value.request.status !== next || !version(value.request.version)) invalid(); return value;
    },
    async agenda(owner: string, state: AgendaState) {
      if (!calendarDay(state.day) || !state.day.startsWith(state.month)) invalid();
      const value = await read(owner, 'agenda', { ...state, include_manual: true });
      if (Object.keys(state).some(key => value[key] !== state[key as keyof AgendaState]) || value.page_size !== 20 || !['total', 'month_total', 'pending_total', 'task_total', 'undated_tasks'].every(key => count(value[key])) || !Array.isArray(value.days) || value.days.length !== 42 || value.days.some((row: OperationRow) => !calendarDay(row.day) || !count(row.events) || !count(row.tasks))) invalid();
      for (const [key, total] of [['events', 'total'], ['pending', 'pending_total'], ['tasks', 'task_total']]) {
        if (!Array.isArray(value[key]) || value[key].length > 20 || value[key].length > value[total] || new Set(value[key].map((row: OperationRow) => `${row.kind || ''}:${row.id}`)).size !== value[key].length) invalid();
      }
      if (value.events.some((row: OperationRow) => !agendaTarget(row, owner) || !Number.isFinite(Date.parse(row.starts_at)) || row.kind === 'request' && !operationId(row.request_id)) || value.pending.some((row: OperationRow) => !agendaTarget(row, owner)) || value.tasks.some((row: OperationRow) => !operationId(row.id) || row.user_id !== owner || row.due_date !== state.day || typeof row.title !== 'string')) invalid(); return { ...value, owner };
    },
    async createVisit(owner: string, visit: NewVisit) {
      const clientName = visit.clientName?.trim() ?? '';
      if (!operationId(visit.id) || !Number.isFinite(Date.parse(visit.startsAt))
        || (visit.contactId !== undefined ? !operationId(visit.contactId) || visit.clientName !== undefined : !clientName || clientName.length > 160)) invalid();
      const value = await call(owner, 'request-workflow', {
        action: 'professional_agenda_create',
        data: {
          visit_id: visit.id, starts_at: visit.startsAt,
          ...(visit.contactId ? { client_contact_id: visit.contactId } : { client_name: clientName }),
        },
      });
      envelope(value, owner);
      if (value.kind !== 'manual' || value.target_id !== visit.id || value.saved?.id !== visit.id
        || Date.parse(value.saved.starts_at) !== Date.parse(visit.startsAt) || value.saved.ends_at !== null) invalid();
      return { startsAt: value.saved.starts_at as string };
    },
    async target(owner: string, kind: string, id: string) {
      if (!operationId(id) || !agendaKinds.includes(kind)) invalid(); const value = await read(owner, 'agenda_target', { kind, target_id: id });
      if (!agendaTarget(value.target, owner) || value.target.id !== id || value.target.kind !== kind || typeof value.target.can_schedule !== 'boolean') invalid(); return { ...value.target, owner };
    },
    async schedule(owner: string, target: OperationRow, dates: OperationRow) {
      if (!agendaTarget(target, owner) || !target.can_schedule) invalid();
      const value = await call(owner, 'request-workflow', { action: 'professional_agenda_save', data: { ...dates, kind: target.kind, target_id: target.id, expected_version: target.version, appointment_id: target.appointment_id || null, expected_updated_at: target.updated_at || null } }); envelope(value, owner);
      if (value.kind !== target.kind || value.target_id !== target.id || !operationId(value.saved?.id) || target.kind !== 'request' && value.saved.id !== target.id || Date.parse(value.saved.starts_at) !== Date.parse(dates.starts_at) || (value.saved.ends_at ? Date.parse(value.saved.ends_at) : null) !== (dates.ends_at ? Date.parse(dates.ends_at) : null)) invalid(); return value;
    },
    async cash(owner: string) {
      const value = await call(owner, 'quote-workflow', { action: 'list_cash', data: {} });
      if (value.owner_id !== owner) invalid(); const quotes = rows(value.quotes), receipts = rows(value.receipts), ids = new Set(quotes.map(row => row.id));
      if (quotes.some(row => row.user_id != null && row.user_id !== owner || !amounts(row, ['total_amount', 'paid_amount'])) || receipts.some(row => !ids.has(row.quote_id) || !calendarDay(row.received_on) || !amounts(row, ['amount']) || !(row.amount > 0))) invalid(); return { ...value, owner };
    },
    async recordReceipt(owner: string, request: CashReceiptRequest) {
      if (!validCashReceipt(request)) invalid();
      const value = await call(owner, 'quote-workflow', { action: 'record_receipt', data: request });
      const { receipt, quote } = value;
      const amount = cashReceiptCents(request.amount)!;
      const received = cashReceiptCents(request.expected_paid_amount)! + amount;
      if (receipt?.id !== request.request_id || receipt.quote_id !== request.quote_id || receipt.user_id !== owner
        || cashReceiptCents(receipt.amount) !== amount || receipt.received_on !== request.received_on
        || cashReceiptCents(receipt.total_paid) !== received || quote?.id !== request.quote_id || quote.user_id !== owner
        || value.already_applied !== true && (cashReceiptCents(quote.paid_amount) ?? -1) < received) invalid();
      return value;
    },
    async adjustReceipt(owner: string, request: CashReceiptAdjustment) {
      if (!validCashReceiptAdjustment(request)) invalid();
      const value = await call(owner, 'quote-workflow', { action: 'adjust_receipt', data: request });
      const change = value.adjustment;
      if (change?.id !== request.request_id || change.quote_id !== request.quote_id
        || change.receipt_id !== request.receipt_id || change.user_id !== owner
        || change.revision !== request.expected_revision + 1
        || (request.kind === 'void' ? change.amount !== null
          : cashReceiptCents(change.amount) !== cashReceiptCents(request.amount) || change.received_on !== request.received_on)) invalid();
      return value;
    },
    async quoteAction(owner: string, id: string, action: 'present_quote' | 'archive_quote' | 'trash_quote' | 'complete_quote') {
      if (!operationId(id) || !['present_quote', 'archive_quote', 'trash_quote', 'complete_quote'].includes(action)) invalid();
      const fresh = await call(owner, 'quote-workflow', { action: 'get_quote', data: { quote_id: id } });
      if (fresh.quote?.id !== id || fresh.quote.user_id !== owner || fresh.quote.deleted_at) invalid();
      if (action === 'complete_quote' && (fresh.quote.request_id || fresh.quote.client_request_id)) throw Error('Actualizá el trabajo vinculado desde Mis trabajos para conservar el estado del cliente.');
      const value = await call(owner, 'quote-workflow', { action: action === 'complete_quote' ? 'update_status' : action, data: { quote_id: id, ...(action === 'complete_quote' ? { status: 'completed' } : {}) } });
      if (value.quote?.id !== id || value.quote.user_id !== owner || action === 'complete_quote' && value.quote.status !== 'completed' || action === 'present_quote' && !['presented', 'sent'].includes(value.quote.status) || action === 'archive_quote' && !value.quote.archived_at || action === 'trash_quote' && !value.quote.deleted_at) invalid(); return value;
    },
  };
}
export const professionalOperations = createProfessionalOperations();
