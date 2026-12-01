import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import Constants from 'expo-constants';
import { createDeadlineFetch } from './deadlineFetch';

const extra = (Constants.expoConfig?.extra || Constants.manifest2?.extra || {}) as {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
};

const normalizeConfigValue = (value?: string) => String(value || '').trim().replace(/^"|"$/g, '');

const supabaseUrl = normalizeConfigValue(
  process.env.EXPO_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || extra.supabaseUrl
);
const supabaseAnonKey = normalizeConfigValue(
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || extra.supabaseAnonKey
);

const isValidSupabaseUrl = (value?: string) => /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(value || '');

export const hasSupabaseConfig = Boolean(isValidSupabaseUrl(supabaseUrl) && supabaseAnonKey);
export const publicSupabaseUrl = hasSupabaseConfig ? supabaseUrl : '';

export const assertSupabaseConfig = () => {
  if (hasSupabaseConfig) return;

  throw new Error(
    'La app no tiene configurada la conexion segura. Revisa EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_ANON_KEY antes de publicar.'
  );
};

export const supabase = createClient(
  hasSupabaseConfig ? supabaseUrl! : 'https://missing-supabase-config.invalid',
  hasSupabaseConfig ? supabaseAnonKey! : 'missing-supabase-anon-key',
  {
    global: { fetch: createDeadlineFetch((...args) => fetch(...args)) },
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      flowType: 'pkce',
      lock: processLock,
    },
  }
);

// Password recovery must never replace the app account or persist a recovery
// credential in the device's normal authentication storage.
export function createRecoveryAuth() {
  assertSupabaseConfig();
  const values = new Map<string, string>(), controller = new AbortController();
  let disposed = false;
  const client = createClient(supabaseUrl, supabaseAnonKey, {
    global: { fetch: createDeadlineFetch((...args) => fetch(...args), 20_000, controller.signal) },
    auth: {
      persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      flowType: 'implicit', storageKey: `urbanfix-recovery-${Date.now()}-${Math.random().toString(36).slice(2)}`,
      storage: {
        getItem: (key: string) => disposed ? null : values.get(key) || null,
        setItem: (key: string, value: string) => { if (!disposed) values.set(key, value); },
        removeItem: (key: string) => { values.delete(key); },
      },
    },
  });
  return { auth: client.auth, dispose() { disposed = true; controller.abort(); values.clear(); client.auth.stopAutoRefresh(); } };
}
