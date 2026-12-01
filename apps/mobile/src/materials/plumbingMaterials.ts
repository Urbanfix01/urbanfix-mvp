import { normalizeRubroText } from '../utils/rubros';

const PIPE_TYPES = {
  ppr: 'PP-R por termofusión',
  pp: 'Polipropileno roscado',
  pressure: 'PVC para agua a presión',
  polyethylene: 'Polietileno (PE)',
  pex: 'PEX y multicapa',
  copper: 'Cobre',
  metal: 'Metal roscado',
  glued: 'PVC sanitario pegado',
  gasket: 'Desagüe con junta elástica',
  storm: 'Desagüe pluvial',
  valves: 'Válvulas y llaves',
  drains: 'Sifones y conexiones de descarga',
  flexible: 'Flexibles y conexiones de artefactos',
} as const;

export type PipeType = keyof typeof PIPE_TYPES;

export const pipeTypeOptions = Object.entries(PIPE_TYPES).map(([key, label]) => ({ key, label }));

const pipeTypesByFamily: Partial<Record<string, PipeType>> = {
  'Tubos de termofusión PP-R': 'ppr',
  'Conexiones de termofusión PP-R': 'ppr',
  'Adaptadores mixtos PP-R': 'ppr',
  'Polipropileno roscado para agua': 'pp',
  'Conexiones metálicas roscadas': 'metal',
  'PVC para agua a presión': 'pressure',
  'Polietileno y conexiones de espiga': 'polyethylene',
  'PEX y tubos multicapa': 'pex',
  'Cobre y conexiones soldables': 'copper',
  'Desagüe de PVC con pegado': 'glued',
  'Desagüe con junta elástica': 'gasket',
  'Captación y desagüe pluvial': 'storm',
  'Válvulas, llaves y control de agua': 'valves',
  'Piletas, sifones y conexiones de descarga': 'drains',
  'Flexibles y conexiones de artefactos': 'flexible',
};

export function pipeTypeForFamily(family: string) {
  return pipeTypesByFamily[family];
}

export function canFilterPipeType(rubro: string) {
  return rubro === 'all' || rubro === 'plomeria';
}

const mm = (...sizes: number[]) => sizes.map(size => `${size} mm`);
const pulgadas = (...sizes: string[]) => sizes.map(size => `${size}″`);

// Reference sizes for common pipe systems. The picker records the selected measure, independent of any SKU.
const threadSizes = pulgadas('1/2', '3/4', '1', '1 1/4', '1 1/2', '2');
const waterSizes = mm(20, 25, 32, 40, 50, 63);
const drainSizes = mm(40, 50, 63, 110, 160);
const sizesByType: Record<PipeType, string[]> = {
  ppr: waterSizes,
  pp: threadSizes,
  metal: threadSizes,
  pressure: waterSizes,
  polyethylene: waterSizes,
  pex: mm(16, 20, 25, 26, 32),
  copper: mm(12, 15, 18, 22, 28),
  glued: drainSizes,
  gasket: drainSizes,
  storm: mm(63, 110),
  valves: threadSizes,
  drains: [],
  flexible: threadSizes,
};

export type PipeMeasureField = { label: string; options: readonly string[] };

export function pipeMeasureFields(type: PipeType, name: string, specification: string): PipeMeasureField[] {
  const piece = normalizeRubroText(name);
  const details = normalizeRubroText(specification);
  const isThreaded = type === 'pp' || type === 'metal' || type === 'flexible' || type === 'valves'
    || type === 'polyethylene' && /\bespiga\b/.test(piece);
  const options = isThreaded ? threadSizes : sizesByType[type];
  const field = (label: string): PipeMeasureField => ({ label, options });
  const thread = (label: string): PipeMeasureField => ({ label, options: threadSizes });
  const hasBranch = /^tee\b|^ramal\b/.test(piece);
  const mixed = !isThreaded && /\b(?:rosca|roscado|roscada)\b/.test(piece)
    || type === 'polyethylene' && piece.includes('espiga') && piece.includes('rosca');

  if (type === 'storm') {
    if (/\b(?:embudos?|bajada|sumidero)\b/.test(piece)) return [field('Diámetro o sección de salida')];
    return [];
  }
  if (type === 'drains') {
    return /\b(?:diametro|diametros|rosca|roscas)\b/.test(details) ? [field('Medida de conexión')] : [];
  }
  if (type === 'flexible' && /\b(?:descarga|roseta)\b/.test(piece)) {
    return [{ label: 'Diámetro de conexión', options: [] }];
  }
  if (mixed && hasBranch) return [field('Diámetro principal'), thread('Rosca de derivación')];
  if (mixed) return [field(isThreaded ? 'Medida de espiga' : 'Diámetro del tubo'), thread('Rosca nominal')];
  if (/^tee\b/.test(piece) && !details.includes('mismo diametro')
    && (/\b(?:reducida|reducido)\b/.test(piece) || details.includes('tres bocas'))) {
    return [field('Boca 1'), field('Derivación'), field('Boca 2')];
  }
  if (/^ramal doble\b/.test(piece)) {
    return [field('Diámetro principal'), field('Derivación 1'), field('Derivación 2')];
  }
  if (/^ramal\b.*\bventilacion\b/.test(piece)) {
    return [field('Diámetro principal'), field('Derivación'), field('Ventilación')];
  }
  if (/\b(?:reduccion|reducida|reducido|reductor)\b/.test(piece)
    || /\b(?:entrada y salida|ambos extremos)\b/.test(details) && isThreaded) {
    return [field('Entrada'), field('Salida')];
  }
  if (hasBranch && /\b(?:diametros|derivacion)\b/.test(details) && !details.includes('mismo diametro')) {
    return [field('Diámetro principal'), field('Derivación')];
  }
  if (/\b(?:montura de derivacion|collar de toma|codo con acometidas)\b/.test(piece)) {
    return [field('Diámetro principal'), field('Derivación')];
  }
  return [field(isThreaded ? 'Medida nominal' : 'Diámetro')];
}

export function formatPipeMeasure(fields: readonly PipeMeasureField[], values: readonly string[]) {
  const measurements = fields.map((_, index) => values[index]?.trim() ?? '');
  if (!measurements.length || measurements.some(value => !/[1-9]/.test(value)
    || !/(?:mm|cm|["″]|\bin\b|\bpulg(?:adas?)?\b|\bdn\s*\d)/i.test(value))) {
    return '';
  }
  if (measurements.every(value => /^\d+(?:[,.]\d+)? mm$/.test(value))) {
    return measurements.map(value => value.slice(0, -3)).join(' × ') + ' mm';
  }
  return measurements.join(' × ');
}
