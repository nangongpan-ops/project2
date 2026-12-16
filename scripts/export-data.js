'use strict';

/**
 * 从线上站点分页导出全部留言与回复，保存为 JSON。
 * 用法：node scripts/export-data.js --base https://xxx --out data/messages-export.json
 * 场景：CloudBase 环境解隔离恢复后，第一时间抢救容器里的 SQLite 数据。
 */

const fs = require('node:fs');
const path = require('node:path');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 1) {
    const m = argv[i].match(/^--([a-z-]+)(?:=(.*)|.*)$/);
    if (m) args[m[1]] = m[2] !== undefined ? m[2] : (argv[i + 1] && !argv[i + 1].startsWith('--') ? (i += 1, argv[i]) : true);
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const base = String(args.base || process.env.BASE_URL || '').replace(/\/+$/, '');
  const out = String(args.out || 'data/messages-export.json');
  if (!base) {
    console.error('用法: node scripts/export-data.js --base https://站点地址 [--out 输出文件]');
    process.exit(1);
  }

  const posts = [];
  let before = null;
  let hasMore = true;
  let guard = 0;

  while (hasMore && guard < 200) {
    guard += 1;
    const url = `${base}/api/messages?limit=100${before ? `&before=${before}` : ''}`;
    const res = await fetch(url);
    if (!res.ok) {
      console.error(`拉取失败 HTTP ${res.status}: ${url}`);
      console.error('提示：SERVICE_FORBIDDEN 表示环境仍处于隔离状态，需先在控制台解隔离。');
      process.exit(1);
    }
    const json = await res.json();
    posts.push(...json.items);
    hasMore = Boolean(json.hasMore);
    if (json.items.length) before = json.items[json.items.length - 1].id;
    process.stdout.write(`\r已拉取 ${posts.length} 条主留言...`);
  }
  console.log('');

  const payload = {
    exportedAt: new Date().toISOString(),
    source: base,
    totalPosts: posts.length,
    totalReplies: posts.reduce((n, p) => n + (p.replies ? p.replies.length : 0), 0),
    posts,
  };

  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`✅ 导出完成: ${out}`);
  console.log(`   主留言 ${payload.totalPosts} 条，回复 ${payload.totalReplies} 条`);
}

main().catch((err) => {
  console.error('导出失败:', err.message);
  process.exit(1);
});
