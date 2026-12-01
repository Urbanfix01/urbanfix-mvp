import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { OfixBottomControls } from '../../navigation/OfixBottomControls';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

const sections = [
  { id: 'identity', label: 'Datos' },
  { id: 'area', label: 'Zona' },
  { id: 'hours', label: 'Horarios' },
  { id: 'media', label: 'Imagen' },
] as const;

export type ProfileEditorSection = typeof sections[number]['id'];

export function ProfileEditorTabs({ section, disabled, onSelect }: {
  section: ProfileEditorSection; disabled: boolean; onSelect: (section: ProfileEditorSection) => void;
}) {
  return <View style={styles.header}>
    <ScreenTitle title="Editar perfil" />
    <View accessibilityRole="tablist" accessibilityLabel="Secciones de edición" style={styles.tabs}>
      {sections.map(({ id, label }) => {
        const selected = section === id;
        return <Pressable key={id} accessibilityRole="tab" accessibilityLabel={label}
          aria-selected={selected}
          accessibilityState={{ selected, disabled }} disabled={disabled} onPress={() => onSelect(id)}
          style={[styles.tab, selected && styles.selected]}>
          <Text style={[styles.tabLabel, selected && styles.selectedLabel]}>{label}</Text>
        </Pressable>;
      })}
    </View>
  </View>;
}

export function ProfileEditorFooter({ saving, preparing, onCancel, onSave }: {
  saving: boolean; preparing: boolean; onCancel: () => void; onSave: () => void;
}) {
  const disabled = saving || preparing;
  return <OfixBottomControls safeArea="include" style={styles.footer}>
    <View style={styles.footerInner}>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" accessibilityLabel="Cancelar" accessibilityState={{ disabled: saving }}
          disabled={saving} onPress={onCancel} style={[styles.cancel, saving && styles.disabled]}>
          <Text style={styles.cancelLabel}>Cancelar</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Guardar perfil"
          accessibilityState={{ disabled, busy: saving }} disabled={disabled} onPress={onSave}
          style={[styles.save, disabled && styles.disabled]}>
          {saving ? <ActivityIndicator size="small" color={COLORS.text} /> : null}
          <Text style={FORM.buttonText}>{saving ? 'Guardando…' : 'Guardar perfil'}</Text>
        </Pressable>
      </View>
    </View>
  </OfixBottomControls>;
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: LAYOUT.pageInset, paddingTop: 8, width: '100%', maxWidth: 820, alignSelf: 'center' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.surfaceMuted },
  tab: { flex: 1, minWidth: 0, minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', paddingVertical: 4, borderRadius: 9 },
  tabLabel: { color: COLORS.brand, fontFamily: FONTS.subtitle, textAlign: 'center', fontSize: 13 },
  selected: { backgroundColor: COLORS.brand },
  selectedLabel: { color: COLORS.white },
  footer: { backgroundColor: COLORS.card, borderTopColor: COLORS.border, borderTopWidth: 1 },
  footerInner: { width: '100%', maxWidth: 820, alignSelf: 'center', paddingHorizontal: LAYOUT.pageInset, paddingVertical: 10, gap: 6 },
  actions: { flexDirection: 'row', gap: 10 },
  cancel: { ...FORM.button, backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1 },
  cancelLabel: { ...FORM.buttonText, color: COLORS.brand },
  save: { ...FORM.button, flex: 1, flexDirection: 'row', gap: 8 },
  disabled: { opacity: 0.55 },
});
