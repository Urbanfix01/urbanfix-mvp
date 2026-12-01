import { authFeedback } from './authContracts';

export const SIGNUP_CODE_LENGTH = 8;
export const SIGNUP_RESEND_WAIT = 60_000;
export const SIGNUP_PASSWORD_HINT = 'Usá al menos 8 caracteres, una mayúscula, una minúscula y un número.';

export type SignupIssue = {
  field?: 'fullName' | 'email' | 'password' | 'code';
  message: string;
  limited?: boolean;
};

export function signupFeedback(error: unknown, action: 'signup' | 'verify' | 'resend'): SignupIssue {
  const failure = error as { code?: string; status?: number; message?: string } | null;
  const code = failure?.code;
  if (failure?.status === 429 || code?.includes('rate_limit')) {
    return { limited: true, message: 'Hubo demasiados intentos. Esperá unos minutos antes de pedir otro código.' };
  }
  if (action === 'verify' && (code === 'otp_expired' || code === 'validation_failed')) {
    return { field: 'code', message: 'El código es incorrecto o venció. Revisá el último que recibiste o pedí uno nuevo.' };
  }
  if (code === 'weak_password') return { field: 'password', message: SIGNUP_PASSWORD_HINT };
  if (code === 'email_address_invalid' || code === 'email_address_not_authorized') {
    return { field: 'email', message: 'Revisá la dirección. Probá con otro correo si el problema sigue.' };
  }
  if (code === 'user_already_exists' || code === 'email_exists') {
    return { message: 'Si ya te registraste con este correo, ingresá o usá la recuperación de contraseña.' };
  }
  if (code === 'signup_disabled' || code === 'email_provider_disabled') {
    return { message: 'Por el momento el registro por correo está deshabilitado. Probá con Google si está disponible.' };
  }
  if (/smtp|error sending|failed to send|mail server/i.test(failure?.message || '')) {
    return { message: 'UrbanFix no pudo enviar el código. Conservamos tus datos en esta pantalla. Reintentá más tarde o continuá con Google si está disponible.' };
  }
  return { message: authFeedback(error, {
    signup: 'No pudimos completar el registro por correo. Verificá los datos y reintentá. También podés continuar con Google si está disponible.',
    verify: 'No pudimos confirmar el código. Volvé a intentar o pedí otro si venció.',
    resend: 'No pudimos reenviar el código. Volvé a intentar en unos minutos.',
  }[action]) };
}
