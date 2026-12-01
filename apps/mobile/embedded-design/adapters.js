import { request, getInit } from './bridge.js';
export const loadQuotationCatalog = (countryCode, owner, type) => request('catalog', { type, countryCode });
export const loadQuotationLaborReferences = () => request('references');
export const useAuth = () => ({ user: { id: getInit().owner, user_type: 'tecnico' }, isAuthenticated: Boolean(getInit().owner) });

export const base44 = { functions: { async invoke(name, body) {
  if (name !== 'pricing-workflow-v2' || body?.action !== 'list_active') throw new Error('Consulta no disponible.');
  return { data: await request('construction-prices', body.data) };
} } };

export async function preserveStoredProject() {
  throw new Error('Para reemplazar un archivo de estructuras con historial, abrí el proyecto en UrbanFix Web.');
}
