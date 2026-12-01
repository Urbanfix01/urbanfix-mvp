export type OperationRow = Record<string, any>;
export const JOB_STATES: Record<string, string> = { selected: 'Por coordinar', scheduled: 'Agendado', in_progress: 'En curso', completed: 'Completado', cancelled: 'Cancelado' };
export const operationId = (value: unknown): value is string => typeof value === 'string' && /^[a-f\d]{8}-[a-f\d]{4}-[1-5][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(value);
export const operationMoney = (value: unknown) => typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value.toLocaleString('es-AR', { style: 'currency', currency: 'ARS' }) : 'Importe no informado';
export const operationDay = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
export function calendarDay(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[12]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`); return Number.isFinite(date.getTime()) && operationDay(date) === value;
}
export const operationTimezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Argentina/Buenos_Aires';
export function operationLocalTime(value: unknown) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return '';
  const date = new Date(value); return `${operationDay(date)}T${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}
export function visitFields(input: { starts_at: string; ends_at: string; notes: string }, now = Date.now()) {
  const parse = (raw: string) => {
    if (!/^[12]\d{3}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) throw Error('Ingresá una fecha y hora válidas.');
    const date = new Date(raw);
    if (!Number.isFinite(date.getTime()) || operationLocalTime(date.toISOString()) !== raw) throw Error('La fecha u hora no existe en la zona horaria del teléfono.'); return date;
  };
  const start = parse(input.starts_at), end = input.ends_at ? parse(input.ends_at) : null;
  if (start.getTime() <= now || end && end <= start) throw Error('El inicio debe ser futuro y el fin posterior al inicio.');
  if (input.notes.trim().length > 1000) throw Error('Las notas admiten hasta 1000 caracteres.');
  return { starts_at: start.toISOString(), ends_at: end?.toISOString() || null, notes: input.notes.trim() || null };
}
export function offerFields(input: OperationRow, priced: boolean) {
  const optional = (raw: unknown, hours = false) => {
    if (raw == null || raw === '' || typeof raw === 'string' && !raw.trim()) return null;
    const text = String(raw).trim().replace(',', '.');
    if (!/^\d+(?:\.\d{1,2})?$/.test(text)) throw Error('Revisá importe y horas.');
    const value = Number(text);
    if (!Number.isFinite(value) || value < 0 || value > (hours ? 87600 : 99999999.99) || hours && (!Number.isInteger(value) || value < 1)) throw Error('Revisá importe y horas.'); return value;
  };
  if (typeof input.message !== 'string' || !input.message.trim() || input.message.trim().length > 1500) throw Error('Escribí el alcance o presentación, hasta 1500 caracteres.');
  const price = priced ? optional(input.price_ars) : null;
  if (priced && price === null) throw Error('Completá el importe de la propuesta.');
  return { message: input.message.trim(), price_ars: price, visit_eta_hours: optional(input.visit_eta_hours, true), eta_hours: priced ? optional(input.eta_hours, true) : null };
}
