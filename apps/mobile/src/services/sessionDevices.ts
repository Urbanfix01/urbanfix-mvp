import AsyncStorage from '@react-native-async-storage/async-storage';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { runAuthTransition } from '../lib/authTransitions';
import { withStartupDeadline } from '../navigation/accountBoot';

type Ports = { client: Pick<SupabaseClient, 'auth' | 'from'>; storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'>; timeoutMs?: number; transition?: typeof runAuthTransition };
const storageKey = (owner: string) => `urbanfix:push-device:v1:${encodeURIComponent(owner)}`;

export function createSessionDevices({ client, storage, timeoutMs = 12000, transition = runAuthTransition }: Ports) {
  let queue: Promise<unknown> = Promise.resolve();
  const serial = <T,>(work: () => Promise<T>) => {
    const task = queue.then(work); queue = task.catch(() => undefined); return task;
  };
  const currentOwner = (withinTransition = false) => {
    const read = async () => {
      // getSession may refresh and persist credentials. Keep the actual SDK
      // operation ordered even when its caller has stopped waiting for it.
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      return data.session?.user.id || null;
    };
    return withinTransition ? read() : transition(read);
  };
  const checkActive = (signal: AbortSignal) => { if (signal.aborted) throw new Error('La operación venció. Volvé a intentar.'); };
  const assertOwner = async (owner: string | null, signal: AbortSignal, withinTransition = false) => {
    checkActive(signal);
    const actual = await currentOwner(withinTransition); checkActive(signal);
    if (actual !== owner) throw new Error('La sesión cambió. Volvé a abrir tu perfil antes de salir.');
  };
  const bounded = <T,>(work: (signal: AbortSignal) => Promise<T>) => withStartupDeadline(work, { timeout: timeoutMs });
  return {
    register(owner: string, token: string, platform: string) {
      return serial(() => bounded(async signal => {
        if (!owner || !token || await currentOwner() !== owner) return false;
        checkActive(signal);
        const previousRaw = await storage.getItem(storageKey(owner));
        await assertOwner(owner, signal);
        if (previousRaw) {
          let previous: {owner?: string; token?: string};
          try { previous = JSON.parse(previousRaw); } catch { throw Error('No pudimos comprobar los avisos del dispositivo.'); }
          if (previous.owner !== owner || !previous.token) throw Error('No pudimos comprobar los avisos de esta cuenta.');
          if (previous.token !== token) {
            const {error} = await client.from('device_tokens').delete().eq('user_id',owner).eq('expo_push_token',previous.token).abortSignal(signal);
            await assertOwner(owner,signal);
            if (error) throw Error('No pudimos renovar los avisos de esta cuenta. Volvé a intentar.');
          }
        }
        // Remember the exact device before a request whose response may be lost.
        await storage.setItem(storageKey(owner), JSON.stringify({ owner, token }));
        checkActive(signal);
        if (await currentOwner() !== owner) return false;
        checkActive(signal);
        const { error } = await client.from('device_tokens').upsert({
          user_id: owner, expo_push_token: token, platform, updated_at: new Date().toISOString(),
        }, { onConflict: 'expo_push_token' }).abortSignal(signal);
        checkActive(signal);
        if (error) throw new Error('No se pudieron activar los avisos de esta cuenta en el dispositivo.');
        return true;
      }));
    },
    disable(owner: string) {
      return serial(() => bounded(async signal => {
        await assertOwner(owner,signal);
        const raw=await storage.getItem(storageKey(owner)); await assertOwner(owner,signal);
        if (!raw) return;
        let record: {owner?: string;token?: string};
        try { record=JSON.parse(raw); } catch { throw Error('No pudimos comprobar los avisos del dispositivo.'); }
        if(record.owner!==owner || !record.token)throw Error('No pudimos comprobar los avisos de esta cuenta.');
        const {error}=await client.from('device_tokens').delete().eq('user_id',owner).eq('expo_push_token',record.token).abortSignal(signal);
        await assertOwner(owner,signal);
        if(error)throw Error('No pudimos desvincular los avisos de este teléfono. Volvé a intentar.');
        await storage.removeItem(storageKey(owner));
      }));
    },
    signOut(expectedOwner?: string) {
      return serial(async () => {
        const owner = await bounded(async signal => {
          const captured = await currentOwner(); checkActive(signal);
          if (expectedOwner && captured !== expectedOwner) throw new Error('La sesión cambió. Volvé a abrir tu perfil antes de salir.');
          if (captured) {
            const raw = await storage.getItem(storageKey(captured));
            await assertOwner(captured, signal);
            if (raw) {
              let record: { owner?: string; token?: string };
              try { record = JSON.parse(raw); } catch { throw new Error('No pudimos comprobar los avisos del dispositivo. Volvé a intentar.'); }
              if (record.owner !== captured || !record.token) throw new Error('No pudimos comprobar los avisos de esta cuenta.');
              const { error } = await client.from('device_tokens').delete().eq('user_id', captured).eq('expo_push_token', record.token).abortSignal(signal);
              await assertOwner(captured, signal);
              if (error) throw new Error('No pudimos desvincular los avisos. Revisá la conexión y volvé a intentar salir.');
            }
          }
          return captured;
        });
        return transition(async () => {
          await bounded(signal => assertOwner(owner, signal, true));
          const { error } = await client.auth.signOut({ scope: 'local' });
          if (error) throw new Error('No pudimos cerrar la sesión. Revisá la conexión y volvé a intentar.');
          await bounded(async signal => {
            await assertOwner(null, signal, true);
            if (owner) await storage.removeItem(storageKey(owner));
          });
        });
      });
    },
  };
}

export const sessionDevices = createSessionDevices({ client: supabase, storage: AsyncStorage });
