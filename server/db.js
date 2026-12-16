'use strict';

const fs = require('node:fs');
const path = require('node:path');
const config = require('./config');

let instance = null;
let driverKind = 'node:sqlite';

/**
 * 数据库驱动自适应：
 *  1. 若环境里装了 better-sqlite3（原生模块，生产常用），优先使用；
 *  2. 否则回退到 Node.js 内置的 node:sqlite（Node >= 22.5，零编译依赖）。
 *
 * 这样项目在任意 Node 22+ 机器上都能直接 `npm install && npm start`，
 * 不会因为原生模块下载/编译失败（国内网络、ARM、Alpine 常见）而卡住，
 * 同时保留了在生产环境换用成熟驱动的能力。
 * 两套驱动都只用到 exec / prepare / run / get / all / close 这些通用 API。
 */
function tryLoadBetterSqlite3() {
  try {
    const Driver = require('better-sqlite3');
    // 用内存库探测原生 binding 是否真的可用（避免残留在 node_modules 里的半成品）
    const probe = new Driver(':memory:');
    probe.close();
    return Driver;
  } catch {
    return null;
  }
}

/** 打开连接（不执行迁移），供备份脚本等复用 */
function openConnection(file) {
  const Driver = tryLoadBetterSqlite3();
  if (Driver) {
    driverKind = 'better-sqlite3';
    return new Driver(file);
  }
  driverKind = 'node:sqlite';
  const { DatabaseSync } = require('node:sqlite');
  return new DatabaseSync(file);
}

/**
 * 表结构说明：
 *  - messages 用 parent_id 表示"属于哪条主留言"，reply_to_id 表示"回复了谁"，
 *    两者结合即可在前端构建任意深度的楼中楼回复树。
 *  - 音乐信息拆成独立列存储，而不是像参考站那样塞在 content 的 [music:...] 标记里。
 *  - reactions 以 (message_id, voter_id) 唯一约束防止同一访客重复表态。
 *  - 所有删除都靠外键 ON DELETE CASCADE 级联，避免孤儿数据。
 */
const SCHEMA = `
CREATE TABLE IF NOT EXISTS messages (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  nickname      TEXT    NOT NULL DEFAULT '',
  content       TEXT    NOT NULL DEFAULT '',
  parent_id     INTEGER REFERENCES messages(id) ON DELETE CASCADE,
  reply_to_id   INTEGER REFERENCES messages(id) ON DELETE CASCADE,
  music_title   TEXT,
  music_artist  TEXT,
  music_cover   TEXT,
  music_preview TEXT,
  up_count      INTEGER NOT NULL DEFAULT 0,
  down_count    INTEGER NOT NULL DEFAULT 0,
  created_at    TEXT    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_root_desc
  ON messages(parent_id, id DESC);
CREATE INDEX IF NOT EXISTS idx_messages_parent
  ON messages(parent_id, id ASC);
CREATE INDEX IF NOT EXISTS idx_messages_reply_to
  ON messages(reply_to_id);

CREATE TABLE IF NOT EXISTS reactions (
  message_id INTEGER NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
  voter_id   TEXT    NOT NULL,
  type       TEXT    NOT NULL CHECK (type IN ('up', 'down')),
  created_at TEXT    NOT NULL,
  PRIMARY KEY (message_id, voter_id)
);
CREATE INDEX IF NOT EXISTS idx_reactions_message ON reactions(message_id);
`;

function migrate(db) {
  db.exec(SCHEMA);
}

function getDb() {
  if (instance) return instance;

  fs.mkdirSync(path.dirname(config.DB_PATH), { recursive: true });
  const db = openConnection(config.DB_PATH);

  // WAL 更适合 Web 应用的并发读写，且备份时可在不锁库的情况下进行
  // 两套驱动都支持用 exec 执行 PRAGMA
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');
  db.exec('PRAGMA synchronous = NORMAL;');

  migrate(db);
  instance = db;
  return db;
}

/**
 * 兼容两套驱动的事务封装（node:sqlite 没有 db.transaction）。
 * 用法：const run = transaction((a, b) => { ... }); run(1, 2);
 */
function transaction(fn) {
  const db = getDb();
  return (...args) => {
    db.exec('BEGIN');
    try {
      const result = fn(...args);
      db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {
        /* 事务可能已自动回滚 */
      }
      throw err;
    }
  };
}

function getDriverKind() {
  return driverKind;
}

function closeDb() {
  if (instance) {
    try {
      instance.close();
    } catch (err) {
      console.error('[db] 关闭失败:', err.message);
    }
    instance = null;
  }
}

module.exports = { getDb, closeDb, migrate, transaction, openConnection, getDriverKind };
