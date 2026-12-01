import type { Session, User } from '@supabase/supabase-js';

export const normalizedEmail = (value: unknown) => String(value || '').trim().toLowerCase();
export const validEmail = (value: string) => value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
export const strongNewPassword = (value: string) => value.length >= 8 && /[a-z]/.test(value) && /[A-Z]/.test(value) && /\d/.test(value);

export function confirmedAuthUser(session: Session | null | undefined, email?: string): User {
  if (!session?.user?.id || !Number.isFinite(session.expires_at) || session.expires_at! * 1000 <= Date.now()
    || email && normalizedEmail(session.user.email) !== normalizedEmail(email)) {
    throw new Error('No pudimos confirmar el acceso. Volvé a intentar.');
  }
  return session.user;
}

export function authFeedback(error: unknown, fallback = 'No pudimos completar la operación. Volvé a intentar.') {
  const cause = error as { code?: string; status?: number; message?: string; name?: string } | null;
  if (cause?.status === 429 || /rate_limit/.test(cause?.code || '')) return 'Hubo demasiados intentos. Esperá unos minutos y volvé a intentar.';
  if (cause?.code === 'email_not_confirmed') return 'Confirmá tu correo antes de ingresar. Revisá también Spam.';
  if (cause?.code === 'invalid_credentials' || /invalid login credentials/i.test(cause?.message || '')) return 'El correo o la contraseña no son correctos.';
  if (cause?.code === 'weak_password') return 'Usá al menos 8 caracteres, una mayúscula, una minúscula y un número.';
  if (cause?.name === 'AuthRetryableFetchError' || cause?.status === 0 || cause?.code === 'NETWORK_TIMEOUT'
    || cause instanceof TypeError || /network|fetch failed|conexión tardó|timeout/i.test(cause?.message || '')) {
    return 'No pudimos conectar. Revisá Internet y volvé a intentar.';
  }
  return fallback;
}
