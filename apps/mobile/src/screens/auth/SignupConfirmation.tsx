import React, { useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { SIGNUP_CODE_LENGTH, type SignupIssue } from '../../lib/signupFeedback';
import { validEmail } from '../../lib/authContracts';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

export default function SignupConfirmation({ email, resendAt, busy, issue, notice, onVerify, onResend, onEdit, onEmailChange, onLogin, onGoogle }: {
  email: string;
  resendAt: number;
  busy: boolean;
  issue: SignupIssue | null;
  notice: string;
  onVerify: (code: string) => void;
  onResend: () => void;
  onEdit: () => void;
  onEmailChange?: (email: string) => void;
  onLogin?: () => void;
  onGoogle?: () => void;
}) {
  const [code, setCode] = useState('');
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    if (resendAt <= Date.now()) return;
    const timer = setInterval(() => {
      update();
      if (Date.now() >= resendAt) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendAt]);
  const seconds = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const canUseEmail = validEmail(email);
  const canVerify = code.length === SIGNUP_CODE_LENGTH && canUseEmail && !busy;

  return <View style={styles.panel}>
    <Text accessibilityRole="header" style={styles.title}>Confirmá tu correo</Text>
    {onEmailChange ? <>
      <Text style={styles.text}>Usá el mismo correo con el que te registraste.</Text>
      <Text style={styles.strong}>Correo electrónico</Text>
      <TextInput accessibilityLabel="Correo electrónico" value={email} editable={!busy}
        onChangeText={(value) => { setCode(''); onEmailChange(value); }}
        style={[styles.email, issue?.field === 'email' && styles.invalid]} keyboardType="email-address"
        autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" />
    </> : <Text style={styles.text}>
      Ingresá el código de {SIGNUP_CODE_LENGTH} dígitos del correo de UrbanFix para <Text style={styles.strong}>{email}</Text>.
    </Text>}
    <Text style={styles.strong}>Código de {SIGNUP_CODE_LENGTH} dígitos</Text>
    <TextInput
      accessibilityLabel="Código de verificación" style={[styles.code, issue?.field === 'code' && styles.invalid]}
      value={code} onChangeText={value => setCode(value.replace(/\D/g, '').slice(0, SIGNUP_CODE_LENGTH))}
      editable={!busy} keyboardType="number-pad" autoComplete="one-time-code"
      textContentType="oneTimeCode" returnKeyType="done"
      onSubmitEditing={() => { if (canVerify) onVerify(code); }}
    />
    {issue ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>{issue.message}</Text> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={styles.text}>{notice}</Text> : null}
    <TouchableOpacity accessibilityRole="button" style={[styles.primary, !canVerify && styles.disabled]}
      disabled={!canVerify} onPress={() => onVerify(code)}>
      <Text style={styles.strong}>{busy ? 'Un momento…' : 'Verificar y continuar'}</Text>
    </TouchableOpacity>
    <TouchableOpacity accessibilityRole="button" style={styles.action} disabled={busy || !canUseEmail || seconds > 0} onPress={onResend}>
      <Text style={[styles.link, (busy || !canUseEmail || seconds > 0) && styles.disabled]}>{seconds > 0 ? `Reenviar en ${seconds} s` : 'Reenviar código'}</Text>
    </TouchableOpacity>
    <Text style={styles.text}>Si no lo encontrás, revisá Spam, Correo no deseado o Promociones. Usá el último código que recibiste.</Text>
    {!onEmailChange ? <TouchableOpacity accessibilityRole="button" style={styles.action} disabled={busy} onPress={onEdit}>
      <Text style={styles.link}>Cambiar correo</Text>
    </TouchableOpacity> : null}
    {onGoogle ? <TouchableOpacity accessibilityRole="button" style={styles.action} disabled={busy} onPress={onGoogle}>
      <Text style={styles.link}>Entrar con Google</Text>
    </TouchableOpacity> : null}
    {onLogin ? <TouchableOpacity accessibilityRole="button" style={styles.action} disabled={busy} onPress={onLogin}>
      <Text style={styles.link}>Ya tengo cuenta. Iniciar sesión</Text>
    </TouchableOpacity> : null}
  </View>;
}

const styles = StyleSheet.create({
  panel: { gap: 10 },
  title: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 23, lineHeight: 29 },
  text: { color: COLORS.brand, fontFamily: FONTS.body, fontSize: 14, lineHeight: 21 },
  strong: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 14, lineHeight: 21 },
  email: { minHeight: LAYOUT.touchTarget, paddingHorizontal: 12, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, fontSize: 16, color: COLORS.brand, backgroundColor: COLORS.white },
  code: { minHeight: LAYOUT.touchTarget, paddingHorizontal: 12, paddingVertical: 9, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.controlRadius, fontSize: 22, letterSpacing: 3, color: COLORS.brand, backgroundColor: COLORS.white },
  invalid: { borderColor: '#B42318' },
  error: { color: '#8A241C', fontFamily: FONTS.subtitle, fontSize: 13, lineHeight: 19 },
  primary: { minHeight: LAYOUT.touchTarget, alignItems: 'center', justifyContent: 'center', padding: 9, borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.primary },
  action: { minHeight: LAYOUT.touchTarget, justifyContent: 'center', alignItems: 'center' },
  link: { color: COLORS.brand, fontFamily: FONTS.subtitle, fontSize: 14, textDecorationLine: 'underline' },
  disabled: { opacity: 0.62 },
});
