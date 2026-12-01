import { useQuery } from '@tanstack/react-query';
import { fetchMasterItems, loadMasterItems } from '../api/items';
import { MasterItem } from '../types/database';
import type { ProjectScope } from '../projects/projectWorkspace';

export const useMasterItems = ({ scope, enabled = true }: { scope?: ProjectScope; enabled?: boolean } = {}) => {
  return useQuery<MasterItem[], Error>({
    queryKey: scope ? ['project-labor-catalog', scope.owner, scope.countryCode] : ['master_items'],
    queryFn: ({ signal }) => scope ? loadMasterItems(scope, 'labor', signal) : fetchMasterItems(),
    enabled,
    
    // ESTRATEGIA "PARANOID ASYNC" (Offline First)
    staleTime: scope ? 5 * 60_000 : 24 * 60 * 60_000,
    gcTime: 1000 * 60 * 60 * 48,   // Garbage Collection: Mantiene datos en memoria 48hs.
    retry: 2,                      // Reintenta 2 veces si falla la red inicial.
  });
};
