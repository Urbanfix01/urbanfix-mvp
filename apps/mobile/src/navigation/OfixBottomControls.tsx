import React, { createContext, useContext, useEffect, useState } from 'react';
import { View, type ViewProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export const independentBottomControls = {
  inset: 0,
  reportHeight: (_height: number) => {},
};
export const OfixBottomControlsContext = createContext(independentBottomControls);

export function OfixBottomControls({ safeArea, ...props }: Omit<ViewProps, 'onLayout'> & {
  safeArea?: 'include' | 'parent';
}) {
  const { inset, reportHeight } = useContext(OfixBottomControlsContext);
  const [height, setHeight] = useState(0);
  const bottomInset = safeArea === 'parent' ? inset : 0;

  useEffect(() => {
    reportHeight(height ? height + bottomInset : 0);
  }, [height, bottomInset, reportHeight]);
  useEffect(() => () => reportHeight(0), [reportHeight]);

  const onLayout: ViewProps['onLayout'] = ({ nativeEvent: { layout } }) => {
    setHeight(Number.isFinite(layout.height) ? layout.height : 0);
  };
  return safeArea === 'include' ? <SafeAreaView {...props} edges={['bottom']} onLayout={onLayout} />
    : <View {...props} onLayout={onLayout} />;
}
