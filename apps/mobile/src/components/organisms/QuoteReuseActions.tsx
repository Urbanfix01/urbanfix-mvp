import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQueryClient } from '@tanstack/react-query';
import { OperationSheet, useOperationAction } from '../../screens/operations/OperationUI';
import { saveQuoteTemplate } from '../../services/quoteTemplates';
import { COLORS, FONTS, FORM, LAYOUT } from '../../utils/theme';

export function QuoteReuseActions({ owner, quoteId, title, disabled, onDuplicate }: {
  owner: string; quoteId: string; title: string; disabled: boolean; onDuplicate: () => void;
}) {
  const queryClient = useQueryClient();
  const action = useOperationAction(`${owner}:template:${quoteId}`);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [notice, setNotice] = useState('');
  const close = () => { if (!action.busy) setOpen(false); };
  const save = () => void action.run(async () => {
    await saveQuoteTemplate(owner, quoteId, name);
    if (!action.isCurrent()) return;
    setNotice('Plantilla guardada. Ya aparece en Mis plantillas.');
    setOpen(false);
    void queryClient.invalidateQueries({ queryKey: ['quote-templates', owner] });
  }, false);

  return <View style={styles.card}>
    <Text accessibilityRole="header" style={styles.title}>Reutilizar presupuesto</Text>
    <View style={styles.actions}>
      <Pressable accessibilityRole="button" accessibilityLabel="Duplicar presupuesto"
        disabled={disabled || action.busy} onPress={onDuplicate} style={styles.button}>
        <Ionicons name="copy-outline" size={18} color={COLORS.brand} />
        <Text style={styles.buttonText}>Duplicar</Text>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Guardar como plantilla"
        disabled={disabled || action.busy} style={styles.button} onPress={() => {
          action.reset();
          setNotice('');
          setName(title.slice(0, 80));
          setOpen(true);
        }}>
        <Ionicons name="layers-outline" size={18} color={COLORS.brand} />
        <Text style={styles.buttonText}>Guardar como plantilla</Text>
      </Pressable>
    </View>
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.note}>{notice}</Text> : null}
    {open ? <OperationSheet title="Guardar como plantilla" close={close} locked={action.busy}>
      <Text style={styles.note}>Reutilizá las partidas y condiciones con otros clientes.</Text>
      <Text style={styles.buttonText}>Nombre de la plantilla</Text>
      <TextInput accessibilityLabel="Nombre de la plantilla" autoCapitalize="sentences" maxLength={80}
        value={name} onChangeText={setName} editable={!action.busy} placeholder="Ej. Pintura interior" style={FORM.input} />
      {action.error ? <Text accessibilityRole="alert" style={styles.error}>{action.error}</Text> : null}
      <Pressable accessibilityRole="button" accessibilityLabel="Guardar plantilla"
        disabled={!name.trim() || action.busy} style={[styles.save, (!name.trim() || action.busy) && styles.disabled]} onPress={save}>
        {action.busy ? <ActivityIndicator color={COLORS.brand} /> : <Text style={styles.buttonText}>Guardar plantilla</Text>}
      </Pressable>
    </OperationSheet> : null}
  </View>;
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 10, borderRadius: 16, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  title: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { flex: 1, minWidth: 120, minHeight: LAYOUT.touchTarget, padding: 8, borderRadius: 10,
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, backgroundColor: COLORS.accentSoft },
  buttonText: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 12, lineHeight: 17 },
  note: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 18 },
  error: { color: '#9c2639', fontFamily: FONTS.subtitle, fontSize: 13 },
  save: { minHeight: LAYOUT.controlHeight, justifyContent: 'center', alignItems: 'center',
    borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.primary },
  disabled: { opacity: 0.6 },
});
