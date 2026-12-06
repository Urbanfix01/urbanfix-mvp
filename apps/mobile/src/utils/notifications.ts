import { AppState, Platform } from 'react-native';
import Constants from 'expo-constants';
import type * as ExpoNotifications from 'expo-notifications';
import { isExpoGoRuntime as isExpoGo } from './runtime';
import { withStartupDeadline } from '../navigation/accountBoot';

type NotificationsModule = typeof ExpoNotifications;

let notificationsLoader: Promise<NotificationsModule> | null = null;
let notificationHandlerReady = false;
const presented = new Set<string>();
const COMMUNITY_CHANNEL = 'community-chats';
const isChatNotice = (data?: Record<string, unknown>) => data?.notification_type === 'community_message_received';
export const isAndroidNotificationPreview = () => Platform.OS === 'android' && Constants.expoConfig?.scheme === 'urbanfix-preview';

const getNotificationsAsync = async (): Promise<NotificationsModule | null> => {
  if (isExpoGo()) {
    return null;
  }

  notificationsLoader ??= import('expo-notifications').catch(error => { notificationsLoader = null; throw error; });
  const Notifications = await notificationsLoader;

  if (!notificationHandlerReady) {
    Notifications.setNotificationHandler({
      handleNotification: async notification => {
        const data = notification.request.content.data;
        const key = data?.user_id && data?.notification_id ? `${data.user_id}:${data.notification_id}` : null;
        const duplicate = Boolean(key && presented.has(key));
        if (key) { presented.add(key); if (presented.size > 100) presented.delete(presented.values().next().value!); }
        const chat = isChatNotice(data);
        return { shouldShowAlert: !duplicate, shouldShowBanner: !duplicate, shouldShowList: !duplicate, shouldPlaySound: chat && !duplicate, shouldSetBadge: false };
      },
    });
    notificationHandlerReady = true;
  }

  return Notifications;
};

export const ensureAndroidChannel = async () => {
  if (Platform.OS !== 'android') return;
  const Notifications = await getNotificationsAsync();
  if (!Notifications) return;

  await Notifications.setNotificationChannelAsync('default', {
    name: 'Default',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
};

export const registerForPushNotificationsAsync = async (current = () => true, requestPermission = true): Promise<string | null> => {
  if (isExpoGo() || !current()) return null;
  return withStartupDeadline(async signal => {
    const active = () => current() && !signal.aborted;
    const Notifications = await getNotificationsAsync();
    if (!Notifications || !active()) return null;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId || Constants.easConfig?.projectId;
    if (!projectId) throw Error('Falta identificar el proyecto de avisos de UrbanFix.');
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', { name: 'UrbanFix', importance: Notifications.AndroidImportance.DEFAULT });
      if (!active()) return null;
      await Notifications.setNotificationChannelAsync(COMMUNITY_CHANNEL, {
        name: 'Mensajes de colegas', importance: Notifications.AndroidImportance.HIGH,
        sound: 'default', lockscreenVisibility: Notifications.AndroidNotificationVisibility.PRIVATE,
      });
      if (!active()) return null;
    }
    let permission = await Notifications.getPermissionsAsync();
    const allowed = (value: ExpoNotifications.NotificationPermissionsStatus) => value.status === 'granted' ||
      (Platform.OS === 'ios' && value.ios?.status !== undefined && [
        Notifications.IosAuthorizationStatus.AUTHORIZED,
        Notifications.IosAuthorizationStatus.PROVISIONAL,
        Notifications.IosAuthorizationStatus.EPHEMERAL,
      ].includes(value.ios.status));
    if (!active()) return null;
    if (!allowed(permission) && requestPermission && permission.canAskAgain !== false) {
      permission = await Notifications.requestPermissionsAsync();
      if (!active()) return null;
    }
    if (!allowed(permission)) return null;
    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    if (!/^((Exponent|Expo)PushToken)\[[A-Za-z0-9_-]{10,200}\]$/.test(token.data || '')) {
      throw Error('No pudimos comprobar los avisos del teléfono. Volvé a intentar.');
    }
    return active() ? token.data : null;
  });
};

export const observePushTokenChanges = async (onChange: () => void, current = () => true) => {
  if (isExpoGo() || !current()) return () => {};
  const Notifications = await getNotificationsAsync();
  if (!Notifications || !current()) return () => {};
  const listener = Notifications.addPushTokenListener(() => { if (current()) onChange(); });
  return () => listener.remove();
};

export const observeNotificationResponses = async (onResponse: (response: ExpoNotifications.NotificationResponse) => void, current = () => true) => {
  if (isExpoGo() || !current()) return () => {};
  const Notifications = await getNotificationsAsync();
  if (!Notifications || !current()) return () => {};
  let live = false;
  const listener = Notifications.addNotificationResponseReceivedListener(response => { live = true; if (current()) onResponse(response); });
  void withStartupDeadline(() => Notifications.getLastNotificationResponseAsync()).then(response => {
    if (response && !live && current()) onResponse(response);
  }).catch(() => {});
  return () => listener.remove();
};

export const showLocalNotification = async (title: string, body: string, current = () => true, data: Record<string, string> = {}) => {
  // Background alerts come from FCM/APNs. A realtime echo must not schedule a
  // second system notification while the app is moving to the background.
  if (!current() || AppState.currentState !== 'active') return;
  const Notifications = await getNotificationsAsync();
  if (!Notifications || !current() || AppState.currentState !== 'active') return;

  await Notifications.scheduleNotificationAsync({
    content: { title, body, data },
    trigger: Platform.OS === 'android' && isChatNotice(data) ? { channelId: COMMUNITY_CHANNEL } : null,
  });
};
