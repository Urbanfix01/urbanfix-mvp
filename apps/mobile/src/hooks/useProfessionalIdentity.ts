import { useQuery } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';

export function useProfessionalIdentity(owner: string, online: boolean) {
  return useQuery({
    queryKey: ['dashboard-profile', owner],
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from('profiles').select('id,full_name,avatar_url,specialties,business_name,company_logo_url')
        .eq('id', owner).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data?.id === owner ? data : null;
    },
    enabled: Boolean(owner) && online,
    staleTime: 60_000,
    retry: false,
  });
}
