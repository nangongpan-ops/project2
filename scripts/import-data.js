'use strict';

/**
 * 把导出的留言 JSON 合并进 SQLite（保留原 id / 时间 / 音乐 / 表态计数）。
 * 用法：node scripts/import-data.js [data/messages-export.json] [--replace]
 *   --replace  先清空现有留言再导入（默认只合并、去重，不动已有数据）
 */

const fs = require('node:fs');
const path = require('node:path');
const { getDb, closeDb, transaction } = require('../server/db');

function truthy(argv) {
  return argv.includes('--replace');
}

async function main() {
  const fileArg = process.argv.slice(2).find((a) => !a.startsWith('--'));
  const file = fileArg ? path.resolve(fileArg) : path.resolve('data/messages-export.json');
  if (!fs.existsSync(file)) {
    console.error(`找不到导出文件: ${file}`);
    console.error('先用 scripts/export-data.js 从线上导出，或手动准备 JSON。');
    process.exit(1);
  }

  const payload = JSON.parse(fs.readFileSync(file, 'utf8'));
  const posts = Array.isArray(payload.posts) ? payload.posts : Array.isArray(payload) ? payload : null;
  if (!posts) {
    console.error('JSON 格式不正确：需要 { posts: [...] } 或数组。');
    process.exit(1);
  }

  const db = getDb();

  if (truthy(process.argv)) {
    db.prepare('DELETE FROM reactions').run();
    db.prepare('DELETE FROM messages').run();
    console.log('⚠ 已清空现有留言表（--replace）');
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
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)`
  );

  const runImport = transaction(() => {
    let addedPosts = 0;
    let addedReplies = 0;
    for (const post of posts) {
      const m = post.music || {};
      const info = insertPost.run(
        Number(post.id),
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
        const r = insertReply.run(
          Number(reply.id),
          reply.nickname || '',
          reply.content || '',
          Number(post.id),
          reply.reply_to_id == null ? null : Number(reply.reply_to_id),
          null, null, null, null,
          reply.created_at || post.created_at || new Date().toISOString()
        );
        if (r.changes > 0) addedReplies += 1;
      }
    }
    return { addedPosts, addedReplies };
  });

  const { addedPosts, addedReplies } = runImport();
  const counts = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM messages WHERE parent_id IS NULL) AS posts,
         (SELECT COUNT(*) FROM messages WHERE parent_id IS NOT NULL) AS replies`
    )
    .get();

  closeDb();
  console.log(`✅ 导入完成: 新增主留言 ${addedPosts} 条，新增回复 ${addedReplies} 条（按 id 去重）`);
  console.log(`   当前库内: 主留言 ${counts.posts} 条，回复 ${counts.replies} 条`);
  console.log('提示: 若服务正在运行，WAL 模式下可直接生效；刷新页面即可看到。');
}

main().catch((err) => {
  console.error('导入失败:', err.message);
  process.exit(1);
});
