import { useQuery } from '@tanstack/react-query';
import { professionalOperations } from '../services/professionalOperations';

export function useProfessionalCash(owner: string, enabled: boolean) {
  return useQuery({
    queryKey: ['professional-cash', owner],
    queryFn: () => professionalOperations.cash(owner),
    enabled: enabled && Boolean(owner),
    retry: false,
    staleTime: 60_000,
  });
}
