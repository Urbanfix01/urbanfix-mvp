import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS } from '../../utils/theme';

export default function ProfilePhoto({ uri, name, compact = false }: { uri: string | null; name: string; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map(part => Array.from(part)[0] ?? '').join('').toLocaleUpperCase('es-AR');
  return <View style={[styles.frame, compact && styles.compactFrame]}>
    {uri && !failed ? (
      <Image source={{ uri }} resizeMode="cover" style={[styles.photo, compact && styles.compactPhoto]} onError={() => setFailed(true)} />
    ) : initials ? (
      <Text style={[styles.initials, compact && styles.compactInitials]} numberOfLines={1}>{initials}</Text>
    ) : (
      <Ionicons name="person-outline" size={compact ? 18 : 25} color={COLORS.brand} />
    )}
  </View>;
}

const styles = StyleSheet.create({
  frame: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderColor: COLORS.primary, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  photo: { width: 50, height: 50, borderRadius: 25 },
  compactFrame: { width: 40, height: 40, borderRadius: 20, borderWidth: 1 },
  compactPhoto: { width: 34, height: 34, borderRadius: 17 },
  initials: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 19 },
  compactInitials: { fontSize: 13 },
});
