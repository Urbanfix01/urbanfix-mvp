import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

export function ScreenTitle({ title, subtitle, inset = false, onDark = false }: {
  title: string; subtitle?: string; inset?: boolean; onDark?: boolean;
}) {
  return (
    <View style={[styles.heading, inset && styles.inset]}>
      <Text accessibilityRole="header" style={[styles.title, onDark && styles.lightTitle]}>{title}</Text>
      {subtitle ? <Text style={[styles.subtitle, onDark && styles.lightSubtitle]}>{subtitle}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { alignSelf: 'stretch', gap: 3, marginBottom: 10 },
  inset: { paddingHorizontal: LAYOUT.pageInset, paddingTop: 12 },
  title: { fontFamily: FONTS.title, fontSize: 23, lineHeight: 30, color: COLORS.brand },
  subtitle: { fontFamily: FONTS.body, fontSize: 13, lineHeight: 18, color: COLORS.textLight },
  lightTitle: { color: COLORS.white },
  lightSubtitle: { color: '#E8DDEB' },
});
