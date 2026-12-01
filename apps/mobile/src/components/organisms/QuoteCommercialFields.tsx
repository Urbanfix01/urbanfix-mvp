import React from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { commercialFields, type QuoteCommercialTerms } from '../../utils/quoteCommercialTerms';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

const inputs = [
  { field: 'validity', label: 'Válido hasta', placeholder: 'DD/MM/AAAA', limit: 10 },
  { field: 'duration', label: commercialFields.duration, placeholder: 'Ej. 5 días hábiles', limit: 160 },
  { field: 'payment', label: commercialFields.payment, placeholder: 'Ej. Transferencia', limit: 160 },
  { field: 'advance', label: commercialFields.advance, placeholder: 'Ej. 30 % al confirmar', limit: 160 },
  { field: 'scope', label: commercialFields.scope, placeholder: 'Ej. Preparación, mano de obra y limpieza final', limit: 1200 },
] as const;

type Field = typeof inputs[number]['field'];

export function QuoteCommercialFields({ values, onChange, error }: {
  values: QuoteCommercialTerms;
  onChange: (field: Field, value: string) => void;
  error: string;
}) {
  return <View style={styles.panel}>
    <View style={styles.heading}>
      <View style={styles.icon}><Ionicons name="document-text-outline" size={18} color={COLORS.brand} /></View>
      <View style={styles.headingText}>
        <Text accessibilityRole="header" style={styles.title}>Condiciones comerciales</Text>
        <Text style={styles.note}>Opcionales · Se incluyen en el PDF</Text>
      </View>
    </View>
    <View style={styles.fields}>
      {inputs.map(({ field, label, placeholder, limit }) => (
        <View key={field} style={[styles.field, (field === 'scope' || field === 'payment' || field === 'advance') && styles.full]}>
          <Text style={styles.label}>{label}</Text>
          <TextInput accessibilityLabel={label} value={values[field]} onChangeText={value => onChange(field, value)}
            style={[styles.input, field === 'scope' && styles.multiline]}
            placeholder={placeholder} placeholderTextColor={COLORS.textSecondary} maxLength={limit}
            autoCapitalize={field === 'validity' ? 'none' : 'sentences'} multiline={field === 'scope'} />
        </View>
      ))}
    </View>
    {error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  panel: { backgroundColor: COLORS.card, borderRadius: LAYOUT.cardRadius, borderWidth: 1,
    borderColor: COLORS.border, padding: 14, gap: 13 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  headingText: { flex: 1, gap: 2 },
  icon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: COLORS.accentSoft },
  title: { color: COLORS.text, fontFamily: FONTS.title, fontSize: 17 },
  note: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12 },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  field: { flexBasis: 148, flexGrow: 1, gap: 5 },
  full: { flexBasis: '100%' },
  label: { color: COLORS.text, fontFamily: FONTS.subtitle, fontSize: 12 },
  input: { ...FORM.input, backgroundColor: COLORS.background },
  multiline: { minHeight: 76, textAlignVertical: 'top', paddingTop: 10 },
  error: { color: '#9c2639', fontFamily: FONTS.subtitle, fontSize: 12 },
});
