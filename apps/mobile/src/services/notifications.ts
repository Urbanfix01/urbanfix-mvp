import { supabase } from '../lib/supabase';
import { withStartupDeadline } from '../navigation/accountBoot';
import { runAuthTransition } from '../lib/authTransitions';

export type ActivityNotice = { id: string; user_id: string; title: string; body: string; type: string; data: Record<string, unknown>; created_at: string; read_at: string | null };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const validNoticeId = (id: unknown): id is string => typeof id === 'string' && uuid.test(id);

export function createActivityNotices(client: typeof supabase = supabase, timeout = 12000) {
  const owned = <T,>(owner: string, run: (signal: AbortSignal) => PromiseLike<T>) => withStartupDeadline(async signal => {
    const check = async () => {
      const { data, error } = await runAuthTransition(() => client.auth.getSession());
      if (error || signal.aborted || data.session?.user.id !== owner) throw Error('La sesión cambió. Volvé a abrir tus notificaciones.');
    };
    await check(); const value = await run(signal); await check(); return value;
  }, { timeout });
  const validate = (rows: ActivityNotice[], owner: string) => {
    if (!Array.isArray(rows) || rows.some(row => row.user_id !== owner || !validNoticeId(row.id))) throw Error('No pudimos comprobar las notificaciones de esta cuenta.');
    return rows;
  };
  return {
    list(owner: string, page = 0) {
      if (!Number.isInteger(page) || page < 0) return Promise.reject(Error('Página de actividad inválida.'));
      return owned(owner, async signal => {
        const { data, error } = await client.from('notifications').select('id,user_id,title,body,type,data,read_at,created_at')
          .eq('user_id', owner).order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * 50, page * 50 + 49).abortSignal(signal);
        if (error) throw Error('No pudimos cargar tus notificaciones. Revisá la conexión.');
        return validate(data || [], owner);
      });
    },
    get(owner: string, id: string) {
      if (!validNoticeId(id)) return Promise.reject(Error('Notificación inválida.'));
      return owned(owner, async signal => {
        const { data, error } = await client.from('notifications').select('id,user_id,title,body,type,data,read_at,created_at').eq('user_id', owner).eq('id', id).abortSignal(signal).maybeSingle();
        if (error) throw Error('No pudimos abrir la actividad.');
        return data ? validate([data], owner)[0] : null;
      });
    },
    markRead(owner: string, id?: string) {
      if (id !== undefined && !validNoticeId(id)) return Promise.reject(Error('Notificación inválida.'));
      return owned(owner, async signal => {
        let query = client.from('notifications').update({ read_at: new Date().toISOString() }).eq('user_id', owner).is('read_at', null);
        if (id) query = query.eq('id', id);
        const { error } = await query.abortSignal(signal);
        if (error) throw Error('No pudimos marcar la actividad como leída.');
      });
    },
  };
}
export const activityNotices = createActivityNotices();

export function noticeDestination(row: ActivityNotice, audience: 'tecnico' | 'cliente') {
  const threadId = row.data?.thread_id;
  if (audience === 'tecnico' && row.type === 'community_message_received' && validNoticeId(threadId)) {
    return { name: 'CommunityChats', params: { threadId } };
  }
  const conversationId = row.data?.conversation_id;
  if (row.type === 'message_received' && validNoticeId(conversationId)) return { name: 'RequestMessages', params: { conversationId } };
  const id = row.data?.quote_id;
  if (audience === 'tecnico' && validNoticeId(id) && ['quote_approved', 'quote_rejected', 'quote_presented'].includes(row.type)) return { name: 'JobDetail', params: { jobId: id } };
  return { name: 'Notificaciones', params: { notificationId: row.id } };
}
