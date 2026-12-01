import type { SupabaseClient, User } from '@supabase/supabase-js';
import { createRecoveryAuth } from '../lib/supabase';
import { getWebApiUrl } from '../utils/config';

export const RECOVERY_COOLDOWN_MS = 60_000;
export const RECOVERY_REQUEST_FEEDBACK = 'Si existe una cuenta asociada y se puede procesar la solicitud, podrás recibir instrucciones de recuperación. Revisá tu bandeja de entrada y spam.';
export const RECOVERY_PASSWORD_HINT = 'Usá al menos 8 caracteres, una mayúscula, una minúscula y un número.';

export type RecoveryAuth = { auth: SupabaseClient['auth']; dispose: () => void };
export type RecoveryAuthFactory = () => RecoveryAuth;
export type RecoveryFeedback = Readonly<{
  kind: 'validation' | 'code' | 'expired' | 'identity' | 'connection' | 'rate-limit' | 'service' | 'unconfirmed';
  message: string;
}>;
export type RecoverySnapshot = Readonly<{
  step: 'email' | 'code' | 'password' | 'confirmed';
  email: string;
  busy: 'request' | 'verify' | 'update' | null;
  error: RecoveryFeedback | null;
  message: string;
  resendAvailableAt: number;
  verifiedUntil: number | null;
}>;

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const expired: RecoveryFeedback = { kind: 'expired', message: 'La recuperación venció. Solicitá un código nuevo para continuar.' };
const identityError: RecoveryFeedback = { kind: 'identity', message: 'No pudimos validar esta recuperación para el correo indicado. Solicitá un código nuevo.' };
const unconfirmed: RecoveryFeedback = { kind: 'unconfirmed', message: 'No pudimos confirmar el cambio. Probá ingresar con la contraseña elegida o iniciá una nueva recuperación.' };
const hidesAccountExistence = (error: unknown) => ['user_not_found', 'email_not_found'].includes(
  (error as { code?: string } | null)?.code ?? ''
);

export function validateRecoveryPassword(password: string, confirmation: string): RecoveryFeedback | null {
  if (password !== confirmation) return { kind: 'validation', message: 'Las contraseñas no coinciden.' };
  if (password.length < 8 || !/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return { kind: 'validation', message: RECOVERY_PASSWORD_HINT };
  }
  return null;
}

// Only classified feedback reaches the UI; SDK messages may contain account details.
function feedback(error: unknown, phase: 'request' | 'verify' | 'update'): RecoveryFeedback {
  const value = (error || {}) as { status?: number; code?: string; name?: string };
  if (value.status === 429 || ['over_request_rate_limit', 'over_email_send_rate_limit'].includes(value.code || '')) {
    return { kind: 'rate-limit', message: 'Demasiados intentos. Esperá unos minutos antes de volver a intentar.' };
  }
  if (phase === 'update' && value.code === 'same_password') return { kind: 'validation', message: 'Elegí una contraseña diferente de la anterior.' };
  if (phase === 'update' && value.code === 'weak_password') return { kind: 'validation', message: RECOVERY_PASSWORD_HINT };
  if (phase === 'verify' && ['otp_expired', 'otp_disabled', 'validation_failed'].includes(value.code || '')) {
    return { kind: 'code', message: 'El código no es válido o venció. Revisalo o solicitá uno nuevo.' };
  }
  if (value.status === 401 || ['session_not_found', 'refresh_token_not_found', 'refresh_token_already_used', 'bad_jwt'].includes(value.code || '')) return expired;
  if (error instanceof TypeError || value.status === 0 || value.status === 408 || ['AuthRetryableFetchError', 'AbortError', 'TimeoutError'].includes(value.name || '')) {
    return { kind: 'connection', message: phase === 'update' ? `Se interrumpió la conexión. ${unconfirmed.message}` : 'No pudimos conectar. Revisá tu conexión e intentá de nuevo.' };
  }
  return { kind: 'service', message: phase === 'request' ? 'No pudimos procesar la solicitud. Intentá nuevamente en unos minutos.' : phase === 'verify' ? 'No pudimos verificar el código. Revisalo o solicitá uno nuevo.' : unconfirmed.message };
}

/** The injected factory must return a NEW RAM-only implicit client on every call.
 * It owns fetch deadlines/abort and cleanup. Never pass the principal auth client.
 * No session, OTP or password is exposed through snapshots or persisted here.
 */
export function createPasswordRecovery(options: { createRecoveryAuth?: RecoveryAuthFactory; now?: () => number } = {}) {
  const makeAuth = options.createRecoveryAuth ?? createRecoveryAuth;
  const now = options.now ?? Date.now;
  let client: RecoveryAuth | null = null;
  let authorization: { id: string; email: string; expiresAt: number } | null = null;
  let requested = false;
  let generation = 0;
  let disposed = false;
  let state: RecoverySnapshot = Object.freeze({ step: 'email', email: '', busy: null, error: null, message: '', resendAvailableAt: 0, verifiedUntil: null });
  const listeners = new Set<() => void>();

  const publish = (patch: Partial<RecoverySnapshot>) => {
    state = Object.freeze({ ...state, ...patch, ...(patch.error ? { error: Object.freeze({ ...patch.error }) } : {}) });
    listeners.forEach(listener => listener());
  };
  const clearClient = () => {
    const previous = client;
    client = null;
    authorization = null;
    // Disposal is local only: never signOut(), which could revoke other sessions.
    previous?.dispose();
  };
  const invalidate = () => {
    generation++;
    requested = false;
    clearClient();
  };
  const current = (attempt: number) => !disposed && generation === attempt;
  const matches = (user: User | null | undefined, email: string, id?: string) => Boolean(
    user && typeof user.id === 'string' && user.id.trim() && user.is_anonymous !== true &&
    typeof user.email === 'string' && normalizeEmail(user.email) === email && (!id || user.id === id)
  );
  const resetWith = (error: RecoveryFeedback) => {
    invalidate();
    publish({ step: 'email', busy: null, verifiedUntil: null, message: '', error });
  };
  const checkExpiry = () => {
    if (!disposed && state.busy !== 'update' && authorization && now() >= authorization.expiresAt) resetWith(expired);
  };
  const acceptRequest = () => {
    // This records our own attempt, not the existence of an account or email delivery.
    requested = true;
    publish({ step: 'code', busy: null, error: null, message: RECOVERY_REQUEST_FEEDBACK });
  };

  return {
    getSnapshot: () => state,
    subscribe(listener: () => void) {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    checkExpiry,
    async request(emailInput: string): Promise<boolean> {
      if (disposed || state.busy === 'request' || state.busy === 'update' || state.step === 'confirmed') return false;
      const email = normalizeEmail(emailInput);
      if (email.length > 320 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        publish({ error: { kind: 'validation', message: 'Ingresá un correo válido.' } });
        return false;
      }
      if (now() < state.resendAvailableAt) {
        publish({ error: { kind: 'rate-limit', message: 'Esperá 60 segundos entre solicitudes de recuperación.' } });
        return false;
      }
      // Resending replaces even an in-flight verification. Its late session is discarded.
      invalidate();
      const attempt = generation;
      publish({ step: 'email', email, busy: 'request', error: null, message: '', verifiedUntil: null, resendAvailableAt: now() + RECOVERY_COOLDOWN_MS });
      try {
        const isolated = makeAuth();
        client = isolated;
        const result = await isolated.auth.resetPasswordForEmail(email, { redirectTo: getWebApiUrl('/reset-password') });
        if (!current(attempt)) return false;
        if (result.error && !hidesAccountExistence(result.error)) throw result.error;
        acceptRequest();
        return true;
      } catch (error) {
        if (!current(attempt)) return false;
        clearClient();
        if (hidesAccountExistence(error)) { acceptRequest(); return true; }
        const problem = feedback(error, 'request');
        publish({ busy: null, error: problem, ...(problem.kind === 'rate-limit' ? { resendAvailableAt: Math.max(state.resendAvailableAt, now() + RECOVERY_COOLDOWN_MS) } : {}) });
        return false;
      }
    },
    async verify(tokenInput: string): Promise<boolean> {
      if (disposed || state.busy || !requested || state.step !== 'code') return false;
      const token = tokenInput.trim();
      if (!/^\d{6,10}$/.test(token)) {
        publish({ error: { kind: 'validation', message: 'Ingresá el código numérico de 6 a 10 dígitos del correo.' } });
        return false;
      }
      const attempt = ++generation;
      publish({ busy: 'verify', error: null });
      try {
        const isolated = client ?? makeAuth();
        client = isolated;
        const { data, error } = await isolated.auth.verifyOtp({ email: state.email, token, type: 'recovery' });
        if (!current(attempt)) return false;
        if (error) throw error;
        const session = data?.session;
        if (!session || !matches(data?.user, state.email) || !matches(session.user, state.email, data.user!.id) ||
          typeof session.access_token !== 'string' || !session.access_token.trim() ||
          typeof session.refresh_token !== 'string' || !session.refresh_token.trim()) {
          resetWith(identityError);
          return false;
        }
        const expiresAt = typeof session.expires_at === 'number' ? session.expires_at * 1000 : NaN;
        if (!Number.isFinite(expiresAt) || expiresAt <= now()) {
          resetWith(expired);
          return false;
        }
        authorization = { id: data.user!.id, email: state.email, expiresAt };
        publish({ step: 'password', busy: null, verifiedUntil: expiresAt, message: '', error: null });
        return true;
      } catch (error) {
        if (!current(attempt)) return false;
        // A failed SDK verification must not leave a usable session behind.
        clearClient();
        publish({ busy: null, verifiedUntil: null, error: feedback(error, 'verify') });
        return false;
      }
    },
    async update(password: string, confirmation: string): Promise<boolean> {
      if (disposed || state.busy || state.step !== 'password') return false;
      if (!requested || !client || !authorization || now() >= authorization.expiresAt) {
        resetWith(expired);
        return false;
      }
      const invalid = validateRecoveryPassword(password, confirmation);
      if (invalid) { publish({ error: invalid }); return false; }
      const expected = authorization;
      const isolated = client;
      const attempt = ++generation;
      publish({ busy: 'update', error: null, message: '' });
      try {
        const { data, error } = await isolated.auth.updateUser({ password });
        if (!current(attempt)) return false;
        if (error) throw error;
        if (!matches(data?.user, expected.email, expected.id)) {
          resetWith(unconfirmed);
          return false;
        }
        invalidate();
        publish({ step: 'confirmed', email: '', busy: null, verifiedUntil: null, error: null, message: 'El servidor confirmó el cambio de contraseña. Ya podés iniciar sesión.' });
        return true;
      } catch (error) {
        if (!current(attempt)) return false;
        const problem = feedback(error, 'update');
        // Only explicit validation/rate-limit failures permit a manual correction.
        // An ambiguous mutation result requires a fresh recovery, never a retry loop.
        if ((problem.kind === 'validation' || problem.kind === 'rate-limit') && now() < expected.expiresAt) {
          publish({ busy: null, error: problem });
        } else resetWith(problem);
        return false;
      }
    },
    cancel(): boolean {
      if (disposed || state.busy === 'update') return false;
      invalidate();
      publish({ step: 'email', email: '', busy: null, error: null, message: '', verifiedUntil: null });
      return true;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      invalidate();
      listeners.clear();
      state = Object.freeze({ step: 'email', email: '', busy: null, error: null, message: '', resendAvailableAt: 0, verifiedUntil: null });
    },
  };
}

export type PasswordRecovery = ReturnType<typeof createPasswordRecovery>;
