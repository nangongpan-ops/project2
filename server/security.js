'use strict';

const crypto = require('node:crypto');
const config = require('./config');

function cleanText(value, maxLen) {
  if (typeof value !== 'string') return '';
  // 去掉 NUL 控制字符，避免写进 SQLite 后产生怪异行为
  return value.replace(/\u0000/g, '').trim().slice(0, maxLen);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

/** 只允许 http(s) 的 URL，防止 javascript: / data: 注入到 img src 或 audio src */
function safeUrl(value, maxLen = 600) {
  if (typeof value !== 'string') return '';
  const v = value.trim().slice(0, maxLen);
  if (!v) return '';
  try {
    const parsed = new URL(v);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') return v;
  } catch {
    /* 非法 URL */
  }
  return '';
}

function validateVoter(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{8,64}$/.test(value) ? value : null;
}

/** 主留言校验：文字与音乐至少要有一样 */
function validateMessage(body) {
  const payload = body && typeof body === 'object' ? body : {};
  const nickname = cleanText(payload.nickname, config.MAX_NICKNAME);
  const content = cleanText(payload.content, config.MAX_CONTENT);

  let music = null;
  if (payload.music && typeof payload.music === 'object') {
    const title = cleanText(payload.music.title, 120);
    if (title) {
      music = {
        title,
        artist: cleanText(payload.music.artist, 120),
        cover: safeUrl(payload.music.cover),
        previewUrl: safeUrl(payload.music.previewUrl),
      };
    }
  }

  if (!content && !music) {
    return { ok: false, error: '写点文字，或者配一首歌再发送吧！' };
  }
  if (content.length > config.MAX_CONTENT) {
    return { ok: false, error: `内容不能超过 ${config.MAX_CONTENT} 字` };
  }

  return { ok: true, data: { nickname, content, music } };
}

/** 回复校验：内容必填 */
function validateReply(body) {
  const payload = body && typeof body === 'object' ? body : {};
  const nickname = cleanText(payload.nickname, config.MAX_NICKNAME);
  const content = cleanText(payload.content, 500);

  if (!content) return { ok: false, error: '回复内容不能为空！' };

  let replyToId = null;
  if (payload.replyToId != null && Number.isInteger(Number(payload.replyToId))) {
    replyToId = Number(payload.replyToId);
  }

  return { ok: true, data: { nickname, content, replyToId } };
}

/**
 * 内存滑动窗口限流（单机部署足够）。
 * 若将来横向扩容到多实例，可把这里的 Map 换成 Redis。
 */
function createRateLimiter({ windowMs, max, keyPrefix = 'rl' }) {
  const hits = new Map();

  const cleaner = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of hits) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length) hits.set(key, fresh);
      else hits.delete(key);
    }
  }, Math.min(windowMs, 60000));
  if (typeof cleaner.unref === 'function') cleaner.unref();

  return function rateLimiter(req, res, next) {
    const ip = req.ip || req.socket?.remoteAddress || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const recent = (hits.get(key) || []).filter((t) => now - t < windowMs);

    if (recent.length >= max) {
      const retryAfter = Math.max(1, Math.ceil((recent[0] + windowMs - now) / 1000));
      res.set('Retry-After', String(retryAfter));
      return res.status(429).json({ error: '请求太频繁啦，喝口水稍后再试～' });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

/** 管理员校验：用定长哈希 + timingSafeEqual 做常量时间比较 */
function requireAdmin(req, res, next) {
  if (!config.ADMIN_TOKEN) {
    return res.status(403).json({ error: '管理功能未启用（未配置 ADMIN_TOKEN）' });
  }
  const provided =
    req.get('x-admin-token') || (req.body && typeof req.body === 'object' ? req.body.adminToken : '') || '';
  const a = crypto.createHash('sha256').update(String(provided)).digest();
  const b = crypto.createHash('sha256').update(config.ADMIN_TOKEN).digest();

  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ error: '暗号不对哦 🔒' });
  }
  next();
}

/** 可选 CORS：同源部署时什么都不做 */
function corsMiddleware(req, res, next) {
  if (config.CORS_ORIGIN) {
    const allowed = config.CORS_ORIGIN.split(',').map((s) => s.trim()).filter(Boolean);
    const origin = req.get('origin');
    if (origin && allowed.includes(origin)) {
      res.set('Access-Control-Allow-Origin', origin);
      res.set('Vary', 'Origin');
      res.set('Access-Control-Allow-Headers', 'Content-Type, X-Admin-Token');
      res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
      res.set('Access-Control-Max-Age', '86400');
    }
  }
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
}

module.exports = {
  cleanText,
  escapeHtml,
  safeUrl,
  validateVoter,
  validateMessage,
  validateReply,
  createRateLimiter,
  requireAdmin,
  corsMiddleware,
};
