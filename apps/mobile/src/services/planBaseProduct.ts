import type { ProductSubscription } from 'expo-iap';

export const planBase = {
  nativeProductId: 'urbanfix_base_mensual',
  googleBasePlanId: 'mensual',
  monthlyReferenceUsd: 6,
  webTestMonthlyArs: 8990,
} as const;

export type MonthlyPlanOffer = { price: string; token?: string };

export function selectMonthlyPlanOffer(product: ProductSubscription | undefined, basePlanId: string): MonthlyPlanOffer | null {
  if (product?.platform === 'ios') {
    if (product.typeIOS && product.typeIOS !== 'auto-renewable-subscription') return null;
    const unit = product.subscriptionPeriodUnitIOS;
    const count = product.subscriptionPeriodNumberIOS;
    if ((unit && unit !== 'month') || (count && Number(count) !== 1)) return null;
    const price = product.displayPrice?.trim();
    return price ? { price } : null;
  }
  if (product?.platform !== 'android') return null;
  for (const offer of product.subscriptionOffers ?? []) {
    const phases = offer.pricingPhasesAndroid?.pricingPhaseList;
    if (offer.basePlanIdAndroid !== basePlanId || offer.installmentPlanDetailsAndroid
      || phases?.length !== 1 || !offer.offerTokenAndroid) continue;
    const phase = phases[0];
    const price = phase.formattedPrice?.trim();
    if (phase.billingPeriod === 'P1M' && phase.recurrenceMode === 1 && price) return { price, token: offer.offerTokenAndroid };
  }
  return null;
}
