import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PipeMeasureField } from '../../materials/plumbingMaterials';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

type Props = {
  fields: readonly PipeMeasureField[];
  values: readonly string[];
  onChange: (index: number, value: string) => void;
};

export function PipeMeasurePicker({ fields, values, onChange }: Props) {
  const [expanded, setExpanded] = useState<number | null>(fields.length === 1 ? 0 : null);
  const [manualIndex, setManualIndex] = useState<number | null>(null);

  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.heading}>Medidas de conexión</Text>
    {fields.map(({ label, options }, index) => {
      const value = values[index] ?? '';
      const open = index === expanded;
      const custom = index === manualIndex || Boolean(value && !options.includes(value));
      return <View key={label} style={styles.field}>
        {options.length ? <>
          <Pressable accessibilityRole="button" accessibilityLabel={label}
            accessibilityState={{ expanded: open }} accessibilityHint={value || 'Elegí la medida'}
            style={styles.toggle} onPress={() => setExpanded(open ? null : index)}>
            <Text style={styles.label}>{label}</Text>
            <Text style={[styles.value, !value && styles.placeholder]}>{value || 'Elegir'}</Text>
            <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={17} color={COLORS.brand} />
          </Pressable>
          {open ? <View style={styles.choices} accessibilityRole="radiogroup" accessibilityLabel={`Opciones de ${label}`}>
            <Text style={styles.helper}>Medidas de referencia</Text>
            <View style={styles.chips}>
              {options.map(option => <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: value === option }}
                style={[styles.chip, value === option && styles.selected]} onPress={() => {
                  onChange(index, option);
                  setManualIndex(null);
                  setExpanded(null);
                }}>
                <Text style={[styles.chipLabel, value === option && styles.selectedText]}>{option}</Text>
              </Pressable>)}
              <Pressable accessibilityRole="radio" accessibilityState={{ checked: custom }}
                style={[styles.chip, custom && styles.selected]} onPress={() => {
                  if (!custom) onChange(index, '');
                  setManualIndex(index);
                }}>
                <Text style={[styles.chipLabel, custom && styles.selectedText]}>Otra medida</Text>
              </Pressable>
            </View>
          </View> : null}
        </> : <Text style={styles.label}>{label}</Text>}
        {(!options.length || open && custom) ? <TextInput
          accessibilityLabel={`Medida manual de ${label}`}
          placeholder="Ingresá la medida y su unidad"
          placeholderTextColor={COLORS.textLight}
          value={value} maxLength={32} onChangeText={value => onChange(index, value)}
          style={styles.input}
        /> : null}
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: 8 },
  heading: { fontFamily: FONTS.title, fontSize: 14, color: COLORS.brand },
  field: { gap: 6 },
  toggle: { ...FORM.input, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.background },
  label: { flexShrink: 1, marginRight: 'auto', fontFamily: FONTS.subtitle, fontSize: 13, color: COLORS.brand },
  value: { fontFamily: FONTS.title, fontSize: 13, color: COLORS.brand, flexShrink: 1 },
  placeholder: { fontFamily: FONTS.body, color: COLORS.textSecondary },
  choices: { padding: 8, borderRadius: 10, backgroundColor: COLORS.background, gap: 6 },
  helper: { fontFamily: FONTS.body, fontSize: 12, color: COLORS.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: { minHeight: LAYOUT.touchTarget, justifyContent: 'center', paddingHorizontal: 10, backgroundColor: COLORS.card,
    borderRadius: 9, borderWidth: 1, borderColor: COLORS.border },
  chipLabel: { fontFamily: FONTS.subtitle, fontSize: 13, color: COLORS.brand },
  selected: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  selectedText: { color: COLORS.white },
  input: { ...FORM.input, backgroundColor: COLORS.background },
});
