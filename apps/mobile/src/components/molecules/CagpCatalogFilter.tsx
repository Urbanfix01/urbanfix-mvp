import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { CAGP_GROUPS, CAGP_PERIOD, CAGP_REGION, type CagpLaborItem } from '../../services/cagpLaborReference';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

type Props = {
  items: readonly CagpLaborItem[];
  value: string | null;
  onChange: (group: string | null) => void;
};

export function CagpCatalogFilter({ items, value, onChange }: Props) {
  const available = new Set(items.map(item => item.cagpReference.group));
  if (!available.size) return null;
  return (
    <View style={styles.container}>
      <Text style={styles.caption}>CAGP · {CAGP_PERIOD} · {CAGP_REGION}</Text>
      <View style={styles.row}>
        {CAGP_GROUPS.filter(group => available.has(group.id)).map(group => {
          const selected = value === group.id;
          return (
            <Pressable key={group.id} accessibilityRole="button" accessibilityLabel={`Mostrar partidas ${group.label} CAGP`}
              accessibilityState={{ selected }} onPress={() => onChange(selected ? null : group.id)}
              style={[styles.chip, selected && styles.selected]}>
              <Text style={[styles.label, selected && styles.selectedLabel]}>{group.label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 4 },
  caption: { color: COLORS.textSecondary, fontFamily: FONTS.subtitle, fontSize: 11, lineHeight: 15 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  chip: {
    minHeight: LAYOUT.touchTarget, paddingHorizontal: 9, justifyContent: 'center',
    borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border,
  },
  selected: { backgroundColor: COLORS.brand, borderColor: COLORS.brand },
  label: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 12 },
  selectedLabel: { color: COLORS.white, fontFamily: FONTS.title },
});
