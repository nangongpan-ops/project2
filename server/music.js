'use strict';

const config = require('./config');

/**
 * 在线搜歌：服务端代理 iTunes Search API（官方公开接口，30 秒正版试听）。
 * - 避免浏览器跨域问题，也避免把第三方 SDK 塞进前端
 * - 带内存缓存 + 超时控制，第三方挂掉时前端优雅降级
 * - 双区回退：Apple Music 中国区搜索接口对纯中文关键词经常返回 0 结果，
 *   而美国区反而收录了大量华语歌曲 —— 所以中国区结果不足时自动补搜美国区并合并去重
 * - MUSIC_API_BASE 可换成自建镜像 / 反代，适配国内云服务器网络
 */
const cache = new Map();
const MAX_CACHE = 200;

/** 判断关键词是否包含中日韩文字 */
function hasCJK(str) {
  return /[\u3400-\u4dbf\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]/.test(str);
}

async function queryItunes(q, country, attribute) {
  const params = new URLSearchParams({
    term: q,
    entity: 'song',
    limit: '12',
    country,
  });
  // attribute=artistTerm：限定「歌手名」精确匹配，避免搜歌手时混入其他人的歌
  if (attribute) params.set('attribute', attribute);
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

    return (Array.isArray(data.results) ? data.results : [])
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
  } finally {
    clearTimeout(timer);
  }
}

async function searchTracks(keyword, lang = 'zh') {
  if (!config.MUSIC_ENABLED) return { tracks: [], disabled: true };

  const q = String(keyword || '').trim().slice(0, 80);
  if (!q) return { tracks: [] };

  const cacheKey = `${lang}:${q.toLowerCase()}`;
  const cached = cache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return { tracks: cached.tracks };

  // 搜索策略（实测结论）：
  //  - Apple Music 中国区对纯中文关键词基本返回 0 结果
  //  - 美国区 artistTerm 支持「中文歌手名」精确匹配，且收录大量华语歌
  // 顺序：精确歌手匹配优先 → 中国区普通搜索 → 美国区普通搜索兜底
  const steps = lang === 'zh'
    ? [
        { country: 'us', attribute: 'artistTerm' },
        { country: 'cn' },
        { country: 'us' },
      ]
    : [
        { country: 'us', attribute: 'artistTerm' },
        { country: 'us' },
      ];
  if (lang !== 'zh' && hasCJK(q)) steps.push({ country: 'cn' });

  let tracks = [];
  for (const step of steps) {
    try {
      tracks = tracks.concat(await queryItunes(q, step.country, step.attribute));
    } catch (err) {
      console.warn(`[music] ${step.country}${step.attribute ? '/artistTerm' : ''} 搜索失败:`, err.message);
    }
    // 精确歌手匹配或主源已足够时，不再请求后续步骤
    if (tracks.length >= 8) break;
  }

  // 按 歌名+歌手 去重，保留先出现的中国区结果
  const seen = new Set();
  tracks = tracks.filter((t) => {
    const key = `${t.title}|${t.artist}`.toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 12);

  cache.set(cacheKey, { tracks, expires: Date.now() + config.MUSIC_CACHE_TTL_MS });
  if (cache.size > MAX_CACHE) cache.delete(cache.keys().next().value);

  return { tracks };
}

module.exports = { searchTracks };
