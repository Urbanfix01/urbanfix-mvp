import { useQuery } from '@tanstack/react-query';
import { useProjectOwner } from '../projects/ProjectSession';
import { useSavedAccount } from './SavedAccountContext';
import { readOwnedResource } from './readOwnedResource';
import { assertQuoteOwner, fetchOwnedQuotes, validQuotes } from './quoteReads';

export function useQuoteReads(includeArchived = false) {
  const owner = useProjectOwner(), cachedOnly = useSavedAccount();
  const query = useQuery({
    queryKey: [includeArchived ? 'quotes-list-all' : 'quotes-list', owner, cachedOnly ? 'saved' : 'live'],
    queryFn: ({ signal }) => readOwnedResource({ owner, resource: includeArchived ? 'quotes-all' : 'quotes-active',
      cachedOnly, signal, load: () => fetchOwnedQuotes(owner, includeArchived, signal),
      valid: validQuotes(owner), assertCurrent: () => assertQuoteOwner(owner) }),
    staleTime: 60000,
    networkMode: 'always', // Local reads must run even when connectivity is known to be absent.
    retry: false,
  });
  // A permission or session failure must not expose a previous successful read.
  return { ...query, owner, rows: query.error ? [] : query.data?.data ?? [], saved: query.data?.saved ?? false,
    savedAt: query.error ? null : query.data?.savedAt ?? null };
}
