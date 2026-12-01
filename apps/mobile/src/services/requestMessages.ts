import { workflowRequest } from '../api/workflows';
import { supabase } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { operationId, type OperationRow } from './professionalOperationFields';

export type MessageAudience = 'client' | 'professional';
export type MessageTarget = {
  id?: string;
  request_id?: string;
  technician_user_id?: string;
  subject?: string | null;
};
export type RequestThread = {
  id: string; request_id: string; client_id: string; technician_user_id: string;
  subject?: string | null; status?: string | null; last_message_at?: string | null; last_message_preview?: string | null;
};
export type RequestMessage = {
  id: string; conversation_id: string; sender_id: string; body: string; sender_name?: string | null;
  created_at?: string | null; created_date?: string | null; read_by?: string[] | null;
};
export type MessageCursor = { id: string; created_at: string | null };

const invalid = (): never => { throw new Error('No pudimos confirmar la conversación de esta cuenta.'); };
const threadColumns = 'id,request_id,client_id,technician_user_id,subject,status,last_message_at,last_message_preview';
const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value));
const text = (value: unknown) => value == null || typeof value === 'string';
const pageSize = 20;
const historySize = 50;

function thread(row: OperationRow, owner: string, audience: MessageAudience): RequestThread {
  const member = audience === 'client' ? 'client_id' : 'technician_user_id';
  if (!row || row[member] !== owner || !operationId(row.id) || !operationId(row.request_id)
    || !operationId(row.client_id) || !operationId(row.technician_user_id)
    || ![row.subject, row.status, row.last_message_preview].every(text) || row.last_message_at != null && !date(row.last_message_at)) invalid();
  return row as RequestThread;
}
function message(row: OperationRow, selected: RequestThread): RequestMessage {
  if (!row || !operationId(row.id) || row.conversation_id !== selected.id || typeof row.body !== 'string'
    || ![selected.client_id, selected.technician_user_id].includes(row.sender_id) ||
    ![row.sender_name, row.created_at, row.created_date].every(text) ||
    ['request_id', 'client_id', 'technician_user_id'].some(key => row[key] && row[key] !== selected[key as keyof RequestThread]) ||
    row.read_by != null && (!Array.isArray(row.read_by) || !row.read_by.every(operationId))) invalid();
  return row as RequestMessage;
}
function cursor(value: unknown): value is MessageCursor {
  const candidate = value as MessageCursor | null;
  return !!candidate && operationId(candidate.id) && (candidate.created_at === null || date(candidate.created_at));
}

export function createRequestMessages(audience: MessageAudience, invoke: typeof workflowRequest = workflowRequest) {
  const technician = audience === 'professional';
  const readRoute = technician ? 'supabase-technician-data' : 'supabase-client-data';
  const call = async (owner: string, name: typeof readRoute | 'message-workflow', body: OperationRow) => {
    if (!operationId(owner)) invalid();
    const response = await withStartupDeadline(signal => invoke({ owner }, name, body, signal), { timeout: 22000 });
    if (response?.ok !== true || name !== 'message-workflow' && response.supabase_user_id !== owner) invalid();
    return response as OperationRow;
  };
  return {
    async conversations(owner: string, page = 1) {
      if (!Number.isSafeInteger(page) || page < 1 || page > 10000) invalid();
      const value = await call(owner, readRoute, { op: 'conversations', page });
      if (value.page !== page || value.page_size !== pageSize || !Number.isSafeInteger(value.total) || value.total < 0
        || !Array.isArray(value.conversations) || value.conversations.length > pageSize || value.conversations.length > value.total) invalid();
      const conversations = value.conversations.map((row: OperationRow) => thread(row, owner, audience)) as RequestThread[];
      if (new Set(conversations.map(row => row.id)).size !== conversations.length) invalid();
      return { ...value, conversations, total: value.total as number };
    },
    async messages(owner: string, id: string, before?: MessageCursor) {
      if (!operationId(id) || before && !cursor(before)) invalid();
      const value = await call(owner, readRoute, { op: 'messages', conversation_id: id, page_size: historySize, ...(before ? { before } : {}) });
      const conversation = thread(value.conversation, owner, audience);
      if (conversation.id !== id || !Array.isArray(value.messages) || value.messages.length > historySize
        || value.next_cursor != null && !cursor(value.next_cursor)) invalid();
      const messages = value.messages.map((row: OperationRow) => message(row, conversation)) as RequestMessage[];
      if (new Set(messages.map(row => row.id)).size !== messages.length) invalid();
      return { ...value, conversation, messages, next_cursor: (value.next_cursor ?? null) as MessageCursor | null };
    },
    async findThread(owner: string, target: MessageTarget): Promise<RequestThread | null> {
      const requestId = target.request_id, technicianId = technician ? owner : target.technician_user_id;
      if (!operationId(owner) || !operationId(requestId) || !operationId(technicianId)) invalid();
      return withStartupDeadline(async signal => {
        const check = async () => {
          const { data, error } = await supabase.auth.getSession();
          if (error || data.session?.user.id !== owner) invalid();
        };
        await check();
        let query = supabase.from('conversations').select(threadColumns)
          .eq('request_id', requestId!).eq('technician_user_id', technicianId!);
        if (!technician) query = query.eq('client_id', owner);
        const { data, error } = await query.order('created_at').order('id').limit(1).abortSignal(signal).maybeSingle();
        if (error) throw new Error('No pudimos buscar la conversación de este pedido.');
        await check();
        if (!data) return null;
        const result = thread(data, owner, audience);
        if (result.request_id !== requestId || result.technician_user_id !== technicianId) invalid();
        return result;
      });
    },
    async send(owner: string, target: MessageTarget, data: { message_id: string; body: string }) {
      const body = data.body.trim(), requestId = target.request_id, technicianId = technician ? owner : target.technician_user_id;
      if (!operationId(data.message_id) || !operationId(requestId) || !operationId(technicianId)
        || target.id !== undefined && !operationId(target.id) || !body || body.length > 3000) invalid();
      const response = await call(owner, 'message-workflow', {
        action: 'send_message',
        data: { message_id: data.message_id, body,
          ...(target.id ? { conversation_id: target.id } : { request_id: requestId, technician_user_id: technicianId }) },
      });
      const conversation = thread(response.conversation, owner, audience);
      if (conversation.request_id !== requestId || conversation.technician_user_id !== technicianId
        || target.id && conversation.id !== target.id) invalid();
      if ('client_id' in target && target.client_id && target.client_id !== conversation.client_id) invalid();
      const saved = message(response.message, conversation);
      if (saved.id !== data.message_id || saved.sender_id !== owner || saved.body !== body) invalid();
      return { ...response, conversation, message: saved };
    },
    async markRead(owner: string, id: string, ids: string[]) {
      if (!operationId(id) || ids.length > historySize || !ids.every(operationId)) invalid();
      if (!ids.length) return;
      const response = await call(owner, 'message-workflow', { action: 'mark_read', data: { conversation_id: id, message_ids: ids } });
      if (!Number.isSafeInteger(response.updated_count) || response.updated_count < 0 || response.updated_count > ids.length) invalid();
    },
  };
}

export type RequestMessages = ReturnType<typeof createRequestMessages>;
export const professionalMessages = createRequestMessages('professional');
