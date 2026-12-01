import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Action, Field, Notice, ui } from '../../projects/ProjectUI';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import { BrandScreenScrollProvider, BrandScrollView } from '../../navigation/BrandScreenScroll';
import { createPasswordRecovery, RECOVERY_PASSWORD_HINT, type PasswordRecovery, type RecoverySnapshot } from '../../services/passwordRecovery';
import { getWebApiUrl } from '../../utils/config';
import { COLORS, LAYOUT } from '../../utils/theme';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';

type Props = { email: string; onClose: () => void };

/** Mount conditionally from Login. No navigation route or auth callback is installed. */
export default function PasswordRecoveryDialog({ email: initialEmail, onClose }: Props) {
  const recovery = useRef<PasswordRecovery | null>(null);
  const closed = useRef(false);
  const openingWeb = useRef(false);
  const confirmationInput = useRef<TextInput>(null);
  const [snapshot, setSnapshot] = useState<RecoverySnapshot | null>(null);
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [webError, setWebError] = useState('');
  const [webBusy, setWebBusy] = useState(false);
  const [clock, setClock] = useState(Date.now);

  useEffect(() => {
    // Construct inside the effect so Strict Mode cleanup never reuses a disposed service.
    const controller = createPasswordRecovery();
    recovery.current = controller;
    closed.current = false;
    const unsubscribe = controller.subscribe(() => setSnapshot(controller.getSnapshot()));
    setSnapshot(controller.getSnapshot());
    const timer = setInterval(() => { controller.checkExpiry(); setClock(Date.now()); }, 1000);
    return () => {
      clearInterval(timer);
      unsubscribe();
      controller.dispose();
      recovery.current = null;
    };
  }, []);

  const step = snapshot?.step ?? 'email';
  const busy = snapshot?.busy;
  const updating = busy === 'update';
  const locked = !snapshot || Boolean(busy) || webBusy;
  const remaining = Math.max(0, Math.ceil(((snapshot?.resendAvailableAt ?? 0) - clock) / 1000));

  useEffect(() => {
    if (step !== 'code') setCode('');
    if (step !== 'password') { setPassword(''); setConfirmation(''); setShowPassword(false); }
  }, [step]);

  const close = () => {
    if (closed.current || !recovery.current?.cancel()) return;
    closed.current = true;
    recovery.current.dispose();
    setEmail(''); setCode(''); setPassword(''); setConfirmation(''); setShowPassword(false);
    onClose();
  };
  const request = () => {
    if (closed.current || openingWeb.current) return;
    setCode(''); setPassword(''); setConfirmation(''); setShowPassword(false); setWebError('');
    void recovery.current?.request(step === 'email' ? email : snapshot?.email ?? email);
  };
  const verify = () => {
    if (closed.current || openingWeb.current) return;
    setCode(''); setWebError('');
    void recovery.current?.verify(code);
  };
  const update = () => {
    if (closed.current || openingWeb.current) return;
    setWebError('');
    void recovery.current?.update(password, confirmation);
  };
  const openWeb = async () => {
    if (closed.current || openingWeb.current || !recovery.current?.cancel()) return;
    openingWeb.current = true;
    setCode(''); setPassword(''); setConfirmation(''); setShowPassword(false); setWebError(''); setWebBusy(true);
    try {
      await Linking.openURL(getWebApiUrl('/reset-password'));
    } catch {
      if (recovery.current && !closed.current) setWebError('No pudimos abrir la recuperación web. Podés continuar desde esta pantalla.');
    } finally {
      openingWeb.current = false;
      if (recovery.current && !closed.current) setWebBusy(false);
    }
  };

  const title = step === 'confirmed' ? 'Contraseña actualizada' : step === 'password' ? 'Creá tu nueva contraseña' : step === 'code' ? 'Verificá tu código' : 'Recuperá tu contraseña';

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" allowSwipeDismissal={false} onRequestClose={close}>
      <BrandScreenScrollProvider>
      <SafeAreaView edges={['right', 'bottom', 'left']} style={ui.root} accessibilityViewIsModal onAccessibilityEscape={close}>
        <ScreenHeader rightAction={<HeaderIconButton name="close" label="Cerrar recuperación" onPress={close} disabled={updating} />} />
        <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
          <BrandScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={styles.scroll}>
            <View style={styles.panel}>
              <ScreenTitle title={title} />

              {step === 'email' && <>
                <Text style={ui.text}>Ingresá el correo de tu cuenta para solicitar la recuperación.</Text>
                <Field label="Correo electrónico" value={email} onChangeText={setEmail} editable={!locked} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" returnKeyType="send" onSubmitEditing={request} />
              </>}

              {step === 'code' && <>
                <Text accessibilityLiveRegion="polite" style={ui.text}>{snapshot?.message}</Text>
                <Text style={ui.muted}>Correo indicado: {snapshot?.email}</Text>
                <Field label="Código de recuperación" accessibilityHint="Código numérico de 6 a 10 dígitos del correo" value={code} onChangeText={setCode} editable={!locked} keyboardType="number-pad" autoCapitalize="none" autoCorrect={false} autoComplete="one-time-code" textContentType="oneTimeCode" maxLength={10} returnKeyType="done" onSubmitEditing={verify} />
                <Text style={ui.muted}>Si el correo recibido sólo incluye un enlace, podés continuar con la recuperación web.</Text>
              </>}

              {step === 'password' && <>
                <Text style={ui.text}>{RECOVERY_PASSWORD_HINT}</Text>
                <Text style={ui.muted}>Correo verificado: {snapshot?.email}</Text>
                <Field label="Nueva contraseña" value={password} onChangeText={setPassword} editable={!locked} secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="next" onSubmitEditing={() => confirmationInput.current?.focus()} />
                <View style={styles.confirmation}>
                  <Text style={ui.label}>Confirmar nueva contraseña</Text>
                  <TextInput ref={confirmationInput} accessibilityLabel="Confirmar nueva contraseña" style={ui.input} value={confirmation} onChangeText={setConfirmation} editable={!locked} secureTextEntry={!showPassword} autoCapitalize="none" autoCorrect={false} autoComplete="new-password" textContentType="newPassword" returnKeyType="done" onSubmitEditing={update} />
                </View>
                <Action title={showPassword ? 'Ocultar contraseñas' : 'Mostrar contraseñas'} icon={showPassword ? 'eye-off-outline' : 'eye-outline'} onPress={() => setShowPassword(value => !value)} disabled={locked} />
              </>}

              <Notice text={snapshot?.error?.message || webError} />

              {step === 'confirmed' ? <>
                <Text accessibilityLiveRegion="polite" style={ui.text}>{snapshot?.message}</Text>
                <Action title="Volver al ingreso" primary onPress={close} />
              </> : <>
                {step === 'email' && <Action title={busy === 'request' ? 'Solicitando recuperación…' : remaining > 0 ? `Solicitar recuperación (${remaining} s)` : 'Solicitar recuperación'} primary busy={busy === 'request'} disabled={locked || remaining > 0} onPress={request} />}
                {step === 'code' && <Action title="Verificar código" primary busy={busy === 'verify'} disabled={locked || !/^\d{6,10}$/.test(code.trim())} onPress={verify} />}
                {step === 'password' && <Action title="Guardar nueva contraseña" primary busy={updating} disabled={locked} onPress={update} />}
                {(step === 'code' || step === 'password') && <Action title={remaining > 0 ? `Reenviar código (${remaining} s)` : 'Reenviar código'} icon="refresh-outline" disabled={locked || remaining > 0} onPress={request} />}
                {updating && <Text accessibilityLiveRegion="polite" style={ui.muted}>Esperá la confirmación del servidor antes de cerrar.</Text>}
                <Action title="Cancelar recuperación" disabled={updating} onPress={close} />
                <Action title="Continuar en la web" icon="open-outline" disabled={locked} busy={webBusy} onPress={() => { void openWeb(); }} />
              </>}
            </View>
          </BrandScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
      </BrandScreenScrollProvider>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom },
  panel: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: LAYOUT.pageInset, gap: 16, borderWidth: 1, borderColor: COLORS.border, borderRadius: LAYOUT.cardRadius, backgroundColor: COLORS.card },
  confirmation: { minWidth: 0, marginBottom: 2 },
});
