import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';
import { parseDecimalInput } from '../../utils/number';
import {
  createSurfaceMeasurement,
  type SurfaceMeasurement,
  type SurfaceMeasurementKind,
  type summarizeSurfaceMeasurements,
} from '../../utils/surfaceMeasurements';

type Summary = ReturnType<typeof summarizeSurfaceMeasurements>;
type Row = Summary['surfaces'][number];
type Props = {
  summary: Summary;
  onChange?: (update: (rows: SurfaceMeasurement[]) => SurfaceMeasurement[]) => void;
};

const labels = { surface: 'Superficie', door: 'Puerta', window: 'Ventana' } as const;
const formatNumber = (value: number) => value.toLocaleString('es-AR', { maximumFractionDigits: 20 });
export const formatSurfaceArea = (value: number | null) => value === null
  ? '—'
  : `${formatNumber(value)} m²`;

export function SurfaceMeasurements({ summary, onChange }: Props) {
  const { surfaces, openings, gross, deductions, net } = summary;
  const [openId, setOpenId] = useState<number | null>(() => surfaces.length === 1 ? surfaces[0].id : null);
  const nextId = useRef(Math.max(0, ...surfaces.map(row => row.id), ...openings.map(row => row.id)) + 1);
  const selectedId = openId === null || [...surfaces, ...openings].some(row => row.id === openId)
    ? openId
    : surfaces[0]?.id;

  const addRow = (kind: SurfaceMeasurementKind) => {
    const id = nextId.current++;
    onChange?.(rows => [...rows, createSurfaceMeasurement(id, kind)]);
    setOpenId(id);
  };

  const updateRow = (id: number, patch: Partial<Pick<SurfaceMeasurement, 'length' | 'width' | 'directArea' | 'useDirectArea'>>) => {
    onChange?.(rows => rows.map(row => row.id === id ? { ...row, ...patch } : row));
  };

  const renderRow = (row: Row, position: number, canRemove: boolean) => {
    const name = `${labels[row.kind]} ${position}`;
    const expanded = row.id === selectedId;
    const isSurface = row.kind === 'surface';
    const primaryLabel = isSurface ? 'Largo (m)' : 'Alto (m)';
    const action = row.useDirectArea ? 'Calcular por dimensiones' : 'Ingresar m² directo';

    if (!onChange) {
      return (
        <View key={row.id} style={[styles.entry, styles.savedRow]}>
          <View style={styles.savedCopy}>
            <Text style={styles.label}>{name}</Text>
            <Text style={styles.fieldLabel}>{row.useDirectArea ? 'Medida directa'
              : `${formatNumber(parseDecimalInput(row.length))} m × ${formatNumber(parseDecimalInput(row.width))} m`}</Text>
          </View>
          <Text style={styles.value}>{isSurface ? '' : '−'}{formatSurfaceArea(row.area)}</Text>
        </View>
      );
    }

    return (
      <View key={row.id} style={styles.entry}>
        <View style={styles.entryBar}>
          <Pressable accessibilityRole="button" accessibilityLabel={name}
            accessibilityHint={row.area === null ? 'Medidas pendientes' : formatSurfaceArea(row.area)}
            accessibilityState={{ expanded }} aria-expanded={expanded}
            onPress={() => setOpenId(expanded ? null : row.id)} style={styles.entryTitle}>
            <Text style={styles.label}>{name}</Text>
            <Text style={styles.entryArea}>{formatSurfaceArea(row.area)}</Text>
            <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.brand} />
          </Pressable>
          {canRemove && (
            <Pressable accessibilityRole="button" accessibilityLabel={`Quitar ${name.toLowerCase()}`}
              onPress={() => {
                onChange(rows => rows.filter(item => item.id !== row.id));
                if (expanded) setOpenId(null);
              }}
              style={styles.remove}>
              <Ionicons name="trash-outline" size={17} color="#8E2833" />
            </Pressable>
          )}
        </View>
        {expanded && (
          <View style={styles.editor}>
            {row.useDirectArea ? (
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Superficie (m²)</Text>
                <TextInput accessibilityLabel={`${name}, superficie en m²`}
                  placeholder="0,00" placeholderTextColor={COLORS.textLight} inputMode="decimal" keyboardType="decimal-pad"
                  style={styles.input} value={row.directArea} onChangeText={text => updateRow(row.id, { directArea: text })} />
              </View>
            ) : (
              <View style={styles.fields}>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>{primaryLabel}</Text>
                  <TextInput accessibilityLabel={`${name}, ${primaryLabel}`}
                    placeholder="0,00" placeholderTextColor={COLORS.textLight} inputMode="decimal" keyboardType="decimal-pad"
                    style={styles.input} value={row.length} onChangeText={text => updateRow(row.id, { length: text })} />
                </View>
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Ancho (m)</Text>
                  <TextInput accessibilityLabel={`${name}, ancho (m)`}
                    placeholder="0,00" placeholderTextColor={COLORS.textLight} inputMode="decimal" keyboardType="decimal-pad"
                    style={styles.input} value={row.width} onChangeText={text => updateRow(row.id, { width: text })} />
                </View>
              </View>
            )}
            {isSurface && (
              <Pressable accessibilityRole="button" accessibilityLabel={action}
                onPress={() => updateRow(row.id, { useDirectArea: !row.useDirectArea })} style={styles.measureMode}>
                <Text style={styles.linkText}>{action}</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>
    );
  };

  const renderButton = (kind: SurfaceMeasurementKind, text: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={text} onPress={() => addRow(kind)} style={styles.action}>
      <Ionicons name="add" size={18} color={COLORS.brand} />
      <Text style={styles.actionText}>{text}</Text>
    </Pressable>
  );

  let doorIndex = 0;
  let windowIndex = 0;
  return (
    <View style={styles.sections}>
      <View style={styles.section}>
        <Text style={styles.heading}>Superficies</Text>
        {surfaces.map((row, index) => renderRow(row, index + 1, surfaces.length > 1))}
        {onChange ? renderButton('surface', 'Agregar superficie') : null}
      </View>
      {onChange || openings.length > 0 ? <View style={styles.section}>
        <Text style={styles.heading}>Puertas y ventanas</Text>
        {openings.map(row => renderRow(row, row.kind === 'door' ? ++doorIndex : ++windowIndex, true))}
        {onChange ? <View style={styles.actions}>
          {renderButton('door', 'Descontar puerta')}
          {renderButton('window', 'Descontar ventana')}
        </View> : null}
      </View> : null}
      <View style={styles.totals}>
        <View style={styles.totalRow}>
          <Text style={styles.fieldLabel}>Superficie bruta</Text>
          <Text style={styles.value}>{formatSurfaceArea(gross)}</Text>
        </View>
        <View style={styles.totalRow}>
          <Text style={styles.fieldLabel}>Descuentos</Text>
          <Text style={styles.value}>{deductions && deductions > 0 ? '−' : ''}{formatSurfaceArea(deductions)}</Text>
        </View>
        <View style={[styles.totalRow, styles.netRow]}>
          <Text style={styles.label}>Superficie neta</Text>
          <Text accessibilityLiveRegion="polite" style={styles.net}>{formatSurfaceArea(net)}</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  sections: { gap: 13 },
  section: { gap: 7 },
  heading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 14, lineHeight: 19 },
  entry: { borderRadius: 11, borderWidth: 1, borderColor: COLORS.border },
  savedRow: { flexDirection: 'row', alignItems: 'center', gap: 8, padding: 9 },
  savedCopy: { flex: 1, minWidth: 0, gap: 2 },
  entryBar: { flexDirection: 'row', alignItems: 'center' },
  entryTitle: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, alignItems: 'center', flexDirection: 'row', flexWrap: 'wrap', gap: 6, paddingHorizontal: 9, paddingVertical: 6 },
  entryArea: { marginLeft: 'auto', color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18, flexShrink: 1 },
  remove: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', borderLeftWidth: 1, borderLeftColor: COLORS.border },
  editor: { gap: 3, padding: 9, borderTopWidth: 1, borderTopColor: COLORS.border, backgroundColor: COLORS.card, borderBottomLeftRadius: 10, borderBottomRightRadius: 10 },
  fields: { flexDirection: 'row', gap: 8 },
  field: { flex: 1, minWidth: 0, gap: 4 },
  input: { ...FORM.input, backgroundColor: COLORS.background },
  fieldLabel: { color: COLORS.textSecondary, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17 },
  measureMode: { alignSelf: 'flex-start', minHeight: LAYOUT.touchTarget, justifyContent: 'center' },
  linkText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12, lineHeight: 17, textDecorationLine: 'underline' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  action: { flexGrow: 1, minWidth: 96, minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 6, paddingVertical: 5, borderRadius: 10, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.background },
  actionText: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 11, lineHeight: 16, textAlign: 'center', flexShrink: 1 },
  totals: { gap: 5, borderRadius: 11, backgroundColor: COLORS.surfaceMuted, padding: 10 },
  totalRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', justifyContent: 'space-between', gap: 4 },
  netRow: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 6, marginTop: 2 },
  label: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13, lineHeight: 18 },
  value: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  net: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 17, lineHeight: 22 },
});
