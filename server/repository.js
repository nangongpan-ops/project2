'use strict';

/**
 * 数据层选择器：
 *  - REPO_DRIVER=blobs  → 强制 Netlify Blobs
 *  - REPO_DRIVER=sqlite → 强制 SQLite
 *  - 未设置时：Netlify 运行环境（有 CONTEXT / NETLIFY 环境变量）用 Blobs，其他用 SQLite
 *
 * Blobs 用于 Netlify Server（实例无状态，文件会随实例消失）；
 * SQLite 用于自有服务器（轻量云 / Docker / 本地），数据落盘、重启不丢。
 */

function pickDriver() {
  const forced = process.env.REPO_DRIVER;
  if (forced === 'blobs') return 'blobs';
  if (forced === 'sqlite') return 'sqlite';
  if (process.env.CONTEXT || process.env.NETLIFY === 'true') return 'blobs';
  return 'sqlite';
}

const driver = pickDriver();

if (driver === 'blobs') {
  module.exports = require('./repository-blobs');
} else {
  // SQLite 版是同步 API，包一层 async 与 Blobs 版保持同一接口形状
  const sync = require('./repository-sync');
  const { getDb, transaction } = require('./db');

  const asyncify = (fn) => (...args) => Promise.resolve(fn(...args));

  /** 管理员批量导入（POST /api/admin/import），按 id 去重，保留时间/配乐/计数 */
  function bulkImport(posts, { replace = false } = {}) {
    const db = getDb();
    if (replace) {
      db.prepare('DELETE FROM reactions').run();
      db.prepare('DELETE FROM messages').run();
    }

    const insertPost = db.prepare(
      `INSERT OR IGNORE INTO messages
         (id, nickname, content, parent_id, reply_to_id,
          music_title, music_artist, music_cover, music_preview,
          up_count, down_count, created_at)
       VALUES (?, ?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?)`
    );
    const insertReply = db.prepare(
      `INSERT OR IGNORE INTO messages
         (id, nickname, content, parent_id, reply_to_id,
          music_title, music_artist, music_cover, music_preview,
          up_count, down_count, created_at)
       VALUES (?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, 0, 0, ?)`
    );

    let addedPosts = 0;
    let addedReplies = 0;
    const run = transaction(() => {
      for (const post of posts || []) {
        const id = Number(post.id);
        if (!Number.isInteger(id) || id <= 0) continue;
        const m = post.music || {};
        const info = insertPost.run(
          id,
          post.nickname || '',
          post.content || '',
          m.title || null,
          m.artist || null,
          m.cover || null,
          m.previewUrl || null,
          Math.max(0, Number(post.up_count) || 0),
          Math.max(0, Number(post.down_count) || 0),
          post.created_at || new Date().toISOString()
        );
        if (info.changes > 0) addedPosts += 1;
        for (const reply of post.replies || []) {
          const rid = Number(reply.id);
          if (!Number.isInteger(rid) || rid <= 0) continue;
          const r = insertReply.run(
            rid,
            reply.nickname || '',
            reply.content || '',
            id,
            reply.reply_to_id == null ? null : Number(reply.reply_to_id),
            reply.created_at || post.created_at || new Date().toISOString()
          );
          if (r.changes > 0) addedReplies += 1;
        }
      }
    });
    run();

    return Promise.resolve({
      addedPosts,
      addedReplies,
      total: sync.countMessages(),
    });
  }

  module.exports = {
    driverKind: 'sqlite',
    listRoots: asyncify(sync.listRoots),
    getMessage: asyncify(sync.getMessage),
    createMessage: asyncify(sync.createMessage),
    createReply: asyncify(sync.createReply),
    setReaction: asyncify(sync.setReaction),
    getReactionsFor: asyncify(sync.getReactionsFor),
    deleteMessage: asyncify(sync.deleteMessage),
    countMessages: asyncify(sync.countMessages),
    bulkImport,
  };
}
