import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { formatMasterItemTechnicalNotes, formatMasterItemUnitLabel } from '../../utils/masterItems';

type Props = { notes?: string | null; unit?: string | null; itemName: string; collapsible?: boolean };

export function ItemSpecifications({ notes, unit, itemName, collapsible = false }: Props) {
  const [expanded, setExpanded] = useState(false);
  const specifications = formatMasterItemTechnicalNotes(notes);
  const unitLabel = formatMasterItemUnitLabel(unit);
  if (collapsible && !specifications) return null;

  return <View style={collapsible ? styles.disclosure : styles.card}>
    {collapsible ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Especificaciones técnicas de ${itemName}`}
        accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setExpanded(value => !value)} style={styles.toggle}>
        <Ionicons name="list-outline" size={17} color={COLORS.brand} />
        <Text style={styles.toggleText}>Especificaciones técnicas</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.brand} />
      </Pressable>
    ) : <Text accessibilityRole="header" style={styles.heading}>Especificaciones técnicas</Text>}
    {(!collapsible || expanded) ? <View style={collapsible ? styles.expanded : styles.details}>
      {unitLabel && !collapsible ? <View style={styles.unit}>
        <Text style={styles.label}>Unidad de medida</Text>
        <Text style={styles.value}>{unitLabel}</Text>
      </View> : null}
      <Text selectable style={styles.notes}>{specifications || 'Aún no hay especificaciones técnicas cargadas.'}</Text>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { padding: 16, gap: 12, backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, borderRadius: LAYOUT.cardRadius },
  heading: { color: COLORS.brand, fontSize: 17, lineHeight: 23, fontFamily: FONTS.title },
  details: { gap: 10 },
  unit: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6, backgroundColor: COLORS.surfaceMuted, borderRadius: 10, padding: 10 },
  label: { color: COLORS.textSecondary, fontSize: 13, fontFamily: FONTS.subtitle },
  value: { color: COLORS.brand, fontSize: 13, fontFamily: FONTS.title },
  notes: { color: COLORS.textSecondary, fontSize: 14, lineHeight: 21, fontFamily: FONTS.body },
  disclosure: { borderTopWidth: 1, borderTopColor: COLORS.border },
  toggle: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 7 },
  toggleText: { flex: 1, minWidth: 0, color: COLORS.brand, fontSize: 12, lineHeight: 17, fontFamily: FONTS.subtitle },
  expanded: { backgroundColor: COLORS.background, paddingHorizontal: 12, paddingVertical: 10 },
});
