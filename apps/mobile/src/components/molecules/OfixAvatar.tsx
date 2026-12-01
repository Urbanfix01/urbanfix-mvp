import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const mascot = require('../../../assets/ofix-body.png');

export function OfixAvatar({ size, thinking = false }: { size: number; thinking?: boolean }) {
  const eye = { width: Math.max(2, size * 0.037), height: Math.max(3, size * (thinking ? 0.045 : 0.11)) };
  return <View accessible={false} pointerEvents="none" style={{ width: size, height: size }}>
    <Image source={mascot} resizeMode="contain" style={styles.body} />
    <View style={styles.eyes}>
      <View style={[styles.eye, eye]} /><View style={[styles.eye, eye]} />
    </View>
  </View>;
}

const styles = StyleSheet.create({
  body: { width: '100%', height: '100%' },
  eyes: { position: 'absolute', left: '43%', right: '43%', top: '49%', flexDirection: 'row', justifyContent: 'space-between' },
  eye: { backgroundColor: '#FFA32A', borderRadius: 10 },
});
