import React from 'react';
import { Text, View } from 'react-native';
import { COLORS } from '../utils/theme';

export default function SavedReadNotice({ savedAt }: { savedAt: number | null }) {
  return <View style={{ padding: 12, backgroundColor: COLORS.accentSoft }}><Text accessibilityRole="alert" style={{ color: COLORS.text }}>
    Datos guardados{savedAt ? ` el ${new Date(savedAt).toLocaleString('es-AR')}` : ''}. Conectate y actualizá para ver cambios recientes. El mapa base necesita conexión.
  </Text></View>;
}
