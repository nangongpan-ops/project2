'use strict';

/**
 * Netlify Blobs 数据层（异步接口，与 repository-sync 同一 API 形状）。
 *
 * 为什么用它：Netlify Server 的实例是无状态的（8 小时强制更换、空闲缩容到零），
 * SQLite 文件写在实例磁盘上会随实例一起消失。Blobs 是 Netlify 平台托管的持久存储，
 * 实例换了数据还在。
 *
 * 数据形状（单键 'state'，读-改-写）：
 *   { seq, messages: [...扁平留言(含回复)], reactions: { "<msgId>|<voterId>": "up"|"down" } }
 */

const config = require('./config');
const { SAMPLES } = require('./seed');

let storePromise = null;

function getStore() {
  if (!storePromise) {
    // 延迟加载：本地开发（无 Blobs 上下文）不应在 require 时就报错
    const { getStore } = require('@netlify/blobs');
    storePromise = getStore({ name: 'board', consistency: 'strong' });
  }
  return storePromise;
}

function serialize(m) {
  return {
    id: m.id,
    nickname: m.nickname || '',
    content: m.content || '',
    parent_id: m.parent_id == null ? null : m.parent_id,
    reply_to_id: m.reply_to_id == null ? null : m.reply_to_id,
    music: m.music || null,
    up_count: m.up_count || 0,
    down_count: m.down_count || 0,
    created_at: m.created_at,
  };
}

function blankState() {
  return { seq: 0, messages: [], reactions: {} };
}

async function loadState() {
  const store = getStore();
  const state = await store.get('state', { type: 'json' });
  if (state && Array.isArray(state.messages) && state.messages.length) return state;
  if (state) return state;

  // 空库：按 SEED_ON_EMPTY 写入示例数据，和 SQLite 版行为一致
  if (config.SEED_ON_EMPTY) {
    const seeded = buildSeedState();
    await store.setJSON('state', seeded);
    console.log(`[blobs] 已写入 ${seeded.messages.length} 条示例数据`);
    return seeded;
  }
  await store.setJSON('state', blankState());
  return blankState();
}

function buildSeedState() {
  const state = blankState();
  const base = Date.now();
  const at = (offsetMin) => new Date(base - offsetMin * 60 * 1000).toISOString();

  SAMPLES.forEach((sample, index) => {
    const rootOffset = (SAMPLES.length - index) * 47;
    const id = ++state.seq;
    state.messages.push({
      id,
      nickname: sample.nickname || '',
      content: sample.content || '',
      parent_id: null,
      reply_to_id: null,
      music: sample.music || null,
      up_count: sample.up || 0,
      down_count: sample.down || 0,
      created_at: at(rootOffset),
    });
    let rIndex = 0;
    for (const reply of sample.replies || []) {
      const replyId = ++state.seq;
      state.messages.push({
        id: replyId,
        nickname: reply.nickname || '',
        content: reply.content || '',
        parent_id: id,
        reply_to_id: null,
        music: null,
        up_count: reply.up || 0,
        down_count: 0,
        created_at: at(rootOffset - (rIndex + 1) * 9),
      });
      let cIndex = 0;
      for (const child of reply.children || []) {
        const childId = ++state.seq;
        state.messages.push({
          id: childId,
          nickname: child.nickname || '',
          content: child.content || '',
          parent_id: id,
          reply_to_id: replyId,
          music: null,
          up_count: child.up || 0,
          down_count: 0,
          created_at: at(rootOffset - (rIndex + 1) * 9 - (cIndex + 1) * 3),
        });
        cIndex += 1;
      }
      rIndex += 1;
    }
  });
  return state;
}

async function saveState(state) {
  const store = getStore();
  await store.setJSON('state', state);
}

async function listRoots({ limit = config.PAGE_SIZE, before = null, q = null } = {}) {
  const state = await loadState();
  const safeLimit = Math.min(Math.max(Number(limit) || config.PAGE_SIZE, 1), 100);
  const beforeId = before == null ? null : Number(before) || null;
  const keyword = q && String(q).trim() ? String(q).trim().slice(0, 60) : null;

  let roots = state.messages.filter((m) => m.parent_id == null);
  if (beforeId != null) roots = roots.filter((m) => m.id < beforeId);
  if (keyword) {
    roots = roots.filter(
      (m) => m.content.includes(keyword) || (m.nickname || '').includes(keyword)
    );
  }
  roots.sort((a, b) => b.id - a.id);

  const hasMore = roots.length > safeLimit;
  const page = roots.slice(0, safeLimit).map(serialize);
  const ids = page.map((m) => m.id);
  const replies = state.messages
    .filter((m) => m.parent_id != null && ids.includes(m.parent_id))
    .sort((a, b) => a.id - b.id)
    .map(serialize);

  const items = page.map((item) => ({
    ...item,
    replies: replies.filter((r) => r.parent_id === item.id),
  }));
  return { items, hasMore };
}

async function getMessage(id) {
  const state = await loadState();
  const row = state.messages.find((m) => m.id === Number(id));
  if (!row) return null;
  const item = serialize(row);
  if (item.parent_id == null) {
    item.replies = state.messages
      .filter((m) => m.parent_id === item.id)
      .sort((a, b) => a.id - b.id)
      .map(serialize);
  } else {
    item.replies = [];
  }
  return item;
}

async function createMessage({ nickname, content, music = null }) {
  const state = await loadState();
  const id = ++state.seq;
  state.messages.push({
    id,
    nickname: nickname || '',
    content: content || '',
    parent_id: null,
    reply_to_id: null,
    music: music || null,
    up_count: 0,
    down_count: 0,
    created_at: new Date().toISOString(),
  });
  await saveState(state);
  return getMessage(id);
}

async function createReply({ parentId, replyToId = null, nickname, content }) {
  const state = await loadState();
  const parent = state.messages.find((m) => m.id === Number(parentId) && m.parent_id == null);
  if (!parent) return null;

  let validReplyTo = null;
  if (replyToId != null) {
    const target = state.messages.find(
      (m) => m.id === Number(replyToId) && m.parent_id === parent.id
    );
    if (target) validReplyTo = target.id;
  }

  const id = ++state.seq;
  state.messages.push({
    id,
    nickname: nickname || '',
    content: content || '',
    parent_id: parent.id,
    reply_to_id: validReplyTo,
    music: null,
    up_count: 0,
    down_count: 0,
    created_at: new Date().toISOString(),
  });
  await saveState(state);
  return getMessage(id);
}

const keyOf = (messageId, voterId) => `${Number(messageId)}|${String(voterId)}`;

async function setReaction(messageId, voterId, type) {
  const state = await loadState();
  const row = state.messages.find((m) => m.id === Number(messageId));
  if (!row) return null;

  const key = keyOf(messageId, voterId);
  const previous = state.reactions[key] || null;

  if (previous === type) {
    // 再点一次 = 取消
    delete state.reactions[key];
    if (type === 'up') row.up_count = Math.max(0, row.up_count - 1);
    else row.down_count = Math.max(0, row.down_count - 1);
    await saveState(state);
    return { id: row.id, up_count: row.up_count, down_count: row.down_count, myReaction: null };
  }

  if (previous) {
    if (previous === 'up') row.up_count = Math.max(0, row.up_count - 1);
    else row.down_count = Math.max(0, row.down_count - 1);
  }
  state.reactions[key] = type;
  if (type === 'up') row.up_count += 1;
  else row.down_count += 1;
  await saveState(state);
  return { id: row.id, up_count: row.up_count, down_count: row.down_count, myReaction: type };
}

async function getReactionsFor(voterId, ids) {
  if (!ids || !ids.length) return {};
  const state = await loadState();
  const result = {};
  for (const id of ids) {
    const t = state.reactions[keyOf(id, voterId)];
    if (t) result[id] = t;
  }
  return result;
}

async function deleteMessage(id) {
  const state = await loadState();
  const target = Number(id);
  const doomed = new Set([target, ...state.messages.filter((m) => m.parent_id === target).map((m) => m.id)]);
  const before = state.messages.length;
  state.messages = state.messages.filter((m) => !doomed.has(m.id));
  if (state.messages.length === before) return false;
  for (const key of Object.keys(state.reactions)) {
    if (doomed.has(Number(key.split('|')[0]))) delete state.reactions[key];
  }
  await saveState(state);
  return true;
}

async function countMessages() {
  const state = await loadState();
  return {
    posts: state.messages.filter((m) => m.parent_id == null).length,
    replies: state.messages.filter((m) => m.parent_id != null).length,
    reactions: Object.keys(state.reactions).length,
  };
}

/** 管理员批量导入（POST /api/admin/import），按 id 去重，保留时间/配乐/计数 */
async function bulkImport(posts, { replace = false } = {}) {
  const store = getStore();
  let state = replace ? blankState() : await loadState();

  let addedPosts = 0;
  let addedReplies = 0;
  const existing = new Set(state.messages.map((m) => m.id));

  for (const post of posts || []) {
    const id = Number(post.id);
    if (!Number.isInteger(id) || id <= 0) continue;
    if (!existing.has(id)) {
      state.messages.push({
        id,
        nickname: post.nickname || '',
        content: post.content || '',
        parent_id: null,
        reply_to_id: null,
        music: post.music && post.music.title ? post.music : null,
        up_count: Math.max(0, Number(post.up_count) || 0),
        down_count: Math.max(0, Number(post.down_count) || 0),
        created_at: post.created_at || new Date().toISOString(),
      });
      existing.add(id);
      state.seq = Math.max(state.seq, id);
      addedPosts += 1;
    }
    for (const reply of post.replies || []) {
      const rid = Number(reply.id);
      if (!Number.isInteger(rid) || rid <= 0 || existing.has(rid)) continue;
      state.messages.push({
        id: rid,
        nickname: reply.nickname || '',
        content: reply.content || '',
        parent_id: id,
        reply_to_id: reply.reply_to_id == null ? null : Number(reply.reply_to_id),
        music: null,
        up_count: 0,
        down_count: 0,
        created_at: reply.created_at || post.created_at || new Date().toISOString(),
      });
      existing.add(rid);
      state.seq = Math.max(state.seq, rid);
      addedReplies += 1;
    }
  }

  await store.setJSON('state', state);
  return { addedPosts, addedReplies, total: await countMessages() };
}

module.exports = {
  driverKind: 'netlify-blobs',
  listRoots,
  getMessage,
  createMessage,
  createReply,
  setReaction,
  getReactionsFor,
  deleteMessage,
  countMessages,
  bulkImport,
};
