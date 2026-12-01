import { parseDecimalInput } from './number';

export type SurfaceMeasurementKind = 'surface' | 'door' | 'window';

export type SurfaceMeasurement = {
  id: number;
  kind: SurfaceMeasurementKind;
  length: string;
  width: string;
  directArea: string;
  useDirectArea: boolean;
};

export function createSurfaceMeasurement(id: number, kind: SurfaceMeasurementKind = 'surface'): SurfaceMeasurement {
  return { id, kind, length: '', width: '', directArea: '', useDirectArea: false };
}

function isSurfaceMeasurement(value: unknown): value is SurfaceMeasurement {
  if (!value || typeof value !== 'object') return false;
  const row = value as Partial<SurfaceMeasurement>;
  return typeof row.id === 'number' && Number.isSafeInteger(row.id) && row.id >= 0
    && (row.kind === 'surface' || row.kind === 'door' || row.kind === 'window')
    && typeof row.length === 'string' && typeof row.width === 'string'
    && typeof row.directArea === 'string' && typeof row.useDirectArea === 'boolean'
    && (!row.useDirectArea || row.kind === 'surface');
}

export function readSurfaceMeasurements(value: unknown): SurfaceMeasurement[] | undefined {
  if (!Array.isArray(value) || !value.every(isSurfaceMeasurement)) return undefined;
  if (new Set(value.map(row => row.id)).size !== value.length) return undefined;
  return summarizeSurfaceMeasurements(value).net === null ? undefined : value;
}

function positiveNumber(value: number) {
  return Number.isFinite(value) && value > 0;
}

function normalizeArea(area: number) {
  const rounded = Number(area.toPrecision(15));
  return Number.isFinite(rounded) ? rounded : area;
}

function measurementArea(measurement: SurfaceMeasurement) {
  if (measurement.kind === 'surface' && measurement.useDirectArea) {
    const area = parseDecimalInput(measurement.directArea);
    return positiveNumber(area) ? area : null;
  }

  const length = parseDecimalInput(measurement.length);
  const width = parseDecimalInput(measurement.width);
  if (!positiveNumber(length) || !positiveNumber(width)) return null;
  const area = length * width;
  return positiveNumber(area) ? normalizeArea(area) : null;
}

function sumAreas(areas: Array<number | null>) {
  let total = 0;
  for (const area of areas) {
    if (area === null) return null;
    total += area;
  }
  return Number.isFinite(total) ? normalizeArea(total) : null;
}

export function summarizeSurfaceMeasurements(measurements: readonly SurfaceMeasurement[]) {
  const rows = measurements.map(measurement => ({ ...measurement, area: measurementArea(measurement) }));
  const surfaces = rows.filter(row => row.kind === 'surface');
  const openings = rows.filter(row => row.kind !== 'surface');
  const gross = surfaces.length ? sumAreas(surfaces.map(row => row.area)) : null;
  const deductions = sumAreas(openings.map(row => row.area));
  const remaining = gross !== null && deductions !== null ? normalizeArea(gross - deductions) : null;
  const net = remaining !== null && remaining > 0 ? remaining : null;
  const error = gross === null ? 'Completá las medidas de todas las superficies con valores mayores a cero.'
    : deductions === null ? 'Completá el ancho y el alto de cada puerta o ventana.'
      : net === null ? 'El descuento debe ser menor que la superficie bruta.'
        : '';

  return { surfaces, openings, gross, deductions, net, error };
}
