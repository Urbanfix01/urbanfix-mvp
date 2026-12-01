import { type MobileAudience } from '../utils/audience';
import { ofixSafetyReply } from './ofixSafety';

export type OfixAction = { label: string; screen: string; params?: Record<string, string> };
export type OfixAnswer = { text: string; actions?: OfixAction[]; urgent?: boolean; mode: 'guide' | 'ai' };
type GuideTopic = {
  id: string; prompt: string; match: RegExp; text: string; action: OfixAction;
};

const tech: GuideTopic[] = [
  { id: 'quotes', prompt: 'Preparar un presupuesto', match: /\b(?:presupuest\w*|cotiz\w*|pdf|partidas?)\b/,
    text: 'Entrá en Presupuestos y tocá Nuevo presupuesto. Elegí el cliente, agregá partidas del catálogo o manuales y revisá cantidades, importes y condiciones. Desde el detalle podés previsualizar el PDF antes de compartirlo.',
    action: { label: 'Abrir Presupuestos', screen: 'Quotes' } },
  { id: 'projects', prompt: 'Organizar mis proyectos', match: /\b(?:proyect\w*|vivienda|superficies?|colector|planos?|ficha de obra)\b/,
    text: 'En Proyectos podés crear una obra y elegir un rubro. En la ficha encontrás las herramientas del proyecto y los presupuestos vinculados.',
    action: { label: 'Abrir Proyectos', screen: 'Main', params: { screen: 'Proyectos' } } },
  { id: 'materials', prompt: 'Buscar precios y materiales', match: /\b(?:precios?|valores?|catalogo|material(?:es)?|render\w*|mano de obra|costos?)\b/,
    text: 'En Catálogo de precios podés buscar por material, tarea o rubro y filtrar por Mano de obra o Materiales. Revisá la unidad y la referencia antes de usar el valor en un presupuesto.',
    action: { label: 'Abrir Catálogo de precios', screen: 'Catalogo' } },
  { id: 'cash', prompt: 'Revisar un cobro', match: /\b(?:caja|cobr\w*|saldos?|recibos?)\b/,
    text: 'En Caja podés revisar lo pendiente y registrar un cobro con su importe y fecha efectiva. También podés hacerlo desde un presupuesto vinculado a un proyecto.',
    action: { label: 'Abrir Caja', screen: 'CashWorkspace' } },
  { id: 'finance', prompt: 'Ver ingresos y gastos', match: /\b(?:finanzas|ingresos?|gastos?|deudas?)\b/,
    text: 'En Finanzas podés registrar ingresos, gastos y deudas. Comprobá el período y el tipo de movimiento antes de guardar.',
    action: { label: 'Abrir Finanzas', screen: 'FinanceWorkspace' } },
  { id: 'clients', prompt: 'Ver mis clientes', match: /\b(?:clientes?|contactos?)\b/,
    text: 'En Clientes podés buscar y reutilizar un contacto al crear proyectos o presupuestos.',
    action: { label: 'Abrir Clientes', screen: 'ProfessionalClients' } },
  { id: 'agenda', prompt: 'Crear un turno', match: /\b(?:agenda|turnos?|visitas?|calendario|coordinar)\b/,
    text: 'En Agenda podés crear un turno o dejar un trabajo por coordinar. Elegí el día y la hora para verlo en la semana.',
    action: { label: 'Abrir Agenda', screen: 'Main', params: { screen: 'Agenda' } } },
  { id: 'work', prompt: 'Ver mis trabajos', match: /\b(?:mis trabajos|mapa|solicitudes?|oportunidades?)\b/,
    text: 'Usá Mis trabajos para revisar tus trabajos. El Mapa operativo del menú muestra las solicitudes disponibles.',
    action: { label: 'Abrir Mis trabajos', screen: 'ProfessionalWork' } },
];

const client: GuideTopic[] = [
  { id: 'requests', prompt: 'Publicar una solicitud', match: /\b(?:publicar|(?:crear|hacer|nueva) (?:una? )?(?:solicitud|pedido)|necesito un trabajo)\b/,
    text: 'Entrá en Publicar, elegí el rubro y describí el trabajo. Indicá la ubicación y revisá la solicitud antes de enviarla.',
    action: { label: 'Ir a Publicar', screen: 'ClientMain', params: { screen: 'Publicar' } } },
  { id: 'requests-list', prompt: 'Ver mis solicitudes', match: /\b(?:solicitud(?:es)?|pedidos?|estado|propuestas?)\b/,
    text: 'Abrí Solicitudes y elegí el pedido que querés consultar. Ahí podés ver el estado y las propuestas recibidas.',
    action: { label: 'Abrir Solicitudes', screen: 'ClientMain', params: { screen: 'Solicitudes' } } },
  { id: 'technicians', prompt: 'Consultar el mapa', match: /\b(?:mapa|tecnicos?|profesionales?|oficios?|gasistas?|plomeros?|electricistas?|pintores?)\b/,
    text: 'Desde Mapa podés revisar los puntos disponibles. Si necesitás coordinar un trabajo, abrí Publicar y elegí el rubro para describirlo.',
    action: { label: 'Abrir Mapa', screen: 'ClientMain', params: { screen: 'Mapa' } } },
];

const shared: GuideTopic[] = [
  { id: 'messages', prompt: 'Ver mis conversaciones', match: /\b(?:mensajes?|conversaciones?|bandeja)\b/,
    text: 'En Mensajes podés abrir las conversaciones vinculadas con solicitudes y coordinar con la otra persona.',
    action: { label: 'Abrir Mensajes', screen: 'RequestMessages' } },
  { id: 'profile', prompt: 'Actualizar mi perfil', match: /\b(?:perfil|especialidades|cuenta|soporte|notificaciones|configuracion)\b/,
    text: 'Entrá en Cuenta y seguridad para revisar tu perfil, tus notificaciones o los accesos de ayuda.',
    action: { label: 'Abrir Cuenta y seguridad', screen: 'AccountSettings' } },
  { id: 'community', prompt: 'Entrar a Comunidad', match: /\b(?:comunidad|publicaciones)\b/,
    text: 'En Comunidad podés consultar publicaciones y ver tu perfil con los aportes que hiciste.',
    action: { label: 'Abrir Comunidad', screen: 'Community' } },
];

const topics = (audience: MobileAudience) => [...(audience === 'tecnico' ? tech : client), ...shared];

export function ofixStarters(audience: MobileAudience) {
  return topics(audience).slice(0, 4).map(topic => topic.prompt);
}

export function guideAnswer(question: string, history: string[], audience: MobileAudience): OfixAnswer {
  const safety = ofixSafetyReply(question, history);
  if (safety) return { mode: 'guide', text: safety, urgent: true };

  const normalized = question.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  if (/^(?:hola(?:,? ofi.?x)?|buenas|buen dia|gracias)[ .!]*$/.test(normalized.trim())) {
    return { mode: 'guide', text: '¡Hola! Decime qué necesitás hacer en UrbanFix y te ayudo a encontrar la herramienta.' };
  }
  const topic = topics(audience).find(({ match }) => match.test(normalized));
  return topic
    ? { mode: 'guide', text: topic.text, actions: [topic.action] }
    : { mode: 'guide', text: `Puedo orientarte con la app. Probá preguntarme por ${audience === 'tecnico' ? 'presupuestos, proyectos, precios, cobros o agenda' : 'publicar un pedido, consultar solicitudes, usar el mapa o ver mensajes'}.` };
}

export function assistantActions(sourceIds: string[], audience: MobileAudience) {
  return topics(audience).filter(topic => sourceIds.includes('help-' + topic.id)).map(topic => topic.action).slice(0, 3);
}
