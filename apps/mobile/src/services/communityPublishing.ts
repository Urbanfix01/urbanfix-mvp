import { workflowRequest } from '../api/workflows';
import { supabase } from '../lib/supabase';
import { runAuthTransition } from '../lib/authTransitions';
import { withStartupDeadline } from '../navigation/accountBoot';
import { operationId } from './professionalOperationFields';
import { PROFILE_IMAGE_LIMIT } from './professionalProfile';
import { readDeviceImage } from './StorageService';

export const communityPostTypes = [
  { key: 'post', label: 'Publicación', titleRequired: false },
  { key: 'consulta', label: 'Consulta', titleRequired: false },
  { key: 'pedido', label: 'Pedido', titleRequired: true },
  { key: 'trabajo', label: 'Trabajo realizado', titleRequired: true },
  { key: 'antes_despues', label: 'Antes y después', titleRequired: false },
  { key: 'aviso', label: 'Aviso', titleRequired: true },
  { key: 'publicidad', label: 'Servicio profesional', titleRequired: true },
] as const;
export const communityPhotoLimit = 4;
export type CommunityPhoto = { id: string; uri: string };
export type CommunityDraft = {
  id: string;
  type: typeof communityPostTypes[number]['key'];
  title: string;
  body: string;
  category: string;
  photos: CommunityPhoto[];
};
type UploadedPhoto = { path: string; mime_type: string; size_bytes: number };
export type CommunitySubmission = { draft: CommunityDraft; photos: UploadedPhoto[] };
type ConfirmedPost = { id: string; published: boolean; status: string };

const changedAccount = () => new Error('La sesión cambió. Volvé a abrir Comunidad con tu cuenta.');

export function communityDraftError(draft: CommunityDraft) {
  const type = communityPostTypes.find(option => option.key === draft.type);
  if (!type || !operationId(draft.id) || draft.photos.length > communityPhotoLimit) return 'Revisá los datos de la publicación.';
  if (type.titleRequired && draft.title.trim().length < 3) return 'Ingresá un título de al menos 3 caracteres.';
  if (draft.body.trim().length < 10) return 'Escribí una descripción de al menos 10 caracteres.';
  if (draft.title.length > 180 || draft.body.length > 5000 || draft.category.length > 120) return 'Revisá la longitud de los campos.';
  return '';
}

export async function prepareCommunityPost(owner: string) {
  const response = await workflowRequest({ owner }, 'community-workflow', { action: 'prepare_mobile_post' }).catch(error => {
    if (error?.status === 404) throw new Error('La publicación desde la app todavía no está habilitada en este servidor.');
    throw error;
  });
  if (response.ready !== true) throw new Error('No pudimos preparar la publicación para esta cuenta.');
}

export async function uploadCommunityPhotos(owner: string, draft: CommunityDraft): Promise<UploadedPhoto[]> {
  if (!operationId(owner) || !operationId(draft.id) || draft.photos.length > communityPhotoLimit) throw changedAccount();
  if (!draft.photos.length) return [];
  const bucket = supabase.storage.from('urbanfix-assets');
  const saved: UploadedPhoto[] = [];
  for (const photo of draft.photos) {
    if (!operationId(photo.id)) throw new Error('Volvé a seleccionar esa foto.');
    const { buffer, type } = await readDeviceImage(photo.uri, PROFILE_IMAGE_LIMIT);
    const { data, error } = await runAuthTransition(() => supabase.auth.getSession());
    if (error || data.session?.user.id !== owner) throw changedAccount();
    const path = `${owner}/community/${draft.id}/${photo.id}.${type.ext}`;
    const result = await withStartupDeadline(() => bucket.upload(path, buffer, {
      contentType: type.mime, upsert: false,
    }), { timeout: 30000 });
    // A retry can encounter an already uploaded file. The server verifies its size and type before attaching it.
    if (result.error && !['409', 'Duplicate'].includes(String(result.error.statusCode))
        && !['409', 'Duplicate'].includes(String(result.error.status))) {
      throw new Error('No pudimos subir una foto. Revisá la conexión y reintentá.');
    }
    saved.push({ path, mime_type: type.mime, size_bytes: buffer.byteLength });
  }
  return saved;
}

export async function submitCommunityPost(owner: string, { draft, photos }: CommunitySubmission): Promise<ConfirmedPost> {
  const invalid = communityDraftError(draft);
  if (invalid) throw new Error(invalid);
  const value = await workflowRequest({ owner }, 'community-workflow', {
    action: 'create_mobile_post',
    data: {
      creation_id: draft.id,
      post_type: draft.type,
      title: draft.title.trim(),
      body: draft.body.trim(),
      category: draft.category.trim(),
      photos,
      photo_consent: photos.length > 0,
    },
  });
  const row = value.post;
  if (row?.id !== draft.id || row.author_id !== owner
      || typeof row.is_published !== 'boolean' || !['pending', 'approved', 'rejected'].includes(row.moderation_status)) {
    throw new Error('El servidor todavía no confirmó el envío. Podés reintentar la misma publicación.');
  }
  return { id: row.id, published: row.is_published && row.moderation_status === 'approved', status: row.moderation_status };
}
