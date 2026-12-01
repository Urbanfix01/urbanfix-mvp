import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { workflowRequest } from '../../api/workflows';
import { assistantActions, guideAnswer, ofixStarters, type OfixAction, type OfixAnswer } from '../../assistant/ofixGuide';
import { OfixAvatar } from '../../components/molecules/OfixAvatar';
import { HeaderIconButton } from '../../components/molecules/ScreenHeader';
import { useReduceMotionPreference } from '../../hooks/useReduceMotionPreference';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { type MobileAudience } from '../../utils/audience';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';

type Turn = { question: string; reply: OfixAnswer; fallback: boolean };
const maxQuestionLength = 1200;

const loginStarter = '¿Cómo ingreso a mi cuenta?';

export default function OfixChat({ visible, owner, audience, signedIn, onClose, onAction }: {
  visible: boolean;
  owner: string | null;
  audience: MobileAudience;
  signedIn: boolean;
  onClose: () => void;
  onAction: (action: OfixAction) => void;
}) {
  const offline = useSavedAccount();
  const reduceMotion = useReduceMotionPreference();
  const [ai, setAi] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState('');
  const [asking, setAsking] = useState('');
  const transcript = useRef<ScrollView>(null);
  const active = useRef<AbortController | null>(null);
  const suggestions = signedIn ? ofixStarters(audience) : [loginStarter, ...ofixStarters(audience).slice(0, 3)];

  useEffect(() => () => active.current?.abort(), []);
  useEffect(() => {
    if (!visible || !owner || offline) return;
    setAi(false);
    const request = new AbortController();
    void workflowRequest({ owner }, 'assistant-workflow', { action: 'status' }, request.signal).then(value => {
      if (!request.signal.aborted) setAi(value.enabled === true && value.mode === 'ai');
    }).catch(() => {});
    return () => request.abort();
  }, [visible, owner, offline]);

  const ask = async (value: string, shortcut = false) => {
    const question = value.trim();
    if (active.current || question.length < 2 || question.length > maxQuestionLength) return;
    const request = new AbortController();
    active.current = request;
    const history = turns.slice(-4).map(turn => turn.question);
    const guide = guideAnswer(question, history, audience);
    if (!signedIn && !guide.urgent && /\b(?:cuenta|registr\w*|ingres\w*|sesión|contraseña)\b/i.test(question)) {
      guide.text = 'Cerrá el chat y elegí Iniciar sesión o Crear cuenta. Si olvidaste la contraseña, podés recuperarla desde el formulario de ingreso.';
    }
    let reply = guide;
    let fallback = false;
    setDraft('');
    setAsking(question);
    Keyboard.dismiss();

    try {
      if (owner && ai && !offline && !guide.urgent && !shortcut) {
        const date = new Date();
        const month = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const result = await workflowRequest({ owner }, 'assistant-workflow', {
          action: 'ask', data: { question, history, country: 'AR', month, shareSummary: false },
        }, request.signal);
        if (!['guide', 'ai'].includes(result.mode) || typeof result.answer !== 'string' || !result.answer.trim()) {
          throw new Error('Respuesta inválida');
        }
        const sources = Array.isArray(result.sources)
          ? result.sources.map((source: { id?: unknown } | null) => source?.id).filter((id: unknown): id is string => typeof id === 'string')
          : [];
        const actions = assistantActions(sources, audience);
        reply = {
          text: result.answer.trim().slice(0, 5000),
          mode: result.mode,
          urgent: Boolean(result.safety),
          actions: result.safety ? [] : actions.length ? actions : guide.actions,
        };
      }
    } catch {
      fallback = true;
    } finally {
      if (!request.signal.aborted && active.current === request) {
        setTurns(current => [...current, { question, reply, fallback }]);
        setAsking('');
      }
      if (active.current === request) active.current = null;
    }
  };

  const scrollToLatest = () => transcript.current?.scrollToEnd({ animated: false });
  const canSend = draft.trim().length >= 2 && !asking;
  const close = () => { Keyboard.dismiss(); onClose(); };

  return <Modal visible={visible} transparent animationType={reduceMotion ? 'none' : 'fade'}
    statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Pressable style={styles.backdrop} accessible={false} focusable={false} onPress={close} />
      <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={styles.viewport} pointerEvents="box-none">
        <View testID="ofix-chat-panel" style={styles.panel} accessibilityViewIsModal onAccessibilityEscape={close}>
          <View style={styles.identity}>
            <OfixAvatar size={42} thinking={Boolean(asking)} />
            <View style={styles.identityCopy}>
              <Text accessibilityRole="header" style={styles.heading}>OFI-X</Text>
              <Text style={styles.secondary}>{ai && !offline ? 'Asistente de UrbanFix' : 'Guía de UrbanFix'}</Text>
            </View>
            <HeaderIconButton name="add-outline" label="Nueva conversación"
              disabled={Boolean(asking) || (!turns.length && !draft)} onPress={() => { setTurns([]); setDraft(''); }} />
            <HeaderIconButton name="close-outline" label="Cerrar chat" onPress={close} />
          </View>
          <ScrollView ref={transcript} style={styles.scroll} contentContainerStyle={styles.conversation}
            keyboardShouldPersistTaps="handled" onContentSizeChange={scrollToLatest}>
            {!turns.length && !asking ? <View style={styles.welcome}>
              <OfixAvatar size={86} />
              <Text accessibilityRole="header" style={styles.welcomeTitle}>¿En qué te ayudo?</Text>
              <View style={styles.suggestions}>
                {suggestions.map(question => <Pressable key={question} accessibilityRole="button" accessibilityLabel={question}
                  onPress={() => void ask(question, true)} style={({ pressed }) => [styles.suggestion, pressed && styles.pressed]}>
                  <Text style={styles.actionText}>{question}</Text>
                  <Ionicons name="arrow-forward-outline" size={16} color={COLORS.brand} />
                </Pressable>)}
              </View>
            </View> : null}
            {turns.map(({ question, reply, fallback }, index) => <React.Fragment key={index}>
              <Text selectable style={styles.question}>{question}</Text>
              <View style={[styles.answer, reply.urgent && styles.urgent]}>
                <Text style={styles.author}>{reply.urgent ? 'OFI-X · Seguridad' : reply.mode === 'ai' ? 'OFI-X · IA' : 'OFI-X · Guía móvil'}</Text>
                {fallback ? <Text style={styles.secondary}>La IA no respondió. Podés seguir con la guía de la app.</Text> : null}
                <Text selectable style={styles.answerText}>{reply.text}</Text>
                {owner ? reply.actions?.map(action => <Pressable key={action.label} accessibilityRole="button" accessibilityLabel={action.label}
                  onPress={() => { Keyboard.dismiss(); onAction(action); }}
                  style={({ pressed }) => [styles.source, pressed && styles.pressed]}>
                  <Text style={styles.actionText}>{action.label}</Text>
                  <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
                </Pressable>) : null}
              </View>
            </React.Fragment>)}
            {asking ? <>
              <Text selectable style={styles.question}>{asking}</Text>
              <View style={styles.thinking}>
                <ActivityIndicator size="small" color={COLORS.brand} />
                <Text accessibilityLiveRegion="polite" style={styles.secondary}>OFI-X está respondiendo…</Text>
              </View>
            </> : null}
          </ScrollView>
          <View style={styles.composer}>
              <TextInput accessibilityLabel="Consulta para OFI-X" placeholder="Preguntale a OFI-X"
                placeholderTextColor={COLORS.textSecondary} multiline maxLength={maxQuestionLength}
                value={draft} onChangeText={setDraft} editable={!asking} style={styles.input} />
              <Pressable accessibilityRole="button" accessibilityLabel="Enviar consulta"
                disabled={!canSend} accessibilityState={{ disabled: !canSend }}
                onPress={() => void ask(draft)} style={[styles.send, !canSend && styles.disabled]}>
                <Ionicons name="send-outline" size={20} color={COLORS.text} />
              </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  </Modal>;
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(31, 15, 42, 0.32)' },
  viewport: { flex: 1, justifyContent: 'flex-end', alignItems: 'center', padding: 12 },
  panel: {
    width: '100%', maxWidth: 460, height: '78%', maxHeight: 620, borderRadius: 22, overflow: 'hidden',
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.background, elevation: 12,
    shadowColor: COLORS.brand, shadowOpacity: 0.22, shadowRadius: 24, shadowOffset: { width: 0, height: 8 },
  },
  identity: {
    flexDirection: 'row', alignItems: 'center', gap: 6, padding: 10,
    backgroundColor: COLORS.card, borderBottomColor: COLORS.border, borderBottomWidth: 1,
  },
  identityCopy: { flex: 1, minWidth: 0, gap: 1 },
  heading: { fontFamily: FONTS.title, fontSize: 20, color: COLORS.brand },
  secondary: { fontFamily: FONTS.body, color: COLORS.textSecondary, fontSize: 13, lineHeight: 18 },
  scroll: { flex: 1, minHeight: 0 },
  conversation: { width: '100%', maxWidth: 650, alignSelf: 'center', padding: LAYOUT.pageInset, gap: 13 },
  welcome: { alignItems: 'center', gap: 5, paddingTop: 2, paddingBottom: 12 },
  welcomeTitle: { textAlign: 'center', fontFamily: FONTS.title, color: COLORS.brand, fontSize: 21 },
  suggestions: { width: '100%', marginTop: 12, gap: 8 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 13, paddingVertical: 10,
    minHeight: 46, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  actionText: { flex: 1, fontFamily: FONTS.subtitle, color: COLORS.brand, fontSize: 13, lineHeight: 18 },
  pressed: { opacity: 0.65 },
  question: { alignSelf: 'flex-end', maxWidth: '88%', backgroundColor: COLORS.brand, color: COLORS.white,
    borderRadius: 15, borderBottomRightRadius: 5, padding: 12, fontFamily: FONTS.body, fontSize: 14, lineHeight: 21 },
  answer: { alignSelf: 'flex-start', width: '100%', maxWidth: 520, borderRadius: 15, borderBottomLeftRadius: 5,
    backgroundColor: COLORS.card, borderColor: COLORS.border, borderWidth: 1, padding: 13, gap: 8 },
  urgent: { backgroundColor: '#FFF3E5', borderColor: '#FED7AA' },
  author: { fontFamily: FONTS.title, color: COLORS.brand, fontSize: 12 },
  answerText: { color: COLORS.text, fontFamily: FONTS.body, fontSize: 15, lineHeight: 24 },
  source: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, paddingVertical: 7,
    minHeight: 44, borderRadius: 10, backgroundColor: COLORS.accentSoft },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 8 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, padding: 10,
    backgroundColor: COLORS.card, borderTopColor: COLORS.border, borderTopWidth: 1 },
  input: { flex: 1, minHeight: 46, maxHeight: 120, minWidth: 0, borderRadius: 12, borderColor: COLORS.border, borderWidth: 1,
    color: COLORS.text, backgroundColor: COLORS.background, fontFamily: FONTS.body, fontSize: 15, padding: 12 },
  send: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 12, backgroundColor: COLORS.primary },
  disabled: { opacity: 0.45 },
});
