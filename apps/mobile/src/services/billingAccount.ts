import { workflowRequest } from '../api/workflows';

type Subscription = { plan_id: string | null; plan_name: string | null; status: string; current_period_end: string | null };
type Plan = { id: string; name: string; description: string; duration_months: number | null; price_ars: number | null; trial_days: number; includes_professional_quotes?: boolean };
type Payment = { id: string; status: string; amount: number | null; currency: string | null; occurred_at: string | null };
type BillingAccount = { subscription: Subscription | null; plans: Plan[]; payments: Payment[] };

function amount(value: unknown) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function validCount(value: unknown) {
  const count = amount(value);
  return count !== null && Number.isSafeInteger(count) && count > 0 ? count : null;
}

export async function readBillingAccount(owner: string, signal?: AbortSignal): Promise<BillingAccount> {
  const result = await workflowRequest({ owner }, 'billing-workflow', { action: 'account_summary' }, signal);
  const subscription = result.subscription as Subscription | null;
  const plans: Plan[] = result.plans;
  const payments: Payment[] = result.payments;
  if (result.supabase_user_id !== owner || !Array.isArray(plans) || !Array.isArray(payments)
    || (subscription !== null && typeof subscription?.status !== 'string')
    || !plans.every(plan => plan && typeof plan.id === 'string' && typeof plan.name === 'string')
    || !payments.every(payment => payment && typeof payment.id === 'string' && typeof payment.status === 'string')) {
    throw Error('No pudimos confirmar los datos de facturación de tu cuenta.');
  }
  return {
    subscription,
    plans: plans.map(plan => ({
      ...plan, duration_months: validCount(plan.duration_months),
      price_ars: amount(plan.price_ars), trial_days: validCount(plan.trial_days) || 0,
    })),
    payments: payments.map(payment => ({ ...payment, amount: amount(payment.amount) })),
  };
}
