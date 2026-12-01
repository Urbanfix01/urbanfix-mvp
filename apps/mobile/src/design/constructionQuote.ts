export type ConstructionQuote = {
  owner: string;
  title: string;
  notes: string;
  draftScope?: string;
  items: Array<{
    description: string;
    quantity: number;
    unit_price: number | null;
    unit?: string;
    item_type?: 'labor' | 'material' | 'consumable';
    technical_notes?: string;
  }>;
};

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown, length: number) => typeof value === 'string' ? value.trim().slice(0, length) : '';

export function prepareConstructionQuote(owner: string, input: unknown): ConstructionQuote {
  const payload = record(input), form = record(payload.form);
  if (payload.countryCode !== 'AR') throw new Error('El editor de presupuestos de la app trabaja en ARS.');
  if (!Array.isArray(payload.items) || !payload.items.length || payload.items.length > 80) {
    throw new Error('El presupuesto admite entre 1 y 80 partidas.');
  }
  const items = payload.items.map((entry): ConstructionQuote['items'][number] => {
    const row = record(entry);
    const description = text(row.description, 300), quantity = row.quantity, price = row.unit_price;
    const type = row.item_type;
    if (!description || typeof quantity !== 'number' || !Number.isFinite(quantity) || quantity <= 0 || quantity > 1e9) {
      throw new Error('Revisá las cantidades y descripciones del cómputo.');
    }
    if (price != null && price !== '' && (typeof price !== 'number' || !Number.isFinite(price) || price < 0)) {
      throw new Error('Revisá los precios del cómputo.');
    }
    return {
      description, quantity, unit_price: typeof price === 'number' && price > 0 ? price : null,
      unit: text(row.unit, 24), item_type: type === 'material' || type === 'consumable' ? type : 'labor',
      technical_notes: text(row.technical_notes, 1500),
    };
  });
  return { owner, title: text(form.title, 150), notes: text(form.notes, 6000), items };
}
