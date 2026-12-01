import assert from 'node:assert/strict';
import { test } from 'node:test';
import { loadMobile } from './helpers/loadMobile.mjs';

const owner = '11111111-1111-4111-8111-111111111111';
const neighbor = '22222222-2222-4222-8222-222222222222';
const postId = '33333333-3333-4333-8333-333333333333';
const pendingId = '44444444-4444-4444-8444-444444444444';
const commentId = '55555555-5555-4555-8555-555555555555';
const publicPost = { id: postId, author_id: owner, author_name: 'Cuenta de prueba', title: 'Trabajo terminado',
  moderation_status: 'approved', is_published: true, media_items: [
    { url: '/urbanfix-assets/photo.webp', media_type: 'image' },
    { url: 'https://urbanfix.com.ar/urbanfix-private/interno.webp', media_type: 'image' },
  ] };
const pending = { ...publicPost, id: pendingId, title: 'En revisión', is_published: false, moderation_status: 'pending' };
const { readCommunityProfile, readCommunityFeed, readCommunityComments } = await loadMobile('src/services/communityProfile.ts', {
  '../api/workflows': `export const workflowRequest=(...args)=>globalThis.__readCommunity(...args);`,
  '../utils/config': `export const getWebApiUrl=path=>'https://urbanfix.com.ar'+path;`,
});

test('the profile checks its author and retains the owner’s moderation states', async () => {
  const value = { ok: true, author: { id: owner, name: 'Cuenta de prueba' }, is_own: true,
    posts: [publicPost, { ...pending, moderation_status: 'rejected', moderation_reason: 'Revisión ficticia.' }] };
  globalThis.__readCommunity = async ({ owner: session }, route, input) => {
    assert.equal(session, value.is_own ? owner : neighbor);
    assert.equal(route, 'community-workflow');
    assert.deepEqual(input, { action: 'get_author_profile', data: { author_id: owner } });
    return value;
  };
  const signal = new AbortController().signal;
  try {
    const mine = await readCommunityProfile(owner, owner, signal);
    assert.equal(mine.posts[1].moderationReason, 'Revisión ficticia.');
    assert.deepEqual(mine.posts[0].media, [{ uri: 'https://urbanfix.com.ar/urbanfix-assets/photo.webp', alt: '', video: false }]);
    value.is_own = false;
    assert.deepEqual((await readCommunityProfile(neighbor, owner, signal)).posts.map(post => post.id), [postId]);
    value.posts[0] = { ...publicPost, author_id: neighbor };
    await assert.rejects(readCommunityProfile(neighbor, owner, signal), /confirmar/);
  } finally { delete globalThis.__readCommunity; }
});

test('the feed exposes published posts and rejects a cursor that could repeat the same page', async () => {
  const value = { ok: true, posts: [publicPost, pending], has_more: true, next_offset: 20 };
  globalThis.__readCommunity = async (_, __, input) => {
    assert.deepEqual(input, { action: 'list_feed', data: { offset: 0, limit: 20 } });
    return value;
  };
  const signal = new AbortController().signal;
  try {
    const feed = await readCommunityFeed(owner, 0, signal);
    assert.deepEqual(feed.posts.map(post => post.id), [postId]);
    assert.equal(feed.next, 20);
    value.next_offset = 0;
    await assert.rejects(readCommunityFeed(owner, 0, signal), /confirmar/);
  } finally { delete globalThis.__readCommunity; }
});

test('comments stay attached to the open post and keep pending content scoped to its author', async () => {
  const value = { comments: [
    { id: commentId, post_id: postId, author_id: owner, body: 'Comentario propio', is_published: false, moderation_status: 'pending' },
    { id: pendingId, post_id: postId, author_id: neighbor, body: 'Comentario de otro', is_published: false, moderation_status: 'pending' },
  ] };
  globalThis.__readCommunity = async (_, __, input) => {
    assert.deepEqual(input, { action: 'list_comments', data: { post_id: postId } });
    return value;
  };
  const signal = new AbortController().signal;
  try {
    assert.deepEqual((await readCommunityComments(owner, postId, signal)).map(comment => comment.id), [commentId]);
    value.comments[1].post_id = pendingId;
    await assert.rejects(readCommunityComments(owner, postId, signal), /confirmar/);
  } finally { delete globalThis.__readCommunity; }
});
