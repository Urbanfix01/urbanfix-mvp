import type { SupabaseClient, User } from '@supabase/supabase-js';
import { confirmedAuthUser } from './authContracts';
import type { MobileAudience } from '../utils/audience';
import type { runAuthTransition } from './authTransitions';

type BrowserOAuthPorts = {
  origin: string;
  audience: MobileAudience;
  auth: Pick<SupabaseClient['auth'], 'signInWithOAuth' | 'exchangeCodeForSession' | 'getSession'>;
  openSession(url: string, redirectTo: string): Promise<{ type: string; url?: string }>;
  transition: typeof runAuthTransition;
  beginAudienceSignIn(audience: MobileAudience): Promise<void>;
  cancelAudienceSignIn(): void;
  setStoredAudience(audience: MobileAudience, owner: string): Promise<void>;
  active(): boolean;
  now?: () => number;
};

const FAILURE = 'No pudimos confirmar el acceso con Google. Volvé a intentarlo.';
export function browserOAuthRedirect(origin: string): string {
  const url = new URL(origin);
  if (url.origin !== origin || url.username || url.password
    || !(url.protocol === 'https:' || (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) throw new Error(FAILURE);
  return `${origin}/auth/callback`;
}

function callbackCode(raw: string, redirectTo: string): string {
  if (raw.length > 4096 || /[\u0000-\u0020\u007f\\#]/.test(raw) || /%(?![\da-f]{2})/i.test(raw)) throw new Error(FAILURE);
  const url = new URL(raw), expected = new URL(redirectTo);
  const params = [...url.searchParams];
  if (url.origin !== expected.origin || url.pathname !== expected.pathname || url.username || url.password
    || raw.split('?', 1)[0] !== redirectTo || params.length !== 1 || params[0][0] !== 'code'
    || !params[0][1] || /\s|[\u0000-\u001f\u007f]/.test(params[0][1])) throw new Error(FAILURE);
  return params[0][1];
}

// The opener keeps the SDK's PKCE verifier and exchanges the one-time code.
// Google runs in a separate window, so it never replaces the mobile preview.
export async function signInWithGoogleBrowser(ports: BrowserOAuthPorts): Promise<User | null> {
  const redirectTo = browserOAuthRedirect(ports.origin), now = ports.now || Date.now, started = now();
  const { data, error } = await ports.transition(async () => {
    if (!ports.active()) throw new Error(FAILURE);
    return ports.auth.signInWithOAuth({ provider: 'google', options: { redirectTo, skipBrowserRedirect: true } });
  });
  if (error || !data.url) throw new Error(FAILURE);
  if (!ports.active()) return null;
  const result = await ports.openSession(data.url, redirectTo);
  if (result.type === 'cancel' || result.type === 'dismiss' || !ports.active()) return null;
  if (result.type !== 'success' || !result.url || now() < started || now() - started >= 10 * 60_000) throw new Error(FAILURE);
  const code = callbackCode(result.url, redirectTo);
  return ports.transition(async () => {
    if (!ports.active()) return null;
    const principal = await ports.auth.getSession();
    if (principal.error) throw new Error(FAILURE);
    // A password sign-in or a session restored while the popup was open wins.
    if (principal.data.session) return null;
    await ports.beginAudienceSignIn(ports.audience);
    try {
      if (!ports.active()) return null;
      const exchanged = await ports.auth.exchangeCodeForSession(code);
      if (exchanged.error) throw new Error(FAILURE);
      const user = confirmedAuthUser(exchanged.data.session);
      await ports.setStoredAudience(ports.audience, user.id);
      return user;
    } finally { ports.cancelAudienceSignIn(); }
  });
}
