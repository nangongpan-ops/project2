'use strict';

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');

/**
 * 极简 .env 读取器（不引入 dotenv，减少依赖）。
 * 已存在的系统环境变量优先级更高 —— 生产环境用真实环境变量 / Docker env 即可。
 */
function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadEnvFile(path.join(ROOT, '.env'));

const int = (value, fallback) => {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
};

const bool = (value, fallback) =>
  value === undefined || value === '' ? fallback : /^(1|true|yes|on)$/i.test(String(value));

const resolvePath = (value) => (path.isAbsolute(value) ? value : path.resolve(ROOT, value));

const config = {
  ROOT,
  NODE_ENV: process.env.NODE_ENV || 'development',
  HOST: process.env.HOST || '0.0.0.0',
  PORT: int(process.env.PORT, 3000),
  TRUST_PROXY: bool(process.env.TRUST_PROXY, false),

  DB_PATH: resolvePath(process.env.DB_PATH || './data/board.db'),
  PUBLIC_DIR: resolvePath(process.env.PUBLIC_DIR || './public'),
  SEED_ON_EMPTY: bool(process.env.SEED_ON_EMPTY, true),

  SITE_NAME: process.env.SITE_NAME || 'DN余村数字游民社区',
  SITE_TITLE: process.env.SITE_TITLE || '公开留言板',
  SITE_TAGLINE: process.env.SITE_TAGLINE || '在这里发信号，不保证有人回，但保证有人偷看 👀',
  SITE_FOOTER: process.env.SITE_FOOTER || '用 ❤️ 和一点点摸鱼时间糊出来的 · DN余村',

  ADMIN_TOKEN: process.env.ADMIN_TOKEN || '',

  PAGE_SIZE: int(process.env.PAGE_SIZE, 12),
  MAX_CONTENT: int(process.env.MAX_CONTENT, 2000),
  MAX_NICKNAME: int(process.env.MAX_NICKNAME, 32),

  RATE_LIMIT_WINDOW_MS: int(process.env.RATE_LIMIT_WINDOW_MS, 60000),
  RATE_LIMIT_MAX: int(process.env.RATE_LIMIT_MAX, 120),
  WRITE_RATE_LIMIT_MAX: int(process.env.WRITE_RATE_LIMIT_MAX, 15),

  MUSIC_ENABLED: bool(process.env.MUSIC_ENABLED, true),
  MUSIC_API_BASE: (process.env.MUSIC_API_BASE || 'https://itunes.apple.com').replace(/\/+$/, ''),
  MUSIC_TIMEOUT_MS: int(process.env.MUSIC_TIMEOUT_MS, 6000),
  MUSIC_CACHE_TTL_MS: int(process.env.MUSIC_CACHE_TTL_MS, 600000),

  SSE_HEARTBEAT_MS: int(process.env.SSE_HEARTBEAT_MS, 25000),
  CORS_ORIGIN: process.env.CORS_ORIGIN || '',

  VERSION: '1.0.0',
};

module.exports = config;
