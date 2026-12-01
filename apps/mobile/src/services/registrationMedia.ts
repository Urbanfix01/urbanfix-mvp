import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from '../lib/supabase';
import { uploadImageToSupabase } from './StorageService';
import { normalizedEmail, validEmail } from '../lib/authContracts';

export type RegistrationMedia = Record<'avatar' | 'logo' | 'banner', string | null>;
const empty = (): RegistrationMedia => ({ avatar: null, logo: null, banner: null });
const kinds = ['avatar', 'logo', 'banner'] as const;
const legacyKey = 'urbanfix.mobile.pendingTechnicianMedia';
const keyFor = (email: string) => `${legacyKey}:v2:${encodeURIComponent(normalizedEmail(email))}`;
const normalize = (value: any): RegistrationMedia => Object.fromEntries(kinds.map(kind => [kind, typeof value?.[kind] === 'string' && /^(file|content|data|blob):/.test(value[kind]) ? value[kind] : null])) as RegistrationMedia;
type Ports = { storage: Pick<typeof AsyncStorage, 'getItem' | 'setItem' | 'removeItem'>; client: typeof supabase; upload: typeof uploadImageToSupabase; now?: () => number };

export function createRegistrationMedia({ storage, client, upload, now = Date.now }: Ports) {
  return {
    async save(email: string, owner: string, media: RegistrationMedia) {
      if (!validEmail(email) || !owner) throw new Error('No pudimos identificar la cuenta de las imágenes.');
      const safe = normalize(media);
      if (!kinds.some(kind => safe[kind])) return;
      await storage.setItem(keyFor(email), JSON.stringify({ version: 2, email: normalizedEmail(email), owner, media: safe, savedAt: now() }));
    },
    async apply(owner: string, email: string, current = empty(), alive = () => true) {
      if (!owner || !validEmail(email) || !alive()) return;
      const stored = await storage.getItem(keyFor(email));
      let record: any = null;
      try { record = stored ? JSON.parse(stored) : null; } catch { /* Invalid pending data is never uploaded. */ }
      const bound = record?.version === 2 && record.owner === owner && record.email === normalizedEmail(email)
        && Number.isFinite(record.savedAt) && record.savedAt <= now() && now() - record.savedAt <= 7 * 24 * 3600_000;
      const saved = bound ? normalize(record.media) : empty(), selected = normalize(current);
      const merged = Object.fromEntries(kinds.map(kind => [kind, selected[kind] || saved[kind]])) as RegistrationMedia;
      if (!kinds.some(kind => merged[kind])) return;
      const assertOwner = async () => {
        const { data, error } = await client.auth.getUser();
        if (!alive() || error || data.user?.id !== owner || normalizedEmail(data.user.email) !== normalizedEmail(email)) throw new Error('La sesión cambió. Las imágenes no se asignaron a otra cuenta.');
      };
      const fields: Record<string, string> = {};
      for (const kind of kinds) {
        if (!merged[kind]) continue;
        await assertOwner();
        fields[kind === 'avatar' ? 'avatar_url' : kind === 'logo' ? 'company_logo_url' : 'banner_url'] = await upload(merged[kind]!, owner, `${kind}.png`);
      }
      await assertOwner();
      const { data, error } = await client.from('profiles').update(fields).eq('id', owner).select('id').maybeSingle();
      if (error || data?.id !== owner) throw new Error('El perfil no confirmó las imágenes. Se conservan para reintentar.');
      if (bound && await storage.getItem(keyFor(email)) === stored) await storage.removeItem(keyFor(email));
      // A legacy record has no proven owner; do not import it into another account.
      const legacy = await storage.getItem(legacyKey);
      if (legacy) {
        try { if (normalizedEmail(JSON.parse(legacy)?.email) === normalizedEmail(email)) await storage.removeItem(legacyKey); } catch { /* Leave unrelated records untouched. */ }
      }
    },
  };
}
export const registrationMedia = createRegistrationMedia({ storage: AsyncStorage, client: supabase, upload: uploadImageToSupabase });
