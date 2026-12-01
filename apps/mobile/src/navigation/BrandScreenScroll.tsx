import React, { createContext, forwardRef, useContext, type PropsWithChildren } from 'react';
import { Platform, ScrollView, StyleSheet, type ScrollViewProps } from 'react-native';
import { useScrollDimmer } from '../hooks/useScrollDimmer';

type Direction = ReturnType<typeof useScrollDimmer>;
const BrandDirection = createContext<Direction['reportScroll'] | null>(null);
const BrandDimmed = createContext(false);
const BrandHeight = createContext(0);
const BottomClearance = createContext(0);
const SetBrandHeight = createContext<(height: number) => void>(() => {});

export function BrandScreenScrollProvider({ children, bottomClearance = 0 }: PropsWithChildren<{ bottomClearance?: number }>) {
  const { dimmed, reportScroll } = useScrollDimmer();
  const [height, setHeight] = React.useState(0);
  return (
    <BrandDirection.Provider value={reportScroll}>
      <BrandDimmed.Provider value={dimmed}>
        <SetBrandHeight.Provider value={setHeight}>
          <BrandHeight.Provider value={height}>
            <BottomClearance.Provider value={bottomClearance}>{children}</BottomClearance.Provider>
          </BrandHeight.Provider>
        </SetBrandHeight.Provider>
      </BrandDimmed.Provider>
    </BrandDirection.Provider>
  );
}

export function useBrandHeader() {
  return { dimmed: useContext(BrandDimmed), setHeight: useContext(SetBrandHeight) };
}

export function useBrandBottomClearance() {
  return useContext(BottomClearance);
}

type BrandScrollProps = Pick<ScrollViewProps, 'style' | 'contentContainerStyle' | 'onScroll' | 'scrollEventThrottle'> & {
  belowControls?: boolean;
};

function renderWebBrandListScroll(props: ScrollViewProps) {
  // React Native Web applies the ScrollView layout style twice with RefreshControl.
  return <ScrollView {...props} refreshControl={undefined} />;
}

export function useBrandScrollProps() {
  const reportScroll = useContext(BrandDirection);
  const headerHeight = useContext(BrandHeight);
  const bottomClearance = useBrandBottomClearance();

  return ({ style, contentContainerStyle, onScroll, scrollEventThrottle, belowControls }: BrandScrollProps) => {
    const height = belowControls ? 0 : headerHeight;
    const content = height || bottomClearance ? StyleSheet.flatten(contentContainerStyle) : undefined;
    const top = content?.paddingTop ?? content?.paddingVertical ?? content?.padding ?? 0;
    const bottom = content?.paddingBottom ?? content?.paddingVertical ?? content?.padding ?? 0;
    const contentPadding = {
      ...(height ? { paddingTop: height + (typeof top === 'number' ? top : 0) } : {}),
      ...(bottomClearance ? { paddingBottom: bottomClearance + (typeof bottom === 'number' ? bottom : 0) } : {}),
    };
    const marginTop = height ? StyleSheet.flatten(style)?.marginTop : undefined;
    return {
      style: height ? [style, { marginTop: (typeof marginTop === 'number' ? marginTop : 0) - height }] : style,
      contentContainerStyle: height || bottomClearance ? [contentContainerStyle, contentPadding] : contentContainerStyle,
      scrollEventThrottle: scrollEventThrottle ?? 16,
      onScroll: (event: Parameters<NonNullable<ScrollViewProps['onScroll']>>[0]) => {
        const { contentOffset, contentSize, layoutMeasurement } = event.nativeEvent;
        reportScroll?.(contentOffset.y, contentSize.height - layoutMeasurement.height);
        onScroll?.(event);
      },
      progressViewOffset: height,
      renderScrollComponent: Platform.OS === 'web' && !belowControls ? renderWebBrandListScroll : undefined,
    };
  };
}

export const BrandScrollView = forwardRef<ScrollView, ScrollViewProps & { belowControls?: boolean }>(
  ({ style, contentContainerStyle, onScroll, scrollEventThrottle, belowControls, refreshControl, ...props }, ref) => {
    const branded = useBrandScrollProps()({ style, contentContainerStyle, onScroll, scrollEventThrottle, belowControls });
    const { progressViewOffset, renderScrollComponent, ...scrollProps } = branded;
    const refresh = renderScrollComponent ? undefined : refreshControl && progressViewOffset
      ? React.cloneElement(refreshControl, { progressViewOffset })
      : refreshControl;
    return <ScrollView ref={ref} {...props} {...scrollProps} refreshControl={refresh} />;
  },
);
