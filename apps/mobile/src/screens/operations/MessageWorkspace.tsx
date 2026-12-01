import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View, type ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useRoute } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BrandScreenScrollProvider, BrandScrollView } from '../../navigation/BrandScreenScroll';
import { independentBottomControls, OfixBottomControls, OfixBottomControlsContext } from '../../navigation/OfixBottomControls';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, Field, IconButton, Notice, ProjectHeader, ui } from '../../projects/ProjectUI';
import { clientOperations } from '../../services/clientOperations';
import { clientReceipt } from '../../services/clientReceipts';
import {
  professionalMessages, type MessageAudience, type MessageCursor, type MessageTarget,
  type RequestMessage, type RequestMessages, type RequestThread,
} from '../../services/requestMessages';
import { operationId } from '../../services/professionalOperationFields';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { commercial } from './CommercialUI';

const displayDate = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const timestamp = (value?: string | null) => value && Number.isFinite(Date.parse(value)) ? displayDate.format(new Date(value)) : '';
const subjectOf = (row: MessageTarget) => row.subject?.trim() || 'Conversación del pedido';
const apiFor = (audience: MessageAudience) => audience === 'professional' ? professionalMessages : clientOperations;

function useMessageResource<T>(scope: string, load: () => Promise<T>, enabled = true) {
  const current = useRef(load);
  current.current = load;
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ scope: string; data?: T; loading: boolean; error?: string }>({ scope: '', loading: true });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const run = current.current;
    setState(previous => ({ scope, loading: true, data: previous.scope === scope ? previous.data : undefined }));
    void run().then(data => {
      if (active) setState({ scope, loading: false, data });
    }).catch(error => {
      if (active) setState({ scope, loading: false, error: error instanceof Error ? error.message : 'No pudimos consultar los mensajes.' });
    });
    return () => { active = false; };
  }, [scope, enabled, attempt]);
  return { ...(enabled && state.scope === scope ? state : { loading: enabled, data: undefined, error: undefined }),
    refresh: () => setAttempt(value => value + 1) };
}

export function MessageInbox({ owner, audience, api = apiFor(audience), heading = 'Conversaciones' }: {
  owner: string; audience: MessageAudience; api?: RequestMessages; heading?: string;
}) {
  const saved = useSavedAccount();
  const [page, setPage] = useState(1);
  const [selection, setSelection] = useState<RequestThread>();
  const resource = useMessageResource(owner + ':' + audience + ':' + page, () => api.conversations(owner, page), !saved);
  const rows = resource.data?.conversations ?? [];
  const total = resource.data?.total ?? 0;
  return <View style={commercial.content}>
    <View style={commercial.row}>
      <View style={commercial.grow}><ScreenTitle title={heading} /></View>
      <IconButton name="refresh-outline" label="Actualizar conversaciones" disabled={resource.loading || saved} onPress={resource.refresh} />
    </View>
    <Notice text={saved ? 'Conectate para consultar tus mensajes.' : resource.error} />
    {resource.loading && !resource.data ? <ActivityIndicator accessibilityLabel="Consultando conversaciones" /> : null}
    {resource.data && rows.length === 0 ? <View style={commercial.surface}>
      <Ionicons name="chatbubble-ellipses-outline" size={25} color={COLORS.brand} />
      <Text style={commercial.title}>Todavía no hay conversaciones.</Text>
      <Text style={ui.muted}>{audience === 'professional' ? 'Abrí un trabajo asignado o una oportunidad respondida para conversar.' :
        'Podés conversar desde las propuestas de tus pedidos.'}</Text>
    </View> : null}
    {rows.map(row => <Pressable key={row.id} accessibilityRole="button" accessibilityLabel={'Abrir conversación ' + subjectOf(row)}
      onPress={() => setSelection(row)} style={({ pressed }) => [commercial.surface, commercial.row, pressed && ui.pressed]}>
      <View style={styles.icon}><Ionicons name="chatbubble-outline" size={20} color={COLORS.brand} /></View>
      <View style={[commercial.grow, styles.copy]}>
        <Text numberOfLines={2} style={commercial.title}>{subjectOf(row)}</Text>
        {row.last_message_preview ? <Text numberOfLines={2} style={ui.muted}>{row.last_message_preview}</Text> : null}
        <Text style={ui.muted}>{[timestamp(row.last_message_at), row.status === 'closed' ? 'Cerrada' : ''].filter(Boolean).join(' · ')}</Text>
      </View>
      <Ionicons name="chevron-forward" size={17} color={COLORS.brand} />
    </Pressable>)}
    {resource.data && (page > 1 || total > 20) ? <View style={commercial.metricRow}>
      <Action title="Anterior" disabled={resource.loading || page === 1} onPress={() => setPage(value => value - 1)} />
      <Action title="Siguiente" disabled={resource.loading || page * 20 >= total} onPress={() => setPage(value => value + 1)} />
    </View> : null}
    {selection && !saved ? <MessageSheet owner={owner} audience={audience} target={selection} api={api}
      close={() => { setSelection(undefined); resource.refresh(); }} /> : null}
  </View>;
}

export function MessageSheet({ owner, audience, target, close, api = apiFor(audience) }: {
  owner: string; audience: MessageAudience; target: MessageTarget; close: () => void; api?: RequestMessages;
}) {
  return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
    <BrandScreenScrollProvider>
      <OfixBottomControlsContext.Provider value={independentBottomControls}>
        <MessageConversation key={owner + ':' + (target.id || target.request_id) + ':' + (target.technician_user_id ?? '')}
          owner={owner} audience={audience} target={target} close={close} api={api} />
      </OfixBottomControlsContext.Provider>
    </BrandScreenScrollProvider>
  </Modal>;
}

function RequestMessagesScreen({ audience }: { audience: MessageAudience }) {
  const owner = useProjectOwner(), navigation = useNavigation<any>(), route = useRoute<any>();
  const conversationId = route.params?.conversationId;
  if (operationId(conversationId)) return <MessageConversation key={owner + ':' + conversationId} owner={owner}
    target={{ id: conversationId }} audience={audience} close={() => navigation.goBack()} api={apiFor(audience)} />;
  return <View style={ui.root}>
    <ProjectHeader back={() => navigation.goBack()} />
    <BrandScrollView contentContainerStyle={[ui.content, commercial.content]}>
      <MessageInbox key={owner} owner={owner} audience={audience} heading="Mensajes" />
    </BrandScrollView>
  </View>;
}

export function ProfessionalMessagesScreen() { return <RequestMessagesScreen audience="professional" />; }
export function ClientMessagesScreen() { return <RequestMessagesScreen audience="client" />; }

function MessageConversation({ owner, audience, target, close, api }: {
  owner: string; audience: MessageAudience; target: MessageTarget; close: () => void; api: RequestMessages;
}) {
  const saved = useSavedAccount();
  const [opened, setOpened] = useState<RequestThread>();
  const [before, setBefore] = useState<MessageCursor>();
  const [markError, setMarkError] = useState(false);
  const log = useRef<ScrollView>(null);
  const seen = useRef(new Set<string>());
  const locator = opened ?? target;
  const resource = useMessageResource(owner + ':' + (locator.id || locator.request_id) + ':' + (before?.id ?? ''), async () => {
    const id = locator.id || (await api.findThread(owner, locator))?.id;
    if (!id) return { conversation: null, messages: [] as RequestMessage[], next_cursor: null };
    const result = await api.messages(owner, id, before);
    if ((target.request_id && target.request_id !== result.conversation.request_id) ||
      (target.technician_user_id && target.technician_user_id !== result.conversation.technician_user_id)) {
      throw new Error('La conversación no coincide con este pedido.');
    }
    return result;
  }, !saved);
  const actual = resource.data?.conversation ?? opened;
  const threadTarget = actual ?? target;
  const data = resource.data;
  const canWrite = !!data && !resource.error && !saved && actual?.status !== 'closed'
    && operationId(threadTarget.request_id) && (audience === 'professional' || operationId(threadTarget.technician_user_id));
  const refresh = () => { if (!saved) { setMarkError(false); resource.refresh(); } };

  useEffect(() => {
    if (!data?.conversation || saved || resource.loading) return;
    const ids = data.messages.filter(row => row.sender_id !== owner && !row.read_by?.includes(owner) && !seen.current.has(row.id)).map(row => row.id);
    if (!ids.length) return;
    ids.forEach(id => seen.current.add(id));
    let active = true;
    void api.markRead(owner, data.conversation.id, ids).catch(() => {
      if (!active) return;
      ids.forEach(id => seen.current.delete(id));
      setMarkError(true);
    });
    return () => { active = false; };
  }, [data, owner, resource.loading, saved, api]);
  useEffect(() => {
    if (!before && data?.messages.length) log.current?.scrollToEnd({ animated: false });
  }, [data, before]);

  return <SafeAreaView edges={['bottom', 'left', 'right']} style={ui.root}>
    <ProjectHeader back={close} action={<IconButton header name="refresh-outline" label="Actualizar mensajes"
      disabled={saved || resource.loading} onPress={refresh} />} />
    <KeyboardAvoidingView style={ui.root} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <BrandScrollView ref={log} contentContainerStyle={[ui.content, commercial.content]} keyboardShouldPersistTaps="handled">
        <ScreenTitle title={subjectOf(threadTarget)} subtitle="Mensajes del pedido" />
        <Notice text={saved ? 'Conectate para consultar tus mensajes.' : resource.error} />
        {markError ? <Text style={ui.muted}>La lectura quedó sin confirmar. Podés actualizar.</Text> : null}
        {resource.loading && !data ? <ActivityIndicator accessibilityLabel="Consultando mensajes" /> : null}
        {before ? <Action title="Últimos mensajes" icon="arrow-down-outline" onPress={() => setBefore(undefined)} /> : null}
        {data?.next_cursor ? <Action title="Mensajes anteriores" icon="time-outline" onPress={() => setBefore(data.next_cursor!)} /> : null}
        {data && !data.messages.length ? <View style={commercial.surface}><Text style={ui.muted}>Todavía no hay mensajes en esta conversación.</Text></View> : null}
        {data?.messages.map(row => <MessageBubble key={row.id} row={row} own={row.sender_id === owner} audience={audience} />)}
        {actual?.status === 'closed' ? <Text style={ui.muted}>Conversación cerrada.</Text> : null}
      </BrandScrollView>
      {threadTarget.request_id && !saved ? <MessageComposer key={threadTarget.request_id + ':' + (threadTarget.technician_user_id || owner)}
        owner={owner} audience={audience} target={threadTarget} api={api} allowed={canWrite} onSent={conversation => {
          setOpened(conversation);
          setBefore(undefined);
          resource.refresh();
        }} /> : null}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

function MessageBubble({ row, own, audience }: { row: RequestMessage; own: boolean; audience: MessageAudience }) {
  return <View style={[styles.bubble, own ? styles.mine : styles.theirs]}>
    <Text style={[styles.sender, own && styles.light]}>{own ? 'Vos' : row.sender_name?.trim() || (audience === 'professional' ? 'Vecino/a' : 'Profesional')}</Text>
    <Text selectable style={[styles.body, own && styles.light]}>{row.body}</Text>
    <Text style={[styles.time, own && styles.timeMine]}>{timestamp(row.created_at || row.created_date)}</Text>
  </View>;
}

function MessageComposer({ owner, audience, target, api, allowed, onSent }: {
  owner: string; audience: MessageAudience; target: MessageTarget; api: RequestMessages; allowed: boolean;
  onSent: (thread: RequestThread) => void;
}) {
  const receipt = clientReceipt(owner, 'message:' + target.request_id + ':' + (audience === 'professional' ? owner : target.technician_user_id));
  const [value, setValue] = useState(() => String(receipt.get()?.payload.body || ''));
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const active = useRef(true), flight = useRef(false);
  const pending = receipt.get();
  useEffect(() => { active.current = true; return () => { active.current = false; }; }, []);
  const send = async () => {
    if (flight.current || !allowed || !value.trim()) return;
    flight.current = true;
    setBusy(true);
    setError('');
    try {
      const data = await receipt.send({ body: value.trim() }, (id, original) => api.send(owner, target, { message_id: id, body: original.body }));
      if (active.current) { setValue(''); onSent(data.conversation); }
    } catch (failure) {
      if (active.current) setError(failure instanceof Error ? failure.message : 'No pudimos confirmar el envío.');
    } finally {
      flight.current = false;
      if (active.current) setBusy(false);
    }
  };
  return <OfixBottomControls safeArea="parent" style={styles.composer}>
    <Field label={audience === 'professional' ? 'Mensaje al vecino' : 'Mensaje al profesional'} value={value}
      onChangeText={setValue} multiline maxLength={3000} editable={allowed && !busy && !pending} placeholder="Escribí un mensaje…" style={styles.input} />
    <Notice text={error} />
    {pending && !busy ? <Text style={ui.muted}>Envío pendiente de confirmación. Podés reintentar el mismo texto.</Text> : null}
    <Action title={pending ? 'Reintentar el mismo mensaje' : 'Enviar mensaje'} primary icon="send-outline"
      disabled={!allowed || !value.trim()} busy={busy} onPress={() => void send()} />
  </OfixBottomControls>;
}

const styles = StyleSheet.create({
  icon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center',
    borderRadius: LAYOUT.controlRadius, backgroundColor: COLORS.accentSoft },
  copy: { gap: 2 },
  bubble: { maxWidth: '90%', minWidth: 96, borderRadius: 14, paddingVertical: 9, paddingHorizontal: 12, gap: 4 },
  mine: { alignSelf: 'flex-end', backgroundColor: COLORS.brand, borderBottomRightRadius: 4 },
  theirs: { alignSelf: 'flex-start', backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderBottomLeftRadius: 4 },
  sender: { fontFamily: FONTS.subtitle, fontSize: 12, color: COLORS.brand },
  body: { fontFamily: FONTS.body, fontSize: 15, lineHeight: 21, color: COLORS.text },
  light: { color: COLORS.white },
  time: { fontFamily: FONTS.body, fontSize: 11, color: COLORS.textSecondary, textAlign: 'right' },
  timeMine: { color: '#EADDE9' },
  composer: { backgroundColor: COLORS.card, borderTopWidth: 1, borderColor: COLORS.border, padding: LAYOUT.pageInset, paddingTop: 8, gap: 5 },
  input: { minHeight: 54, maxHeight: 110, paddingVertical: 7 },
});
