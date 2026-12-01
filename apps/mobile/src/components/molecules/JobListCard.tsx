import React, { memo } from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

type Props = {
  clientName: string;
  title?: string;
  amountText: string;
  amountKnown: boolean;
  dateText: string;
  statusLabel: string;
  statusColor: string;
  statusBg: string;
  isSelected: boolean;
  selectionMode: boolean;
  onPress: () => void;
  onLongPress: () => void;
  onShare: () => void;
};

const JobListCard = ({
  clientName,
  title,
  amountText,
  amountKnown,
  dateText,
  statusLabel,
  statusColor,
  statusBg,
  isSelected,
  selectionMode,
  onPress,
  onLongPress,
  onShare,
}: Props) => (
  <View style={[styles.card, isSelected && selectionMode && styles.selectedCard]}>
    <Pressable
      accessibilityRole={selectionMode ? 'checkbox' : 'button'}
      accessibilityLabel={[clientName, title, statusLabel, amountText, dateText].filter(Boolean).join(', ')}
      accessibilityHint={selectionMode ? undefined : 'Abre el detalle del presupuesto'}
      accessibilityState={selectionMode ? { checked: isSelected } : undefined}
      aria-checked={selectionMode ? isSelected : undefined}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.content, pressed && styles.pressed]}
    >
      <View style={[styles.identity, !selectionMode && styles.identityWithShare]}>
        {selectionMode ? (
          <View style={styles.selectionIcon}>
            <Ionicons name={isSelected ? 'checkbox' : 'square-outline'} size={21} color={COLORS.brand} />
          </View>
        ) : null}
        <View style={styles.identityCopy}>
          <Text style={styles.clientName} numberOfLines={2}>{clientName}</Text>
          {title ? <Text style={styles.title} numberOfLines={2}>{title}</Text> : null}
        </View>
      </View>
      <View style={styles.footer}>
        <View style={styles.meta}>
          <View style={[styles.badge, { backgroundColor: statusBg }]}>
            <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
            <Text style={[styles.badgeText, { color: statusColor }]}>{statusLabel}</Text>
          </View>
          <Text style={styles.jobDate}>{dateText}</Text>
        </View>
        <View style={styles.amount}>
          <Text style={[styles.amountText, !amountKnown && styles.amountUnknown]}>{amountText}</Text>
        </View>
      </View>
    </Pressable>
    {!selectionMode ? (
      <Pressable accessibilityRole="button" accessibilityLabel={`Compartir presupuesto de ${clientName}`}
        onPress={onShare} style={({ pressed }) => [styles.shareBtn, pressed && styles.pressed]}>
        <Ionicons name="paper-plane-outline" size={18} color={COLORS.brand} />
      </Pressable>
    ) : null}
  </View>
);

export default memo(JobListCard);

const styles = StyleSheet.create({
  card: { borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, overflow: 'hidden', marginBottom: 9 },
  selectedCard: { borderColor: COLORS.brand, backgroundColor: COLORS.accentSoft },
  content: { padding: 13, gap: 11 },
  pressed: { opacity: .75 },
  identity: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  identityWithShare: { paddingRight: LAYOUT.touchTarget - 4 },
  selectionIcon: { width: 26, minHeight: 24, alignItems: 'center', justifyContent: 'center' },
  identityCopy: { flex: 1, minWidth: 0, gap: 3 },
  clientName: { fontSize: 18, lineHeight: 24, fontFamily: FONTS.title, color: COLORS.brand },
  title: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.body, color: COLORS.textSecondary },
  footer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: 10,
    rowGap: 5,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingTop: 9,
  },
  meta: { maxWidth: '100%', alignItems: 'flex-start', gap: 4 },
  jobDate: { fontSize: 11, lineHeight: 15, fontFamily: FONTS.body, color: COLORS.textSecondary },
  badge: { flexDirection: 'row', maxWidth: '100%', alignItems: 'center', gap: 5, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  statusDot: { width: 6, height: 6, borderRadius: 3 },
  badgeText: { flexShrink: 1, fontSize: 11, lineHeight: 15, fontFamily: FONTS.title },
  amount: { flexGrow: 1, maxWidth: '100%', alignItems: 'flex-end' },
  amountText: { maxWidth: '100%', fontSize: 20, lineHeight: 25, textAlign: 'right', fontFamily: FONTS.title, color: COLORS.brand, fontVariant: ['tabular-nums'] },
  amountUnknown: { fontSize: 13, lineHeight: 18, fontFamily: FONTS.subtitle, color: COLORS.textSecondary },
  shareBtn: { position: 'absolute', right: 4, top: 4, width: LAYOUT.touchTarget, height: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', borderRadius: 10 },
});
