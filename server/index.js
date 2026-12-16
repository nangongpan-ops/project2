'use strict';

const path = require('node:path');
const express = require('express');
const config = require('./config');
const repo = require('./repository');
const { getDb, closeDb } = require('./db');
const { seedIfEmpty } = require('./seed');
const { stopSse } = require('./sse');
const routes = require('./routes');
const { createRateLimiter, corsMiddleware } = require('./security');

const isDirectRun = require.main === module;

// 启动时保证表结构存在，并按配置写入示例数据
// （Netlify Blobs 模式下没有本地数据库，数据层自己负责空库播种）
if (repo.driverKind === 'sqlite') {
  getDb();
  if (config.SEED_ON_EMPTY) {
    const count = seedIfEmpty();
    if (count) console.log(`[seed] 已写入 ${count} 条示例数据`);
  }
}

const app = express();
app.disable('x-powered-by');
if (config.TRUST_PROXY) app.set('trust proxy', 1);

app.use(corsMiddleware);
app.use(express.json({ limit: '32kb' }));

// 轻量访问日志：只记录异常请求，生产可替换为结构化日志 / morgan
app.use((req, res, next) => {
  res.on('finish', () => {
    if (req.path.startsWith('/api') && res.statusCode >= 400) {
      console.warn(`[http] ${req.method} ${req.path} -> ${res.statusCode}`);
    }
  });
  next();
});

// 全局 API 限流；写操作在 routes 里还有更严格的第二层
app.use(
  '/api',
  createRateLimiter({
    windowMs: config.RATE_LIMIT_WINDOW_MS,
    max: config.RATE_LIMIT_MAX,
    keyPrefix: 'api',
  })
);

app.use('/api', routes);
app.use('/api', (req, res) => res.status(404).json({ error: '接口不存在' }));

// 前端静态资源：全部本地文件，无任何外部 CDN 依赖
app.use(
  express.static(config.PUBLIC_DIR, {
    index: 'index.html',
    etag: true,
    lastModified: true,
    maxAge: config.NODE_ENV === 'production' ? '1h' : 0,
    setHeaders(res, filePath) {
      // HTML 不缓存，保证发版后用户立刻拿到新版本
      if (filePath.endsWith('.html')) res.setHeader('Cache-Control', 'no-cache');
    },
  })
);

// 未知的非 API 路径回落到单页入口
app.use((req, res) => {
  res.status(404).sendFile(path.join(config.PUBLIC_DIR, 'index.html'));
});

// 统一错误处理
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({ error: '请求体不是合法的 JSON' });
  }
  console.error('[error]', err);
  res.status(500).json({ error: '服务器开小差了，稍后再试' });
});

const server = isDirectRun
  ? app.listen(config.PORT, config.HOST, () => {
      console.log('────────────────────────────────────────────');
      console.log(`  ${config.SITE_NAME} / ${config.SITE_TITLE}`);
      console.log(`  监听: http://${config.HOST}:${config.PORT}`);
      console.log(`  环境: ${config.NODE_ENV}`);
      console.log(`  数据层: ${repo.driverKind}`);
      console.log(`  管理功能: ${config.ADMIN_TOKEN ? '已启用' : '未启用'}`);
      console.log(`  在线搜歌: ${config.MUSIC_ENABLED ? '已启用' : '已关闭'}`);
      console.log(`  健康检查: /api/health`);
      console.log('────────────────────────────────────────────');
    })
  : null;

if (server) {
  server.on('error', (err) => {
    console.error('[server] 启动失败:', err.message);
    process.exit(1);
  });

  // 优雅退出：先停 SSE，再关 HTTP，最后关数据库（Docker / systemd 需要）
  let shuttingDown = false;
  function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`[server] 收到 ${signal}，正在优雅退出...`);
    stopSse();
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    const fallback = setTimeout(() => process.exit(0), 8000);
    if (typeof fallback.unref === 'function') fallback.unref();
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));
}

module.exports = { app, server, isDirectRun };
