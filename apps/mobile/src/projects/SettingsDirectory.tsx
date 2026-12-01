import React, { type PropsWithChildren } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { type IconName, ui } from './ProjectUI';
import { COLORS, FONTS, LAYOUT } from '../utils/theme';

export function DirectoryGroup({ title, children }: PropsWithChildren<{ title: string }>) {
  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.sectionTitle}>{title}</Text>
    <View style={styles.card}>{children}</View>
  </View>;
}

export function DirectoryRow({ title, subtitle, icon, onPress, web = false, divider = false, disabled = false, busy = false }: {
  title: string; subtitle?: string; icon: IconName; onPress: () => void; web?: boolean; divider?: boolean; disabled?: boolean; busy?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={title + (web ? ' · web' : '')}
    accessibilityHint={subtitle}
    accessibilityState={{ disabled: disabled || busy, busy }} disabled={disabled || busy}
    onPress={onPress} style={({ pressed }) => [styles.row, divider && styles.divider, pressed && ui.pressed, (disabled || busy) && ui.disabled]}>
    <View style={styles.icon}>
      {busy ? <ActivityIndicator size="small" color={COLORS.brand} /> : <Ionicons name={icon} size={18} color={COLORS.brand} />}
    </View>
    <View style={styles.copy}>
      <Text style={styles.label}>{title}</Text>
      {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
    </View>
    {web ? <Text style={styles.webLabel}>Web</Text> : null}
    <Ionicons name={web ? 'open-outline' : 'chevron-forward'} size={16} color={COLORS.textSecondary} />
  </Pressable>;
}

const styles = StyleSheet.create({
  group: { gap: 7 },
  sectionTitle: { fontFamily: FONTS.title, color: COLORS.brand, fontSize: 15 },
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: LAYOUT.cardRadius, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 53, paddingHorizontal: 11, paddingVertical: 6, gap: 9 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.border },
  icon: { alignItems: 'center', justifyContent: 'center', width: 35, height: 35, borderRadius: 9, backgroundColor: COLORS.accentSoft },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  label: { fontFamily: FONTS.subtitle, color: COLORS.brand, fontSize: 14, lineHeight: 19 },
  subtitle: { fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 12, lineHeight: 16 },
  webLabel: { fontFamily: FONTS.subtitle, color: COLORS.brand, backgroundColor: COLORS.surfaceMuted, borderRadius: 5, paddingHorizontal: 6, paddingVertical: 3, fontSize: 11 },
});
