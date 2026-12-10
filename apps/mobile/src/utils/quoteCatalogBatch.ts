import type { JobItem } from '../hooks/useJobCalculator';
import type { CatalogEntry } from '../materials/materialReferences';
import { cagpLaborBudgetLine, type CagpLaborItem } from '../services/cagpLaborReference';
import type { MasterItem } from '../types/database';
import { appendJobItem, quoteLineCents, type JobItemInput } from './jobItems';
import { formatMasterItemTechnicalNotes, inferCalculatorUnit } from './masterItems';
import { parseDecimalInput, parsePriceInput } from './number';

export type QuoteItemSelection =
  | { source: 'catalog'; item: MasterItem }
  | { source: 'cagp'; item: CagpLaborItem }
  | { source: 'manual'; name: string; quantity: number; price: number; reference?: CatalogEntry };

export function quoteLineFromSelection(selection: QuoteItemSelection, category: 'labor' | 'material'): JobItemInput {
  if (selection.source === 'cagp') return cagpLaborBudgetLine(selection.item);
  const reference = selection.source === 'catalog' ? selection.item : selection.reference;
  const details = reference ? {
    ...('materialReference' in reference ? {} : { id: reference.id, masterItemId: reference.id }),
    unit: reference.unit || inferCalculatorUnit(reference) || null,
    technicalNotes: formatMasterItemTechnicalNotes(reference.technical_notes) || null,
    sourceRef: reference.source_ref || null,
  } : { sourceRef: 'Manual' };
  return {
    category, type: category, ...details,
    ...(selection.source === 'manual'
      ? { name: selection.name, quantity: selection.quantity, price: selection.price }
      : { name: selection.item.name, price: Number(selection.item.suggested_price) }),
  };
}

export type CatalogQuoteDraft = {
  key: string;
  line: JobItemInput;
  referencePrice: number | null;
  quantityText: string;
  priceText: string;
  requiresPrice: boolean;
};

const MAX_QUOTE_AMOUNT = 99_999_999.99;
const MAX_QUOTE_CENTS = 9_999_999_999;
const editNumber = (value: number) => String(value).replace('.', ',');

export function catalogQuoteDraft(selection: QuoteItemSelection, category: 'labor' | 'material', key: string): CatalogQuoteDraft {
  const line = quoteLineFromSelection(selection, category);
  const catalogPrice = selection.source === 'manual' ? selection.reference?.suggested_price : selection.item.suggested_price;
  const referencePrice = typeof catalogPrice === 'number' && Number.isFinite(catalogPrice) && catalogPrice > 0 ? catalogPrice : null;
  const price = line.price;
  return {
    key, line, referencePrice, quantityText: editNumber(line.quantity ?? 1),
    priceText: typeof price === 'number' && Number.isFinite(price) ? editNumber(Math.round(price * 100) / 100) : '',
    requiresPrice: selection.source === 'manual' && !!selection.reference && 'materialReference' in selection.reference,
  };
}

function atMostTwoDecimals(value: number) {
  return Number.isFinite(value) && Math.abs(value * 100 - Math.round(value * 100)) < 0.00001;
}

function activeCents(items: JobItem[]) {
  return items.reduce((sum, item) => sum + (item.isActive ? quoteLineCents(item.price, item.quantity) : 0), 0);
}

export function previewCatalogBatch(selection: CatalogQuoteDraft[], current: JobItem[] = []) {
  let items = current;
  let totalCents = 0;
  const lines: JobItemInput[] = [];
  const rows = selection.map((entry, index) => {
    const quantity = parseDecimalInput(entry.quantityText);
    const price = parsePriceInput(entry.priceText);
    const error = !atMostTwoDecimals(quantity) || quantity <= 0 || quantity > MAX_QUOTE_AMOUNT
      ? 'Ingresá una cantidad mayor a cero con hasta dos decimales.'
      : !atMostTwoDecimals(price) || price < 0 || price > MAX_QUOTE_AMOUNT || entry.requiresPrice && price === 0
        ? entry.requiresPrice ? 'Ingresá un precio mayor a cero con hasta dos decimales.' : 'Ingresá un precio válido con hasta dos decimales.'
        : quoteLineCents(price, quantity) > MAX_QUOTE_CENTS ? 'El importe de la partida supera el máximo.' : '';
    if (error) return { entry, error, cents: null };
    const kind = entry.referencePrice === price ? 'reference' : 'own';
    const line = { ...entry.line, price, quantity, metadata: { ...entry.line.metadata, price_kind: kind } };
    const next = appendJobItem(items, line, { catalogBatch: true, makeId: () => 'preview-line-' + index });
    const cents = activeCents(next) - activeCents(items);
    items = next;
    totalCents += cents;
    lines.push(line);
    return { entry, error: '', cents };
  });
  const valid = rows.length > 0 && rows.length === lines.length;
  return { rows, lines, totalCents: valid ? totalCents : null };
}
