import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, AppState, Easing, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useReduceMotionPreference } from '../../hooks/useReduceMotionPreference';
import { COLORS, FONTS } from '../../utils/theme';
import { constructionPreviews, constructionPreviewAspectRatio, constructionPreviewColumns, constructionPreviewRows } from './constructionPreviews';

const storageKey = 'urbanfix:dashboard-construction-preview';
const frameCount = constructionPreviewColumns * constructionPreviewRows;
const frames = Array.from({ length: frameCount }, (_, index) => index);
const inputRange = frames.flatMap(index => [index / frameCount, (index + 1) / frameCount]);
const frameXs = frames.flatMap(index => {
  const offset = -(index % constructionPreviewColumns);
  return [offset, offset];
});
const frameYs = frames.flatMap(index => {
  const offset = -Math.floor(index / constructionPreviewColumns);
  return [offset, offset];
});
let lastPreview: number | undefined;

function Turntable({ source, playing, width, height }: {
  source: (typeof constructionPreviews)[number]['source'];
  playing: boolean;
  width: number;
  height: number;
}) {
  const progress = useRef(new Animated.Value(0)).current;
  // Hold each rendered frame until it is time to show the next angle.
  const position = useMemo(() => ({
    width: width * constructionPreviewColumns,
    height: height * constructionPreviewRows,
    transform: [
      { translateX: progress.interpolate({ inputRange, outputRange: frameXs.map(offset => offset * width), extrapolate: 'clamp' }) },
      { translateY: progress.interpolate({ inputRange, outputRange: frameYs.map(offset => offset * height), extrapolate: 'clamp' }) },
    ],
  }), [progress, width, height]);

  useEffect(() => {
    if (!playing) return;
    const playback = Animated.loop(Animated.timing(progress, {
      toValue: 1,
      duration: 12000,
      easing: Easing.linear,
      useNativeDriver: Platform.OS !== 'web',
      isInteraction: false,
    }));
    const sync = (state: typeof AppState.currentState) => {
      playback.stop();
      playback.reset();
      if (!state || state === 'active') playback.start();
    };
    sync(AppState.currentState);
    const subscription = AppState.addEventListener('change', sync);
    return () => {
      subscription.remove();
      playback.stop();
      progress.setValue(0);
    };
  }, [playing, progress]);

  return <Animated.Image source={source} resizeMode="stretch" fadeDuration={0} style={[styles.frames, position]} />;
}

export default function DashboardConstructionCard({ onPress }: { onPress: () => void }) {
  const [index, setIndex] = useState<number | null>(null);
  const focused = useIsFocused();
  const reduceMotion = useReduceMotionPreference();
  const { width } = useWindowDimensions();
  const frameWidth = width < 360 ? 144 : 174;
  const frameHeight = frameWidth / constructionPreviewAspectRatio;

  useFocusEffect(useCallback(() => {
    let active = true;
    const advance = (saved: string | null) => {
      if (!active) return;
      const restored = saved === null ? -1 : Number(saved);
      const previous = lastPreview ?? (Number.isInteger(restored) && restored >= 0 && restored < constructionPreviews.length ? restored : -1);
      const next = (previous + 1) % constructionPreviews.length;
      lastPreview = next;
      setIndex(next);
      void AsyncStorage.setItem(storageKey, String(next)).catch(() => undefined);
    };
    if (lastPreview === undefined) void AsyncStorage.getItem(storageKey).then(advance, () => advance(null));
    else advance(null);
    return () => { active = false; };
  }, []));

  const preview = index === null ? null : constructionPreviews[index];
  return <Pressable accessibilityRole="button" accessibilityLabel="Detalles constructivos"
    accessibilityHint="Abre los sistemas constructivos, modelos 3D y cómputos" onPress={onPress}
    style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
    <View style={[styles.figure, { width: frameWidth, height: frameHeight }]} pointerEvents="none"
      accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <Ionicons name="cube-outline" size={26} color={COLORS.brand} />
      {preview && <Turntable key={preview.name} source={preview.source} playing={focused && !reduceMotion}
        width={frameWidth} height={frameHeight} />}
    </View>
    <View style={styles.copy}>
      <Text style={styles.title}>Detalles constructivos</Text>
      <Text style={styles.caption}>{preview?.name || 'Sistemas y modelos 3D'}</Text>
      <Ionicons name="chevron-forward" size={15} color={COLORS.brand} />
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, padding: 10,
    borderRadius: 18, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.white,
  },
  copy: { flex: 1, minWidth: 98, gap: 4 },
  title: { fontFamily: FONTS.title, fontSize: 15, lineHeight: 20, color: COLORS.brand },
  caption: { fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17, color: COLORS.textSecondary },
  figure: {
    overflow: 'hidden', position: 'relative',
    alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: COLORS.surfaceMuted,
  },
  frames: {
    position: 'absolute', top: 0, left: 0,
  },
  pressed: { opacity: .72 },
});
