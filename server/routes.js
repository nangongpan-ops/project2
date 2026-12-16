'use strict';

const crypto = require('node:crypto');
const express = require('express');
const config = require('./config');
const repo = require('./repository');
const { getDriverKind } = require('./db');
const { searchTracks } = require('./music');
const { addClient, broadcast, clientCount } = require('./sse');
const {
  validateMessage,
  validateReply,
  validateVoter,
  requireAdmin,
  createRateLimiter,
} = require('./security');

const router = express.Router();

const writeLimiter = createRateLimiter({
  windowMs: config.RATE_LIMIT_WINDOW_MS,
  max: config.WRITE_RATE_LIMIT_MAX,
  keyPrefix: 'write',
});

const startedAt = Date.now();

// ---------- 运维 / 配置 ----------

router.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    version: config.VERSION,
    env: config.NODE_ENV,
    driver: getDriverKind(),
    uptimeSeconds: Math.floor((Date.now() - startedAt) / 1000),
    time: new Date().toISOString(),
    sseClients: clientCount(),
    db: repo.countMessages(),
    features: {
      admin: Boolean(config.ADMIN_TOKEN),
      music: config.MUSIC_ENABLED,
    },
  });
});

router.get('/config', (req, res) => {
  res.json({
    siteName: config.SITE_NAME,
    siteTitle: config.SITE_TITLE,
    siteTagline: config.SITE_TAGLINE,
    siteFooter: config.SITE_FOOTER,
    pageSize: config.PAGE_SIZE,
    maxContent: config.MAX_CONTENT,
    maxNickname: config.MAX_NICKNAME,
    musicEnabled: config.MUSIC_ENABLED,
    adminEnabled: Boolean(config.ADMIN_TOKEN),
    version: config.VERSION,
  });
});

// ---------- 实时推送 ----------

router.get('/events', (req, res) => {
  addClient(req, res);
});

// ---------- 留言读取 ----------

router.get('/messages', (req, res) => {
  const result = repo.listRoots({
    limit: req.query.limit,
    before: req.query.before,
    q: req.query.q,
  });
  res.json(result);
});

router.get('/messages/:id', (req, res) => {
  const item = repo.getMessage(req.params.id);
  if (!item) return res.status(404).json({ error: '这条信号已经消失了' });
  res.json({ item });
});

/** 当前访客在已加载消息上的表态（用于按钮高亮） */
router.get('/reactions', (req, res) => {
  const voter = validateVoter(req.query.voter);
  if (!voter) return res.status(400).json({ error: '缺少有效的访客标识' });

  const ids = String(req.query.ids || '')
    .split(',')
    .map((v) => Number(v))
    .filter((v) => Number.isInteger(v) && v > 0)
    .slice(0, 200);

  res.json({ reactions: repo.getReactionsFor(voter, ids) });
});

// ---------- 留言写入 ----------

router.post('/messages', writeLimiter, (req, res) => {
  const check = validateMessage(req.body);
  if (!check.ok) return res.status(400).json({ error: check.error });

  const item = repo.createMessage(check.data);
  broadcast('created', { id: item.id });
  res.status(201).json({ item });
});

router.post('/messages/:id/replies', writeLimiter, (req, res) => {
  const check = validateReply(req.body);
  if (!check.ok) return res.status(400).json({ error: check.error });

  const item = repo.createReply({ parentId: Number(req.params.id), ...check.data });
  if (!item) return res.status(404).json({ error: '要回复的原留言不存在' });

  broadcast('reply', { id: item.id, parentId: item.parent_id });
  res.status(201).json({ item });
});

router.post('/messages/:id/reactions', writeLimiter, (req, res) => {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const voter = validateVoter(body.voterId);
  if (!voter) return res.status(400).json({ error: '缺少有效的访客标识' });
  if (body.type !== 'up' && body.type !== 'down') {
    return res.status(400).json({ error: '表态类型不正确' });
  }

  const result = repo.setReaction(Number(req.params.id), voter, body.type);
  if (!result) return res.status(404).json({ error: '这条信号已经消失了' });

  broadcast('reaction', { id: result.id });
  res.json(result);
});

// ---------- 管理员删除 ----------

router.delete('/messages/:id', requireAdmin, (req, res) => {
  const ok = repo.deleteMessage(req.params.id);
  if (!ok) return res.status(404).json({ error: '这条信号已经消失了' });
  broadcast('deleted', { id: Number(req.params.id) });
  res.json({ ok: true });
});

/** 管理员登录窗口的验证接口（前端登录弹窗调用） */
router.post('/admin/verify', (req, res) => {
  if (!config.ADMIN_TOKEN) {
    return res.status(403).json({ ok: false, error: '管理员功能未启用' });
  }
  const provided = String(req.headers['x-admin-token'] || '');
  if (!provided) return res.status(401).json({ ok: false, error: '暗号不能为空' });

  // 定长哈希比较，避免时序侧信道
  const a = crypto.createHash('sha256').update(provided).digest();
  const b = crypto.createHash('sha256').update(config.ADMIN_TOKEN).digest();
  if (!crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ ok: false, error: '暗号不对哦 🙈' });
  }
  res.json({ ok: true });
});

// ---------- 在线搜歌（服务端代理） ----------

router.get('/music', async (req, res) => {
  try {
    const result = await searchTracks(req.query.q, req.query.lang);
    res.json(result);
  } catch (err) {
    console.error('[music] 搜歌失败:', err.message);
    res.status(502).json({ error: '搜歌服务暂时繁忙，稍后再试', tracks: [] });
  }
});

module.exports = router;
