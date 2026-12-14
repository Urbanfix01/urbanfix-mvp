import React, { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Action, ui } from '../../projects/ProjectUI';
import { OperationSheet } from '../operations/OperationUI';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { planBase } from '../../services/planBaseProduct';

const channels = [
  { id: 'ios', button: 'iPhone', provider: 'App Store', method: 'Medio disponible en tu cuenta de Apple.', icon: 'logo-apple' },
  { id: 'android', button: 'Android', provider: 'Google Play', method: 'Tarjeta de prueba en Google Play.', icon: 'logo-google-playstore' },
  { id: 'web', button: 'Web', provider: 'Mercado Pago', method: 'Tarjeta de prueba en Mercado Pago.', icon: 'globe-outline' },
] as const;
const outcomes = [
  { id: 'approved', label: 'Aprobado', text: 'Pago de prueba aprobado. Una compra verificada activaría el plan en tu cuenta de UrbanFix.' },
  { id: 'pending', label: 'Pendiente', text: 'Pago de prueba pendiente. El acceso se habilitaría al confirmarse el cobro.' },
  { id: 'rejected', label: 'Rechazado', text: 'Pago de prueba rechazado. Podrías reintentar con otro medio de pago.' },
] as const;

export default function SubscriptionPaymentPreview({ title, amount, benefit, close }: {
  title: string; amount: string; benefit: string; close: () => void;
}) {
  const [channel, setChannel] = useState<(typeof channels)[number]>(channels[0]);
  const [outcome, setOutcome] = useState<(typeof outcomes)[number]>(outcomes[0]);
  const [result, setResult] = useState('');

  return <OperationSheet title="Pago de prueba" close={close}>
    <View style={styles.section}>
      <Text style={ui.muted}>Simulación local · Importes de prueba</Text>
      <View style={styles.summary}>
        <Text accessibilityRole="header" style={styles.plan}>{title}</Text>
        <Text style={styles.amount}>{channel.id === 'web' ? 'ARS ' + amount + ' por mes'
          : channel.id === 'ios' ? 'USD ' + planBase.monthlyReferenceUsd + ' por mes · referencia'
            : 'Precio mensual de Google Play'}</Text>
        <Text style={styles.plan}>{benefit}</Text>
      </View>
      <Text accessibilityRole="header" style={styles.label}>Plataforma</Text>
      <View style={styles.options}>
        {channels.map(option => <Action key={option.id} title={option.button} icon={option.icon}
          primary={channel.id === option.id} onPress={() => { setChannel(option); setResult(''); }} />)}
      </View>
      <View style={styles.provider}>
        <Ionicons name={channel.icon} size={24} color={COLORS.brand} />
        <View style={styles.providerCopy}>
          <Text style={styles.label}>{channel.provider}</Text>
          <Text style={ui.muted}>{channel.method}</Text>
        </View>
      </View>
      <Text accessibilityRole="header" style={styles.label}>Resultado de prueba</Text>
      <View style={styles.options}>
        {outcomes.map(option => <Action key={option.id} title={option.label}
          primary={outcome.id === option.id} onPress={() => { setOutcome(option); setResult(''); }} />)}
      </View>
      <Action title="Simular pago" icon="card-outline" primary onPress={() => setResult(outcome.text)} />
      {result ? <Text accessibilityLiveRegion="polite" style={styles.result}>{result}</Text> : null}
    </View>
  </OperationSheet>;
}

const styles = StyleSheet.create({
  section: { alignSelf: 'center', width: '100%', maxWidth: 540, gap: 12, marginBottom: 12 },
  summary: { gap: 4, padding: 16, borderRadius: LAYOUT.cardRadius, backgroundColor: COLORS.brand },
  plan: { fontFamily: FONTS.subtitle, color: COLORS.accentSoft, fontSize: 14 },
  amount: { fontFamily: FONTS.title, color: COLORS.white, fontSize: 22, lineHeight: 28 },
  label: { fontFamily: FONTS.title, fontSize: 15, color: COLORS.brand },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  provider: {
    flexDirection: 'row', alignItems: 'center', gap: 9, padding: 12,
    backgroundColor: COLORS.card, borderRadius: LAYOUT.controlRadius, borderWidth: 1, borderColor: COLORS.border,
  },
  providerCopy: { flex: 1, minWidth: 0, gap: 4 },
  result: { ...ui.text, backgroundColor: COLORS.accentSoft, padding: 12, borderRadius: LAYOUT.controlRadius },
});
