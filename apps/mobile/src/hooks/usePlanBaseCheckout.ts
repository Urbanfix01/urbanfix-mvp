import { Platform } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { readStoreCheckout, type StoreProvider } from '../services/storeSubscription';
import { isExpoGoRuntime } from '../utils/runtime';

export const storeProvider: StoreProvider = Platform.OS === 'ios' ? 'apple' : 'google';

export function usePlanBaseCheckout(owner: string, enabled = true) {
  const canConnect = (Platform.OS === 'ios' || Platform.OS === 'android') && !isExpoGoRuntime();
  const config = useQuery({
    queryKey: ['store-checkout', owner, storeProvider],
    queryFn: ({ signal }) => readStoreCheckout(owner, storeProvider, signal),
    enabled: enabled && canConnect,
    retry: false,
    staleTime: 60_000,
  });
  return { canConnect, config };
}
