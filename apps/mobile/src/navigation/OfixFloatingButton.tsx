import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, PanResponder, Platform, Pressable, StyleSheet, View, type ViewStyle } from 'react-native';
import { OfixAvatar } from '../components/molecules/OfixAvatar';
import { useReduceMotionPreference } from '../hooks/useReduceMotionPreference';
import {
  nearestOfixPosition, ofixDrift, ofixPoint, ofixSize,
  type OfixFrame,
} from './ofixDockPosition';

type Props = {
  frame: OfixFrame;
  position: number;
  preview: number | null;
  onPreview: (position: number | null) => void;
  onDock: (position: number) => void;
  onOpen: () => void;
};

const webDragStyle: ViewStyle & { touchAction: 'none' } = { touchAction: 'none' };

export function OfixFloatingButton({ frame, position, preview, onPreview, onDock, onOpen }: Props) {
  const reducedMotion = useReduceMotionPreference();
  const lift = useRef(new Animated.Value(0)).current;
  const dragging = preview !== null;
  const point = ofixPoint(frame, preview ?? position);
  const latest = useRef({ frame, position, onPreview, onDock });
  latest.current = { frame, position, onPreview, onDock };
  const origin = useRef<number | null>(null);
  const destination = useRef<number | null>(null);
  const dragged = useRef(false);

  const responder = useMemo(() => {
    function move(dx: number) {
      if (origin.current === null) return;
      const { frame, onPreview } = latest.current;
      destination.current = nearestOfixPosition(frame, origin.current + dx);
      onPreview(destination.current);
    }

    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_event, gesture) => {
        if (gesture.numberActiveTouches !== 1 || Math.hypot(gesture.dx, gesture.dy) < 6) return false;
        const { frame, position } = latest.current;
        const start = ofixPoint(frame, position);
        // PanResponder measures subsequent deltas from the point where it took over.
        origin.current = start.x + gesture.dx;
        return true;
      },
      onPanResponderGrant: () => {
        dragged.current = true;
        move(0);
      },
      onPanResponderMove: (_event, gesture) => move(gesture.dx),
      onPanResponderRelease: () => {
        if (destination.current !== null) latest.current.onDock(destination.current);
        latest.current.onPreview(null);
        destination.current = null;
        origin.current = null;
      },
      onPanResponderTerminate: () => {
        latest.current.onPreview(null);
        destination.current = null;
        origin.current = null;
      },
    });
  }, []);

  useEffect(() => {
    lift.setValue(0);
    if (dragging || reducedMotion) return;
    const timing = (toValue: number, duration: number) => Animated.timing(lift, {
      toValue, duration, easing: Easing.inOut(Easing.quad), isInteraction: false, useNativeDriver: Platform.OS !== 'web',
    });
    const motion = Animated.loop(Animated.sequence([
      timing(-ofixDrift, 1300), timing(ofixDrift, 2600), timing(0, 1300),
    ]));
    motion.start();
    return () => motion.stop();
  }, [dragging, lift, reducedMotion]);

  return <View
    {...responder.panHandlers}
    pointerEvents="box-none"
    style={[styles.position, { left: point.x, top: point.y }, Platform.OS === 'web' && webDragStyle]}
  >
    <Pressable
      testID="ofix-floating-button"
      accessibilityRole="button"
      accessibilityLabel="Abrir OFI-X"
      accessibilityHint="Podés arrastrarlo hacia ambos lados de la pantalla"
      onPressIn={() => { dragged.current = false; }}
      onPress={event => {
        const keyboardActivation = Platform.OS === 'web' && 'detail' in event.nativeEvent && event.nativeEvent.detail === 0;
        if (!dragged.current || keyboardActivation) onOpen();
        dragged.current = false;
      }}
      style={({ pressed }) => [styles.button, pressed && !dragging && styles.pressed]}
    >
      <View pointerEvents="none" style={styles.shadow} />
      <Animated.View testID="ofix-float-motion" pointerEvents="none" style={{ transform: [{ translateY: lift }] }}>
        <OfixAvatar size={ofixSize} />
      </Animated.View>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  position: { position: 'absolute', zIndex: 1 },
  button: { width: ofixSize, height: ofixSize, alignItems: 'center', justifyContent: 'center' },
  shadow: { position: 'absolute', left: 14, right: 14, bottom: 3, height: 4, borderRadius: 4, backgroundColor: 'rgba(45, 4, 56, 0.12)' },
  pressed: { opacity: 0.7 },
});
