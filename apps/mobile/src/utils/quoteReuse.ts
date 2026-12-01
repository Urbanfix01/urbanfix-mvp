import type { JobItem } from '../hooks/useJobCalculator';
import type { QuoteEditorForm } from '../services/quoteEditorDrafts';
import type { ServiceBlueprint } from '../types/database';
import { formatMasterItemTechnicalNotes, inferCalculatorUnit } from './masterItems';
import { readQuoteCommercialTerms, type QuoteCommercialTerms } from './quoteCommercialTerms';
import { readSurfaceMeasurements } from './surfaceMeasurements';

type ReusableTerms = Pick<QuoteCommercialTerms, 'payment' | 'advance' | 'duration' | 'scope'>;
type TemplateItem = Omit<JobItem, 'id' | 'isActive' | 'metadata'>;
export type QuoteTemplateContent = {
  items: TemplateItem[];
  discount: number;
  applyTax: boolean;
  taxRate?: number;
  commercial: ReusableTerms;
};
export type PreparedQuoteTemplate = { id: string; name: string; content: QuoteTemplateContent };

const record = (value: unknown): value is Record<string, unknown> =>
  Boolean(value && typeof value === 'object' && !Array.isArray(value));
const stringOrNull = (value: unknown) => typeof value === 'string' && value.trim() ? value : null;
const itemType = (value: unknown): JobItem['type'] => value === 'material' || value === 'consumable' ? value : 'labor';
const discountPercent = (value: unknown) => Math.min(100, Math.max(0, Number(value))) || 0;
const readableTerms = ({ payment, advance, duration, scope }: QuoteCommercialTerms) => ({ payment, advance, duration, scope });
type QuoteTaxFields = { tax_rate?: unknown; tax_amount?: unknown; subtotal_amount?: unknown; discount_amount?: unknown };
export function quoteTaxRate(quote: QuoteTaxFields) {
  const rate = Number(quote.tax_rate);
  if (!Number.isFinite(rate) || rate <= 0 || rate > 100) return 0;
  // The web editor stores percentages, and the mobile editor stores fractions.
  const net = Number(quote.subtotal_amount) - Number(quote.discount_amount ?? 0);
  if (rate <= 1 && net > 0 && quote.tax_amount != null) {
    const actual = Number(quote.tax_amount);
    if (Number.isFinite(actual)) {
      return Math.abs(actual - net * rate) < Math.abs(actual - net * rate / 100) ? rate : rate / 100;
    }
  }
  return rate >= 1 ? rate / 100 : rate;
}

export function quoteEditorDiscount(quote: QuoteTaxFields & { discount_percent?: unknown; total_amount?: unknown }, items: JobItem[], fallback = 0) {
  const expected = items.reduce((sum, item) => sum + item.price * item.quantity, 0) * (1 + quoteTaxRate(quote));
  const inferred = expected > 0 && quote.total_amount != null
    ? discountPercent(100 * (1 - Number(quote.total_amount) / expected)) : 0;
  return !(Number(quote.discount_percent) > 0) && inferred > 0.01
    ? inferred : discountPercent(quote.discount_percent ?? fallback);
}

export function quoteEditorItems(rows: any[]): JobItem[] {
  return rows.map((row, index) => {
    const metadata = record(row.metadata) ? row.metadata : undefined;
    const type = itemType(metadata?.type || row.item_type);
    const price = Number(row.unit_price);
    const quantity = Number(row.quantity);
    const surfaceMeasurements = readSurfaceMeasurements(metadata?.surfaceMeasurements);
    return {
      id: String(row.id ?? `quote-item-${index}`), name: row.description || 'Partida',
      price: Number.isFinite(price) && price >= 0 ? price : 0,
      quantity: Number.isFinite(quantity) && quantity > 0 ? quantity : 1,
      type, isActive: true, category: itemType(metadata?.category || type),
      unit: stringOrNull(metadata?.unit ?? row.unit),
      technicalNotes: stringOrNull(metadata?.technicalNotes ?? metadata?.technical_notes ?? row.technical_notes),
      sourceRef: stringOrNull(metadata?.sourceRef ?? metadata?.source_ref),
      masterItemId: stringOrNull(metadata?.masterItemId ?? metadata?.master_item_id),
      metadata, surfaceMeasurements,
    };
  });
}

export function quoteTemplateFromQuote(quote: QuoteTaxFields & {
  quote_items: any[]; discount_percent?: unknown; total_amount?: unknown; terms?: string | null;
}): QuoteTemplateContent {
  const items = quoteEditorItems(quote.quote_items);
  const taxRate = quoteTaxRate(quote);
  return {
    items: items.map(({ id, isActive, metadata, ...item }) => item),
    discount: quoteEditorDiscount(quote, items),
    applyTax: taxRate > 0, taxRate: taxRate || 0.21,
    commercial: readableTerms(readQuoteCommercialTerms(null, quote.terms ?? '')),
  };
}

export function quoteTemplateFromBlueprint(blueprint: ServiceBlueprint): PreparedQuoteTemplate {
  const components = blueprint.blueprint_components ?? [];
  const items = components.flatMap(row => {
    const item = row.master_items;
    if (!item?.name || item.suggested_price == null || !Number.isFinite(Number(item.suggested_price))
      || Number(item.suggested_price) < 0 || !Number.isFinite(Number(row.quantity)) || Number(row.quantity) <= 0) return [];
    const type = itemType(item.type);
    return [{
      name: item.name, type, category: type, quantity: Number(row.quantity), price: Number(item.suggested_price),
      unit: inferCalculatorUnit(item), technicalNotes: formatMasterItemTechnicalNotes(item.technical_notes) || null,
      sourceRef: item.source_ref ?? null, masterItemId: item.id,
    }];
  });
  return { id: blueprint.id, name: blueprint.name, content: {
    items: items.length === components.length ? items : [], discount: 0, applyTax: false, commercial: readableTerms(readQuoteCommercialTerms()),
  } };
}

export function readQuoteTemplate(value: unknown): QuoteTemplateContent | null {
  if (!record(value) || !Array.isArray(value.items) || !value.items.length
    || typeof value.discount !== 'number' || !Number.isFinite(value.discount) || value.discount < 0 || value.discount > 100
    || typeof value.applyTax !== 'boolean' || !record(value.commercial)) return null;
  const taxRate = value.taxRate ?? 0.21;
  if (typeof taxRate !== 'number' || !Number.isFinite(taxRate) || taxRate < 0 || taxRate > 1) return null;
  const { payment, advance, duration, scope } = value.commercial;
  if (typeof payment !== 'string' || typeof advance !== 'string' || typeof duration !== 'string' || typeof scope !== 'string') return null;
  const items: TemplateItem[] = [];
  for (const item of value.items) {
    if (!record(item) || typeof item.name !== 'string' || typeof item.price !== 'number' || !Number.isFinite(item.price)
      || item.price < 0 || typeof item.quantity !== 'number' || !Number.isFinite(item.quantity) || item.quantity <= 0) return null;
    const type = itemType(item.type);
    items.push({
      name: item.name, quantity: item.quantity, price: item.price, type, category: type,
      unit: stringOrNull(item.unit), technicalNotes: stringOrNull(item.technicalNotes), sourceRef: stringOrNull(item.sourceRef),
      masterItemId: stringOrNull(item.masterItemId), surfaceMeasurements: readSurfaceMeasurements(item.surfaceMeasurements),
    });
  }
  return { items, discount: value.discount, applyTax: value.applyTax, taxRate, commercial: { payment, advance, duration, scope } };
}

export function applyQuoteTemplate(form: QuoteEditorForm, template: PreparedQuoteTemplate): QuoteEditorForm {
  const { content } = template;
  return {
    ...form, workTitle: template.name, items: content.items.map((item, index) => ({
      ...item, id: `template-${template.id}-${index}`, isActive: true,
    })), priceDrafts: {}, discount: content.discount, applyTax: content.applyTax, taxRate: content.taxRate ?? 0.21,
    commercial: { ...form.commercial, ...content.commercial },
  };
}
