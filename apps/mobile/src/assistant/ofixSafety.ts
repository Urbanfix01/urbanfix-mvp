// Safety wording follows UrbanFix Web's OFI-X guide. Keep this check local so
// the assistant can respond immediately, including without a connection.
const normalizeDesignSearch = (value: string) => value.normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

const hazards = [
  ['gas', /\b(?:(?:olor|huele|huelo|siento|sentimos)\b.{0,28}\bgas|(?:fuga|escape|perdida)\b.{0,25}\bgas|gas\b.{0,20}\b(?:escapando|fugando)|monoxido|intoxicacion)\b/],
  ['fire', /\b(?:incendio|fuego|humo|se esta quemando|se prende fuego|se prendio fuego|explosion)\b/],
  ['electrical', /\b(?:chispas|chispea|electrocuta\w*|descarga electrica|me dio corriente|me da corriente|cables? (?:caidos?|pelados?|expuestos?)|olor a quemado\b.{0,30}\b(?:tablero|enchufe|cable)|(?:tablero|enchufe|cable)\b.{0,30}\b(?:quemado|quemando))\b/],
  ['water', /\b(?:inundacion|inundando|inundado|agua\b.{0,35}\b(?:enchufe|electricidad|tablero|corriente)|(?:enchufe|tablero)\b.{0,30}\bagua)\b/],
  ['structure', /\b(?:derrumbe|colapso|se (?:esta )?cayendo (?:el techo|la pared|la losa)|se cayo (?:el techo|la pared|la losa))\b/],
] as const;
const negated = /\b(?:no\s*$|(?:no (?:hay|veo|siento|noto|tengo|sale|huele|existe|es|quiero|voy a|necesito)|sin)\b[^,;.!?]{0,70}$)/;
const clauses = (value: string | undefined) => String(value || '').split(/[.;!?\n]+|\bpero\b|\bsin embargo\b|\baunque\b|,|\by (?=(?:hay|sale|huele|veo|siento|tengo|esta|se|el|la|los|las|un|una)\b)/i).map(normalizeDesignSearch).filter(Boolean);

function asserted(clause: string, pattern: RegExp) {
  return [...clause.matchAll(new RegExp(pattern.source, 'g'))].some(match => !negated.test(clause.slice(0, match.index ?? 0)));
}

function detectedRisk(question: string | undefined): keyof typeof messages | null {
  const parts = clauses(question);
  // A specific hazard takes priority over an earlier generic "urgente" clause.
  for (const [kind, pattern] of hazards) if (parts.some(clause => asserted(clause, pattern))) return kind;
  if (parts.some(clause => asserted(clause, /\b(?:puentear|anular|desactivar|eliminar)\b.{0,35}\b(?:disyuntor|termica|proteccion|sensor de gas)\b/))) return 'unsafe';
  if (parts.some(clause => asserted(clause, /\b(?:urgente|urgencia|emergencia|peligro inmediato|riesgo inmediato)\b/))) return 'urgent';
  return null;
}

const messages = {
  gas: 'Ante una posible fuga de gas, alejate del lugar sin exponerte. No enciendas llamas ni acciones interruptores o equipos electricos. Desde un lugar seguro, contacta a emergencias o a tu distribuidora de gas. No vuelvas a ingresar hasta que el servicio competente indique que es seguro.',
  fire: 'Si hay humo o fuego, sali hacia un lugar seguro si podes hacerlo sin exponerte y contacta a emergencias. No vuelvas a entrar ni intentes reparar equipos o instalaciones.',
  electrical: 'Si hay chispas, cables caidos o una descarga, mantenete lejos de la instalacion y del agua cercana. No toques ni intentes reparar los equipos. Pedi ayuda a emergencias y a tu distribuidora desde un lugar seguro.',
  water: 'Si hay una inundacion o agua cerca de electricidad, mantenete alejado del agua y de la instalacion. Si existe peligro para las personas, pedi ayuda a emergencias desde un lugar seguro. La revision electrica debe hacerla personal habilitado.',
  structure: 'Si hay riesgo de derrumbe o caida de partes, alejate de la zona y contacta a emergencias desde un lugar seguro. No ingreses ni intentes apuntalar, mover o reparar la estructura.',
  unsafe: 'No puedo guiarte para anular protecciones ni intervenir una instalacion peligrosa. La revision debe hacerla un profesional habilitado. Si hay peligro inmediato, alejate sin exponerte y contacta a emergencias desde un lugar seguro.',
  urgent: 'Primero, hay peligro inmediato para alguien, olor a gas, humo, chispas o agua cerca de electricidad?\n\nSi hay riesgo o no estas seguro, ponete a resguardo sin exponerte y contacta a los servicios de emergencia de tu zona. Si es un trabajo urgente sin peligro inmediato, puedo orientarte para buscar un tecnico o preparar la solicitud.',
};

export function ofixSafetyReply(question: string, history: string[]) {
  const text = normalizeDesignSearch(question);
  let kind = detectedRisk(question);
  if (!kind && /^(?:si|si hay riesgo|esta pasando ahora|que hago|que hago ahora|y ahora|puedo prender la luz)$/.test(text)) {
    kind = detectedRisk(history.at(-1)) || null;
  }
  if (!kind) return null;
  return `${messages[kind]}\n\nOFI-X no recibe ni despacha emergencias. No esperes una respuesta del chat para pedir ayuda.`;
}
