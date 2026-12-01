import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session, User } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { supabase } from './supabase';
import { runAuthTransition } from './authTransitions';
import {
  beginAudienceSignIn,
  cancelAudienceSignIn,
  setStoredAudience,
  type MobileAudience,
} from '../utils/audience';

export const MOBILE_OAUTH_ATTEMPT_KEY = 'urbanfix.mobile.oauth.attempt.v1';
export const MOBILE_OAUTH_TTL_MS = 10 * 60 * 1000;

export type MobileOAuthSnapshot = Readonly<{
  status: 'idle' | 'processing' | 'error';
  message: string;
}>;
export type MobileOAuthResult = { user: User } | null;

/** Only these ports may touch storage/auth. The SDK owns its PKCE verifier. */
export interface MobileOAuthPorts {
  storage: {
    getItem(key: string): Promise<string | null>;
    setItem(key: string, value: string): Promise<void>;
    removeItem(key: string): Promise<void>;
  };
  auth: {
    getSession?(): Promise<{ data: { session: Session | null }; error: unknown }>;
    exchangeCodeForSession(code: string): Promise<{
      data: { session: Session | null } | null;
      error: unknown;
    }>;
  };
  beginAudienceSignIn(audience: MobileAudience): void | Promise<void>;
  setStoredAudience(audience: MobileAudience, owner: string): void | Promise<void>;
  cancelAudienceSignIn(): void | Promise<void>;
  transition?: typeof runAuthTransition;
  now?: () => number;
  createId?: () => string;
}

type Attempt = {
  id: string;
  audience: MobileAudience;
  redirectTo: string;
  startedAt: number;
  consumed: boolean;
};
type Run = { id?: string; cancelled: boolean; cancelIds: Set<string> };
type Payload = { code: string } | { error: true };
type RecentSuccess = {
  id: string;
  url: string;
  result: { user: User } | null;
  completedAt: number;
  validUntil: number;
};

const IDLE: MobileOAuthSnapshot = Object.freeze({ status: 'idle', message: '' });
const FAILURE = 'No se pudo confirmar el acceso con Google. Volvé a intentarlo.';
const EXPIRED = 'El intento de acceso venció. Volvé a iniciar el acceso con Google.';
const DENIED = 'El acceso con Google no se completó. Podés volver a intentarlo.';
const validAudience = (value: unknown): value is MobileAudience => value === 'cliente' || value === 'tecnico';

function callbackURL(raw: string): URL | null {
  if (typeof raw !== 'string' || raw.length > 4096 || /[\u0000-\u0020\u007f\\]/.test(raw)) return null;
  try {
    const url = new URL(raw);
    if (!['urbanfix:', 'urbanfix-preview:'].includes(url.protocol)
      || url.hostname !== 'auth' || url.pathname !== '/callback' || url.username || url.password) return null;
    // Compare the unparsed endpoint too: URL normalization must not admit dot
    // segments, encoded paths, empty userinfo, or a different authority spelling.
    if (raw.split(/[?#]/, 1)[0] !== `${url.protocol}//${url.host}${url.pathname}`) return null;
    return url;
  } catch { return null; }
}

/** Route discriminator only; complete still validates the persisted endpoint/payload. */
export const isMobileOAuthCallback = (url: string): boolean => callbackURL(url) !== null;

function payloadOf(raw: string, url: URL): Payload | null {
  if (raw.includes('#') || /%(?![\da-f]{2})/i.test(raw)) return null;
  const seen = new Set<string>();
  for (const [key] of url.searchParams) {
    if (seen.has(key) || !['code', 'error', 'error_code', 'error_description'].includes(key)) return null;
    seen.add(key);
  }
  const code = url.searchParams.get('code');
  if (code !== null) return seen.size === 1 && code.length > 0 && !/\s|[\u0000-\u001f\u007f]/.test(code) ? { code } : null;
  const error = url.searchParams.get('error');
  return error?.trim() ? { error: true } : null;
}

function restoredAttempt(raw: string): Attempt | null {
  try {
    const value = JSON.parse(raw);
    if (!value || Array.isArray(value) || Object.keys(value).sort().join(',') !== 'audience,consumed,id,redirectTo,startedAt'
      || typeof value.id !== 'string' || !value.id.trim() || value.id.length > 128
      || !validAudience(value.audience) || typeof value.redirectTo !== 'string'
      || !callbackURL(value.redirectTo) || /[?#]/.test(value.redirectTo)
      || typeof value.startedAt !== 'number' || !Number.isFinite(value.startedAt) || value.startedAt < 0
      || typeof value.consumed !== 'boolean') return null;
    return value as Attempt;
  } catch { return null; }
}

function confirmedSession(session: Session | null | undefined, now: number): session is Session {
  return Boolean(session && session.user && typeof session.user.id === 'string' && session.user.id.trim()
    && typeof session.expires_at === 'number' && Number.isFinite(session.expires_at) && session.expires_at * 1000 > now);
}

/** One controller per JS runtime. A new controller can recover the same storage after process death. */
export function createMobileOAuthController(ports: MobileOAuthPorts) {
  const transition = ports.transition ?? (<T,>(operation: () => Promise<T>) => operation());
  const now = ports.now ?? Date.now;
  const createId = ports.createId ?? randomUUID;
  const listeners = new Set<() => void>();
  const flights = new Map<string, { run: Run; promise: Promise<MobileOAuthResult> }>();
  let snapshot = IDLE;
  let attempt: Attempt | null = null;
  let hydrated = false;
  let audienceOwner: string | null = null;
  // One bounded RAM-only receipt. After invalidation, keep just its URL as a
  // tombstone so a delayed browser result cannot consume the next attempt.
  let recentSuccess: RecentSuccess | null = null;
  let mutations: Promise<unknown> = Promise.resolve();
  let exchanges: Promise<unknown> = Promise.resolve();

  function publish(status: MobileOAuthSnapshot['status'], message = '') {
    if (snapshot.status === status && snapshot.message === message) return;
    snapshot = status === 'idle' ? IDLE : Object.freeze({ status, message });
    for (const listener of listeners) {
      // A view disappearing or a faulty subscriber must not lose an auth result.
      try { void Promise.resolve(listener()).catch(() => {}); } catch { /* isolated subscriber */ }
    }
  }

  function mutate<T>(work: () => Promise<T>): Promise<T> {
    const result = mutations.then(work);
    mutations = result.then(() => {}, () => {});
    return result;
  }

  async function hydrate() {
    if (hydrated) return;
    const raw = await ports.storage.getItem(MOBILE_OAUTH_ATTEMPT_KEY);
    const restored = raw === null ? null : restoredAttempt(raw);
    if (raw !== null && !restored) await ports.storage.removeItem(MOBILE_OAUTH_ATTEMPT_KEY);
    attempt = restored;
    hydrated = true;
  }

  const live = (run: Run) => !run.cancelled && Boolean(run.id && attempt?.id === run.id && !run.cancelIds.has(run.id));

  async function disarm(id: string) {
    if (audienceOwner !== id) return;
    audienceOwner = null;
    await ports.cancelAudienceSignIn();
  }

  async function release(id: string) {
    if (attempt?.id !== id) return;
    // Keep ownership until removal finishes; all storage changes use this queue.
    await disarm(id);
    await ports.storage.removeItem(MOBILE_OAUTH_ATTEMPT_KEY);
    attempt = null;
  }

  async function fail(run: Run, message = FAILURE): Promise<null> {
    return mutate(async () => {
      if (run.cancelled || (run.id && !live(run))) return null;
      if (run.id) {
        try { await release(run.id); } catch { /* fail closed, never retry the SDK here */ }
      }
      if (!run.cancelled) publish('error', message);
      return null;
    });
  }

  async function begin(audience: MobileAudience, redirectTo: string): Promise<{ id: string }> {
    if (!validAudience(audience) || !callbackURL(redirectTo) || /[?#]/.test(redirectTo)) throw new Error(FAILURE);
    if (recentSuccess) recentSuccess.result = null;
    // Invalidate already-received callbacks before waiting for slow storage.
    for (const { run } of flights.values()) run.cancelled = true;
    const disarming = audienceOwner ? disarm(audienceOwner) : Promise.resolve();
    void disarming.catch(() => {});
    return mutate(async () => {
      try {
        await disarming;
        await hydrate();
        if (attempt) await release(attempt.id);
        const id = createId();
        if (typeof id !== 'string' || !id.trim() || id.length > 128) throw new Error(FAILURE);
        const next: Attempt = { id, audience, redirectTo, startedAt: now(), consumed: false };
        await ports.storage.setItem(MOBILE_OAUTH_ATTEMPT_KEY, JSON.stringify(next));
        attempt = next;
        publish('idle');
        return { id };
      } catch {
        publish('error', FAILURE);
        throw new Error(FAILURE);
      }
    });
  }

  // Deliberately not async: simultaneous Root/browser deliveries get the exact
  // same Promise, including while the first storage read is still pending.
  function complete(raw: string): Promise<MobileOAuthResult> {
    const url = callbackURL(raw);
    if (!url) return Promise.resolve(null);
    const existing = flights.get(raw);
    if (existing) return existing.promise;
    if (recentSuccess?.url === raw) {
      const time = now();
      if (time < recentSuccess.completedAt || time >= recentSuccess.validUntil) recentSuccess.result = null;
      // Sequential Root -> browser delivery is an acknowledgement of the same
      // validated session, never another exchange or a storage/session lookup.
      return Promise.resolve(recentSuccess.result);
    }
    const run: Run = { cancelled: false, cancelIds: new Set() };
    const payload = payloadOf(raw, url);
    const promise = exchanges.then(async (): Promise<MobileOAuthResult> => {
      try {
        const ready = await mutate(async () => {
          await hydrate();
          if (!attempt || run.cancelled) return false;
          run.id = attempt.id;
          if (!live(run)) return false;
          const expected = new URL(attempt.redirectTo);
          if (url.protocol !== expected.protocol || url.hostname !== expected.hostname
            || url.port !== expected.port || url.pathname !== expected.pathname) return false;
          // A restored consumed attempt is a replay, including after its TTL.
          // Stay silent: main may already have restored the SDK's valid session.
          if (attempt.consumed) return false;
          if (now() < attempt.startedAt || now() - attempt.startedAt >= MOBILE_OAUTH_TTL_MS) {
            await release(run.id);
            publish('error', EXPIRED);
            return false;
          }
          if (!payload) { publish('error', FAILURE); return false; }
          publish('processing');
          if ('error' in payload) {
            await release(run.id);
            if (!run.cancelled) publish('error', DENIED);
            return false;
          }
          attempt = { ...attempt, consumed: true };
          // Commit the tombstone BEFORE arming the observer or invoking the SDK.
          await ports.storage.setItem(MOBILE_OAUTH_ATTEMPT_KEY, JSON.stringify(attempt));
          return live(run);
        });
        if (!ready || !live(run) || !payload || !('code' in payload)) return null;
        // No SDK calls from onAuthStateChange, nor while holding our mutation
        // queue: cancellation must remain available during a slow exchange.
        return await transition(async () => {
          try {
            if (!live(run)) return null;
            const principal = await ports.auth.getSession?.();
            if (principal?.error) throw principal.error;
            if (principal?.data.session) {
              // Login starts without a principal. A session restored or opened
              // in the meantime wins over this delayed browser callback.
              await mutate(async () => {
                if (!live(run)) return;
                await release(run.id!);
                publish('idle');
              });
              return null;
            }
            const armed = await mutate(async () => {
              if (!live(run)) return false;
              audienceOwner = run.id!;
              await ports.beginAudienceSignIn(attempt!.audience);
              return live(run);
            });
            if (!armed) return null;
            const result = await ports.auth.exchangeCodeForSession(payload.code);
            return await mutate(async () => {
              if (!live(run)) return null;
              const session = result?.data?.session;
              if (result?.error || !confirmedSession(session, now())) {
                await release(run.id!);
                if (!run.cancelled) publish('error', FAILURE);
                return null;
              }
              await ports.setStoredAudience(attempt!.audience, session.user.id);
              if (!live(run)) return null;
              await release(run.id!);
              if (run.cancelled) return null;
              const completedAt = now();
              const confirmed = { user: session.user };
              recentSuccess = {
                id: run.id!, url: raw, result: confirmed, completedAt,
                validUntil: Math.min(completedAt + MOBILE_OAUTH_TTL_MS, session.expires_at! * 1000),
              };
              publish('idle');
              return run.cancelled ? null : confirmed;
            });
          } catch {
            // Clear this attempt's audience before another queued credential
            // transition can arm its own observer intent.
            return fail(run);
          }
        });
      } catch { return fail(run); }
    });
    // Serialize SDK exchanges too: a late old SIGNED_IN must never claim the
    // audience armed for a newer exchange. begin/cancel use a separate queue.
    exchanges = promise.then(() => {}, () => {});
    flights.set(raw, { run, promise });
    void promise.then(() => { flights.delete(raw); }, () => { flights.delete(raw); });
    return promise;
  }

  function cancel(id?: string): Promise<void> {
    if (recentSuccess && (id === undefined || recentSuccess.id === id)) recentSuccess.result = null;
    for (const { run } of flights.values()) {
      if (id === undefined || run.id === id) run.cancelled = true;
      else run.cancelIds.add(id);
    }
    // Clear the main observer's intent synchronously, even when an SDK result
    // is already queued for the next microtask. Storage cleanup can then await.
    const disarming = audienceOwner && (id === undefined || audienceOwner === id)
      ? disarm(audienceOwner) : Promise.resolve();
    void disarming.catch(() => {});
    return mutate(async () => {
      try {
        await disarming;
        await hydrate();
        if (id !== undefined && attempt?.id !== id) return;
        if (attempt) await release(attempt.id);
        publish('idle');
      } catch {
        publish('error', FAILURE);
        throw new Error(FAILURE);
      }
    });
  }

  return {
    begin,
    complete,
    cancel,
    dismiss() { if (snapshot.status === 'error') publish('idle'); },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; },
    getSnapshot: (): MobileOAuthSnapshot => snapshot,
  };
}

// Reuse the main client and its persisted verifier/session. No second auth client.
export const mobileOAuth = createMobileOAuthController({
  storage: AsyncStorage,
  auth: supabase.auth,
  transition: runAuthTransition,
  beginAudienceSignIn,
  setStoredAudience,
  cancelAudienceSignIn,
});
