'use strict';

const { getDb, transaction } = require('./db');
const config = require('./config');

function serialize(row) {
  if (!row) return null;
  const music = row.music_title
    ? {
        title: row.music_title,
        artist: row.music_artist || '',
        cover: row.music_cover || '',
        previewUrl: row.music_preview || '',
      }
    : null;

  return {
    id: row.id,
    nickname: row.nickname || '',
    content: row.content || '',
    parent_id: row.parent_id == null ? null : row.parent_id,
    reply_to_id: row.reply_to_id == null ? null : row.reply_to_id,
    music,
    up_count: row.up_count || 0,
    down_count: row.down_count || 0,
    created_at: row.created_at,
  };
}

function listRepliesFor(parentIds) {
  const db = getDb();
  if (!parentIds.length) return [];
  const placeholders = parentIds.map(() => '?').join(',');
  return db
    .prepare(`SELECT * FROM messages WHERE parent_id IN (${placeholders}) ORDER BY id ASC`)
    .all(...parentIds);
}

/** 把扁平回复列表挂到各自的主留言上 */
function attachReplies(items) {
  const ids = items.map((item) => item.id);
  const rows = listRepliesFor(ids);
  const buckets = new Map(ids.map((id) => [id, []]));
  for (const row of rows) {
    const bucket = buckets.get(row.parent_id);
    if (bucket) bucket.push(serialize(row));
  }
  return items.map((item) => ({ ...item, replies: buckets.get(item.id) || [] }));
}

/** 主留言分页列表（含每条的全部回复，前端据此构建回复树） */
function listRoots({ limit = config.PAGE_SIZE, before = null, q = null } = {}) {
  const db = getDb();
  const safeLimit = Math.min(Math.max(Number(limit) || config.PAGE_SIZE, 1), 100);
  const keyword = q && String(q).trim() ? String(q).trim().slice(0, 60) : null;

  // 使用位置参数 ?，兼容 better-sqlite3 与 node:sqlite 两套驱动
  const beforeId = before == null ? null : Number(before) || null;
  const like = keyword ? `%${keyword}%` : null;

  const rows = db
    .prepare(
      `SELECT * FROM messages
       WHERE parent_id IS NULL
         AND (? IS NULL OR id < ?)
         AND (? IS NULL OR content LIKE ? OR nickname LIKE ?)
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(beforeId, beforeId, keyword, like, like, safeLimit + 1);

  const hasMore = rows.length > safeLimit;
  const items = rows.slice(0, safeLimit).map(serialize);
  return { items: attachReplies(items), hasMore };
}

function getMessage(id) {
  const db = getDb();
  const row = db.prepare('SELECT * FROM messages WHERE id = ?').get(Number(id));
  if (!row) return null;
  const item = serialize(row);
  if (item.parent_id == null) {
    const replies = listRepliesFor([item.id]).map(serialize);
    return { ...item, replies };
  }
  return { ...item, replies: [] };
}

function createMessage({ nickname, content, music = null }) {
  const db = getDb();
  const now = new Date().toISOString();
  const info = db
    .prepare(
      `INSERT INTO messages
       (nickname, content, parent_id, reply_to_id, music_title, music_artist, music_cover, music_preview, created_at)
       VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?)`
    )
    .run(
      nickname,
      content,
      music ? music.title || '' : null,
      music ? music.artist || '' : null,
      music ? music.cover || '' : null,
      music ? music.previewUrl || '' : null,
      now
    );
  return getMessage(info.lastInsertRowid);
}

function createReply({ parentId, replyToId = null, nickname, content }) {
  const db = getDb();
  const parent = db
    .prepare('SELECT id FROM messages WHERE id = ? AND parent_id IS NULL')
    .get(Number(parentId));
  if (!parent) return null;

  // 只允许回复同一条主留言下的消息，防止跨帖串楼
  let validReplyTo = null;
  if (replyToId != null) {
    const target = db
      .prepare('SELECT id FROM messages WHERE id = ? AND parent_id = ?')
      .get(Number(replyToId), parent.id);
    if (target) validReplyTo = target.id;
  }

  const info = db
    .prepare(
      `INSERT INTO messages
       (nickname, content, parent_id, reply_to_id, created_at)
       VALUES (?, ?, ?, ?, ?)`
    )
    .run(nickname, content, parent.id, validReplyTo, new Date().toISOString());

  return getMessage(info.lastInsertRowid);
}

/**
 * 表态（🙌 / 🙈）。整段放在事务里，保证计数与投票记录一致。
 * 返回 { id, up_count, down_count, myReaction } 或 null（消息不存在）。
 */
let reactionTransaction = null;

function getReactionTransaction() {
  if (reactionTransaction) return reactionTransaction;
  reactionTransaction = transaction((messageId, voterId, type) => {
    const db = getDb();
      const exists = db.prepare('SELECT id FROM messages WHERE id = ?').get(messageId);
      if (!exists) return null;

      const previous = db
        .prepare('SELECT type FROM reactions WHERE message_id = ? AND voter_id = ?')
        .get(messageId, voterId);

      let upDelta = 0;
      let downDelta = 0;
      let myReaction = null;
      const now = new Date().toISOString();

      if (previous && previous.type === type) {
        // 再点一次 = 取消
        db.prepare('DELETE FROM reactions WHERE message_id = ? AND voter_id = ?').run(
          messageId,
          voterId
        );
        if (type === 'up') upDelta = -1;
        else downDelta = -1;
      } else {
        if (previous) {
          if (previous.type === 'up') upDelta -= 1;
          else downDelta -= 1;
          db.prepare(
            'UPDATE reactions SET type = ?, created_at = ? WHERE message_id = ? AND voter_id = ?'
          ).run(type, now, messageId, voterId);
        } else {
          db.prepare(
            'INSERT INTO reactions (message_id, voter_id, type, created_at) VALUES (?, ?, ?, ?)'
          ).run(messageId, voterId, type, now);
        }
        if (type === 'up') upDelta += 1;
        else downDelta += 1;
        myReaction = type;
      }

      db.prepare(
        `UPDATE messages
         SET up_count   = MAX(0, up_count   + ?),
             down_count = MAX(0, down_count + ?)
         WHERE id = ?`
      ).run(upDelta, downDelta, messageId);

      const updated = db
        .prepare('SELECT id, up_count, down_count FROM messages WHERE id = ?')
        .get(messageId);
      return { ...updated, myReaction };
    });
  return reactionTransaction;
}

function setReaction(messageId, voterId, type) {
  return getReactionTransaction()(Number(messageId), voterId, type);
}

/** 读取当前访客在某几条消息上的表态（用于前端回显高亮） */
function getReactionsFor(voterId, ids) {
  const db = getDb();
  if (!ids || !ids.length) return {};
  const placeholders = ids.map(() => '?').join(',');
  const rows = db
    .prepare(
      `SELECT message_id, type FROM reactions
       WHERE voter_id = ? AND message_id IN (${placeholders})`
    )
    .all(voterId, ...ids);
  const result = {};
  for (const row of rows) result[row.message_id] = row.type;
  return result;
}

/** 删除（外键级联会一并删掉其回复与表态） */
function deleteMessage(id) {
  const db = getDb();
  return db.prepare('DELETE FROM messages WHERE id = ?').run(Number(id)).changes > 0;
}

function countMessages() {
  const db = getDb();
  return {
    posts: db.prepare('SELECT COUNT(*) AS c FROM messages WHERE parent_id IS NULL').get().c,
    replies: db.prepare('SELECT COUNT(*) AS c FROM messages WHERE parent_id IS NOT NULL').get().c,
    reactions: db.prepare('SELECT COUNT(*) AS c FROM reactions').get().c,
  };
}

module.exports = {
  serialize,
  listRoots,
  getMessage,
  createMessage,
  createReply,
  setReaction,
  getReactionsFor,
  deleteMessage,
  countMessages,
};
