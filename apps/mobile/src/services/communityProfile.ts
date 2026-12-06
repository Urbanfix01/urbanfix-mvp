import { workflowRequest } from '../api/workflows';
import { getWebApiUrl } from '../utils/config';
import { operationId } from './professionalOperationFields';
import { publicProfileImage } from './professionalProfile';

type CommunityMedia = { uri: string; alt: string; video: boolean };
export type CommunityPost = {
  id: string;
  authorId: string;
  authorName: string;
  authorAvatar: string | null;
  authorRole: string;
  title: string;
  body: string;
  category: string;
  type: string;
  date: string;
  status: string;
  moderationReason: string;
  published: boolean;
  reactions: number;
  liked: boolean;
  comments: number;
  media: CommunityMedia[];
};
export type CommunityComment = {
  id: string; authorName: string; body: string; date: string; status: string; published: boolean;
};

export const communityPageSize = 20;
const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
const count = (value: unknown) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const mediaUrl = (value: unknown) => {
  const uri = text(value);
  return publicProfileImage(uri.startsWith('/') && !uri.startsWith('//') ? getWebApiUrl(uri) : uri);
};

function readMedia(value: unknown): CommunityMedia[] {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 4).flatMap(item => {
    const uri = mediaUrl(item?.url);
    return uri ? [{ uri, alt: text(item.alt_text), video: item.media_type === 'video' }] : [];
  });
}

const isPublished = (row: { is_published?: unknown; moderation_status?: unknown }) =>
  row.is_published === true && row.moderation_status === 'approved';

const invalidCommunity = () => new Error('No pudimos confirmar los datos de Comunidad.');
const read = (owner: string, action: string, data: Record<string, unknown>, signal?: AbortSignal) => {
  if (!operationId(owner)) throw new Error('Iniciá sesión para entrar a Comunidad.');
  return workflowRequest({ owner }, 'community-workflow', { action, data }, signal);
};

function readPosts(value: unknown, owner: string, author?: string): CommunityPost[] {
  if (!Array.isArray(value)
      || value.some(row => !operationId(row?.id) || !operationId(row.author_id) || (author && row.author_id !== author))
      || new Set(value.map(row => row.id)).size !== value.length) throw invalidCommunity();
  return value.filter(row => isPublished(row) || row.author_id === owner).map(row => ({
    id: row.id,
    authorId: row.author_id,
    authorName: text(row.author_name),
    authorAvatar: mediaUrl(row.author_avatar_url),
    authorRole: text(row.author_role),
    title: text(row.title),
    body: text(row.body),
    category: text(row.category),
    type: text(row.post_type),
    date: text(row.created_date) || text(row.created_at),
    status: text(row.moderation_status),
    moderationReason: row.author_id === owner && row.moderation_status === 'rejected' ? text(row.moderation_reason) : '',
    published: isPublished(row),
    reactions: count(row.likes_count),
    liked: row.viewer_liked === true,
    comments: count(row.comments_count),
    media: readMedia(row.media_items),
  }));
}

export async function readCommunityProfile(owner: string, author: string, signal: AbortSignal) {
  if (!operationId(author)) throw invalidCommunity();
  const value = await read(owner, 'get_author_profile', { author_id: author }, signal);
  const posts = readPosts(value.posts, owner, author);
  if (value.is_own !== (owner === author) || (value.author == null ? posts.length > 0 : value.author.id !== author)) {
    throw invalidCommunity();
  }
  return { name: text(value.author?.name), avatar: mediaUrl(value.author?.avatar_url), role: text(value.author?.role), posts };
}

export async function readCommunityFeed(owner: string, offset: number, signal: AbortSignal) {
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 5000) throw invalidCommunity();
  const value = await read(owner, 'list_feed', { limit: communityPageSize, offset }, signal);
  const posts = readPosts(value.posts, owner).filter(row => row.published);
  const next = value.next_offset;
  if (typeof value.has_more !== 'boolean' || !Number.isSafeInteger(next) || next < offset
      || next > offset + communityPageSize || (value.has_more && next !== offset + communityPageSize)) throw invalidCommunity();
  return { posts, next: value.has_more && next <= 5000 ? next as number : undefined };
}

export async function readCommunityComments(owner: string, postId: string, signal: AbortSignal): Promise<CommunityComment[]> {
  if (!operationId(postId)) throw invalidCommunity();
  const { comments } = await read(owner, 'list_comments', { post_id: postId }, signal);
  if (!Array.isArray(comments) || comments.some(row => !operationId(row?.id)
      || !operationId(row.author_id) || row.post_id !== postId)
      || new Set(comments.map(row => row.id)).size !== comments.length) throw invalidCommunity();
  return comments.filter(row => isPublished(row) || row.author_id === owner).map(row => ({
    id: row.id,
    authorName: text(row.author_name),
    body: text(row.body),
    date: text(row.created_at) || text(row.created_date),
    published: isPublished(row),
    status: text(row.moderation_status),
  }));
}

export async function toggleCommunityReaction(owner: string, postId: string) {
  if (!operationId(postId)) throw invalidCommunity();
  const value = await read(owner, 'toggle_like', { post_id: postId });
  return { liked: value.liked === true, count: count(value.likes_count) };
}

export async function createCommunityComment(owner: string, postId: string, body: string) {
  if (!operationId(postId)) throw invalidCommunity();
  const value = await read(owner, 'create_comment', { post_id: postId, body: body.trim() });
  if (!operationId(value.comment?.id) || value.comment.post_id !== postId || value.comment.author_id !== owner) throw invalidCommunity();
  return { published: isPublished(value.comment) };
}
