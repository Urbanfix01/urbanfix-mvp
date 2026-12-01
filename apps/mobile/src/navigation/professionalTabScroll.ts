import { createContext, useCallback, useContext } from 'react';
import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';
import { useNavigation } from '@react-navigation/native';

export const ProfessionalTabScrollContext = createContext<{
  bottomSpace: number;
  reportScroll: (y: number, maxOffset: number) => void;
  reset: () => void;
} | null>(null);

export function useProfessionalTabScroll() {
  const navigation = useNavigation();
  const bar = useContext(ProfessionalTabScrollContext);
  const report = bar?.reportScroll;
  const onScroll = useCallback(({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!report || !navigation.isFocused()) return;
    report(nativeEvent.contentOffset.y, nativeEvent.contentSize.height - nativeEvent.layoutMeasurement.height);
  }, [navigation, report]);
  return { onScroll, bottomSpace: bar?.bottomSpace ?? 0 };
}
