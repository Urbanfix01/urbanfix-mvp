import { useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import { observeAppResume } from '../lib/authLifecycle';
import { activityNotices, noticeDestination, validNoticeId } from '../services/notifications';
import { sessionDevices } from '../services/sessionDevices';
import { observeNotificationResponses, observePushTokenChanges, registerForPushNotificationsAsync } from '../utils/notifications';
import { isExpoGoRuntime } from '../utils/runtime';

export default function useDeviceNotifications({ owner, audience, ready, navigate }: {
  owner: string | null; audience: 'tecnico' | 'cliente'; ready: boolean; navigate: (name: string, params?: Record<string, unknown>) => void;
}) {
  const current = useRef({ owner, audience, ready, navigate }); current.current = { owner, audience, ready, navigate };
  const [pending, setPending] = useState<{ owner: string; id: string; responseId: string } | null>(null);
  const consumed = useRef(new Set<string>());
  useEffect(() => {
    setPending(null);
    if (!owner || Platform.OS === 'web') return;
    let active = true, registering = false, retry = false;
    const cleanups: (() => void)[] = [];
    const valid = () => active && current.current.owner === owner;
    const register = async (ask: boolean) => {
      if (!valid()) return;
      if (registering) { retry = true; return; }
      registering = true;
      try {
        const token = await registerForPushNotificationsAsync(valid, ask);
        if (token && valid()) await sessionDevices.register(owner, token, Platform.OS);
        else if (valid() && !isExpoGoRuntime()) await sessionDevices.disable(owner);
      }
      catch { if (valid()) console.warn('No se pudieron registrar los avisos. Podés reintentar desde Notificaciones.'); }
      finally { registering = false; if (retry && valid()) { retry = false; void register(false); } }
    };
    void register(true);
    cleanups.push(observeAppResume(AppState, () => void register(false)));
    const retain = (cleanup: () => void) => { if (valid()) cleanups.push(cleanup); else cleanup(); };
    void observePushTokenChanges(() => void register(false), valid).then(retain).catch(() => {});
    void observeNotificationResponses(response => {
      const data = response.notification.request.content.data;
      const id = data?.notification_id;
      const responseId = response.notification.request.identifier;
      if (valid() && data?.user_id === owner && validNoticeId(id) && !consumed.current.has(responseId)) setPending({ owner, id, responseId });
    }, valid).then(retain).catch(() => {});
    return () => { active = false; cleanups.forEach(cleanup => cleanup()); };
  }, [owner]);

  useEffect(() => {
    if (!pending || !owner || pending.owner !== owner || !ready) return;
    let active = true;
    const valid = () => active && current.current.owner === owner && current.current.ready;
    void activityNotices.get(owner, pending.id).then(row => {
      if (!valid() || consumed.current.has(pending.responseId)) return;
      if (!row) { current.current.navigate('Notificaciones'); return; }
      consumed.current.add(pending.responseId);
      if (consumed.current.size > 50) consumed.current.delete(consumed.current.values().next().value!);
      const destination = noticeDestination(row, current.current.audience);
      current.current.navigate(destination.name, destination.params);
      if (destination.name === 'CommunityChats' && !row.read_at) {
        void activityNotices.markRead(owner, row.id).catch(() => {});
      }
    }).catch(() => { if (valid()) current.current.navigate('Notificaciones'); }).finally(() => { if (valid()) setPending(value => value?.responseId === pending.responseId ? null : value); });
    return () => { active = false; };
  }, [pending, owner, ready]);
}
