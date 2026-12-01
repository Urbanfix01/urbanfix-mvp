import React, { useState } from 'react';
import { Keyboard, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

type ControlLabels = { search: string; hint: string; placeholder: string; filter: string; filterTitle: string; group: string };
const quoteLabels: ControlLabels = {
  search: 'Buscar presupuestos', hint: 'Buscá por cliente o trabajo', placeholder: 'Cliente u obra',
  filter: 'Estado', filterTitle: 'Filtrar por estado', group: 'Estados del presupuesto',
};

type Props<Filter extends string> = {
  search: string;
  onSearch: (search: string) => void;
  filter: Filter;
  filters: ReadonlyArray<{ key: Filter; label: string }>;
  onFilter: (filter: Filter) => void;
  labels?: ControlLabels;
  maxSearchLength?: number;
};

export default function QuoteListControls<Filter extends string>({ search, onSearch, filter, filters, onFilter, labels = quoteLabels, maxSearchLength }: Props<Filter>) {
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterLabel = filters.find(option => option.key === filter)?.label ?? 'Todos';
  const isFiltered = filter !== filters[0]?.key;
  const closeFilters = () => setFiltersOpen(false);

  return <>
    <View style={styles.controls}>
      <View style={styles.searchBox}>
        <Ionicons name="search-outline" color={COLORS.textLight} size={18} />
        <TextInput
          accessibilityLabel={labels.search}
          accessibilityHint={labels.hint}
          placeholder={labels.placeholder}
          placeholderTextColor={COLORS.textLight}
          style={styles.search}
          value={search}
          onChangeText={onSearch}
          maxLength={maxSearchLength}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
        />
        {search ? <Pressable accessibilityRole="button" accessibilityLabel="Limpiar búsqueda" onPress={() => onSearch('')} style={styles.clear}>
          <Ionicons name="close-circle" color={COLORS.textLight} size={20} />
        </Pressable> : null}
      </View>

      <Pressable accessibilityRole="button" accessibilityLabel={`${labels.filterTitle}: ${filterLabel}`}
        accessibilityState={{ expanded: filtersOpen }} onPress={() => {
          Keyboard.dismiss();
          setFiltersOpen(true);
        }} style={({ pressed }) => [styles.filter, isFiltered && styles.active, pressed && styles.pressed]}>
        <View style={styles.filterCopy}>
          <Text style={[styles.filterCaption, isFiltered && styles.activeCaption]}>{labels.filter}</Text>
          <Text numberOfLines={1} style={[styles.filterLabel, isFiltered && styles.activeLabel]}>{filterLabel}</Text>
        </View>
        <Ionicons name="chevron-down" size={15} color={isFiltered ? COLORS.white : COLORS.brand} />
      </Pressable>
    </View>

    <Modal transparent visible={filtersOpen} animationType="fade" onRequestClose={closeFilters}>
      <View style={styles.backdrop}>
        <Pressable accessible={false} focusable={false} importantForAccessibility="no" onPress={closeFilters} style={StyleSheet.absoluteFill} />
        <SafeAreaView edges={['bottom', 'left', 'right']} accessibilityViewIsModal
          onAccessibilityEscape={closeFilters} style={styles.sheet}>
          <View style={styles.sheetHeader}>
            <Text accessibilityRole="header" style={styles.sheetTitle}>{labels.filterTitle}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Cerrar filtros" onPress={closeFilters}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Ionicons name="close-outline" size={22} color={COLORS.brand} />
            </Pressable>
          </View>
          <ScrollView>
            <View accessibilityRole="radiogroup" accessibilityLabel={labels.group} style={styles.options}>
              {filters.map(({ key, label }) => {
                const checked = filter === key;
                return <Pressable key={key} accessibilityRole="radio" accessibilityLabel={label}
                  accessibilityState={{ checked }} aria-checked={checked}
                  onPress={() => {
                    onFilter(key);
                    closeFilters();
                  }}
                  style={({ pressed }) => [styles.option, checked && styles.selectedOption, pressed && styles.pressed]}>
                  <Text style={[styles.optionLabel, checked && styles.selectedLabel]}>{label}</Text>
                  <Ionicons name={checked ? 'radio-button-on' : 'radio-button-off'} size={20}
                    color={checked ? COLORS.brand : COLORS.textLight} />
                </Pressable>;
              })}
            </View>
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  controls: { flexDirection: 'row', gap: 8, alignItems: 'stretch' },
  searchBox: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingLeft: 10,
    paddingRight: 3,
    backgroundColor: COLORS.card,
    borderRadius: LAYOUT.controlRadius,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  search: { flex: 1, minWidth: 0, minHeight: LAYOUT.controlHeight, color: COLORS.text, fontFamily: FONTS.body, fontSize: 16 },
  clear: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  filter: {
    minHeight: LAYOUT.controlHeight,
    width: 121,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: LAYOUT.controlRadius,
  },
  filterCopy: { flex: 1, minWidth: 0, gap: 2 },
  filterCaption: { color: COLORS.textLight, fontFamily: FONTS.subtitle, fontSize: 11 },
  active: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  filterLabel: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13 },
  activeCaption: { color: COLORS.accentSoft },
  activeLabel: { color: COLORS.white },
  pressed: { opacity: 0.7 },
  backdrop: { flex: 1, backgroundColor: 'rgba(23, 0, 31, 0.36)', justifyContent: 'flex-end', alignItems: 'center' },
  sheet: {
    width: '100%',
    maxWidth: 520,
    maxHeight: '85%',
    borderTopLeftRadius: LAYOUT.cardRadius,
    borderTopRightRadius: LAYOUT.cardRadius,
    backgroundColor: COLORS.background,
    paddingHorizontal: LAYOUT.pageInset,
    paddingTop: 10,
    paddingBottom: 12,
    gap: 10,
  },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  sheetTitle: { flex: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 17 },
  close: {
    width: LAYOUT.touchTarget,
    minHeight: LAYOUT.touchTarget,
    borderRadius: LAYOUT.controlRadius,
    backgroundColor: COLORS.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  options: { gap: 5 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    minHeight: LAYOUT.controlHeight,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: LAYOUT.controlRadius,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  selectedOption: { backgroundColor: COLORS.accentSoft, borderColor: COLORS.primary },
  optionLabel: { flex: 1, color: COLORS.text, fontFamily: FONTS.subtitle, fontSize: 15 },
  selectedLabel: { color: COLORS.brand, fontFamily: FONTS.title },
});
