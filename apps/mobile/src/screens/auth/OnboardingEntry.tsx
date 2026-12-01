import React from 'react';
import { Image, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import type { MobileAudience } from '../../utils/audience';

export const onboardingProfileLabels = { tecnico: 'Profesional', cliente: 'Vecino' };

const profiles = [
  { audience: 'tecnico', photo: require('../../../assets/registro-tecnico.jpg'),
    description: 'Armá presupuestos, organizá obras y agendá visitas.' },
  { audience: 'cliente', photo: require('../../../assets/registro-vecino.jpg'),
    description: 'Publicá un pedido para tu casa y seguí las respuestas.' },
] as const;

export function OnboardingWelcome({ onRegister, onLogin, onVerify }: {
  onRegister: () => void;
  onLogin: () => void;
  onVerify: () => void;
}) {
  return <View style={styles.entry} testID="onboarding-welcome">
    <View style={styles.welcomeLogo}>
      <Image source={require('../../../assets/urbanfix-welcome-logo.png')} resizeMode="contain"
        accessible={false} style={styles.logoImage} testID="onboarding-welcome-logo" />
    </View>
    <View style={styles.intro}>
      <Text accessibilityRole="header" style={[styles.heading, styles.welcomeText]}>Empezá en UrbanFix</Text>
      <Text style={[styles.detail, styles.welcomeText]}>Organizá tus trabajos o encontrá ayuda para tu casa.</Text>
    </View>
    <View style={styles.actions}>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Crear cuenta"
        style={[styles.action, styles.primaryAction]} onPress={onRegister} activeOpacity={0.86}>
        <Text style={styles.primaryLabel}>Crear cuenta</Text>
        <Ionicons name="arrow-forward" size={18} color={COLORS.brand} />
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Iniciar sesión" style={styles.action} onPress={onLogin} activeOpacity={0.86}>
        <Text style={styles.actionLabel}>Iniciar sesión</Text>
      </TouchableOpacity>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ya tengo un código"
        style={styles.action} onPress={onVerify} activeOpacity={0.86}>
        <Ionicons name="mail-outline" size={18} color="#FFD39D" />
        <Text style={styles.actionLabel}>Ya tengo un código</Text>
      </TouchableOpacity>
    </View>
  </View>;
}

export function OnboardingProfileChoice({ intent, onChoose, onBack, onCompany }: {
  intent: 'login' | 'register' | 'verify';
  onChoose: (audience: MobileAudience) => void;
  onBack: () => void;
  onCompany: () => void;
}) {
  return <View style={styles.entry} testID="onboarding-profile-choice">
    <TouchableOpacity accessibilityRole="button" accessibilityLabel="Volver al inicio" style={styles.back} onPress={onBack} activeOpacity={0.8}>
      <Ionicons name="arrow-back" size={18} color={COLORS.white} />
      <Text style={styles.actionLabel}>Volver</Text>
    </TouchableOpacity>
    <View style={styles.intro}>
      <Text accessibilityRole="header" style={styles.heading}>
        {intent === 'register' ? 'Elegí tu perfil' : intent === 'verify' ? 'Confirmá tu cuenta' : '¿A qué perfil querés entrar?'}
      </Text>
      {intent === 'register' ? <Text style={styles.detail}>Podés cambiar de perfil antes de crear la cuenta.</Text> : null}
      {intent === 'verify' ? <Text style={styles.detail}>Elegí el perfil que usaste al registrarte.</Text> : null}
    </View>
    <View style={styles.actions}>
      {profiles.map(({ audience, photo, description }) => {
        const label = onboardingProfileLabels[audience];
        return <TouchableOpacity key={audience} accessibilityRole="button" accessibilityLabel={label}
          accessibilityHint={description} style={styles.profile} onPress={() => onChoose(audience)} activeOpacity={0.86}>
          <Image source={photo} resizeMode="cover" accessible={false} style={styles.profilePhoto} />
          <View style={styles.profileCopy}>
            <Text style={styles.profileTitle}>{label}</Text>
            <Text style={styles.profileDetail}>{description}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={COLORS.brand} />
        </TouchableOpacity>;
      })}
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Empresa, en preparación"
        style={styles.company} onPress={onCompany} activeOpacity={0.8}>
        <Ionicons name="business-outline" size={20} color="#FFD39D" />
        <View style={styles.profileCopy}>
          <Text style={styles.actionLabel}>Empresa</Text>
          <Text style={styles.companyDetail}>En preparación</Text>
        </View>
        <Ionicons name="information-circle-outline" size={19} color="#FFD39D" />
      </TouchableOpacity>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  entry: { width: '100%', maxWidth: 400, alignSelf: 'center', gap: 18, paddingVertical: 8 },
  welcomeLogo: {
    width: '82%', maxWidth: 284, aspectRatio: 2834 / 1812, alignSelf: 'center', marginBottom: 8,
  },
  logoImage: { width: '100%', height: '100%' },
  welcomeText: { textAlign: 'center' },
  intro: { gap: 8 },
  heading: { color: COLORS.white, fontFamily: FONTS.title, fontSize: 29, lineHeight: 36 },
  detail: { color: '#E9DAEB', fontFamily: FONTS.body, fontSize: 15, lineHeight: 22 },
  actions: { gap: 10 },
  action: {
    minHeight: 52, paddingHorizontal: 16, paddingVertical: 11, borderRadius: LAYOUT.controlRadius,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.08)', borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  primaryAction: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  primaryLabel: { flexShrink: 1, color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, textAlign: 'center' },
  actionLabel: { flexShrink: 1, color: COLORS.white, fontFamily: FONTS.title, fontSize: 14 },
  back: {
    alignSelf: 'flex-start', minHeight: LAYOUT.touchTarget, paddingRight: 12,
    flexDirection: 'row', alignItems: 'center', gap: 8,
  },
  profile: {
    flexDirection: 'row', alignItems: 'center', gap: 11, padding: 10,
    backgroundColor: COLORS.card, borderRadius: LAYOUT.cardRadius, borderColor: COLORS.border, borderWidth: 1,
  },
  profilePhoto: { width: 72, height: 72, borderRadius: 12, backgroundColor: COLORS.accentSoft },
  profileCopy: { flex: 1, minWidth: 0, gap: 4 },
  profileTitle: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 17, lineHeight: 22 },
  profileDetail: { color: COLORS.textSecondary, fontFamily: FONTS.body, fontSize: 13, lineHeight: 18 },
  company: {
    flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 13, paddingVertical: 11,
    minHeight: 56, borderRadius: LAYOUT.controlRadius, borderWidth: 1, borderColor: 'rgba(255, 255, 255, 0.2)',
  },
  companyDetail: { color: '#E9DAEB', fontFamily: FONTS.body, fontSize: 13 },
});
