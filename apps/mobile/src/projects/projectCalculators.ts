import { displayedRubroKey } from '../utils/rubros';

export const PROJECT_CALCULATORS = {
  collector: { title: 'Colector de tanque 3D', description: 'Ramales, caños y accesorios', icon: 'git-network-outline' },
  walls: { title: 'Materiales para muros', description: 'Tipo de muro, medidas y aberturas', icon: 'layers-outline' },
} as const;

export type ProjectCalculator = keyof typeof PROJECT_CALCULATORS;
const wallTrades = new Set(['albanileria', 'medianeras', 'durlock y yeseria']);

export function projectCalculatorForTrade(trade: string): ProjectCalculator | undefined {
  const group = displayedRubroKey(trade);
  if (group === 'plomeria' && trade !== 'pluvial') return 'collector';
  if (wallTrades.has(group)) return 'walls';
}
