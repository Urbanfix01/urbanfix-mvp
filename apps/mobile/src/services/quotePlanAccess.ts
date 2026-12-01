import { supabase } from '../lib/supabase';
import { refreshStoreSubscription } from './storeSubscription';

async function fetchQuotePlanAccess(owner: string, signal?: AbortSignal): Promise<boolean> {
  const request = supabase.rpc('professional_quote_access');
  const { data, error } = await (signal ? request.abortSignal(signal) : request);
  if (error) throw error;
  if (data?.owner_id !== owner || typeof data.allowed !== 'boolean') {
    throw new Error('No pudimos comprobar el plan de tu cuenta.');
  }
  return data.allowed;
}

export async function readQuotePlanAccess(owner: string, signal?: AbortSignal): Promise<boolean> {
  if (await fetchQuotePlanAccess(owner, signal)) return true;
  const result = await refreshStoreSubscription(owner, signal).catch(() => null);
  return result?.active === true && fetchQuotePlanAccess(owner, signal);
}
