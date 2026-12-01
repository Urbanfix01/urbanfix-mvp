import { supabase } from '../lib/supabase';
import { MasterItem } from '../types/database';
import { loadCatalogPrices } from '../design/designServices';
import type { ProjectScope } from '../projects/projectWorkspace';

export const fetchMasterItems = async (): Promise<MasterItem[]> => {
  const owner = (await supabase.auth.getSession()).data.session?.user.id;
  if (!owner) throw new Error('Iniciá sesión para consultar el catálogo.');
  return loadMasterItems({ owner, countryCode: 'AR' });
};

export async function loadMasterItems(scope: ProjectScope, type?: 'labor', signal?: AbortSignal): Promise<MasterItem[]> {
  // Medianeras is a cross-catalog filter defined by the pricing service.
  const [catalog, medianeras] = await Promise.all([
    loadCatalogPrices(scope, { type }, signal),
    loadCatalogPrices(scope, { type, rubro: 'MEDIANERAS' }, signal),
  ]);
  if ((await supabase.auth.getSession()).data.session?.user.id !== scope.owner) throw new Error('La sesión cambió durante la consulta.');
  const medianeraIds = new Set((medianeras as Pick<MasterItem, 'id'>[]).map(item => item.id));
  return (catalog as MasterItem[])
    .map(item => medianeraIds.has(item.id) ? { ...item, isMedianera: true } : item)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'));
}
