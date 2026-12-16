'use strict';

const config = require('./config');

/**
 * 在线搜歌：服务端代理 iTunes Search API。
 * - 避免浏览器跨域问题，也避免把第三方 SDK 塞进前端
 * - 带内存缓存 + 超时控制，第三方挂掉时前端优雅降级
 * - MUSIC_API_BASE 可换成自建镜像 / 反代，适配国内云服务器网络
 */
const cache = new Map();
const MAX_CACHE = 200;

async function searchTracks(keyword, lang = 'zh') {
  if (!config.MUSIC_ENABLED) return { tracks: [], disabled: true };

  const q = String(keyword || '').trim().slice(0, 80);
  if (!q) return { tracks: [] };

  const cacheKey = `${lang}:${q.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return { tracks: cached.tracks };

  const params = new URLSearchParams({
    term: q,
    entity: 'song',
    limit: '12',
    country: lang === 'zh' ? 'cn' : 'us',
  });
  const url = `${config.MUSIC_API_BASE}/search?${params.toString()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.MUSIC_TIMEOUT_MS);

  try {
    const response = await fetch(url, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) throw new Error(`upstream responded ${response.status}`);
    const data = await response.json();

    const tracks = (Array.isArray(data.results) ? data.results : [])
      .map((item) => ({
        title: String(item.trackName || '').slice(0, 120),
        artist: String(item.artistName || '').slice(0, 120),
        cover: String(item.artworkUrl100 || item.artworkUrl60 || '')
          .replace('100x100bb', '200x200bb')
          .replace('60x60bb', '200x200bb')
          .slice(0, 600),
        previewUrl: String(item.previewUrl || '').slice(0, 600),
      }))
      .filter((track) => track.title);

    cache.set(cacheKey, { tracks, expires: Date.now() + config.MUSIC_CACHE_TTL_MS });
    if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);

    return { tracks };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { searchTracks };
