import React, { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Image, Platform, StyleSheet, View } from 'react-native';
import { LAYOUT } from '../../utils/theme';
import { useReduceMotionPreference } from '../../hooks/useReduceMotionPreference';
import { BRAND_HEADER_HEIGHT } from './BrandHeaderLayout';

export { BRAND_HEADER_HEIGHT, brandControl, brandOverlay } from './BrandHeaderLayout';
const urbanfixWordmark = require('../../../assets/urbanfix-wordmark.png');
const translucent = 'rgba(247, 242, 236, 0.68)';

export function useBrandOpacity(dimmed: boolean) {
  const reduceMotion = useReduceMotionPreference();
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const animation = Animated.timing(opacity, {
      toValue: dimmed ? 0.14 : 1,
      duration: reduceMotion ? 0 : 240,
      easing: Easing.inOut(Easing.quad),
      useNativeDriver: Platform.OS !== 'web',
    });
    animation.start();
    return () => animation.stop();
  }, [dimmed, opacity, reduceMotion]);

  return opacity;
}

type Props = {
  opacity?: Animated.Value;
  left?: ReactNode;
  right?: ReactNode;
  heading?: string;
  hint?: string;
  testID?: string;
  onDark?: boolean;
};

export function BrandHeaderRow({ opacity, left, right, heading, hint, testID = 'screen-wordmark', onDark }: Props) {
  return (
    <View pointerEvents="box-none" style={styles.row}>
      <View pointerEvents="none" style={styles.center}>
        <Animated.View
          accessible={!!heading}
          accessibilityRole={heading ? 'header' : undefined}
          accessibilityLabel={heading}
          accessibilityHint={hint}
          testID={testID}
          style={[styles.wordmark, onDark && styles.onDark, { opacity: opacity ?? 1 }]}
        >
          <Image source={urbanfixWordmark} resizeMode="contain" style={styles.logo} />
        </Animated.View>
      </View>
      {left && <View style={[styles.action, styles.left]}>{left}</View>}
      {right && <View style={[styles.action, styles.right]}>{right}</View>}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { height: BRAND_HEADER_HEIGHT, justifyContent: 'center' },
  center: { marginHorizontal: LAYOUT.pageInset + LAYOUT.touchTarget + 4, alignItems: 'center' },
  wordmark: { width: '100%', maxWidth: 198, borderRadius: 26, backgroundColor: translucent },
  onDark: { backgroundColor: 'rgba(247, 242, 236, 0.94)' },
  logo: { width: '100%', height: 52 },
  action: { position: 'absolute', top: (BRAND_HEADER_HEIGHT - LAYOUT.touchTarget) / 2 },
  left: { left: LAYOUT.pageInset },
  right: { right: LAYOUT.pageInset },
});
