export type NativePlanPurchaseProps = {
  owner: string;
  visible: boolean;
  disabled: boolean;
  onPrice: (price: string | null) => void;
  onBusyChange?: (busy: boolean) => void;
};

export default function NativePlanPurchase(_: NativePlanPurchaseProps) {
  return null;
}
