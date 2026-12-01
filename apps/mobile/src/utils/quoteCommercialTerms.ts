export const commercialFields = {
  payment: 'Forma de pago',
  advance: 'Anticipo',
  duration: 'Plazo estimado',
  scope: 'Qué incluye el trabajo',
} as const;

type TextField = keyof typeof commercialFields;
export type QuoteCommercialTerms = Record<TextField, string> & { validity: string; existingTerms: string };

const section = 'Condiciones comerciales\n';
const entries = Object.entries(commercialFields) as [TextField, string][];
const fields = () => ({ payment: '', advance: '', duration: '', scope: '' });

export function quoteValidityToIso(value: string) {
  if (!value.trim()) return null;
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value.trim());
  if (!match) return undefined;
  const [, day, month, year] = match;
  const iso = `${year}-${month}-${day}`;
  const instant = new Date(`${iso}T12:00:00Z`);
  return year !== '0000' && Number.isFinite(instant.valueOf()) && instant.toISOString().slice(0, 10) === iso
    ? iso : undefined;
}

export function readQuoteCommercialTerms(validUntil?: string | null, terms = ''): QuoteCommercialTerms {
  const parsedDate = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(validUntil ?? '');
  const validity = parsedDate ? `${parsedDate[3]}/${parsedDate[2]}/${parsedDate[1]}` : '';
  const raw = terms.replace(/\r\n/g, '\n');
  const marker = raw.lastIndexOf(`\n\n${section}`);
  const start = marker >= 0 ? marker + 2 : raw.startsWith(section) ? 0 : -1;
  const fallback = { ...fields(), validity, existingTerms: terms };
  if (start < 0) return fallback;

  const parsed = fields();
  let lastIndex = -1;
  for (const line of raw.slice(start + section.length).trimEnd().split('\n')) {
    if (line.startsWith('  ') && lastIndex >= 0 && entries[lastIndex][0] === 'scope') {
      parsed.scope += `\n${line.slice(2)}`;
      continue;
    }
    const index = entries.findIndex(([, label]) => line.startsWith(`${label}: `));
    if (index <= lastIndex) return fallback;
    const [field, label] = entries[index];
    parsed[field] = line.slice(label.length + 2);
    lastIndex = index;
  }
  return { ...parsed, validity, existingTerms: marker >= 0 ? raw.slice(0, marker) : '' };
}

export function writeQuoteCommercialTerms(values: QuoteCommercialTerms) {
  const rows = entries.flatMap(([field, label]) => {
    const value = values[field].replace(/\r\n/g, '\n').trim();
    if (!value) return [];
    const plain = field === 'scope' ? value.replace(/\n/g, '\n  ') : value.replace(/[\r\n]+/g, ' ');
    return [`${label}: ${plain}`];
  });
  return rows.length ? [values.existingTerms, section + rows.join('\n')].filter(Boolean).join('\n\n') : values.existingTerms;
}
