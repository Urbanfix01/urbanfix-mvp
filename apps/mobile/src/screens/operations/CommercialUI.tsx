import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { IconButton, ui } from '../../projects/ProjectUI';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

const monthLabel = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' });

export function MonthControl({ month, onChange, max = '2100-12' }: {
  month: string; onChange: (value: string) => void; max?: string;
}) {
  const label = monthLabel.format(new Date(month + '-01T12:00:00Z'));
  const shift = (amount: number) => {
    const date = new Date(month + '-01T12:00:00Z');
    date.setUTCMonth(date.getUTCMonth() + amount);
    onChange(date.toISOString().slice(0, 7));
  };
  return <View style={[commercial.surface, commercial.period]}>
    <IconButton name="chevron-back" label="Mes anterior" disabled={month <= '2000-01'} onPress={() => shift(-1)} />
    <Text style={commercial.month} accessibilityLiveRegion="polite">{label[0].toLocaleUpperCase('es') + label.slice(1)}</Text>
    <IconButton name="chevron-forward" label="Mes siguiente" disabled={month >= max} onPress={() => shift(1)} />
  </View>;
}

export function CommercialTabs<Key extends string>({ label, options, value, onChange }: {
  label: string; options: ReadonlyArray<{ key: Key; label: string }>; value: Key; onChange: (key: Key) => void;
}) {
  return <View accessibilityRole="tablist" accessibilityLabel={label} style={commercial.tabs}>
    {options.map(option => {
      const active = option.key === value;
      return <Pressable key={option.key} accessibilityRole="tab" accessibilityLabel={option.label} aria-selected={active}
        accessibilityState={{ selected: active }} onPress={() => onChange(option.key)}
        style={[commercial.tab, active && commercial.activeTab]}>
        <Text style={[commercial.tabLabel, active && commercial.activeLabel]}>{option.label}</Text>
      </Pressable>;
    })}
  </View>;
}

export function CommercialMetric({ label, value }: { label: string; value: string }) {
  return <View style={commercial.metric}>
    <Text style={commercial.metricLabel}>{label}</Text>
    <Text style={commercial.metricValue}>{value}</Text>
  </View>;
}

export const commercial = StyleSheet.create({
  content: { gap: 12 },
  surface: { borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card, padding: 12, gap: 8 },
  period: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 5 },
  month: { flex: 1, minWidth: 0, textAlign: 'center', fontSize: 15, fontFamily: FONTS.title, color: COLORS.brand },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', padding: 3, gap: 4, borderRadius: LAYOUT.controlRadius,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.surfaceMuted },
  tab: { flexGrow: 1, minWidth: 58, minHeight: LAYOUT.touchTarget, borderRadius: 8, paddingHorizontal: 6,
    alignItems: 'center', justifyContent: 'center' },
  activeTab: { backgroundColor: COLORS.brand },
  tabLabel: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, textAlign: 'center' },
  activeLabel: { color: COLORS.white },
  hero: { backgroundColor: COLORS.brand, borderRadius: LAYOUT.cardRadius, padding: 16, gap: 11 },
  heroLabel: { color: '#EBDDEB', fontSize: 13, fontFamily: FONTS.subtitle },
  heroValue: { color: COLORS.white, fontSize: 28, fontFamily: FONTS.title, fontVariant: ['tabular-nums'] },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  metricRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metric: { flex: 1, minWidth: 120, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius,
    backgroundColor: COLORS.card, padding: 10, gap: 3 },
  metricLabel: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12 },
  metricValue: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, fontVariant: ['tabular-nums'] },
  title: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 16, lineHeight: 21 },
  amount: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, fontVariant: ['tabular-nums'] },
  feedback: { color: '#176347', fontFamily: FONTS.subtitle, fontSize: 13 },
  grow: { flex: 1, minWidth: 0 },
  empty: { ...ui.muted, paddingVertical: 3 },
});
