import React, { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { BrandScreenScrollProvider, BrandScrollView } from '../../navigation/BrandScreenScroll';
import { operationMoney } from '../../services/professionalOperationFields';
import { summarizeSurfaceMeasurements, type SurfaceMeasurement } from '../../utils/surfaceMeasurements';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';
import { ScreenHeader, HeaderIconButton } from '../molecules/ScreenHeader';
import { ScreenTitle } from '../molecules/ScreenTitle';
import { SurfaceMeasurements } from './SurfaceMeasurements';

export function QuoteItemMeasurements({
  measurements, position, onEdit,
}: {
  measurements: SurfaceMeasurement[];
  position: number;
  onEdit?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.disclosure}>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel={`${expanded ? 'Ocultar' : 'Ver'} medidas de la partida ${position}`}
          accessibilityState={{ expanded }} aria-expanded={expanded} onPress={() => setExpanded(value => !value)} style={styles.link}>
          <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.brand} />
          <Text style={styles.linkText}>{expanded ? 'Ocultar medidas' : 'Ver medidas'}</Text>
        </Pressable>
        {onEdit ? (
          <Pressable accessibilityRole="button" accessibilityLabel={`Editar medidas de la partida ${position}`}
            onPress={onEdit} style={styles.link}>
            <Ionicons name="pencil-outline" size={16} color={COLORS.brand} />
            <Text style={styles.linkText}>Editar medidas</Text>
          </Pressable>
        ) : null}
      </View>
      {expanded ? <SurfaceMeasurements summary={summarizeSurfaceMeasurements(measurements)} /> : null}
    </View>
  );
}

export function QuoteItemMeasurementEditor({
  measurements, itemName, unitPrice, onClose, onApply,
}: {
  measurements: SurfaceMeasurement[];
  itemName: string;
  unitPrice: number;
  onClose: () => void;
  onApply: (value: SurfaceMeasurement[]) => void;
}) {
  const [draft, setDraft] = useState(measurements);
  const [showValidation, setShowValidation] = useState(false);
  const summary = summarizeSurfaceMeasurements(draft);
  const total = summary.net === null ? null : summary.net * unitPrice;
  const error = summary.error || (!Number.isFinite(total) ? 'Revisá el área neta y el precio unitario.' : '');

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <BrandScreenScrollProvider>
        <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <SafeAreaView edges={['left', 'right', 'bottom']} style={styles.screen}>
            <ScreenHeader rightAction={<HeaderIconButton name="close" label="Cerrar" onPress={onClose} />} />
            <ScreenTitle title="Editar medidas" subtitle={itemName} inset />
            <BrandScrollView belowControls style={styles.screen} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              <SurfaceMeasurements summary={summary} onChange={setDraft} />
            </BrandScrollView>
            <View style={styles.footer}>
              <View style={styles.totals}>
                <Text style={styles.linkText}>Subtotal de la partida</Text>
                <Text style={styles.total} accessibilityLiveRegion="polite">{total === null || error ? '—' : operationMoney(total)}</Text>
              </View>
              {showValidation && error ? <Text accessibilityRole="alert" style={styles.error}>{error}</Text> : null}
              <Pressable accessibilityRole="button" accessibilityLabel="Aplicar medidas" style={styles.apply}
                onPress={() => {
                  if (error) { setShowValidation(true); return; }
                  Keyboard.dismiss();
                  onApply(draft);
                }}>
                <Text style={styles.applyText}>Aplicar medidas</Text>
              </Pressable>
            </View>
          </SafeAreaView>
        </KeyboardAvoidingView>
      </BrandScreenScrollProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  disclosure: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingBottom: 4, gap: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  link: { minHeight: LAYOUT.touchTarget, flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 5 },
  linkText: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  screen: { flex: 1, backgroundColor: COLORS.background },
  content: { paddingHorizontal: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom },
  footer: { gap: 8, backgroundColor: COLORS.card, paddingVertical: 12, paddingHorizontal: LAYOUT.pageInset, borderTopWidth: 1, borderTopColor: COLORS.border },
  totals: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'baseline', gap: 6 },
  total: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 18, lineHeight: 23 },
  error: { color: '#8E2833', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 18 },
  apply: FORM.button,
  applyText: { ...FORM.buttonText, fontFamily: FONTS.title },
});
