import AsyncStorage from '@react-native-async-storage/async-storage';
import type { JobItem } from '../hooks/useJobCalculator';
import { operationId } from './professionalOperationFields';
import type { QuoteCommercialTerms } from '../utils/quoteCommercialTerms';
import { readSurfaceMeasurements } from '../utils/surfaceMeasurements';

export type QuoteEditorForm = {
  clientName: string;
  clientAddress: string;
  location: { lat: number; lng: number };
  workTitle: string;
  items: JobItem[];
  priceDrafts: Record<string, string>;
  discount: number;
  applyTax: boolean;
  taxRate?: number;
  commercial: QuoteCommercialTerms;
  offerEtaHours: string;
  projectQuoteId?: string;
};

export type SavedQuoteEditorDraft = { baseline: string; form: QuoteEditorForm; savedAt: string };

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

function validForm(form: unknown): form is QuoteEditorForm {
  return record(form)
    && ['clientName', 'clientAddress', 'workTitle', 'offerEtaHours'].every(key => typeof form[key] === 'string')
    && finite(form.discount) && typeof form.applyTax === 'boolean'
    && (form.projectQuoteId === undefined || Boolean(operationId(form.projectQuoteId)))
    && (form.taxRate === undefined || finite(form.taxRate) && form.taxRate >= 0 && form.taxRate <= 1)
    && record(form.location) && finite(form.location.lat) && finite(form.location.lng)
    && record(form.priceDrafts) && Object.values(form.priceDrafts).every(value => typeof value === 'string')
    && record(form.commercial) && ['validity', 'existingTerms', 'advance', 'payment', 'duration', 'scope']
      .every(key => typeof (form.commercial as Record<string, unknown>)[key] === 'string')
    && Array.isArray(form.items) && form.items.every(item =>
      record(item) && typeof item.id === 'string' && typeof item.name === 'string' && finite(item.price)
      && finite(item.quantity) && typeof item.isActive === 'boolean'
      && ['labor', 'material', 'consumable'].includes(String(item.type))
      && (item.surfaceMeasurements === undefined || Boolean(readSurfaceMeasurements(item.surfaceMeasurements))));
}

export function createQuoteEditorDraftRepository(
  storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'> = AsyncStorage,
) {
  const pending = new Map<string, Promise<unknown>>();
  const keyFor = (owner: string, scope: string) => {
    if (!operationId(owner) || !scope) throw new Error('Borrador no disponible para esta cuenta.');
    return `urbanfix:quote-editor:v1:${owner}:${encodeURIComponent(scope)}`;
  };
  // A close, reopen, or explicit save may overlap a previous write for this form.
  function ordered<T>(key: string, task: () => Promise<T>) {
    const previous = pending.get(key);
    const next = previous ? previous.catch(() => {}).then(task) : task();
    pending.set(key, next);
    const finish = () => { if (pending.get(key) === next) pending.delete(key); };
    void next.then(finish, finish);
    return next;
  }
  return {
    read: async (owner: string, scope: string): Promise<SavedQuoteEditorDraft | null> => {
      const key = keyFor(owner, scope);
      return ordered(key, async () => {
        const raw = await storage.getItem(key);
        if (!raw) return null;
        const entry = JSON.parse(raw);
        if (entry.owner !== owner || entry.scope !== scope || typeof entry.baseline !== 'string'
          || typeof entry.savedAt !== 'string' || !Number.isFinite(Date.parse(entry.savedAt)) || !validForm(entry.form)) {
          throw new Error('No pudimos leer el borrador guardado.');
        }
        return { baseline: entry.baseline, form: entry.form, savedAt: entry.savedAt };
      });
    },
    write: async (owner: string, scope: string, draft: SavedQuoteEditorDraft) => {
      const key = keyFor(owner, scope);
      if (!validForm(draft.form)) throw new Error('No pudimos guardar los datos del borrador.');
      const json = JSON.stringify({ ...draft, owner, scope });
      await ordered(key, () => storage.setItem(key, json));
    },
    remove: async (owner: string, scope: string) => {
      const key = keyFor(owner, scope);
      await ordered(key, () => storage.removeItem(key));
    },
  };
}

export const quoteEditorDrafts = createQuoteEditorDraftRepository();
