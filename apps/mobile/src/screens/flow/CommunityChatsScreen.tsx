import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useIsFocused, useNavigation, useRoute } from '@react-navigation/native';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { randomUUID } from 'expo-crypto';
import ProfilePhoto from '../../components/molecules/ProfilePhoto';
import { HeaderIconButton, ScreenHeader } from '../../components/molecules/ScreenHeader';
import { ScreenTitle } from '../../components/molecules/ScreenTitle';
import { useBrandScrollProps } from '../../navigation/BrandScreenScroll';
import { OfixBottomControls } from '../../navigation/OfixBottomControls';
import { useSavedAccount } from '../../offline/SavedAccountContext';
import { useProjectOwner } from '../../projects/ProjectSession';
import { Action, IconButton, Notice, ui } from '../../projects/ProjectUI';
import {
  chatListSize, contactPhoto, markChatRead, openChat, readChatDirectory, readChatMessages, readChatThreads,
  sendChatMessage, setChatBlocked, type ChatMessage,
} from '../../services/communityChats';
import { operationId } from '../../services/professionalOperationFields';
import { COLORS, FONTS, LAYOUT } from '../../utils/theme';
import { CommercialTabs } from '../operations/CommercialUI';

const views = [{ key: 'chats', label: 'Conversaciones' }, { key: 'colleagues', label: 'Colegas' }] as const;
const chatKey = (owner: string) => ['community', owner, 'chats'];
const inboxKey = (owner: string) => [...chatKey(owner), 'inbox'];
const stamp = new Intl.DateTimeFormat('es-AR', { dateStyle: 'short', timeStyle: 'short' });
const time = (value: string) => Number.isFinite(Date.parse(value)) ? stamp.format(new Date(value)) : '';
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Volvé a intentar.';

export function useCommunityUnread(owner: string, enabled: boolean) {
  const focused = useIsFocused();
  const inbox = useQuery({
    queryKey: [...inboxKey(owner), 0],
    queryFn: ({ signal }) => readChatThreads(owner, 0, signal),
    enabled: enabled && focused,
    gcTime: 0,
    retry: false,
    refetchInterval: enabled && focused ? 15000 : false,
  });
  return inbox.data?.threads.reduce((total, thread) => total + thread.unread, 0) ?? 0;
}

export default function CommunityChatsScreen() {
  const owner = useProjectOwner();
  const route = useRoute();
  const params = route.params as { peerId?: string; threadId?: string } | undefined;
  const thread = operationId(params?.threadId) ? params.threadId : '';
  const peer = !thread && operationId(params?.peerId) ? params.peerId : '';
  return <Inbox key={owner + ':' + thread + ':' + peer} owner={owner} peer={peer} thread={thread} />;
}

function Inbox({ owner, peer, thread }: { owner: string; peer: string; thread: string }) {
  const navigation = useNavigation();
  const cache = useQueryClient();
  const focused = useIsFocused();
  const online = !useSavedAccount();
  const brandScroll = useBrandScrollProps();
  const [view, setView] = useState<'chats' | 'colleagues'>('chats');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [threadId, setThreadId] = useState(thread);
  const opening = useQuery({
    queryKey: [...chatKey(owner), 'open', peer],
    queryFn: ({ signal }) => openChat(owner, peer, signal),
    enabled: online && Boolean(peer),
    retry: false,
    staleTime: Infinity,
    gcTime: 0,
  });
  const active = threadId || opening.data?.thread.id;
  const listEnabled = online && focused && !active && !peer;
  const threads = useQuery({
    queryKey: [...inboxKey(owner), page],
    queryFn: ({ signal }) => readChatThreads(owner, page * chatListSize, signal),
    enabled: listEnabled && view === 'chats',
    gcTime: 0,
    refetchInterval: listEnabled && view === 'chats' ? 12000 : false,
    retry: false,
  });
  const directory = useQuery({
    queryKey: [...chatKey(owner), 'directory', query, page],
    queryFn: ({ signal }) => readChatDirectory(owner, query, page * chatListSize, signal),
    enabled: listEnabled && view === 'colleagues',
    gcTime: 0,
    retry: false,
  });
  const start = useMutation({
    mutationFn: (contact: string) => openChat(owner, contact),
    onSuccess: ({ thread }) => {
      setThreadId(thread.id);
      void cache.invalidateQueries({ queryKey: inboxKey(owner) });
    },
  });
  const back = () => peer || thread ? navigation.goBack() : setThreadId('');

  if (active && online) return <Conversation key={active} owner={owner} threadId={active} onBack={back} />;

  const listing = view === 'chats' ? threads : directory;
  const rows = view === 'chats' ? (threads.data?.threads ?? []).map(thread => ({
    id: thread.id, contact: thread.peer, description: thread.last_message || 'Conversación nueva',
    unread: thread.unread, date: time(thread.last_activity_at),
    action: () => setThreadId(thread.id),
  })) : (directory.data?.contacts ?? []).map(contact => ({
    id: contact.id, contact, description: [contact.specialties, contact.city].filter(Boolean).join(' · '),
    unread: 0, date: '', action: () => { if (!start.isPending) start.mutate(contact.id); },
  }));
  const listsVisible = online && !peer;
  return <SafeAreaView edges={['bottom']} style={ui.root}>
    <ScreenHeader showBack />
    <FlatList
      {...brandScroll({ contentContainerStyle: styles.content })}
      data={listsVisible ? rows : []}
      keyboardShouldPersistTaps="handled"
      keyExtractor={row => row.id}
      onRefresh={listsVisible ? () => void listing.refetch() : undefined}
      refreshing={listsVisible && listing.isRefetching}
      ListHeaderComponent={<View style={styles.controls}>
        <ScreenTitle title="Chats entre colegas" />
        {listsVisible && <>
          <CommercialTabs label="Chats entre colegas" options={views} value={view}
            onChange={value => { setView(value); setPage(0); start.reset(); }} />
          {view === 'colleagues' && <View style={styles.search}>
            <TextInput accessibilityLabel="Nombre, oficio o localidad" placeholder="Nombre, oficio o localidad"
              placeholderTextColor={COLORS.textLight} returnKeyType="search" maxLength={100} value={search}
              style={[ui.input, styles.input]} onChangeText={setSearch}
              onSubmitEditing={() => { setPage(0); setQuery(search.trim()); }} />
            <IconButton name="search-outline" label="Buscar colegas" onPress={() => { setPage(0); setQuery(search.trim()); }} />
          </View>}
          <Notice text={start.isError ? messageOf(start.error) : ''} />
        </>}
      </View>}
      ListEmptyComponent={<View style={styles.empty}>
        {!online ? <Text style={ui.text}>Conectate a Internet para usar los chats.</Text>
          : (peer ? opening : listing).isPending ? <ActivityIndicator accessibilityLabel="Cargando chats" color={COLORS.primary} />
            : (peer ? opening : listing).isError ? <>
              <Notice text={messageOf((peer ? opening : listing).error)} />
              <Action title="Volver a intentar" onPress={() => void (peer ? opening : listing).refetch()} />
            </> : <>
              <Ionicons name={view === 'chats' ? 'chatbubbles-outline' : 'people-outline'} size={32} color={COLORS.brand} />
              <Text style={ui.text}>{view === 'chats' ? 'Todavía no hay conversaciones.' : 'No encontramos colegas con esa búsqueda.'}</Text>
              {view === 'chats' && <Action title="Buscar colegas" icon="search-outline" onPress={() => { setView('colleagues'); setPage(0); }} />}
            </>}
      </View>}
      renderItem={({ item }) => <Pressable accessibilityRole="button" accessibilityLabel={item.contact.name +
        (item.unread ? ', mensajes sin leer' : '')} disabled={start.isPending} onPress={item.action}
        style={({ pressed }) => [styles.contact, item.unread > 0 && styles.unreadContact, pressed && ui.pressed]}>
        <ProfilePhoto key={item.contact.avatar_url} uri={contactPhoto(item.contact)} name={item.contact.name} compact />
        <View style={styles.input}>
          <Text numberOfLines={1} style={styles.name}>{item.contact.name}</Text>
          <Text numberOfLines={1} style={ui.muted}>{item.description}</Text>
        </View>
        <View style={styles.contactEnd}>
          {item.date ? <Text style={ui.muted}>{item.date}</Text> : null}
          {item.unread ? <Text style={styles.badge}>{item.unread > 99 ? '99+' : item.unread}</Text>
            : <Ionicons name="chevron-forward" size={15} color={COLORS.brand} />}
        </View>
      </Pressable>}
      ListFooterComponent={listsVisible && (page > 0 || rows.length === chatListSize) ? <View style={styles.pagination}>
        {page > 0 && <Action title="Anterior" onPress={() => setPage(value => value - 1)} />}
        {rows.length === chatListSize && <Action title="Siguiente" onPress={() => setPage(value => value + 1)} />}
      </View> : null}
    />
  </SafeAreaView>;
}

function Conversation({ owner, threadId, onBack }: { owner: string; threadId: string; onBack: () => void }) {
  const cache = useQueryClient();
  const focused = useIsFocused();
  const [draft, setDraft] = useState('');
  const [atLatest, setAtLatest] = useState(true);
  const [previous, setPrevious] = useState<ChatMessage[]>([]);
  const [previousMore, setPreviousMore] = useState<boolean>();
  const seen = useRef('');
  const retry = useRef<{ id: string; body: string } | null>(null);
  const activeSend = useRef(false);
  const queryKey = [...chatKey(owner), 'thread', threadId];
  const threadQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => readChatMessages(owner, threadId, undefined, signal),
    enabled: focused,
    gcTime: 0,
    retry: false,
    refetchInterval: focused ? 5000 : false,
  });
  const thread = threadQuery.data?.thread;
  const messages = useMemo(() => [...new Map(
    [...previous, ...(threadQuery.data?.messages ?? [])].map(message => [message.id, message]),
  ).values()].reverse(), [previous, threadQuery.data]);
  const latest = messages[0]?.id;
  const unread = thread?.unread || 0;
  useEffect(() => {
    if (!focused || !atLatest || !latest || !unread || seen.current === latest) return;
    seen.current = latest;
    void markChatRead(owner, threadId, latest).then(() => cache.invalidateQueries({ queryKey: inboxKey(owner) }))
      .catch(() => { if (seen.current === latest) seen.current = ''; });
  }, [atLatest, cache, focused, latest, owner, threadId, unread, threadQuery.dataUpdatedAt]);

  const history = useMutation({
    mutationFn: (before: string) => readChatMessages(owner, threadId, before),
    onSuccess: page => { setPrevious(current => [...page.messages, ...current]); setPreviousMore(page.has_more); },
  });
  const send = useMutation({
    mutationFn: ({ id, body }: { id: string; body: string }) => sendChatMessage(owner, threadId, id, body),
    onSuccess: ({ message }, sent) => {
      setDraft(value => value.trim() === sent.body ? '' : value);
      retry.current = null;
      cache.setQueryData<typeof threadQuery.data>(queryKey, current => current && ({
        ...current, messages: [...current.messages.filter(item => item.id !== message.id), message],
      }));
      void cache.invalidateQueries({ queryKey });
      void cache.invalidateQueries({ queryKey: inboxKey(owner) });
    },
    onSettled: () => { activeSend.current = false; },
  });
  const block = useMutation({
    mutationFn: (value: boolean) => setChatBlocked(owner, threadId, value),
    onSuccess: ({ thread: state }) => {
      cache.setQueryData<typeof threadQuery.data>(queryKey, current => current && ({ ...current, thread: state }));
      void cache.invalidateQueries({ queryKey });
      void cache.invalidateQueries({ queryKey: inboxKey(owner) });
    },
  });
  const sendDraft = () => {
    const body = draft.trim();
    if (!body || !thread?.can_send || activeSend.current || block.isPending) return;
    activeSend.current = true;
    if (retry.current?.body !== body) retry.current = { id: randomUUID(), body };
    send.mutate(retry.current);
  };
  const oldest = messages.at(-1)?.id;
  const more = previousMore ?? threadQuery.data?.has_more;
  const blockLabel = thread?.blocked_by_me ? 'Desbloquear contacto' : 'Bloquear contacto';
  return <SafeAreaView edges={['bottom']} style={ui.root}>
    <ScreenHeader showBack onBack={onBack} rightAction={thread ? <HeaderIconButton name="ban-outline" label={blockLabel}
      disabled={block.isPending || send.isPending} onPress={() => {
        if (thread.blocked_by_me) block.mutate(false);
        else Alert.alert('Bloquear contacto', 'Podés consultar el historial y desbloquear el chat cuando quieras.',
          [{ text: 'Cancelar', style: 'cancel' }, { text: 'Bloquear', style: 'destructive', onPress: () => block.mutate(true) }]);
      }} /> : undefined} />
    <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {thread && <View style={styles.threadHeader}>
        <ProfilePhoto key={thread.peer.avatar_url} uri={contactPhoto(thread.peer)} name={thread.peer.name} compact />
        <View style={styles.input}><Text style={styles.name} accessibilityRole="header">{thread.peer.name}</Text>
          <Text style={ui.muted}>Conversación privada</Text></View>
        <Ionicons name="lock-closed-outline" size={17} color={COLORS.brand} />
      </View>}
      <FlatList inverted style={styles.body} contentContainerStyle={styles.transcript} data={messages}
        keyboardShouldPersistTaps="handled" scrollEventThrottle={64}
        onScroll={({ nativeEvent }) => setAtLatest(Math.abs(nativeEvent.contentOffset.y) < 48)}
        keyExtractor={item => item.id}
        renderItem={({ item }) => <View style={[styles.bubble, item.sender_id === owner && styles.mine]}>
          <Text selectable style={ui.text}>{item.body}</Text>
          <Text style={ui.muted}>{item.sender_id === owner ? 'Vos · ' : ''}{time(item.created_at)}</Text>
        </View>}
        ListEmptyComponent={<View style={styles.empty}>
          {threadQuery.isPending ? <ActivityIndicator accessibilityLabel="Cargando mensajes" color={COLORS.primary} />
            : threadQuery.isError ? <Action title="Reintentar mensajes" onPress={() => void threadQuery.refetch()} />
              : <Text style={ui.text}>Enviá el primer mensaje para iniciar la charla.</Text>}
        </View>}
        ListFooterComponent={more && oldest ? <View style={styles.controls}>
          <Notice text={history.isError ? messageOf(history.error) : ''} />
          <Action title="Cargar mensajes anteriores" busy={history.isPending} onPress={() => history.mutate(oldest)} />
        </View> : null}
      />
      <OfixBottomControls style={styles.composeArea} safeArea="parent">
        <Notice text={send.isError ? messageOf(send.error) : block.isError ? messageOf(block.error) : ''} />
        {thread?.can_send ? <View style={styles.search}>
          <TextInput accessibilityLabel="Mensaje" value={draft} onChangeText={value => { setDraft(value); send.reset(); }}
            editable={!send.isPending} multiline maxLength={3000} placeholder="Escribí un mensaje…"
            placeholderTextColor={COLORS.textLight} style={[ui.input, styles.input, styles.messageInput]} />
          <IconButton name="send-outline" label="Enviar mensaje" onPress={sendDraft}
            disabled={!draft.trim() || send.isPending || block.isPending} />
        </View> : thread && <Text style={ui.muted}>{thread.blocked_by_me
          ? 'Bloqueaste este contacto. Podés desbloquearlo arriba.' : 'La conversación está cerrada para nuevos mensajes.'}</Text>}
      </OfixBottomControls>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  input: { flex: 1, minWidth: 0 },
  content: { padding: LAYOUT.pageInset, paddingBottom: LAYOUT.pageBottom },
  controls: { gap: 10, paddingBottom: 10 },
  search: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  contact: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: COLORS.card,
    borderColor: COLORS.border, borderWidth: 1, borderRadius: LAYOUT.controlRadius, padding: 12, marginBottom: 8 },
  unreadContact: { borderLeftWidth: 3, borderLeftColor: COLORS.primary },
  contactEnd: { alignItems: 'flex-end', gap: 3 },
  name: { color: COLORS.brand, fontFamily: FONTS.title, fontSize: 15, lineHeight: 21 },
  badge: { borderRadius: 12, backgroundColor: COLORS.brand, color: COLORS.white, minWidth: 23,
    paddingHorizontal: 5, textAlign: 'center', fontFamily: FONTS.title, fontSize: 12, lineHeight: 23 },
  empty: { alignItems: 'center', padding: 20, gap: 12 },
  pagination: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', gap: 10, marginTop: 12 },
  threadHeader: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10,
    borderBottomWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  transcript: { flexGrow: 1, padding: 14, gap: 9 },
  bubble: { alignSelf: 'flex-start', maxWidth: '88%', borderRadius: 15, borderBottomLeftRadius: 4,
    borderWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card, paddingHorizontal: 12, paddingVertical: 7 },
  mine: { alignSelf: 'flex-end', backgroundColor: COLORS.accentSoft, borderBottomLeftRadius: 15, borderBottomRightRadius: 4 },
  composeArea: { padding: 10, borderTopWidth: 1, borderColor: COLORS.border, backgroundColor: COLORS.card },
  messageInput: { maxHeight: 124 },
});
