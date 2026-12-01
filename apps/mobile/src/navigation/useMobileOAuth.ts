import { useEffect, useSyncExternalStore } from 'react';
import { Linking, Platform } from 'react-native';
import { isMobileOAuthCallback, mobileOAuth } from '../lib/mobileOAuth';

export function useMobileOAuth() {
  const snapshot = useSyncExternalStore(mobileOAuth.subscribe, mobileOAuth.getSnapshot, mobileOAuth.getSnapshot);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let active = true;
    let receivedWarmCallback = false;
    const receive = async (url: string) => {
      if (!active || !isMobileOAuthCallback(url)) return;
      try { await mobileOAuth.complete(url); } catch { /* controller owns generic messages */ }
    };
    const subscription = Linking.addEventListener('url', ({ url }) => {
      if (!active || !isMobileOAuthCallback(url)) return;
      receivedWarmCallback = true;
      void receive(url);
    });
    void Linking.getInitialURL().then(url => {
      // A newer native callback takes precedence over a delayed launch URL.
      if (url && !receivedWarmCallback) void receive(url);
    }).catch(() => {});
    return () => {
      active = false;
      subscription.remove();
      // Unmount is not browser cancellation; the durable attempt must survive.
    };
  }, []);

  return { ...snapshot, dismiss: mobileOAuth.dismiss };
}

export default useMobileOAuth;
