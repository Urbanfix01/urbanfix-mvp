import React, { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RubroFilter } from '../molecules/RubroFilter';
import { canFilterPipeType, pipeTypeOptions } from '../../materials/plumbingMaterials';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

export type CatalogFilters = { rubro: string; pipeType: string };
export const ALL_CATALOG_FILTERS: CatalogFilters = { rubro: 'all', pipeType: 'all' };

type Props = {
  categories: { key: string; label: string }[];
  filters: CatalogFilters;
  materials: boolean;
  embedded?: boolean;
  onClose: () => void;
  onApply: (filters: CatalogFilters) => void;
};

export function CatalogFilterSheet({ categories, filters, materials, embedded = false, onClose, onApply }: Props) {
  const [draft, setDraft] = useState(filters);
  const showPipeTypes = materials && canFilterPipeType(draft.rubro);
  const hasFilters = draft.rubro !== 'all' || showPipeTypes && draft.pipeType !== 'all';
  const close = () => {
    Keyboard.dismiss();
    onClose();
  };

  const panel = (
    <KeyboardAvoidingView behavior={!embedded && Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.backdrop, embedded && styles.embedded]}>
      <Pressable accessible={false} focusable={false} importantForAccessibility="no"
        onPress={close} style={StyleSheet.absoluteFill} />
      <SafeAreaView edges={['bottom', 'left', 'right']} accessibilityViewIsModal onAccessibilityEscape={close} style={styles.sheet}>
        <View style={styles.header}>
          <Text accessibilityRole="header" style={styles.title}>Filtros del catálogo</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar filtros" onPress={close} style={styles.close}>
            <Ionicons name="close-outline" size={22} color={COLORS.brand} />
          </Pressable>
        </View>
        <ScrollView style={styles.body} contentContainerStyle={styles.fields} keyboardShouldPersistTaps="handled">
          {categories.length > 0 ? <RubroFilter options={categories} value={draft.rubro} showCount={false} onChange={rubro => {
            setDraft(current => ({ rubro, pipeType: canFilterPipeType(rubro) ? current.pipeType : 'all' }));
          }} /> : null}
          {showPipeTypes ? <RubroFilter kind="pipe" options={pipeTypeOptions} value={draft.pipeType} onChange={pipeType => {
            setDraft(current => ({ ...current, pipeType }));
          }} /> : null}
        </ScrollView>
        <View style={styles.footer}>
          {hasFilters ? <Pressable accessibilityRole="button" style={styles.clear} onPress={() => {
            Keyboard.dismiss();
            setDraft(current => ({ rubro: 'all', pipeType: materials ? 'all' : current.pipeType }));
          }}><Text style={styles.clearLabel}>Restablecer</Text></Pressable> : null}
          <Pressable accessibilityRole="button" style={styles.apply} onPress={() => {
            Keyboard.dismiss();
            onApply(draft);
          }}><Text style={styles.applyLabel}>Aplicar filtros</Text></Pressable>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
  return embedded ? panel : <Modal transparent visible animationType="fade" onRequestClose={close}>{panel}</Modal>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(23, 0, 31, 0.36)', justifyContent: 'flex-end', alignItems: 'center' },
  embedded: { ...StyleSheet.absoluteFillObject, zIndex: 20 },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '88%', borderTopLeftRadius: LAYOUT.cardRadius,
    borderTopRightRadius: LAYOUT.cardRadius, backgroundColor: COLORS.background,
    paddingHorizontal: LAYOUT.pageInset, paddingTop: 10, paddingBottom: 14, gap: 10 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  title: { flex: 1, fontFamily: FONTS.title, fontSize: 17, color: COLORS.brand },
  close: { width: LAYOUT.touchTarget, minHeight: LAYOUT.touchTarget, borderRadius: LAYOUT.controlRadius,
    backgroundColor: COLORS.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  body: { flexShrink: 1, flexGrow: 0 },
  fields: { gap: 8 },
  footer: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  clear: { minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  clearLabel: { fontFamily: FONTS.subtitle, fontSize: 13, color: COLORS.brand },
  apply: { ...FORM.button, flex: 1 },
  applyLabel: { ...FORM.buttonText, fontFamily: FONTS.title },
});
