import { Platform } from 'react-native';
import { supabase } from '../lib/supabase';
import { getWebApiUrl } from '../utils/config';
import { runAuthTransition } from '../lib/authTransitions';

const workflowNames = ['pricing-workflow-v2', 'pricing-review', 'quote-workflow', 'supabase-technician-data', 'account-workflow', 'supabase-client-data', 'request-workflow', 'message-workflow', 'quote-collection-workflow', 'community-workflow', 'assistant-workflow', 'billing-workflow', 'mobile-store-workflow', 'ios-admin-workflow'] as const;
type Workflow = typeof workflowNames[number];
const workflows = new Set<Workflow>(workflowNames);

export async function workflowRequest(scope: { owner: string }, name: Workflow, body: unknown, signal?: AbortSignal) {
  if (!workflows.has(name)) throw new Error('Consulta no disponible.');
  const { data, error } = await runAuthTransition(() => supabase.auth.getSession());
  if (error || data.session?.user.id !== scope.owner || !data.session.access_token) throw new Error('La sesion cambio. Volve a ingresar con tu cuenta.');
  const url = new URL(getWebApiUrl(`/api/functions/${name}`));
  // Public links can use either spelling. Authenticated workflows use the www host.
  if (url.hostname === 'urbanfix.com.ar' || url.hostname === 'urbanfixar.com') {
    url.hostname = `www.${url.hostname}`;
  }
  if (url.protocol !== 'https:' || !['www.urbanfix.com.ar', 'www.urbanfixar.com'].includes(url.hostname) || url.port || url.username || url.password) throw new Error('El servidor de sincronizacion no es valido.');
  const destination = Platform.OS === 'web' && __DEV__ && ['127.0.0.1', 'localhost'].includes(window.location.hostname)
    ? new URL(`/api/functions/${name}`, window.location.origin).toString() : url.toString();
  const controller = new AbortController(), timer = setTimeout(() => controller.abort(), 20000);
  const cancel = () => controller.abort();
  signal?.addEventListener('abort', cancel, { once: true });
  if (signal?.aborted) controller.abort();
  try {
    const response = await fetch(destination, { method: 'POST', redirect: 'error', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(body), signal: controller.signal });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result || result.ok !== true) {
      throw Object.assign(new Error(result?.error || 'El servidor no devolvio una respuesta compatible. Reintenta con conexion.'), { status: response.status });
    }
    if ((await runAuthTransition(() => supabase.auth.getSession())).data.session?.user.id !== scope.owner) throw new Error('La sesion cambio durante la consulta.');
    return result;
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) throw new Error('La consulta demoro demasiado. Reintenta actualizar.');
    throw error;
  } finally { clearTimeout(timer); signal?.removeEventListener('abort', cancel); }
}
