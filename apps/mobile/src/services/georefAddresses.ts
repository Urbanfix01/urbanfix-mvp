import { createDeadlineFetch } from '../lib/deadlineFetch';
import { mapCoordinate } from '../utils/mapGeometry';

type Area = { nombre?: string };
type GeorefRow = {
  nomenclatura?: string;
  localidad?: Area | null;
  localidad_censal?: Area | null;
  departamento?: Area | null;
  provincia?: Area | null;
  ubicacion?: { lat?: unknown; lon?: unknown } | null;
};

type AddressArea = { locality?: string; province?: string };
export type GeorefAddress = {
  id: string;
  address: string;
  city: string;
  province: string;
  point: ReturnType<typeof mapCoordinate>;
};

export async function searchArgentineAddresses(
  address: string,
  { locality, province }: AddressArea,
  signal: AbortSignal,
  fetcher: typeof fetch = fetch,
): Promise<GeorefAddress[]> {
  const params = new URLSearchParams({ direccion: address.trim(), max: '5' });
  if (locality?.trim()) params.set('localidad', locality.trim());
  if (province?.trim()) params.set('provincia', province.trim());
  const request = createDeadlineFetch(fetcher, 10000);
  const response = await request(`https://apis.datos.gob.ar/georef/api/v2.0/direcciones?${params}`, { signal });
  if (!response.ok) throw new Error('No pudimos consultar Georef.');
  const payload = await response.json();
  if (!Array.isArray(payload?.direcciones)) throw new Error('No pudimos leer la búsqueda de Georef.');

  const results = new Map<string, GeorefAddress>();
  for (const row of payload.direcciones as GeorefRow[]) {
    if (typeof row?.nomenclatura !== 'string' || !row.nomenclatura.trim()) continue;
    const address = row.nomenclatura.trim();
    const point = mapCoordinate(row.ubicacion?.lat, row.ubicacion?.lon);
    const id = `${address}:${point?.lat ?? ''}:${point?.lng ?? ''}`;
    results.set(id, {
      id,
      address,
      city: row.localidad?.nombre || row.localidad_censal?.nombre || row.departamento?.nombre || '',
      province: row.provincia?.nombre || '',
      point,
    });
  }
  return [...results.values()];
}
