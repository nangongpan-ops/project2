'use strict';

const config = require('./config');

/**
 * Server-Sent Events 实时广播。
 * 比参考站的 3 秒轮询更省带宽、更即时；单台 Node 进程即可工作。
 * 部署到 Nginx 后务必设置 proxy_buffering off（见 nginx 配置）。
 */
const clients = new Set();

function addClient(req, res) {
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  res.write('retry: 3000\n\n');
  res.write(
    `event: ready\ndata: ${JSON.stringify({
      time: new Date().toISOString(),
      clients: clients.size + 1,
    })}\n\n`
  );

  const client = { res };
  clients.add(client);

  const heartbeat = setInterval(() => {
    try {
      res.write(': ping\n\n');
    } catch {
      clearInterval(heartbeat);
      clients.delete(client);
    }
  }, config.SSE_HEARTBEAT_MS);
  if (typeof heartbeat.unref === 'function') heartbeat.unref();

  req.on('close', () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

function broadcast(type, payload = {}) {
  if (!clients.size) return;
  const data = JSON.stringify({ type, ...payload, at: Date.now() });
  const frame = `event: change\ndata: ${data}\n\n`;
  for (const client of clients) {
    try {
      client.res.write(frame);
    } catch {
      clients.delete(client);
    }
  }
}

function clientCount() {
  return clients.size;
}

function stopSse() {
  for (const client of clients) {
    try {
      client.res.end();
    } catch {
      /* 连接已断开 */
    }
  }
  clients.clear();
}

module.exports = { addClient, broadcast, clientCount, stopSse };
