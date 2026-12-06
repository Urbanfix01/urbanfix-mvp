import { workflowRequest } from '../api/workflows';
import { getWebApiUrl } from '../utils/config';
import { publicProfileImage } from './professionalProfile';

type ChatContact = { id: string; name: string; avatar_url: string | null; city?: string; specialties?: string };
export type ChatThread = {
  id: string; peer: ChatContact; last_message: string | null; last_activity_at: string;
  unread: number; blocked_by_me: boolean; can_send: boolean;
};
export type ChatMessage = { id: string; sender_id: string; body: string; created_at: string };

export const chatListSize = 25;
const request = (owner: string, action: string, data: Record<string, unknown>, signal?: AbortSignal) =>
  workflowRequest({ owner }, 'community-workflow', { action: 'chat_' + action, data }, signal);

export function contactPhoto(contact: ChatContact) {
  const uri = contact.avatar_url || '';
  return publicProfileImage(uri.startsWith('/') && !uri.startsWith('//') ? getWebApiUrl(uri) : uri);
}

export function readChatThreads(owner: string, offset: number, signal?: AbortSignal): Promise<{ threads: ChatThread[] }> {
  return request(owner, 'threads', { offset, limit: chatListSize }, signal);
}

export function readChatDirectory(owner: string, query: string, offset: number, signal?: AbortSignal): Promise<{ contacts: ChatContact[] }> {
  return request(owner, 'directory', { query, offset, limit: chatListSize }, signal);
}

export function openChat(owner: string, peer: string, signal?: AbortSignal): Promise<{ thread: ChatThread }> {
  return request(owner, 'open', { peer_id: peer }, signal);
}

export function readChatMessages(owner: string, thread: string, before?: string, signal?: AbortSignal):
  Promise<{ thread: ChatThread; messages: ChatMessage[]; has_more: boolean }> {
  return request(owner, 'messages', { thread_id: thread, limit: 30, before_id: before }, signal);
}

export function sendChatMessage(owner: string, thread: string, id: string, body: string): Promise<{ message: ChatMessage }> {
  return request(owner, 'send', { thread_id: thread, message_id: id, body });
}

export function markChatRead(owner: string, thread: string, id: string) {
  return request(owner, 'read', { thread_id: thread, message_id: id });
}

export function setChatBlocked(owner: string, thread: string, blocked: boolean): Promise<{ thread: ChatThread }> {
  return request(owner, 'block', { thread_id: thread, blocked });
}
