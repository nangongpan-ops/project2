'use strict';

/**
 * 部署后自检脚本：npm run smoke
 * 可用环境变量：
 *   BASE_URL      默认 http://127.0.0.1:3000
 *   ADMIN_TOKEN   若提供，会额外测试管理员删除接口并清理测试数据
 *
 * 退出码 0 = 全部通过，1 = 有失败项。可直接接进 CI / 部署流水线。
 */
const BASE = (process.env.BASE_URL || process.argv[2] || 'http://127.0.0.1:3000').replace(/\/+$/, '');
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || '';

const results = [];
let createdId = null;

function pass(name, detail = '') {
  results.push({ ok: true, name, detail });
  console.log(`  ✓ ${name}${detail ? ' — ' + detail : ''}`);
}
function fail(name, detail = '') {
  results.push({ ok: false, name, detail });
  console.log(`  ✗ ${name}${detail ? ' — ' + detail : ''}`);
}

async function json(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  return { status: res.status, body, res };
}

async function check(name, fn) {
  try {
    await fn();
  } catch (err) {
    fail(name, err.message);
  }
}

async function testSse() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(`${BASE}/api/events`, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const reader = res.body.getReader();
    const { value } = await reader.read();
    const text = value ? new TextDecoder().decode(value) : '';
    if (!text.includes('retry:') && !text.includes('event:')) {
      throw new Error('未收到任何 SSE 帧');
    }
    await reader.cancel().catch(() => {});
    pass('SSE 实时通道', '已收到首帧');
  } catch (err) {
    if (err.name === 'AbortError') throw new Error('4 秒内未收到 SSE 首帧');
    throw err;
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

async function run() {
  console.log(`\n[smoke] 目标: ${BASE}\n`);

  await check('健康检查 /api/health', async () => {
    const { status, body } = await json('/api/health');
    if (status !== 200 || body?.status !== 'ok') throw new Error(`status=${status}`);
    pass('健康检查 /api/health', `v${body.version}, ${body.db.posts} 条主留言`);
  });

  await check('站点配置 /api/config', async () => {
    const { status, body } = await json('/api/config');
    if (status !== 200 || !body?.siteTitle) throw new Error(`status=${status}`);
    pass('站点配置 /api/config', body.siteTitle);
  });

  await check('留言列表 /api/messages', async () => {
    const { status, body } = await json('/api/messages?limit=5');
    if (status !== 200 || !Array.isArray(body?.items)) throw new Error(`status=${status}`);
    pass('留言列表 /api/messages', `返回 ${body.items.length} 条, hasMore=${body.hasMore}`);
  });

  await check('发布留言 POST /api/messages', async () => {
    const { status, body } = await json('/api/messages', {
      method: 'POST',
      body: JSON.stringify({ nickname: 'smoke-bot', content: '[smoke-test] 部署自检信号 📡' }),
    });
    if (status !== 201 || !body?.item?.id) throw new Error(`status=${status} ${JSON.stringify(body)}`);
    createdId = body.item.id;
    pass('发布留言 POST /api/messages', `#${createdId}`);
  });

  await check('发表回复 POST /api/messages/:id/replies', async () => {
    if (!createdId) throw new Error('前置发布失败');
    const { status, body } = await json(`/api/messages/${createdId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ nickname: 'smoke-bot', content: '回复自检 ✅' }),
    });
    if (status !== 201 || !body?.item?.id) throw new Error(`status=${status}`);
    pass('发表回复 POST /api/messages/:id/replies', `#${body.item.id}`);
  });

  const voterId = `smoke_${Date.now().toString(36)}`;
  await check('表态 POST /api/messages/:id/reactions', async () => {
    if (!createdId) throw new Error('前置发布失败');
    const { status, body } = await json(`/api/messages/${createdId}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ voterId, type: 'up' }),
    });
    if (status !== 200 || body?.up_count < 1) throw new Error(`status=${status}`);
    pass('表态 POST /api/messages/:id/reactions', `up_count=${body.up_count}`);
  });

  await check('表态回显 /api/reactions', async () => {
    const { status, body } = await json(`/api/reactions?voter=${voterId}&ids=${createdId || 1}`);
    if (status !== 200 || !body?.reactions) throw new Error(`status=${status}`);
    pass('表态回显 /api/reactions', JSON.stringify(body.reactions));
  });

  await check('搜歌代理 /api/music', async () => {
    const { status, body } = await json('/api/music?q=beatles&lang=en');
    if (status === 502) {
      pass('搜歌代理 /api/music', '第三方暂不可用（已优雅降级）');
      return;
    }
    if (status !== 200 || !Array.isArray(body?.tracks)) throw new Error(`status=${status}`);
    if (body.disabled) {
      pass('搜歌代理 /api/music', '功能已按配置关闭');
      return;
    }
    pass('搜歌代理 /api/music', `返回 ${body.tracks.length} 首`);
  });

  await check('SSE 实时通道', testSse);

  await check('前端页面 GET /', async () => {
    const res = await fetch(`${BASE}/`);
    const html = await res.text();
    if (res.status !== 200 || !html.includes('messageList')) {
      throw new Error(`status=${res.status}`);
    }
    pass('前端页面 GET /', `${html.length} 字节`);
  });

  if (ADMIN_TOKEN) {
    await check('管理员删除 DELETE /api/messages/:id', async () => {
      if (!createdId) throw new Error('前置发布失败');
      const { status } = await json(`/api/messages/${createdId}`, {
        method: 'DELETE',
        headers: { 'x-admin-token': ADMIN_TOKEN },
      });
      if (status !== 200) throw new Error(`status=${status}`);
      pass('管理员删除 DELETE /api/messages/:id', `#${createdId} 已清理`);
    });
  } else if (createdId) {
    console.log(`  ℹ 未设置 ADMIN_TOKEN，测试留言 #${createdId} 已保留，可自行删除`);
  }

  const failed = results.filter((r) => !r.ok);
  console.log(`\n[smoke] 结果: ${results.length - failed.length}/${results.length} 通过\n`);
  process.exit(failed.length ? 1 : 0);
}

run().catch((err) => {
  console.error('[smoke] 无法连接服务:', err.message);
  process.exit(1);
});
