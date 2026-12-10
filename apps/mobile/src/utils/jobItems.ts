import type { JobItem } from '../hooks/useJobCalculator';
import { canonicalizeMasterItemUnit } from './masterItems';
import { summarizeSurfaceMeasurements } from './surfaceMeasurements';

export type JobItemInput = Partial<JobItem> & Pick<JobItem, 'name'> & {
  suggested_price?: number;
  technical_notes?: string | null;
  source_ref?: string | null;
};

export function quoteLineCents(price: number, quantity: number) {
  return Math.round((price * quantity + Number.EPSILON) * 100);
}

export function appendJobItem(
  items: JobItem[],
  item: JobItemInput,
  { catalogBatch = false, makeId = () => 'custom-' + Date.now() + '-' + Math.random().toString(36).slice(2) } = {},
): JobItem[] {
  const type = item.category || item.type || 'labor';
  const price = Number(item.price !== undefined ? item.price : (item.suggested_price || 0));
  const rawQuantity = Number(item.quantity ?? 1);
  const surfaceMeasurements = item.surfaceMeasurements;
  const quantity = surfaceMeasurements ? summarizeSurfaceMeasurements(surfaceMeasurements).net
    : Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : 1;
  if (quantity === null) return items;

  const technicalNotes = String(item.technicalNotes ?? item.technical_notes ?? '').trim();
  const sourceRef = String(item.sourceRef ?? item.source_ref ?? '').trim();
  const unit = canonicalizeMasterItemUnit(item.unit) || '';
  const masterItemId = item.masterItemId?.trim() || (item.id && item.id.length > 5 ? item.id : '');
  const existingIndex = items.findIndex(row => {
    if (surfaceMeasurements || row.surfaceMeasurements) return false;
    if (catalogBatch && (!row.isActive || (row.unit || '') !== unit)) return false;
    if (row.type !== type || row.name !== item.name || Number(row.price || 0) !== price) return false;
    if (masterItemId || row.masterItemId) return row.masterItemId === masterItemId;
    if (technicalNotes && row.technicalNotes) return row.technicalNotes === technicalNotes;
    return !masterItemId && !technicalNotes;
  });
  if (existingIndex >= 0) {
    return items.map((row, index) => index === existingIndex ? { ...row, quantity: row.quantity + quantity } : row);
  }
  const id = item.id && item.id.length > 5 && !items.some(row => row.id === item.id) ? item.id : makeId();
  return [...items, {
    id, name: item.name, price, quantity, isActive: true, type, category: type,
    unit: unit || null, technicalNotes: technicalNotes || null, sourceRef: sourceRef || null,
    masterItemId: masterItemId || null, surfaceMeasurements,
    ...(item.metadata ? { metadata: item.metadata } : {}),
  }];
}
