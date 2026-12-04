import type { JobItem } from '../hooks/useJobCalculator';
import type { CatalogEntry } from '../materials/materialReferences';
import type { MasterItem } from '../types/database';
import reference from './cagpNoviembre2026.json';

export const CAGP_PERIOD = reference.period;
export const CAGP_REGION = reference.region;
export const CAGP_GROUPS = reference.groups.map(({ id, label }) => ({ id, label }));

export type CagpLaborItem = MasterItem & {
  cagpReference: { group: string; label: string; page: number; unit: string | null };
};

export const CAGP_LABOR_ITEMS: readonly CagpLaborItem[] = reference.groups.flatMap(group => group.rows.map((row, index) => ({
  id: `cagp-${group.id}-2026-11-${index + 1}`,
  name: row.name,
  type: 'labor',
  rubro: group.label,
  category: group.label,
  suggested_price: row.amountCents / 100,
  unit: row.unit,
  source_ref: `CAGP ${group.label} · ${reference.period} · página ${row.page}`,
  technical_notes: [
    `Precio sugerido por CAGP para ${reference.region}, ${reference.period}. Valores en ARS, sin IVA, movilidad, ayudantes ni viáticos.`,
    !row.unit && 'La planilla no consigna una unidad. En el presupuesto se carga por servicio.',
  ].filter(Boolean).join(' '),
  cagpReference: { group: group.id, label: group.label, page: row.page, unit: row.unit },
})));

export function isCagpLaborItem(item: CatalogEntry): item is CagpLaborItem {
  return 'cagpReference' in item;
}

export function cagpLaborBudgetLine(item: CagpLaborItem): Omit<JobItem, 'id' | 'isActive'> {
  return {
    name: item.name,
    type: 'labor',
    category: 'labor',
    quantity: 1,
    price: item.suggested_price,
    unit: item.unit || 'servicio',
    technicalNotes: item.technical_notes,
    sourceRef: item.source_ref,
    metadata: {
      price_kind: 'reference',
      cagp_reference: {
        period: reference.period,
        region: reference.region,
        rubro: item.cagpReference.label,
        currency: reference.currency,
        page: item.cagpReference.page,
        original_unit: item.cagpReference.unit,
        original_price: item.suggested_price,
      },
    },
  };
}
