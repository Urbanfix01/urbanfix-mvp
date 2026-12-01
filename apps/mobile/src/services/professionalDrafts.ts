import AsyncStorage from '@react-native-async-storage/async-storage';
import { operationId } from './professionalOperationFields';

export type OfferDraft = { message: string; price_ars: string; visit_eta_hours: string; eta_hours: string; priced: boolean };
export const emptyOfferDraft = (): OfferDraft => ({ message: '', price_ars: '', visit_eta_hours: '', eta_hours: '', priced: false });
const valid = (value: any): value is OfferDraft => value && typeof value.priced === 'boolean' && ['message', 'price_ars', 'visit_eta_hours', 'eta_hours'].every(key => typeof value[key] === 'string' && value[key].length <= (key === 'message' ? 1500 : 30));
export function createOfferDraftRepository(storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'> = AsyncStorage) {
  const key = (owner: string, id: string) => { if (!operationId(owner) || !operationId(id)) throw Error('Borrador no disponible para esta cuenta.'); return `urbanfix:offer-draft:v1:${owner}:${id}`; };
  return {
    async read(owner: string, id: string): Promise<OfferDraft | null> {
      const raw = await storage.getItem(key(owner, id)); if (!raw) return null;
      const value = JSON.parse(raw); if (value.owner !== owner || value.request !== id || !valid(value.draft)) throw Error('No pudimos validar el borrador guardado.'); return value.draft;
    },
    async save(owner: string, id: string, draft: OfferDraft) {
      if (!valid(draft)) throw Error('Revisá la extensión de los campos del borrador.');
      await storage.setItem(key(owner, id), JSON.stringify({ owner, request: id, draft }));
    },
    remove: (owner: string, id: string) => storage.removeItem(key(owner, id)),
  };
}
export const offerDrafts = createOfferDraftRepository();
