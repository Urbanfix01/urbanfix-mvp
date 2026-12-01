import type { MapPoint } from '../types/maps';
import { mapCoordinate, mapRegionForPoints } from './mapGeometry';
import { isApproved, isClosed, isPending, normalizeStatus } from './status';

type WorkLocation = { location_lat?: unknown; location_lng?: unknown; location_address?: string | null; address?: string | null };
type QuoteMapJob = WorkLocation & {
  id: string; created_at: string; status?: string | null; client_name?: string | null; title?: string | null;
  total_amount?: number | null; archived_at?: string | null; deleted_at?: string | null;
};
const workAddress = (job: WorkLocation) => job.location_address?.trim() || job.address?.trim() || '';

export const ONGOING_WORK_COLOR = '#3859AE';
export type WorkMapRecord = Omit<MapPoint, 'lat' | 'lng'> & { workTitle: string };
export type WorkMapPoint = MapPoint & { workTitle: string };

export function quoteMapData(jobs: readonly QuoteMapJob[], now = new Date(), allDates = false) {
  const cutoff = new Date(now); cutoff.setMonth(cutoff.getMonth() - 3);
  const points: WorkMapPoint[] = [];
  const unlocated: WorkMapRecord[] = [];
  for (const job of jobs) {
    const created = new Date(job.created_at);
    if (job.archived_at || job.deleted_at || !Number.isFinite(created.getTime()) || (!allDates && created < cutoff)) continue;
    const lifecycle = normalizeStatus(job.status);
    const status = isClosed(job.status) ? { key: 'closed', label: 'Cerrado', color: '#059669' }
      : lifecycle === 'scheduled' ? { key: 'scheduled', label: 'Agendado', color: ONGOING_WORK_COLOR }
      : lifecycle === 'in_progress' ? { key: 'in_progress', label: 'En curso', color: ONGOING_WORK_COLOR }
      : isApproved(job.status) ? { key: 'approved', label: 'Aprobado', color: '#10B981' }
      : isPending(job.status) ? { key: 'pending', label: 'Presupuestado', color: '#F59E0B' } : null;
    if (!status) continue;
    const coordinate = mapCoordinate(job.location_lat, job.location_lng);
    const amount = typeof job.total_amount === 'number' && Number.isFinite(job.total_amount) && job.total_amount >= 0
      ? job.total_amount : null;
    const row: WorkMapRecord = {
      id: job.id, title: job.client_name?.trim() || `Presupuesto #${job.id.slice(0, 4).toUpperCase()}`,
      workTitle: job.title?.trim() || '', amount: amount ?? 0, address: workAddress(job), createdAt: job.created_at, status,
      ...(amount === null ? { amountLabel: 'Importe sin confirmar' } : {}),
    };
    if (coordinate) points.push({ ...row, ...coordinate });
    else unlocated.push(row);
  }
  return { points, unlocated, missingLocationCount: unlocated.length, region: mapRegionForPoints(points) };
}

export function quoteWorkMapLinks(job: WorkLocation) {
  const coordinate = mapCoordinate(job.location_lat, job.location_lng);
  const address = workAddress(job);
  if (!coordinate && !address) return null;
  const query = coordinate ? `${coordinate.lat},${coordinate.lng}` : encodeURIComponent(address);
  return { embedUrl: `https://maps.google.com/maps?q=${query}&t=m&z=15&output=embed&iwloc=near`,
    externalUrl: `https://www.google.com/maps/search/?api=1&query=${query}` };
}
