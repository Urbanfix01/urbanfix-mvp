import type { MasterItem } from '../types/database';
import { buildMasterRubroOptions, isPluvialItem, matchesMasterRubro } from '../utils/rubros';

export const COMPLETE_HOME = { kind: 'dwelling' } as const;
export type ProjectTrade = { kind: 'trade'; key: string; label: string };
export type ProjectWorkType = typeof COMPLETE_HOME | ProjectTrade;

export function readProjectWorkType(value: unknown): ProjectWorkType | undefined {
  const candidate = value as Partial<ProjectTrade> | typeof COMPLETE_HOME | undefined;
  if (candidate?.kind === 'dwelling') return COMPLETE_HOME;
  if (candidate?.kind !== 'trade' || typeof candidate.key !== 'string' || typeof candidate.label !== 'string') return undefined;
  if (!/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(candidate.key) || candidate.key.length > 100) return undefined;
  const label = candidate.label.trim();
  return label && label.length <= 100 ? { kind: 'trade', key: candidate.key, label } : undefined;
}

export const projectWorkTypeLabel = (type: ProjectWorkType) => type.kind === 'dwelling' ? 'Vivienda completa' : type.label;

const frequent = ['plomeria', 'gas', 'electricidad', 'jardineria y poda'];
const priority = (key: string) => frequent.includes(key) ? frequent.indexOf(key) : frequent.length;

export function matchesProjectTrade(item: MasterItem, tradeKey: string) {
  return item.type === 'labor'
    && (tradeKey === 'pluvial' ? isPluvialItem(item) : matchesMasterRubro(item, tradeKey));
}

export function projectTradeOptions(items: MasterItem[]): ProjectTrade[] {
  const labor = items.filter(item => item.type === 'labor');
  const options = buildMasterRubroOptions(labor);
  return options.flatMap(option => {
    const trade = readProjectWorkType({ kind: 'trade', ...option });
    return trade?.kind === 'trade' ? [trade] : [];
  }).sort((a, b) => priority(a.key) - priority(b.key) || a.label.localeCompare(b.label, 'es'));
}
