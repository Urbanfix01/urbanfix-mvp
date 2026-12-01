import { workflowRequest } from '../api/workflows';

export type StoreProvider = 'apple' | 'google';

export async function readStoreCheckout(owner: string, provider: StoreProvider, signal: AbortSignal) {
  const { checkout } = await workflowRequest({ owner }, 'mobile-store-workflow', { action: 'configuration', provider }, signal);
  if (checkout === null) return null;
  if (typeof checkout?.productId !== 'string' || typeof checkout.basePlanId !== 'string'
    || typeof checkout.accountId !== 'string' || typeof checkout.active !== 'boolean') {
    throw new Error('No pudimos comprobar la disponibilidad del Plan Base.');
  }
  return { productId: checkout.productId as string, basePlanId: checkout.basePlanId as string,
    accountId: checkout.accountId as string, active: checkout.active as boolean, sandbox: checkout.sandbox === true };
}

export async function confirmStoreSubscription(owner: string, provider: StoreProvider, purchaseKey: string) {
  const result = await workflowRequest({ owner }, 'mobile-store-workflow', { action: 'confirm', provider, purchaseKey });
  if (result.status === 'active' && typeof result.periodEnd === 'string' && Date.parse(result.periodEnd) > Date.now()) return 'active';
  if (result.status === 'pending') return 'pending';
  return 'inactive';
}

export async function refreshStoreSubscription(owner: string, signal?: AbortSignal) {
  const result = await workflowRequest({ owner }, 'mobile-store-workflow', { action: 'refresh' }, signal);
  return { active: result.active === true, periodEnd: typeof result.periodEnd === 'string' ? result.periodEnd : null };
}
