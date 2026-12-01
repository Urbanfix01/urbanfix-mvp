import type { ClientTechnicianProfile } from '../api/client';

export const PROFILE_IMAGE_LIMIT = 8 * 1024 * 1024;
export const isLocalProfileImage = (value: string) => /^(?:file:|content:|blob:|data:image\/)/i.test(value);

export function publicProfileImage(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password
      || /\/urbanfix-private(?:\/|$)|\/storage\/v1\/object\/(?:sign|authenticated)\//i.test(decodeURIComponent(url.pathname))
      || [...url.searchParams.keys()].some(key => /^(token|signature|access_token|refresh_token)$/i.test(key))) return null;
    return url.toString();
  } catch { return null; }
}

export function professionalSocialUrl(value: string, hosts: string[], label: string): string | null {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.port
      || !hosts.some(host => url.hostname === host || url.hostname.endsWith(`.${host}`))) throw Error();
    url.protocol = 'https:';
    return url.toString();
  } catch { throw new Error(`${label}: ingresá un enlace público válido de esa red.`); }
}

export function professionalIdentityError(name: string, business: string, phone: string): string {
  if (!name.trim() || name.trim().length > 140) return 'Ingresá tu nombre y apellido (hasta 140 caracteres).';
  if (!business.trim() || business.trim().length > 180) return 'Ingresá el nombre comercial (hasta 180 caracteres).';
  const digits = phone.replace(/\D/g, '');
  if (!/^\+?[\d\s().-]+$/.test(phone.trim()) || phone.length > 40 || digits.length < 8 || digits.length > 15) return 'Ingresá un teléfono válido, con código de área o país.';
  return '';
}

export function professionalPercent(value: string): number | null {
  if (!value.trim()) return null;
  const raw = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) throw new Error('El descuento debe ser un número entre 0 y 100.');
  const percent = Number(raw);
  if (percent > 100) throw new Error('El descuento debe ser un número entre 0 y 100.');
  return percent;
}

export function professionalSpecialties(value: unknown): string[] {
  let values: unknown[] = Array.isArray(value) ? value : [];
  if (typeof value === 'string') {
    const raw = value.trim();
    values = raw.split(/[,;\n]/);
    if (raw.startsWith('[')) {
      try {
        const parsed: unknown = JSON.parse(raw);
        if (Array.isArray(parsed)) values = parsed;
      } catch {
        // Keep supporting specialties entered as a plain list.
      }
    }
  }
  return [...new Set(values.filter((item): item is string => typeof item === 'string').map(item => item.trim()).filter(Boolean))];
}

/** Explicit projection for a PRIVATE owner preview. Never copy the complete row. */
export function ownerProfessionalPreview(profile: Record<string, unknown>): Partial<ClientTechnicianProfile> {
  const text = (field: string) => typeof profile[field] === 'string' ? String(profile[field]).trim() : '';
  let hours = text('working_hours');
  if (/^[{[]/.test(hours)) { try { hours = String(JSON.parse(hours).label || '').trim(); } catch { hours = ''; } }
  const city = text('service_city') || text('city');
  return {
    id: text('id'), name: text('business_name') || text('full_name') || 'Profesional UrbanFix',
    business_name: text('business_name') || null, full_name: text('full_name') || null,
    phone: text('phone') || null, city, coverage_area: text('coverage_area') || city || null,
    specialty: professionalSpecialties(profile.specialties).join(' · ') || 'Especialidades sin informar',
    working_hours_label: hours || 'Horario no informado',
    avatar_url: publicProfileImage(profile.avatar_url), company_logo_url: publicProfileImage(profile.company_logo_url),
    banner_url: publicProfileImage(profile.banner_url),
    instagram_profile_url: professionalSocialUrlSafe(text('instagram_url') || text('instagram_profile_url'), ['instagram.com']),
    facebook_profile_url: professionalSocialUrlSafe(text('facebook_url') || text('facebook_profile_url'), ['facebook.com']),
    work_photo_urls: Array.isArray(profile.work_photo_urls) ? profile.work_photo_urls.map(publicProfileImage).filter((v): v is string => Boolean(v)).slice(0, 6) : [],
    address: text('coverage_area') || city || 'Cobertura no informada',
    lat: null, lng: null, rating: null, available_now: false,
  };
}

function professionalSocialUrlSafe(value: string, hosts: string[]): string | null {
  try { return professionalSocialUrl(value, hosts, 'Red social'); } catch { return null; }
}
