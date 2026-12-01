import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useBlueprints } from '../../hooks/useBlueprints';
import { listQuoteTemplates } from '../../services/quoteTemplates';
import { quoteTemplateFromBlueprint, type PreparedQuoteTemplate } from '../../utils/quoteReuse';
import { OperationSheet } from '../../screens/operations/OperationUI';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

export default function ServiceSelector({ owner, onClose, onSelect }: {
  owner: string;
  onClose: () => void;
  onSelect: (template: PreparedQuoteTemplate) => void;
}) {
  const personal = useQuery({
    queryKey: ['quote-templates', owner],
    queryFn: ({ signal }) => listQuoteTemplates(owner, signal),
    retry: false,
  });
  const models = useBlueprints(owner);
  const catalog = (models.data ?? []).map(quoteTemplateFromBlueprint).filter(template => template.content.items.length);

  const showRows = (templates: PreparedQuoteTemplate[]) => templates.map(template => (
    <Pressable key={template.id} accessibilityRole="button" accessibilityLabel={'Usar plantilla ' + template.name}
      onPress={() => onSelect(template)} style={styles.row}>
      <View style={styles.icon}><Ionicons name="layers-outline" size={19} color={COLORS.brand} /></View>
      <View style={styles.copy}>
        <Text style={styles.name}>{template.name}</Text>
        <Text style={styles.note}>{template.content.items.length} {template.content.items.length === 1 ? 'partida' : 'partidas'}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={COLORS.brand} />
    </Pressable>
  ));

  return <OperationSheet title="Usar plantilla" close={onClose}>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Mis plantillas</Text>
      {personal.isPending ? <ActivityIndicator color={COLORS.brand} /> : personal.isError ? (
        <Retry message="No pudimos cargar tus plantillas." onPress={() => { void personal.refetch(); }} />
      ) : personal.data.length ? showRows(personal.data) : (
        <Text style={styles.note}>Guardá un presupuesto como plantilla para reutilizar sus partidas.</Text>
      )}
    </View>
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>Modelos de UrbanFix</Text>
      {models.isPending ? <ActivityIndicator color={COLORS.brand} /> : models.isError ? (
        <Retry message="No pudimos cargar los modelos." onPress={() => { void models.refetch(); }} />
      ) : catalog.length ? showRows(catalog) : <Text style={styles.note}>No hay modelos disponibles.</Text>}
    </View>
  </OperationSheet>;
}

function Retry({ message, onPress }: { message: string; onPress: () => void }) {
  return <View>
    <Text accessibilityRole="alert" style={styles.note}>{message}</Text>
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.retry}>
      <Text style={styles.name}>Reintentar</Text>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  section: { gap: 8, marginBottom: 8 },
  heading: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 16 },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 52, padding: 10, gap: 9, borderRadius: 12,
    backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1 },
  icon: { width: 34, height: 34, borderRadius: 8, backgroundColor: COLORS.accentSoft, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, minWidth: 0, gap: 3 },
  name: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 13 },
  note: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 18 },
  retry: { minHeight: LAYOUT.touchTarget, justifyContent: 'center' },
});
