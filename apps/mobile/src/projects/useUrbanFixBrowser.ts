import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform } from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import { PUBLIC_WEB_URL } from '../utils/config';
import { observeAppResume } from '../lib/authLifecycle';

type BrowserOpening = { opened: boolean; returned: boolean };

export function useUrbanFixBrowser() {
  const [error, setError] = useState('');
  const [opening, setOpening] = useState('');
  const mounted = useRef(true);
  const pending = useRef<BrowserOpening | null>(null);
  const finish = useCallback((request: BrowserOpening) => {
    if (pending.current !== request) return;
    pending.current = null;
    if (mounted.current) setOpening('');
  }, []);
  useEffect(() => {
    mounted.current = true;
    const stop = Platform.OS === 'android' ? observeAppResume(AppState, () => {
      const request = pending.current;
      if (!request) return;
      request.returned = true;
      if (request.opened) finish(request);
    }) : undefined;
    return () => { stop?.(); mounted.current = false; pending.current = null; };
  }, [finish]);

  const open = async (path: string) => {
    if (pending.current) return;
    const request: BrowserOpening = { opened: false, returned: false };
    pending.current = request;
    setError('');
    setOpening(path);
    try {
      const result = await WebBrowser.openBrowserAsync(PUBLIC_WEB_URL + path);
      // Android resolves on launch. iOS waits for dismissal.
      request.opened = Platform.OS === 'android' && result.type === 'opened';
    } catch {
      if (mounted.current && pending.current === request) setError('No se pudo abrir UrbanFix Web. Volvé a intentar.');
    } finally {
      if (!request.opened || request.returned) finish(request);
    }
  };

  return { open, opening, error };
}
