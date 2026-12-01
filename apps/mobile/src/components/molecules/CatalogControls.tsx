import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

type SearchProps = { label: string; placeholder: string; value: string; onChange: (value: string) => void };

export function CatalogSearchBar({ label, placeholder, value, onChange }: SearchProps) {
  return <View style={styles.searchWrapper}>
    <Ionicons name="search-outline" size={18} color={COLORS.textLight} />
    <TextInput accessibilityLabel={label} style={styles.searchInput}
      placeholder={placeholder} placeholderTextColor={COLORS.textLight}
      autoCorrect={false} returnKeyType="search" value={value} onChangeText={onChange} />
    {value ? <Pressable accessibilityRole="button" accessibilityLabel="Limpiar búsqueda"
      onPress={() => onChange('')} style={styles.clearSearch}>
      <Ionicons name="close-circle" size={19} color={COLORS.textLight} />
    </Pressable> : null}
  </View>;
}

type FilterProps = { active: boolean; expanded: boolean; onPress: () => void };

export function CatalogFilterButton({ active, expanded, onPress }: FilterProps) {
  const { width } = useWindowDimensions();
  return <Pressable accessibilityRole="button" accessibilityLabel="Filtros" accessibilityState={{ expanded }}
    accessibilityHint={active ? 'Hay filtros aplicados' : 'Abrir filtros del catálogo'}
    style={[styles.filter, active && styles.filterActive]} onPress={onPress}>
    <Ionicons name="options-outline" size={19} color={active ? COLORS.white : COLORS.brand} />
    {width >= 360 ? <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>Filtros</Text> : null}
  </Pressable>;
}

type Row = { key: string; label: string; onClear: () => void };

export function CatalogFilterChips({ rows }: { rows: Row[] }) {
  if (!rows.length) return null;
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
    contentContainerStyle={styles.chips}>
    {rows.map(({ key, label, onClear }) => <Pressable key={key} accessibilityRole="button"
      accessibilityLabel={`Quitar filtro ${label}`} onPress={onClear} style={styles.chip}>
      <Text numberOfLines={1} style={styles.chipLabel}>{label}</Text>
      <Ionicons name="close-outline" size={15} color={COLORS.brand} />
    </Pressable>)}
  </ScrollView>;
}

const styles = StyleSheet.create({
  searchWrapper: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: COLORS.card, borderRadius: LAYOUT.controlRadius, paddingLeft: 12, paddingRight: 2,
    borderWidth: 1, borderColor: COLORS.border },
  searchInput: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, paddingRight: 6,
    fontFamily: FONTS.body, fontSize: 14, color: COLORS.text },
  clearSearch: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  filter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5,
    minWidth: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, paddingHorizontal: 9,
    borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  filterActive: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  filterLabel: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, flexShrink: 1 },
  filterLabelActive: { color: COLORS.white, fontFamily: FONTS.title },
  chips: { flexDirection: 'row', gap: 6 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 34, maxWidth: 190, paddingHorizontal: 9,
    borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.accentSoft },
  chipLabel: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
});
