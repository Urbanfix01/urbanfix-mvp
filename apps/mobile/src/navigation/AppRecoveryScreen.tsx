import React from 'react';
import { ActivityIndicator, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import * as SplashScreen from 'expo-splash-screen';
import { COLORS, LAYOUT } from '../utils/theme';
import { BrandHeaderRow, BRAND_HEADER_HEIGHT, brandOverlay, useBrandOpacity } from '../components/molecules/BrandHeaderRow';
import { BrandScreenScrollProvider, BrandScrollView, useBrandHeader } from './BrandScreenScroll';

export function revealStartupScreen() {
  // Recovery can be the very first frame if a child throws before FontGate lays
  // out. The native splash must not cover its retry action in that case.
  void Promise.resolve().then(() => SplashScreen.hideAsync()).catch(() => undefined);
}

export default function AppRecoveryScreen({ title, message, onRetry, loading = false }: { title: string; message: string; onRetry?: () => void; loading?: boolean }) {
  return <LinearGradient colors={['#33003F', '#24002F', '#09000F']} style={styles.root} onLayout={revealStartupScreen}>
    <StatusBar barStyle="light-content" />
    <BrandScreenScrollProvider>
      <SafeAreaView style={styles.root}>
        <RecoveryContent title={title} message={message} onRetry={onRetry} loading={loading} />
      </SafeAreaView>
    </BrandScreenScrollProvider>
  </LinearGradient>;
}

function RecoveryContent({ title, message, onRetry, loading }: { title: string; message: string; onRetry?: () => void; loading: boolean }) {
  const opacity = useBrandOpacity(useBrandHeader().dimmed);
  return <View style={styles.root}>
      <View pointerEvents="box-none" style={brandOverlay}>
        <BrandHeaderRow opacity={opacity} onDark />
      </View>
      <BrandScrollView belowControls contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.message}>{message}</Text>
          {loading ? <ActivityIndicator accessibilityLabel="Cargando UrbanFix" color={COLORS.primary} style={styles.spinner} /> : null}
          {onRetry ? <Pressable accessibilityRole="button" onPress={onRetry} style={styles.retry}><Text style={styles.retryText}>Volver a intentar</Text></Pressable> : null}
        </View>
      </BrandScrollView>
  </View>;
}

const styles = StyleSheet.create({
  root: { flex: 1 }, content: { flexGrow: 1, alignItems: 'center', justifyContent: 'center', padding: 24, paddingTop: BRAND_HEADER_HEIGHT + 24 },
  card: { width: '100%', maxWidth: 380, alignItems: 'center' },
  title: { color: COLORS.white, fontSize: 21, lineHeight: 30, textAlign: 'center', fontWeight: '700', marginTop: 24 },
  message: { color: '#EEE6F0', fontSize: 15, lineHeight: 23, textAlign: 'center', marginTop: 12 }, spinner: { marginTop: 24 },
  retry: { alignSelf: 'stretch', minHeight: LAYOUT.controlHeight, backgroundColor: COLORS.primary, borderRadius: LAYOUT.controlRadius, padding: 14, marginTop: 24, alignItems: 'center', justifyContent: 'center' },
  retryText: { color: COLORS.text, fontSize: 16, fontWeight: '700', textAlign: 'center', flexShrink: 1 },
});
