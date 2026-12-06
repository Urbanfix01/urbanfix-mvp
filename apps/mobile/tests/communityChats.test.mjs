import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { loadMobile } from './helpers/loadMobile.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const peer = '22222222-2222-4222-8222-222222222222';
const threadId = '33333333-3333-4333-8333-333333333333';
const messageId = '44444444-4444-4444-8444-444444444444';
const queryModule = import.meta.resolve('@tanstack/react-query');
const host = (...names) => names.map(name => `export const ${name} = '${name}';`).join('\n');
const { default: Screen } = await loadMobile('src/screens/flow/CommunityChatsScreen.tsx', {
  'react-native': `import React from 'react';
    ${host('ActivityIndicator', 'KeyboardAvoidingView', 'Pressable', 'Text', 'TextInput', 'View')}
    export const Alert = { alert: (...args) => globalThis.__chatAlert(args) };
    export const Platform = { OS: 'android' };
    export const StyleSheet = { create: value => value };
    export function FlatList({ ListHeaderComponent, ListEmptyComponent, ListFooterComponent, renderItem, data }) {
      return React.createElement(React.Fragment, {}, ListHeaderComponent,
        data.length ? data.map(item => React.createElement(React.Fragment, { key: item.id }, renderItem({item}))) : ListEmptyComponent,
        ListFooterComponent);
    }`,
  'react-native-safe-area-context': host('SafeAreaView'),
  '@react-navigation/native': `export const useIsFocused = () => true;
    export const useRoute = () => ({ params: globalThis.__chatRoute });
    export const useNavigation = () => ({ goBack() {} });`,
  '@expo/vector-icons': host('Ionicons'),
  'expo-crypto': `export const randomUUID = () => '${messageId}';`,
  '../../components/molecules/ScreenHeader': "export const ScreenHeader = ({ rightAction }) => rightAction; export const HeaderIconButton = 'HeaderIconButton';",
  '../../components/molecules/ScreenTitle': host('ScreenTitle'),
  '../../components/molecules/ProfilePhoto': "export default 'ProfilePhoto';",
  '../../navigation/BrandScreenScroll': "export const useBrandScrollProps = () => () => ({});",
  '../../navigation/OfixBottomControls': host('OfixBottomControls'),
  '../../offline/SavedAccountContext': "export const useSavedAccount = () => null;",
  '../../projects/ProjectSession': `export const useProjectOwner = () => '${owner}';`,
  '../../projects/ProjectUI': `${host('Action', 'IconButton', 'Notice')} export const ui = {};`,
  '../operations/CommercialUI': host('CommercialTabs'),
  '../api/workflows': 'export const workflowRequest = (...args) => globalThis.__chatWorkflow(...args);',
  './professionalProfile': 'export const publicProfileImage = () => null;',
}, args => args.path === '@tanstack/react-query' ? { path: queryModule, external: true } : null);

test('a professional opens a chat from the directory, retries the same message and blocks the contact', async () => {
  const state = {
    thread: { id: threadId, peer: { id: peer, name: 'Taller de prueba', specialties: 'Gas' },
      unread: 0, can_send: true, blocked_by_me: false, last_message: '', last_activity_at: '' },
    messages: [],
  };
  const attempts = [];
  let alertButtons;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.__chatAlert = ([, , buttons]) => { alertButtons = buttons; };
  globalThis.__chatWorkflow = async (scope, name, input) => {
    assert.equal(scope.owner, owner);
    assert.equal(name, 'community-workflow');
    switch (input.action) {
      case 'chat_threads': return { threads: [] };
      case 'chat_directory': return { contacts: [state.thread.peer] };
      case 'chat_open':
        assert.equal(input.data.peer_id, peer);
        return { thread: state.thread };
      case 'chat_messages':
        assert.equal(input.data.thread_id, threadId);
        return { ...state, has_more: false };
      case 'chat_send': {
        attempts.push(input.data);
        if (attempts.length === 1) throw new Error('Conexión interrumpida.');
        const message = { id: input.data.message_id, body: input.data.body, sender_id: owner, created_at: '2026-12-06T12:30:00Z' };
        state.messages = [message];
        return { message };
      }
      case 'chat_block':
        assert.equal(input.data.blocked, true);
        state.thread = { ...state.thread, can_send: false, blocked_by_me: true };
        return { thread: state.thread };
      default: throw new Error('Unexpected chat action: ' + input.action);
    }
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 }, mutations: { gcTime: 0 } } });
  let tree;
  const settle = async action => {
    await act(async () => { action(); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
  };
  try {
    await settle(() => { tree = renderer.create(React.createElement(QueryClientProvider, { client }, React.createElement(Screen))); });
    const get = (type, key, value) => tree.root.findAllByType(type).find(node => node.props[key] === value);
    await settle(() => get('Action', 'title', 'Buscar colegas').props.onPress());
    await settle(() => get('Pressable', 'accessibilityLabel', 'Taller de prueba').props.onPress());
    await settle(() => get('TextInput', 'accessibilityLabel', 'Mensaje').props.onChangeText('Hola, colega.'));
    await settle(() => get('IconButton', 'label', 'Enviar mensaje').props.onPress());
    assert.equal(get('TextInput', 'accessibilityLabel', 'Mensaje').props.value, 'Hola, colega.');
    assert.ok(get('Notice', 'text', 'Conexión interrumpida.'));
    await settle(() => get('IconButton', 'label', 'Enviar mensaje').props.onPress());
    assert.deepEqual(attempts, [1, 2].map(() => ({ thread_id: threadId, message_id: messageId, body: 'Hola, colega.' })));
    assert.ok(get('Text', 'children', 'Hola, colega.'));
    assert.equal(get('TextInput', 'accessibilityLabel', 'Mensaje').props.value, '');
    await settle(() => get('HeaderIconButton', 'label', 'Bloquear contacto').props.onPress());
    await settle(() => alertButtons.find(button => button.text === 'Bloquear').onPress());
    assert.equal(get('TextInput', 'accessibilityLabel', 'Mensaje'), undefined);
    assert.ok(get('HeaderIconButton', 'label', 'Desbloquear contacto'));
  } finally {
    if (tree) await act(async () => tree.unmount());
    client.clear();
    delete globalThis.__chatWorkflow;
    delete globalThis.__chatAlert;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});

test('notification routing loads the specified existing thread without opening a new chat', async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  globalThis.__chatRoute = { threadId, peerId: peer };
  const actions = [];
  globalThis.__chatWorkflow = async (scope, _, { action, data }) => {
    assert.equal(scope.owner, owner);
    assert.equal(data.thread_id, threadId);
    actions.push(action);
    return { thread: { id: threadId, peer: { id: peer, name: 'Colega de prueba' }, can_send: true }, messages: [], has_more: false };
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  let tree;
  try {
    await act(async () => { tree = renderer.create(React.createElement(QueryClientProvider, { client }, React.createElement(Screen))); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 25)); });
    assert.deepEqual(actions, ['chat_messages']);
    assert.ok(tree.root.findAllByType('Text').some(node => node.props.children === 'Colega de prueba'));
  } finally {
    if (tree) await act(async () => tree.unmount());
    client.clear();
    delete globalThis.__chatWorkflow;
    delete globalThis.__chatRoute;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
  }
});
