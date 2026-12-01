import { useQuery } from '@tanstack/react-query';
import { fetchBlueprints } from '../api/blueprints';
import { ServiceBlueprint } from '../types/database';
import { assertQuoteOwner } from '../offline/quoteReads';

export const useBlueprints = (owner: string) => {
  return useQuery<ServiceBlueprint[], Error>({
    queryKey: ['service_blueprints', owner],
    queryFn: async ({ signal }) => {
      await assertQuoteOwner(owner);
      const models = await fetchBlueprints(signal);
      await assertQuoteOwner(owner);
      return models;
    },
    retry: false,
  });
};
