import { supabase } from '../lib/supabase';
import { ServiceBlueprint } from '../types/database';

export const fetchBlueprints = async (signal?: AbortSignal): Promise<ServiceBlueprint[]> => {
  
  // JOIN COMPLEX: Traemos el Blueprint -> Sus Componentes -> Los Datos del Item (Precio/Nombre)
  const query = supabase
    .from('service_blueprints')
    .select(`
      id,
      name,
      description,
      blueprint_components (
        item_id,
        quantity,
        is_removable,
        master_items (
          id,
          name,
          type,
          suggested_price,
          unit,
          technical_notes,
          source_ref
        )
      )
    `);
  const { data, error } = await (signal ? query.abortSignal(signal) : query);

  if (error) {
    console.error('Error fetching blueprints:', error.message);
    throw new Error('No se pudieron cargar los modelos de trabajo');
  }

  return (data ?? []) as unknown as ServiceBlueprint[];
};
