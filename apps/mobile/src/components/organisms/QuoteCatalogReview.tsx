import React from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BrandScrollView } from '../../navigation/BrandScreenScroll';
import { operationMoney } from '../../services/professionalOperationFields';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';
import { formatMasterItemUnitLabel } from '../../utils/masterItems';
import type { previewCatalogBatch } from '../../utils/quoteCatalogBatch';

type Props = {
  rows: ReturnType<typeof previewCatalogBatch>['rows'];
  onEdit: (key: string, field: 'quantityText' | 'priceText', value: string) => void;
  onRemove: (key: string) => void;
  onBack: () => void;
};

export function QuoteCatalogReview({ rows, onEdit, onRemove, onBack }: Props) {
  return (
    <BrandScrollView belowControls contentContainerStyle={styles.body}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
      <TouchableOpacity accessibilityRole="button" style={styles.back} onPress={onBack}>
        <Ionicons name="arrow-back" size={18} color={COLORS.brand} />
        <Text style={styles.label}>Volver al catálogo</Text>
      </TouchableOpacity>
      {rows.map(({ entry, cents, error }) => {
        const { key, line, referencePrice } = entry;
        const unit = formatMasterItemUnitLabel(line.unit) || 'unidad';
        return <View key={key} style={styles.card}>
          <View style={styles.heading}>
            <View style={styles.copy}>
              <Text style={styles.name}>{line.name}</Text>
              <Text style={styles.muted}>
                {referencePrice === null ? 'Por ' + unit : 'Catálogo ' + operationMoney(referencePrice) + ' / ' + unit}
              </Text>
            </View>
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={'Quitar ' + line.name}
              onPress={() => onRemove(key)} style={styles.remove}>
              <Ionicons name="close" size={21} color={COLORS.brand} />
            </TouchableOpacity>
          </View>
          <View style={styles.fields}>
            <View style={styles.field}>
              <Text style={styles.label}>Cantidad</Text>
              <TextInput accessibilityLabel={'Cantidad de ' + line.name} keyboardType="decimal-pad" inputMode="decimal"
                style={styles.input} selectTextOnFocus value={entry.quantityText}
                onChangeText={value => onEdit(key, 'quantityText', value)} />
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Precio unitario</Text>
              <TextInput accessibilityLabel={'Precio unitario de ' + line.name} keyboardType="decimal-pad" inputMode="decimal"
                style={styles.input} selectTextOnFocus value={entry.priceText}
                onChangeText={value => onEdit(key, 'priceText', value)} />
            </View>
          </View>
          <View style={styles.amount}>
            <Text style={styles.label}>Importe</Text>
            <Text style={styles.name}>{cents === null ? 'Pendiente' : operationMoney(cents / 100)}</Text>
          </View>
          {error ? <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text> : null}
        </View>;
      })}
      {!rows.length ? <Text style={styles.muted}>Elegí las partidas que querés agregar al presupuesto.</Text> : null}
    </BrandScrollView>
  );
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: LAYOUT.pageInset, paddingBottom: 18, gap: 10 },
  back: { flexDirection: 'row', alignSelf: 'flex-start', alignItems: 'center', minHeight: LAYOUT.touchTarget, gap: 8 },
  card: { backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: 14, padding: 12, gap: 9 },
  heading: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 20 },
  muted: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 17 },
  remove: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center' },
  fields: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  field: { flex: 1, minWidth: 105, gap: 5 },
  label: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  input: { ...FORM.input, backgroundColor: COLORS.background },
  amount: {
    flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap',
    gap: 5, paddingVertical: 7, paddingHorizontal: 9, backgroundColor: COLORS.accentSoft, borderRadius: 8,
  },
  error: { color: '#8E2833', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
});
