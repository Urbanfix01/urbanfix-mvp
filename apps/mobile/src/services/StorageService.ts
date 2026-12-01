import { Platform } from 'react-native';
import { File } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { supabase } from '../lib/supabase';
import { runAuthTransition } from '../lib/authTransitions';
import { PROFILE_IMAGE_LIMIT } from './professionalProfile';

function imageType(bytes: Uint8Array) {
  if (bytes.length >= 8 && [137,80,78,71,13,10,26,10].every((v,i) => bytes[i] === v)) return { ext: 'png', mime: 'image/png' };
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return { ext: 'jpg', mime: 'image/jpeg' };
  if (bytes.length >= 12 && String.fromCharCode(...bytes.slice(0,4)) === 'RIFF' && String.fromCharCode(...bytes.slice(8,12)) === 'WEBP') return { ext: 'webp', mime: 'image/webp' };
  throw new Error('Elegí una imagen JPG, PNG o WebP.');
}

/** Native Storage uploads use bytes, never React Native Blob/FormData. */
export async function uploadImageToSupabase(uri: string, userId: string, fileName: string) {
  if (!/^[a-z\d_-]{1,128}$/i.test(userId) || !/^[a-z\d_-][a-z\d_.-]{0,160}$/i.test(fileName) || fileName.includes('..')) throw new Error('No se pudo preparar la imagen de esta cuenta.');
  const assertOwner = async () => {
    const { data, error } = await runAuthTransition(() => supabase.auth.getUser());
    if (error || data.user?.id !== userId) throw new Error('La sesión cambió. Volvé a abrir tu perfil.');
  };
  await assertOwner();
  const { buffer, type } = await readDeviceImage(uri, PROFILE_IMAGE_LIMIT);
  await assertOwner();
  const stem = fileName.replace(/\.[^.]+$/, '');
  const path = `${userId}/${stem}_${randomUUID()}.${type.ext}`;
  const { error } = await supabase.storage.from('urbanfix-assets').upload(path, buffer, { contentType: type.mime, upsert: false });
  if (error) throw new Error('No pudimos subir la imagen. Revisá la conexión y volvé a intentar.');
  await assertOwner();
  const { data } = supabase.storage.from('urbanfix-assets').getPublicUrl(path);
  if (!data.publicUrl) throw new Error('No pudimos confirmar la imagen subida.');
  return data.publicUrl;
}

export async function readDeviceImage(uri: string, maxBytes = 15 * 1024 * 1024) {
  const limit = Math.round(maxBytes / (1024 * 1024));
  let buffer: ArrayBuffer;
  if (Platform.OS === 'web') {
    if (!/^(blob:|data:image\/)/i.test(uri)) throw new Error('Elegí una imagen desde tu dispositivo.');
    const response = await fetch(uri);
    buffer = await response.arrayBuffer();
  } else {
    if (!/^(file:|content:)/i.test(uri)) throw new Error('Elegí una imagen desde tu dispositivo.');
    const file = new File(uri);
    if (file.size > maxBytes) throw new Error(`La imagen debe pesar hasta ${limit} MB.`);
    buffer = await file.arrayBuffer();
  }
  if (!buffer.byteLength || buffer.byteLength > maxBytes) throw new Error(`La imagen debe pesar entre 1 byte y ${limit} MB.`);
  const type = imageType(new Uint8Array(buffer));
  return { buffer, type };
}
