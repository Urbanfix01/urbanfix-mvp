type RubroSourceItem = { name?: string | null; category?: string | null; rubro?: string | null; source_ref?: string | null; isMedianera?: boolean };

// Aliases expand rubric searches. Signals identify items in that rubric without expanding specific queries.
const RUBROS: Array<[label: string, aliases: string[], signals: string[]]> = [
  ['Electricidad', ['electricista', 'electricistas', 'instalaciones eléctricas'], ['iluminación', 'tablero eléctrico', 'disyuntor', 'tomacorrientes']],
  ['Plomería', ['plomero', 'plomeros', 'fontanería', 'fontanero', 'fontaneros'], ['grifería', 'gasfitería', 'cañerías de agua', 'termofusión']],
  ['Sanitarios', ['sanitario', 'instalaciones sanitarias'], ['artefactos sanitarios', 'loza sanitaria']],
  ['Agua y cloaca', ['agua cloaca', 'cloaca pluvial ventilacion', 'cloaca', 'cloacas', 'desagües'], []],
  ['Pluvial', ['pluviales', 'drenaje pluvial', 'desagüe pluvial', 'desagües pluviales', 'instalación pluvial'], []],
  ['Agua e incendio', ['agua incendio', 'protección contra incendios', 'red de incendio'], ['hidrantes', 'rociadores']],
  ['Gas', ['gasista', 'gasistas', 'instalaciones de gas', 'regulador de gas'], ['gas natural']],
  ['Albañilería', ['albañil', 'albañiles', 'mampostería', 'mampostería tabiquería', 'mampostería y tabiquería', 'muros de ladrillo'], []],
  ['Pintura', ['pinturas', 'pintor', 'pintores', 'pintar', 'pintado'], ['látex', 'esmalte', 'enduido']],
  ['Refrigeración y aire acondicionado', ['refrigeración', 'aire acondicionado', 'aires acondicionados', 'aire acond', 'a acond', 'a acondicionado', 'refrigerista', 'refrigeristas', 'climatización', 'hvac'], ['equipo split', 'split', 'multisplit', 'roof top', 'cámara de frío']],
  ['Cerrajería', ['cerrajero', 'cerrajeros'], ['cerradura', 'cerraduras', 'cambio de combinación']],
  ['Impermeabilización', ['impermeabilizaciones', 'impermeabilizar', 'humedad'], ['membranas', 'membrana', 'hidrófugo', 'filtraciones']],
  ['Cubiertas y techos', ['cubiertas', 'techos', 'techista', 'techado', 'zinguería', 'tejas'], []],
  ['Aislaciones', ['aislación', 'aislamiento', 'aislamientos', 'aislación térmica', 'aislación acústica', 'lana de vidrio'], []],
  ['Durlock y yesería', ['durlock', 'drywall', 'yesero', 'yesería', 'placa de yeso', 'placas de yeso', 'tabique de yeso'], []],
  ['Cielorrasos', ['cielorraso', 'cielorrazos', 'cielos rasos', 'cielo raso', 'falso techo'], []],
  ['Revoques', ['revoque', 'revocar', 'enlucido'], ['revoque grueso', 'revoque fino']],
  ['Contrapisos', ['contrapiso', 'carpeta cementicia', 'carpeta de nivelación'], []],
  ['Pisos y revestimientos', ['pisos', 'revestimientos', 'revestimiento', 'solados', 'solador'], ['colocador de pisos', 'cerámicos', 'porcelanatos']],
  ['Pisos', ['solados'], []],
  ['Revestimientos', ['revestimiento'], []],
  ['Zócalos', ['zócalo', 'rodapiés', 'rodapié'], []],
  ['Carpintería', ['carpinterías', 'carpintero', 'carpinteros'], ['muebles de madera', 'muebles a medida', 'melamina', 'placard']],
  ['Herrería', ['herrero', 'herreros'], ['rejas', 'reja', 'puerta de hierro']],
  ['Vidriería y aberturas', ['vidriería', 'vidriero', 'aberturas', 'cristalería', 'cristalero'], ['ventanas de aluminio', 'doble vidriado']],
  ['Soldadura', ['soldaduras', 'soldador', 'soldar', 'soldadura mig'], ['soldadura tig']],
  ['Portones automáticos', ['portón automático', 'automatizar portón', 'motor de portón', 'automatización de portones'], []],
  ['Alarmas y cámaras', ['alarma', 'alarmas', 'cctv', 'videovigilancia', 'cámaras de seguridad', 'seguridad electrónica'], []],
  ['Redes y datos', ['redes de datos', 'cableado estructurado', 'fibra óptica', 'red informática'], ['wifi']],
  ['Calefacción', ['calefaccionista'], ['radiadores', 'calderas', 'caldera', 'piso radiante', 'losa radiante']],
  ['Energía solar', ['energías renovables', 'paneles solares'], ['fotovoltaica', 'fotovoltaico', 'termotanque solar']],
  ['Jardinería y poda', ['jardinería', 'jardinero', 'jardineros', 'poda', 'paisajismo'], ['parquización']],
  ['Limpieza post obra', ['limpieza final de obra', 'limpieza de obra', 'limpieza post construcción'], []],
  ['Control de plagas', ['fumigación', 'fumigador', 'desinsectación', 'desratización'], []],
  ['Mantenimiento de piletas', ['mantenimiento de piscinas', 'piletas', 'piscinas', 'limpieza de piscina'], ['filtrado de pileta']],
  ['Mantenimiento de consorcios', ['mantenimiento edilicio', 'consorcios', 'mantenimiento de edificios'], []],
  ['Mantenimiento comercial', ['mantenimiento de locales', 'mantenimiento de comercios'], []],
  ['Baños y cocinas', ['reforma de baño', 'reforma de cocina', 'remodelación de baño', 'remodelación de cocina'], []],
  ['Demoliciones', ['demolición', 'demoler', 'demolicionista', 'derribo', 'picado'], []],
  ['Excavaciones', ['excavación', 'excavar', 'zanjeo', 'zanjas'], []],
  ['Movimiento de suelo', ['movimiento de suelos', 'nivelación', 'compactación', 'relleno', 'terraplenado'], []],
  ['Estructuras de hormigón', ['estructuras', 'hormigón armado', 'encofrado'], ['armadura', 'encadenados', 'vigas de hormigón']],
  ['Estructuras metálicas', ['estructura metálica', 'perfiles metálicos'], ['estructura de acero']],
  ['Preliminares', ['tareas preliminares'], ['obrador', 'replanteo', 'cerco provisorio']],
  ['Medianeras', ['medianera', 'muro divisorio', 'pared divisoria'], []],
  ['Ventilación', ['extracción de aire'], ['extractor', 'extractores', 'conductos de ventilación']],
  ['Equipamiento', ['equipamiento de obra', 'equipos de obra'], ['artefactos']],
  ['Jornales y visitas', ['jornales', 'jornal', 'jornalero'], ['visita técnica', 'diagnóstico']],
  ['General', ['varios', 'servicios generales', 'otros trabajos'], []],
];

export const normalizeRubroText = (value: string | null | undefined) =>
  String(value || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

function termPattern(terms: readonly string[]) {
  return terms.map(normalizeRubroText).sort((left, right) => right.length - left.length).join('|');
}

export const catalogRubros = RUBROS.map(([label, aliases, signals]) => {
  const words = [label, ...aliases];
  const pattern = '\\b(?:' + termPattern([...words, ...signals]) + ')\\b';
  return { label, key: normalizeRubroText(label), matches: new RegExp(pattern), query: new RegExp('\\b(?:' + termPattern(words) + ')\\b', 'g') };
});

const aliasesByText = new Map(RUBROS.flatMap(([label, aliases]) => [label, ...aliases].map(term => [normalizeRubroText(term), normalizeRubroText(label)] as const)));
const labelsByKey = new Map(catalogRubros.map(rubro => [rubro.key, rubro.label]));
export const PLUMBING_SUBRUBROS = ['sanitarios', 'agua y cloaca', 'pluvial'] as const;
export type PlumbingSubrubro = typeof PLUMBING_SUBRUBROS[number];

// The displayed groups consolidate filters without changing saved specialty keys.
const rubroGroups = new Map<string, { members: readonly string[]; description: string }>([
  ['plomeria', { members: PLUMBING_SUBRUBROS, description: 'Sanitarios, agua, cloacas y pluviales' }],
  ['pisos y revestimientos', { members: ['pisos', 'revestimientos'], description: 'Colocación de pisos y revestimientos' }],
]);
const groupsByMember = new Map([...rubroGroups].flatMap(([group, { members }]) => members.map(member => [member, group])));
export function displayedRubroKey(key: string) {
  const known = aliasesByText.get(key) ?? key;
  return groupsByMember.get(known) ?? known;
}
export const rubroGroupDescription = (key: string) => rubroGroups.get(key)?.description;

const rubroSearchTerms = new Map<string, string>();
for (const [term, key] of aliasesByText) {
  const group = displayedRubroKey(key);
  rubroSearchTerms.set(group, `${rubroSearchTerms.get(group) ?? ''} ${term}`);
}
export function matchesRubroOption(key: string, query: string) {
  const text = `${key} ${rubroSearchTerms.get(key) ?? ''}`;
  return normalizeRubroText(query).split(' ').filter(Boolean).every(word => text.includes(word));
}

const webRubroKeys = new Map([
  'REFRIGERACION', 'SANITARIOS', 'PRELIMINARES', 'DEMOLICIONES', 'ESTRUCTURAS',
  'MAMPOSTERIA Y TABIQUERIA', 'MEDIANERAS', 'AISLACIONES', 'CUBIERTAS', 'REVOQUES', 'CONTRAPISOS',
  'REVESTIMIENTOS', 'PISOS', 'ZOCALOS', 'CARPINTERIAS', 'VIDRIERIA', 'PINTURAS',
  'ELECTRICIDAD', 'AGUA/INCENDIO', 'VENTILACION', 'GAS', 'EQUIPAMIENTO', 'VARIOS',
].map(rubro => {
  const key = normalizeRubroText(rubro);
  return [key, aliasesByText.get(key) ?? key];
}));
const webRubroGroups = new Set(webRubroKeys.values());

export function resolveMasterRubro(item: RubroSourceItem) {
  const source = normalizeRubroText(item.source_ref);
  const category = normalizeRubroText(item.category);
  const serverRubro = normalizeRubroText(item.rubro);
  const sourceRubro = source.startsWith('mo rubro ') ? source.slice(9) : '';
  for (const value of [sourceRubro, category, serverRubro, source]) {
    const key = aliasesByText.get(value);
    if (key && key !== 'general') return key;
    if (value && value !== 'varios' && value !== 'general') {
      const match = catalogRubros.find(rubro => rubro.key !== 'general' && rubro.matches.test(value));
      if (match) return match.key;
    }
  }
  const name = normalizeRubroText(item.name);
  const match = catalogRubros.find(rubro => rubro.key !== 'general' && rubro.matches.test(name));
  const descriptiveCategory = category !== source && !/^(?:cifras|aaieric|mo rubro)\b/.test(category) ? category : '';
  return match?.key || descriptiveCategory || 'general';
}

export const formatRubroLabel = (key: string) => labelsByKey.get(normalizeRubroText(key))
  || (key ? key.charAt(0).toUpperCase() + key.slice(1) : 'General');

export function isPluvialItem(item: RubroSourceItem) {
  const category = normalizeRubroText(item.category);
  const pluvial = /\bpluvial(?:es)?\b/;
  // The mixed source category also contains sewer and ventilation work.
  return /^pluvial(?:es)?$/.test(normalizeRubroText(item.rubro)) || pluvial.test(normalizeRubroText(item.name))
    || pluvial.test(category) && !/\b(?:cloacas?|ventilacion)\b/.test(category);
}

const waterAndSewerWork = /\b(?:cloacas?|cloacal(?:es)?|desagues?|canerias?|termofusion|camaras? de inspeccion|camaras? septicas?|pozos? ciegos?|biodigestor(?:es)?|tanques?|cisternas?|bombas?|llaves? de paso|prueba hidraulica)\b/;
const sanitaryFixture = /\b(?:artefactos? sanitarios?|inodoros?|bidets?|baneras?|bachas?|lavatorios?|vanitory|griferias?|monocomandos?|canillas?)\b/;
const waterAndSewerCategory = /^(?:agua\b|cloaca|desague|biodigestor|destapaciones|tanques|bombas)/;

export function plumbingSubrubro(item: RubroSourceItem): PlumbingSubrubro {
  if (isPluvialItem(item)) return 'pluvial';
  const name = normalizeRubroText(item.name);
  if (waterAndSewerWork.test(name)) return 'agua y cloaca';
  // Some fixtures are filed under a broad sewer or water category.
  if (sanitaryFixture.test(name)) return 'sanitarios';
  const category = normalizeRubroText(item.category);
  return waterAndSewerCategory.test(category) || resolveMasterRubro(item) === 'agua y cloaca'
    ? 'agua y cloaca' : 'sanitarios';
}

export function masterRubroKeys(item: RubroSourceItem) {
  const official = webRubroKeys.get(normalizeRubroText(item.rubro));
  const inferred = resolveMasterRubro(item);
  const keys = new Set([official ?? inferred]);
  // Keep mobile-specific groupings alongside the exact rubrics used on the web.
  if (!webRubroGroups.has(inferred)) keys.add(inferred);
  if (item.isMedianera) keys.add('medianeras');
  if (isPluvialItem(item)) keys.add('pluvial');
  for (const key of [...keys]) keys.add(displayedRubroKey(key));
  if (displayedRubroKey(inferred) === 'plomeria') keys.add('plomeria');
  return keys;
}

export function matchesMasterRubro(item: RubroSourceItem, key: string) {
  return key === 'all' || masterRubroKeys(item).has(key);
}

export function buildMasterRubroOptions(items: RubroSourceItem[]) {
  const present = new Set(items.flatMap(item => [...masterRubroKeys(item)].map(displayedRubroKey)));
  const known = catalogRubros.filter(rubro => present.has(rubro.key));
  const extra = [...present].filter(key => !labelsByKey.has(key)).sort((left, right) => left.localeCompare(right, 'es'));
  return [...known.map(({ key, label }) => ({ key, label })), ...extra.map(key => ({ key, label: formatRubroLabel(key) }))];
}
