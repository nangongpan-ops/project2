'use strict';

/**
 * SQLite 在线一致性备份。
 * 使用标准 SQL `VACUUM INTO`，两套驱动（better-sqlite3 / node:sqlite）都支持，
 * 比直接 cp board.db 更安全：WAL 模式下不会漏掉尚未落盘的事务。
 *
 * 用法：node scripts/backup.js [目标路径]
 * 注意：VACUUM INTO 要求目标文件不存在（脚本默认用时间戳命名，不会冲突）。
 */
const fs = require('node:fs');
const path = require('node:path');
const { openConnection } = require('../server/db');
const config = require('../server/config');

async function main() {
  if (!fs.existsSync(config.DB_PATH)) {
    throw new Error(`数据库文件不存在: ${config.DB_PATH}`);
  }

  const backupDir = process.env.BACKUP_DIR || path.join(path.dirname(config.DB_PATH), 'backups');
  fs.mkdirSync(backupDir, { recursive: true });

  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const dest = path.resolve(process.argv[2] || path.join(backupDir, `board-${stamp}.db`));

  if (fs.existsSync(dest)) {
    throw new Error(`目标文件已存在，请换一个路径: ${dest}`);
  }

  const db = openConnection(config.DB_PATH);
  try {
    const escaped = dest.replace(/'/g, "''");
    db.exec(`VACUUM INTO '${escaped}'`);
    console.log(`[backup] 完成: ${dest} (${fs.statSync(dest).size} bytes)`);
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('[backup] 失败:', err.message);
  process.exit(1);
});
