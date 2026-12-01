import React, { useState } from 'react';
import { Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { matchesRubroOption, normalizeRubroText, rubroGroupDescription } from '../../utils/rubros';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

type Rubro = { key: string; label: string };
type Props = { options: Rubro[]; value: string; onChange: (value: string) => void; kind?: 'rubro' | 'pipe'; showCount?: boolean };

const ALL_RUBROS = { key: 'all', label: 'Todos los rubros' };

export function RubroFilter({ options, value, onChange, kind = 'rubro', showCount = true }: Props) {
  const [expanded, setExpanded] = useState(false);
  const [search, setSearch] = useState('');
  const isPipe = kind === 'pipe';
  const all = isPipe ? { key: 'all', label: 'Todos los tipos' } : ALL_RUBROS;
  const selected = options.find(option => option.key === value) || all;
  const label = isPipe ? 'Tipo de cañería' : 'Rubros';
  const searchLabel = isPipe ? 'Buscar tipo de cañería' : 'Buscar rubro';
  const countLabel = isPipe ? label : !showCount ? 'Rubro'
    : options.length === 1 ? '1 rubro disponible' : `${options.length} rubros disponibles`;
  const visibleOptions = [all, ...options].filter(option => isPipe
    ? normalizeRubroText(`${option.label} ${option.key}`).includes(normalizeRubroText(search))
    : matchesRubroOption(option.key === 'all' ? 'todos los rubros' : option.key, search));

  const toggle = () => {
    Keyboard.dismiss();
    setSearch('');
    setExpanded(current => !current);
  };

  return <View style={styles.container}>
    <Pressable accessibilityRole="button" accessibilityLabel={isPipe || !showCount
      ? `${label}: ${selected.label}` : `${label}: ${selected.label}. ${countLabel}`}
      accessibilityState={{ expanded }} aria-expanded={expanded} onPress={toggle}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}>
      <View style={styles.icon}><Ionicons name={isPipe ? 'git-branch-outline' : 'grid-outline'} size={17} color={COLORS.brand} /></View>
      <View style={styles.buttonCopy}>
        <Text style={styles.current}>{selected.label}</Text>
        <Text style={styles.count}>{countLabel}</Text>
      </View>
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.brand} />
    </Pressable>

    {expanded ? <View style={styles.panel}>
      <TextInput accessibilityLabel={searchLabel} placeholder={searchLabel} placeholderTextColor={COLORS.textLight}
        value={search} onChangeText={setSearch} style={styles.search} autoCorrect={false} />
      <ScrollView accessibilityRole="radiogroup" accessibilityLabel={isPipe ? 'Tipos de cañería disponibles' : 'Rubros disponibles'}
        style={styles.list} keyboardShouldPersistTaps="handled" nestedScrollEnabled>
        {visibleOptions.map(option => {
          const checked = selected.key === option.key;
          const description = isPipe ? undefined : rubroGroupDescription(option.key);
          return <Pressable key={option.key} accessibilityRole="radio" accessibilityLabel={option.label}
            accessibilityHint={description} accessibilityState={{ checked }} aria-checked={checked}
            style={[styles.row, checked && styles.selectedRow]} onPress={() => {
              onChange(option.key);
              Keyboard.dismiss();
              setExpanded(false);
            }}>
            <View style={styles.buttonCopy}>
              <Text style={styles.rowText}>{option.label}</Text>
              {description ? <Text style={styles.count}>{description}</Text> : null}
            </View>
            {checked ? <Ionicons name="checkmark" size={18} color={COLORS.brand} /> : null}
          </Pressable>;
        })}
        {!visibleOptions.length ? <Text accessibilityLiveRegion="polite" style={styles.empty}>{isPipe ? 'No encontramos ese tipo.' : 'No encontramos ese rubro.'}</Text> : null}
      </ScrollView>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  button: { minHeight: LAYOUT.controlHeight, flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8,
    borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  pressed: { opacity: 0.72 },
  icon: { width: 32, height: 32, borderRadius: 9, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  buttonCopy: { flex: 1, minWidth: 0, gap: 2 },
  current: { fontSize: 13, lineHeight: 17, fontFamily: FONTS.title, color: COLORS.brand },
  count: { fontSize: 11, lineHeight: 15, fontFamily: FONTS.body, color: COLORS.textSecondary },
  panel: { gap: 6, padding: 8, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card },
  search: { ...FORM.input, backgroundColor: COLORS.background },
  list: { maxHeight: 200, flexGrow: 0 },
  row: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 9, paddingVertical: 6, gap: 8, borderRadius: 8 },
  selectedRow: { backgroundColor: COLORS.accentSoft },
  rowText: { color: COLORS.brand, fontSize: 13, lineHeight: 18, fontFamily: FONTS.subtitle },
  empty: { padding: 9, color: COLORS.textSecondary, fontSize: 13, fontFamily: FONTS.body },
});
