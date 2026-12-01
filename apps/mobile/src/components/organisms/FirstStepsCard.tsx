import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFirstSteps } from '../../navigation/firstSteps';
import type { MobileAudience } from '../../utils/audience';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

type Step = {
  label: string;
  detail: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
};

export function ProfileSetupNote({ audience }: { audience: MobileAudience }) {
  return <View style={styles.note}>
    <Ionicons name="person-outline" size={20} color={COLORS.brand} />
    <Text style={styles.noteText}>{audience === 'tecnico'
      ? 'Confirmá tus datos de contacto y las especialidades que ofrecés.'
      : 'Agregá tu teléfono y tu ciudad para coordinar las visitas que solicites.'}</Text>
  </View>;
}

export default function FirstStepsCard({ owner, audience, steps }: {
  owner: string;
  audience: MobileAudience;
  steps: Step[];
}) {
  const { visible, dismiss } = useFirstSteps(owner, audience);
  if (!visible) return null;

  return <View style={styles.card} testID="first-steps">
    <View style={styles.headingRow}>
      <View style={styles.badge}><Ionicons name="checkmark" size={17} color={COLORS.brand} /></View>
      <Text style={styles.ready}>Tu perfil básico está listo</Text>
    </View>
    <Text accessibilityRole="header" style={styles.heading}>Elegí tu primer paso</Text>
    <View style={styles.steps}>
      {steps.map(({ label, detail, icon, onPress }) =>
        <TouchableOpacity key={label} accessibilityRole="button" accessibilityLabel={label} accessibilityHint={detail}
          onPress={onPress} activeOpacity={0.8} style={styles.step}>
          <View style={styles.icon}><Ionicons name={icon} size={21} color={COLORS.brand} /></View>
          <View style={styles.copy}>
            <Text style={styles.label}>{label}</Text>
            <Text style={styles.detail}>{detail}</Text>
          </View>
          <Ionicons name="chevron-forward" size={16} color={COLORS.brand} />
        </TouchableOpacity>
      )}
    </View>
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ahora no" onPress={dismiss}
      activeOpacity={0.8} style={styles.dismiss}>
      <Text style={styles.dismissText}>Ahora no</Text>
    </TouchableOpacity>
  </View>;
}

const styles = StyleSheet.create({
  note: {
    flexDirection: 'row', alignItems: 'center', gap: 10, padding: 13,
    borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.accentSoft,
  },
  noteText: { flex: 1, color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 19 },
  card: { backgroundColor: COLORS.brand, padding: 14, borderRadius: LAYOUT.cardRadius, gap: 9 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  badge: {
    height: 25, width: 25, borderRadius: 13, backgroundColor: COLORS.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  ready: { flexShrink: 1, fontFamily: FONTS.subtitle, color: COLORS.accentSoft, fontSize: 13 },
  heading: { fontFamily: FONTS.title, color: COLORS.white, fontSize: 20 },
  steps: { gap: 6, paddingTop: 3 },
  step: {
    minHeight: 58, flexDirection: 'row', gap: 10, alignItems: 'center',
    backgroundColor: COLORS.card, padding: 8, borderRadius: LAYOUT.controlRadius,
  },
  icon: {
    width: 36, height: 36, borderRadius: 10, backgroundColor: COLORS.accentSoft,
    alignItems: 'center', justifyContent: 'center',
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  label: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13 },
  detail: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 12, lineHeight: 16 },
  dismiss: { minHeight: LAYOUT.touchTarget, alignSelf: 'flex-end', justifyContent: 'center', paddingHorizontal: 8 },
  dismissText: { fontFamily: FONTS.subtitle, color: COLORS.accentSoft, fontSize: 13 },
});
