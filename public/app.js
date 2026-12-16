'use strict';

/* ============================================================
   dnyucun-board 前端
   - 纯原生 JS，零外部依赖；所有请求走同源 /api
   - SSE 实时刷新，断线自动降级为轮询
   - 所有用户内容渲染前一律转义，URL 只接受 http(s)
   ============================================================ */

const THEMES = ['light', 'emerald', 'amber', 'cyber'];
const THEME_COLORS = { light: '#fffaf2', emerald: '#0f172a', amber: '#1c1917', cyber: '#0d0914' };

const AVATARS = [
  '🥑', '💻', '☕️', '🐶', '🍕', '🏄', '🌲', '🎧', '🎒', '🐱', '🚴', '🧘',
  '🚀', '💡', '📡', '⌨️', '🕹️', '⚡️', '⛺️', '🚐', '🌴', '🌊', '🏔️', '🧭',
  '🗺️', '🌅', '🌵', '🌻', '🥐', '🧋', '🍺', '🌮', '🍜', '🍣', '🥞', '🍦',
  '🍷', '🍳', '🦊', '🦥', '🦦', '🦫', '🦔', '🦙', '🦩', '🐬', '🎨', '📸',
  '🐣', '🍡', '🧸', '🫧', '🪴', '🍥', '🐤', '🌼', '🧁', '🪁', '🦕', '🍄',
  '📚', '🎸', '🌈', '✨', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵',
  '🐔', '🐧', '🐦', '🦉', '🐺', '🦄', '🐝', '🦋', '🐌', '🐙', '🐢', '🌱',
  '🌿', '☘️', '🍀', '🍃', '🍂', '🍁', '🍄', '🌾', '🌷', '🌹', '🌺', '🌸',
  '🌞', '🌝', '🌙', '🌎', '🪐', '💫', '⭐️', '🌟', '🔥', '☀️', '🌤', '❄️',
  '🍉', '🍓', '🍒', '🍑', '🥝', '🍅', '🧀', '🍔', '🥪', '🍲', '🍩', '🍪',
];

const I18N = {
  zh: {
    composerTitle: '✍️ 往村口小黑板贴一张',
    composerSlogan: '本黑板不负责保管秘密，但负责保管快乐 🍡',
    nicknameLabel: '你的江湖名号',
    nicknamePlaceholder: '例如：大可（留空默认匿名）',
    contentLabel: '想说点啥',
    contentPlaceholder: '吐槽、许愿、找饭搭子，或者单纯发个呆...',
    musicLabel: '🎵 配个 BGM（可选，但很加分）',
    musicPlaceholder: '输入歌名或歌手搜索...',
    musicSearchBtn: '搜一下',
    musicSearching: '翻唱片中...',
    musicNoResult: '没搜到，换个词吧（或者怪品味太独特）',
    jukeboxIdleTitle: '点唱机待机中',
    jukeboxIdleArtist: '点留言里的小唱片试试 🎧',
    musicUse: '选用这首歌',
    musicNoPreview: '这首没有试听片段',
    musicDisabled: '管理员把点唱机锁上了 🔒',
    musicSelectedPrefix: '已选',
    musicClear: '不要了',
    musicPreview: '试听',
    musicPause: '暂停',
    musicPlayFail: '这首歌闹脾气了，暂时放不出来 🎧',
    musicTapAgain: '再点一下就能听啦 🎵（首次播放需要点亮权限）',
    sendBtn: '发射信号 🚀',
    sendingBtn: '正在点火...',
    latestSignals: '🍿 村口最新热闹',
    searchPlaceholder: '翻翻小黑板...',
    syncLive: '在线吃瓜中 🟢',
    syncPolling: '努力刷新中 🔄',
    syncConnecting: '正在连天线...',
    loadingInitial: '📡 正在竖起耳朵...',
    emptyList: '🍃 小黑板还空着，第一个乱涂的机会归你了！',
    loadMore: '再往下翻翻 👇',
    loadingMore: '正在努力挖... 🪏',
    noMore: '到底啦，再往下就是地板了 🍃',
    anon: '匿名游民',
    closeBtn: '✕ 溜了',
    replyToUser: '回复',
    replyPrefix: '回复',
    replyPlaceholder: '接一句，别客气～',
    replyNickPlaceholder: '名号（留空就当没来过）',
    sendReplyBtn: '接上！',
    expandFullText: '展开全文 →',
    repliesTitle: '💬 楼里都在聊啥',
    noRepliesYet: '还没人接话，来当第一个吧 🐣',
    contentEmpty: '空着可发不出去哦，写点啥或挑首歌 🎵',
    replyEmpty: '回复也不能是空的呀！',
    sendSuccess: '信号已发射，宇宙收到了（大概）📡',
    replySuccess: '接上了 💬',
    deleteSuccess: '已擦掉，就当没发生过 🧽',
    adminTitle: '🔒 管理员模式',
    adminDesc: '输入暗号才能擦掉这条信号，擦了就找不回来了哦。',
    adminTokenPlaceholder: 'ADMIN_TOKEN',
    adminCancel: '算了',
    adminConfirm: '狠心擦掉',
    adminEmpty: '暗号呢？先写上呀',
    loginTitle: '🔐 管理员登录',
    loginDesc: '输入暗号，验证通过后这个浏览器会记住你。',
    loginConfirm: '登录',
    logoutTitle: '🚪 退出管理员',
    logoutDesc: '要退出管理员模式吗？退出后删除留言需要重新输暗号。',
    logoutConfirm: '退出登录',
    loginSuccess: '管理员已登录 ✅ 连点留言卡片 5 次即可删除',
    loginFailed: '暗号不对哦 🙈',
    loggedOut: '已退出管理员模式 👋',
    adminBadgeOn: '管理员模式开启中（连点卡片 5 次删除）',
  },
  en: {
    composerTitle: '✍️ Pin a note on the board',
    composerSlogan: 'We do not keep secrets here. We do keep good vibes 🍡',
    nicknameLabel: 'Your legendary handle',
    nicknamePlaceholder: 'e.g. Dake (blank = incognito)',
    contentLabel: "What's on your mind",
    contentPlaceholder: 'Rants, wishes, lunch buddies, or just vibing...',
    musicLabel: '🎵 Add a BGM (optional, but cool)',
    musicPlaceholder: 'Search a song or artist...',
    musicSearchBtn: 'Find it',
    musicSearching: 'Digging through records...',
    musicNoResult: 'Nothing found — try another word (or blame your exquisite taste)',
    jukeboxIdleTitle: 'Jukebox on standby',
    jukeboxIdleArtist: 'Tap a little vinyl on the messages 🎧',
    musicUse: 'Use this song',
    musicNoPreview: 'No preview available for this track',
    musicDisabled: 'The admin locked the jukebox 🔒',
    musicSelectedPrefix: 'Picked',
    musicClear: 'Nah',
    musicPreview: 'Listen',
    musicPause: 'Pause',
    musicPlayFail: 'This track is being dramatic today 🎧',
    musicTapAgain: 'Tap once more to play 🎵 (first play needs a tap to unlock)',
    sendBtn: 'Launch signal 🚀',
    sendingBtn: 'Igniting...',
    latestSignals: '🍿 Fresh off the board',
    searchPlaceholder: 'Dig through the board...',
    syncLive: 'Live & lurking 🟢',
    syncPolling: 'Refreshing hard 🔄',
    syncConnecting: 'Raising the antenna...',
    loadingInitial: '📡 Ears up, listening...',
    emptyList: "🍃 Board's empty. Your doodle could be first!",
    loadMore: 'Dig deeper 👇',
    loadingMore: 'Digging... 🪏',
    noMore: "That's the floor, friend 🍃",
    anon: 'Anonymous Nomad',
    closeBtn: '✕ Bail',
    replyToUser: 'Reply',
    replyPrefix: 'Reply',
    replyPlaceholder: "Jump in, don't be shy~",
    replyNickPlaceholder: 'Handle (blank = ghost)',
    sendReplyBtn: 'Send it!',
    expandFullText: 'Unfold all →',
    repliesTitle: '💬 The thread',
    noRepliesYet: 'No replies yet. Be the brave one 🐣',
    contentEmpty: "Blank won't fly — write something or pick a song 🎵",
    replyEmpty: 'A blank reply is still a blank!',
    sendSuccess: 'Signal launched. The universe probably heard it 📡',
    replySuccess: 'Replied 💬',
    deleteSuccess: 'Erased. Never happened 🧽',
    adminTitle: '🔒 Admin Mode',
    adminDesc: 'Enter the passcode to erase this. No undo, no takesies-backsies.',
    adminTokenPlaceholder: 'ADMIN_TOKEN',
    adminCancel: 'Never mind',
    adminConfirm: 'Erase it',
    adminEmpty: 'Passcode first, please',
    loginTitle: '🔐 Admin Login',
    loginDesc: 'Enter the passcode. This browser will remember you after verification.',
    loginConfirm: 'Log in',
    logoutTitle: '🚪 Log out',
    logoutDesc: 'Leave admin mode? You will need the passcode again to erase messages.',
    logoutConfirm: 'Log out',
    loginSuccess: 'Admin logged in ✅ Click any card 5 times to erase it',
    loginFailed: 'Wrong passcode 🙈',
    loggedOut: 'Logged out 👋',
    adminBadgeOn: 'Admin mode on (click a card 5 times to erase)',
  },
};

function t(key) {
  return I18N[state.lang][key] || key;
}

function randomVoterId() {
  const bytes = new Uint8Array(16);
  if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  return 'v_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * 站点前缀由 dna-board 改为 dnyucun-board 后平滑迁移老访客的本地偏好：
 * 主题 / 语言不重置；更重要的是保留 voterId，否则服务端表态去重会失效、可能重复投票。
 */
function migrateLegacyStorage(newKey, legacyKey) {
  let value = localStorage.getItem(newKey);
  if (!value) {
    const legacy = localStorage.getItem(legacyKey);
    if (legacy) {
      value = legacy;
      try {
        localStorage.setItem(newKey, legacy);
        localStorage.removeItem(legacyKey);
      } catch { /* 隐私模式下 localStorage 可能不可写，忽略即可 */ }
    }
  }
  return value;
}

function getOrCreateVoterId() {
  let id = migrateLegacyStorage('dnyucun_board_voter', 'dna_board_voter');
  if (!id || !/^[A-Za-z0-9_-]{8,64}$/.test(id)) {
    id = randomVoterId();
    localStorage.setItem('dnyucun_board_voter', id);
  }
  return id;
}

const state = {
  lang: migrateLegacyStorage('dnyucun_board_lang', 'dna_board_lang') || 'zh',
  theme: migrateLegacyStorage('dnyucun_board_theme', 'dna_board_theme') || 'light',
  voterId: getOrCreateVoterId(),
  config: null,
  posts: [],
  myReactions: {},
  hasMore: true,
  loading: false,
  query: '',
  syncMode: 'connecting',
  eventSource: null,
  pollTimer: null,
  selectedTrack: null,
  searchResults: [],
  currentAudio: null,
  currentPlayingKey: null,
  currentTrack: null,
  modalPostId: null,
  modalReplyTarget: null,
  adminTargetId: null,
  adminMode: 'login', // login | logout | delete
  adminToken: null,
  clickTracker: {},
};

let toastTimer = null;
let searchTimer = null;
let refreshTimer = null;

/* ---------------- 工具函数 ---------------- */

function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function safeHttpUrl(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : '';
  } catch {
    return '';
  }
}

function getShortId(id) {
  return '#' + (Number(id) || 0).toString(16).padStart(4, '0').slice(-4);
}

function isAnon(nickname) {
  return !nickname || !String(nickname).trim() || nickname === '匿名游民' || nickname === 'Anonymous Nomad';
}

function getRandomAvatar(name, id, anon) {
  if (anon) {
    const mixed = ((Number(id) || 0) * 2654435761) >>> 0;
    return AVATARS[mixed % AVATARS.length];
  }
  let hash = 0;
  const str = String(name);
  for (let i = 0; i < str.length; i += 1) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return AVATARS[Math.abs(hash) % AVATARS.length];
}

function formatTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return state.lang === 'en'
    ? `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
    : `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日 ${p(d.getHours())}:${p(d.getMinutes())}`;
}

function isLongContent(content) {
  if (!content) return false;
  return content.split('\n').length > 4 || content.length > 110;
}

function displayName(item) {
  const anon = isAnon(item.nickname);
  return anon ? t('anon') + getShortId(item.id) : item.nickname;
}

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 2600);
}

async function api(path, options = {}) {
  const res = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `请求失败 (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

function setText(id, value) {
  const el = document.getElementById(id);
  if (el) el.textContent = value;
}

function setPlaceholder(id, value) {
  const el = document.getElementById(id);
  if (el) el.placeholder = value;
}

/* ---------------- 主题 / 语言 / 配置 ---------------- */

function initTheme() {
  document.documentElement.setAttribute('data-theme', state.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', THEME_COLORS[state.theme] || '#f6f8fa');
}

function toggleTheme() {
  const index = THEMES.indexOf(state.theme);
  state.theme = THEMES[(index + 1) % THEMES.length];
  localStorage.setItem('dnyucun_board_theme', state.theme);
  initTheme();
}

function applyStaticTranslations() {
  setText('composerTitle', t('composerTitle'));
  setText('composerSlogan', t('composerSlogan'));
  setText('nicknameLabel', t('nicknameLabel'));
  setPlaceholder('nickname', t('nicknamePlaceholder'));
  setText('contentLabel', t('contentLabel'));
  setPlaceholder('content', t('contentPlaceholder'));
  setText('musicLabel', t('musicLabel'));
  setPlaceholder('musicSearchInput', t('musicPlaceholder'));
  setText('musicSearchBtn', t('musicSearchBtn'));
  setText('sendBtnText', t('sendBtn'));
  setText('latestSignals', t('latestSignals'));
  setPlaceholder('messageSearch', t('searchPlaceholder'));
  setText('loadMoreText', state.hasMore ? t('loadMore') : t('noMore'));
  setText('loadingInitial', t('loadingInitial'));
  setText('adminTitle', t('adminTitle'));
  setText('adminDesc', t('adminDesc'));
  setText('adminCancelText', t('adminCancel'));
  setText('adminConfirmText', t('adminConfirm'));
  setPlaceholder('adminTokenInput', t('adminTokenPlaceholder'));
  setSyncStatus(state.syncMode);
}

function applySiteConfig() {
  const c = state.config;
  if (!c) return;
  setText('siteName', c.siteName);
  setText('siteTitle', c.siteTitle);
  setText('siteTagline', c.siteTagline);
  setText('siteFooter', c.siteFooter);
  document.title = `${c.siteTitle} · ${c.siteName}`;

  const content = document.getElementById('content');
  content.maxLength = c.maxContent;
  setText('charMax', String(c.maxContent));
  document.getElementById('nickname').maxLength = c.maxNickname;
  if (!c.musicEnabled) document.getElementById('musicField').classList.add('hidden');
}

function toggleLanguage() {
  state.lang = state.lang === 'zh' ? 'en' : 'zh';
  localStorage.setItem('dnyucun_board_lang', state.lang);
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  applyStaticTranslations();
  renderList();
  if (state.modalPostId) renderModal(true);
  if (!document.getElementById('musicSearchResults').classList.contains('hidden')) renderMusicResults();
  renderSelectedTrack();
  updateLoadMore();
}

function setSyncStatus(mode) {
  state.syncMode = mode;
  const pill = document.getElementById('syncPill');
  const text = document.getElementById('syncText');
  if (!pill || !text) return;
  if (mode === 'live') {
    pill.classList.remove('is-polling');
    text.textContent = t('syncLive');
  } else {
    pill.classList.add('is-polling');
    text.textContent = mode === 'connecting' ? t('syncConnecting') : t('syncPolling');
  }
}

/* ---------------- 数据加载与实时同步 ---------------- */

async function loadMessages({ reset = false, append = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  try {
    const params = new URLSearchParams();
    const pageSize = state.config?.pageSize || 12;
    if (append) {
      params.set('limit', String(pageSize));
      const last = state.posts[state.posts.length - 1];
      if (last) params.set('before', String(last.id));
    } else {
      params.set('limit', String(Math.max(state.posts.length, pageSize)));
    }
    if (state.query) params.set('q', state.query);

    const data = await api(`/messages?${params.toString()}`);
    state.posts = append ? state.posts.concat(data.items) : data.items;
    state.hasMore = data.hasMore;
    renderList();
    updateLoadMore();
    updateTotalBadge();
  } catch (err) {
    console.error('[loadMessages]', err);
    toast(err.message);
  } finally {
    state.loading = false;
  }
}

async function loadMyReactions() {
  const ids = [];
  state.posts.forEach((post) => {
    ids.push(post.id);
    (post.replies || []).forEach((reply) => ids.push(reply.id));
  });
  if (!ids.length) return;
  try {
    const data = await api(
      `/reactions?voter=${encodeURIComponent(state.voterId)}&ids=${ids.slice(0, 200).join(',')}`
    );
    state.myReactions = data.reactions || {};
    renderList();
  } catch {
    /* 表态回显失败不影响主流程 */
  }
}

function scheduleRefresh() {
  if (refreshTimer) return;
  refreshTimer = setTimeout(async () => {
    refreshTimer = null;
    // 输入框聚焦时不打断用户
    const active = document.activeElement;
    if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;
    await loadMessages({ reset: true });
    await loadMyReactions();
  }, 400);
}

function startPolling() {
  if (state.pollTimer) return;
  state.pollTimer = setInterval(scheduleRefresh, 5000);
}

function stopPolling() {
  if (state.pollTimer) clearInterval(state.pollTimer);
  state.pollTimer = null;
}

function connectSse() {
  if (typeof window.EventSource === 'undefined') {
    setSyncStatus('polling');
    startPolling();
    return;
  }
  const es = new EventSource('/api/events');
  state.eventSource = es;
  es.addEventListener('ready', () => {
    setSyncStatus('live');
    stopPolling();
  });
  es.addEventListener('change', () => scheduleRefresh());
  es.addEventListener('error', () => {
    setSyncStatus('polling');
    startPolling();
  });
  setSyncStatus('connecting');
}

/* ---------------- 渲染 ---------------- */

function getPlayIcon(isPlaying) {
  if (isPlaying) {
    return `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
      <line class="eq-bar eq-bar-1" x1="5.5" y1="4.5" x2="5.5" y2="15.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <line class="eq-bar eq-bar-2" x1="10" y1="3.5" x2="10" y2="16.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
      <line class="eq-bar eq-bar-3" x1="14.5" y1="5.5" x2="14.5" y2="14.5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }
  return `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
    <path d="M7.4 5.2C6.8 4.85 6 5.28 6 5.98V14.02C6 14.72 6.8 15.15 7.4 14.8L14.45 10.78C15.05 10.43 15.05 9.57 14.45 9.22L7.4 5.2Z"
      stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/>
  </svg>`;
}

function renderMusicCard(msgId, music) {
  if (!music || !music.title) return '';
  const key = `post-${msgId}`;
  const isPlaying = state.currentPlayingKey === key && state.currentAudio && !state.currentAudio.paused;
  const preview = safeHttpUrl(music.previewUrl);
  const cover = safeHttpUrl(music.cover);

  return `
    <div class="music-card">
      <div class="music-card-left">
        <div class="vinyl ${isPlaying ? 'is-spinning' : ''}">
          ${cover ? `<img src="${escapeHtml(cover)}" alt="" loading="lazy">` : '<span>💿</span>'}
        </div>
        <div class="track-meta">
          <div class="music-title">${escapeHtml(music.title)}</div>
          ${music.artist ? `<div class="music-artist">${escapeHtml(music.artist)}</div>` : ''}
        </div>
      </div>
      ${preview
        ? `<button type="button" class="play-btn ${isPlaying ? 'is-playing' : ''}"
             data-action="preview" data-key="${escapeHtml(key)}" data-url="${escapeHtml(preview)}"
             data-title="${escapeHtml(music.title)}" data-artist="${escapeHtml(music.artist || '')}"
             data-cover="${escapeHtml(music.cover || '')}"
             aria-label="${isPlaying ? t('musicPause') : t('musicPreview')}"
             title="${isPlaying ? t('musicPause') : t('musicPreview')}">${getPlayIcon(isPlaying)}</button>`
        : '<span style="font-size:12px">🎵</span>'}
    </div>`;
}

function reactBtn(id, type, count) {
  const active = state.myReactions[id] === type;
  const cls = active ? (type === 'up' ? 'is-active-up' : 'is-active-down') : '';
  const emoji = type === 'up' ? '🙌' : '🙈';
  return `<button type="button" class="react-btn ${cls}" data-action="react" data-id="${id}" data-type="${type}">
    <span class="emo">${emoji}</span>${count > 0 ? `<span class="cnt">${count}</span>` : ''}
  </button>`;
}

function renderCard(post) {
  const anon = isAnon(post.nickname);
  const nickname = anon ? t('anon') : post.nickname;
  const shortId = anon ? getShortId(post.id) : '';
  const avatar = getRandomAvatar(nickname, post.id, anon);
  const content = post.content || '';
  const long = isLongContent(content);
  const replyCount = (post.replies || []).length;

  return `
    <article class="card msg-card">
      <div>
        <div class="msg-head" data-action="card-head" data-id="${post.id}">
          <div class="avatar">${avatar}</div>
          <div class="msg-head-main">
            <div class="msg-nick">${escapeHtml(nickname)}${anon ? `<span class="anon-id">${shortId}</span>` : ''}</div>
            ${content ? `<p class="msg-text ${long ? 'clamp-4' : ''}">${escapeHtml(content)}</p>` : ''}
          </div>
        </div>
        ${renderMusicCard(post.id, post.music)}
        ${long ? `<div class="expand-link"><button type="button" data-action="open" data-id="${post.id}">${t('expandFullText')}</button></div>` : ''}
      </div>
      <div class="msg-card-footer">
        <span class="msg-time">${formatTime(post.created_at)}</span>
        <div class="react-group">
          ${reactBtn(post.id, 'up', post.up_count)}
          ${reactBtn(post.id, 'down', post.down_count)}
          <button type="button" class="react-btn" data-action="open-reply" data-id="${post.id}" title="${t('replyToUser')}">
            <span class="emo">💬</span>${replyCount > 0 ? `<span class="cnt">${replyCount}</span>` : ''}
          </button>
        </div>
      </div>
    </article>`;
}

function renderList() {
  const list = document.getElementById('messageList');
  if (!state.posts.length) {
    list.innerHTML = `<div class="empty-state">${state.query ? '🍃 没有匹配的信号' : t('emptyList')}</div>`;
  } else {
    list.innerHTML = state.posts.map(renderCard).join('');
  }
  if (state.modalPostId) renderModal(true);
}

function updateTotalBadge() {
  setText('totalBadge', state.posts.length ? `(${state.posts.length})` : '');
}

function updateLoadMore() {
  const container = document.getElementById('loadMoreContainer');
  const btn = document.getElementById('loadMoreBtn');
  const text = document.getElementById('loadMoreText');
  if (!state.posts.length) {
    container.classList.add('hidden');
    return;
  }
  container.classList.remove('hidden');
  if (state.hasMore) {
    btn.disabled = false;
    text.textContent = t('loadMore');
  } else {
    btn.disabled = true;
    text.textContent = t('noMore');
  }
}

async function loadMore() {
  if (state.loading || !state.hasMore) return;
  const btn = document.getElementById('loadMoreBtn');
  btn.disabled = true;
  setText('loadMoreText', t('loadingMore'));
  await loadMessages({ append: true });
  updateLoadMore();
}

/* ---------------- 回复树 ---------------- */

function buildReplyTree(replies, rootId) {
  const nodeMap = {};
  const roots = [];
  replies.forEach((r) => { nodeMap[r.id] = { ...r, children: [] }; });
  replies.forEach((r) => {
    const node = nodeMap[r.id];
    if (r.reply_to_id && r.reply_to_id !== rootId && nodeMap[r.reply_to_id]) {
      nodeMap[r.reply_to_id].children.push(node);
    } else {
      roots.push(node);
    }
  });
  return roots;
}

function highlightMentions(content) {
  return escapeHtml(content).replace(/(@[^\s，。！？,.!?;:：]+)/g, '<strong>$1</strong>');
}

function renderTreeNodes(nodes, post, depth) {
  return nodes.map((reply) => {
    const anon = isAnon(reply.nickname);
    const nickname = anon ? t('anon') : reply.nickname;
    const shortId = anon ? getShortId(reply.id) : '';
    const name = anon ? nickname + shortId : nickname;
    const avatar = getRandomAvatar(nickname, reply.id, anon);
    const children = reply.children && reply.children.length
      ? `<div class="reply-children">${renderTreeNodes(reply.children, post, depth + 1)}</div>`
      : '';

    return `
      <div class="reply-node">
        <div class="reply-item">
          <div class="reply-avatar">${avatar}</div>
          <div class="reply-main">
            <div class="reply-meta">
              <span class="reply-nick">${escapeHtml(nickname)}${anon ? `<span class="anon-id">${shortId}</span>` : ''}</span>
              <span class="reply-time">${formatTime(reply.created_at)}</span>
            </div>
            <p class="reply-text">${highlightMentions(reply.content || '')}</p>
            <div class="reply-actions">
              ${reactBtn(reply.id, 'up', reply.up_count)}
              ${reactBtn(reply.id, 'down', reply.down_count)}
              <button type="button" class="react-btn" data-action="reply-to"
                      data-id="${post.id}" data-name="${escapeHtml(name)}" data-reply-id="${reply.id}"
                      title="${t('replyToUser')}"><span class="emo">💬</span></button>
            </div>
          </div>
        </div>
        ${children}
      </div>`;
  }).join('');
}

function renderModal(preserve = false) {
  const post = state.posts.find((p) => p.id === state.modalPostId);
  if (!post) {
    closeModal();
    return;
  }

  let savedNick = '';
  let savedContent = '';
  if (preserve) {
    const n = document.getElementById('modal-reply-nick');
    const c = document.getElementById('modal-reply-content');
    savedNick = n ? n.value : '';
    savedContent = c ? c.value : '';
  }

  const anon = isAnon(post.nickname);
  const nickname = anon ? t('anon') : post.nickname;
  const shortId = anon ? getShortId(post.id) : '';
  const avatar = getRandomAvatar(nickname, post.id, anon);
  const target = state.modalReplyTarget || { name: displayName(post), replyToId: post.id };
  const replies = post.replies || [];
  const tree = buildReplyTree(replies, post.id);

  document.getElementById('modalBody').innerHTML = `
    <div class="modal-head">
      <div class="modal-user">
        <div class="avatar">${avatar}</div>
        <div>
          <div class="modal-nick">${escapeHtml(nickname)}${anon ? `<span class="anon-id">${shortId}</span>` : ''}</div>
          <div class="modal-time">${formatTime(post.created_at)}</div>
        </div>
      </div>
      <button type="button" class="close-btn" data-action="close-modal">${t('closeBtn')}</button>
    </div>

    <div class="modal-body">
      ${post.content ? `<p class="msg-text">${escapeHtml(post.content)}</p>` : ''}
      ${renderMusicCard(post.id, post.music)}
      <div class="modal-reactions">
        ${reactBtn(post.id, 'up', post.up_count)}
        ${reactBtn(post.id, 'down', post.down_count)}
      </div>
    </div>

    <div class="reply-form">
      <div class="reply-target">
        <span>${t('replyToUser')} <strong>@${escapeHtml(target.name)}</strong>：</span>
        ${target.replyToId !== post.id
          ? `<button type="button" class="clear-track" data-action="reply-to" data-id="${post.id}"
               data-name="${escapeHtml(displayName(post))}" data-reply-id="${post.id}">@${escapeHtml(displayName(post))}</button>`
          : ''}
      </div>
      <input type="text" id="modal-reply-nick" placeholder="${t('replyNickPlaceholder')}" maxlength="32">
      <textarea id="modal-reply-content" rows="2" placeholder="${t('replyPlaceholder')}" maxlength="500"></textarea>
      <div class="reply-form-foot">
        <button type="button" class="reply-submit" data-action="submit-reply" data-id="${post.id}">${t('sendReplyBtn')}</button>
      </div>
    </div>

    <div class="replies-title">${t('repliesTitle')} (${replies.length})</div>
    ${tree.length ? renderTreeNodes(tree, post, 0) : `<div class="reply-empty">${t('noRepliesYet')}</div>`}
  `;

  if (preserve) {
    const n = document.getElementById('modal-reply-nick');
    const c = document.getElementById('modal-reply-content');
    if (n) n.value = savedNick;
    if (c) c.value = savedContent;
  }
}

function openModal(postId, focusReply = false, replyTarget = null) {
  const post = state.posts.find((p) => p.id === postId);
  if (!post) return;
  state.modalPostId = postId;
  state.modalReplyTarget = replyTarget || { name: displayName(post), replyToId: postId };
  document.getElementById('modal').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  renderModal();
  if (focusReply) {
    setTimeout(() => document.getElementById('modal-reply-content')?.focus(), 80);
  }
}

function closeModal() {
  document.getElementById('modal').classList.add('hidden');
  document.body.style.overflow = '';
  state.modalPostId = null;
  state.modalReplyTarget = null;
}

/* ---------------- 音乐搜歌 / 试听 ---------------- */

function renderSelectedTrack() {
  const box = document.getElementById('selectedTrackBox');
  const track = state.selectedTrack;
  if (!track) {
    box.classList.add('hidden');
    box.innerHTML = '';
    return;
  }
  const cover = safeHttpUrl(track.cover);
  box.classList.remove('hidden');
  box.innerHTML = `
    <div class="selected-track">
      <div class="track-cover ${cover ? '' : 'track-cover-fallback'}">
        ${cover ? `<img src="${escapeHtml(cover)}" alt="">` : '💿'}
      </div>
      <div class="track-meta">
        <div class="track-title">${t('musicSelectedPrefix')}：${escapeHtml(track.title)}</div>
        <div class="track-artist">${escapeHtml(track.artist || '')}</div>
      </div>
      <button type="button" class="clear-track" data-action="clear-track">✕ ${t('musicClear')}</button>
    </div>`;
}

function renderMusicResults() {
  const box = document.getElementById('musicSearchResults');
  const tracks = state.searchResults;

  if (!tracks.length) {
    box.innerHTML = `<div class="hint">${state.config && state.config.musicEnabled === false ? t('musicDisabled') : t('musicNoResult')}</div>`;
    return;
  }

  box.innerHTML = tracks.map((track, idx) => {
    const key = `search-${idx}`;
    const isPlaying = state.currentPlayingKey === key && state.currentAudio && !state.currentAudio.paused;
    const preview = safeHttpUrl(track.previewUrl);
    return `
      <div class="track-row ${isPlaying ? 'is-playing-row' : ''}"
           data-action="preview" data-key="${escapeHtml(key)}" data-url="${escapeHtml(preview || '')}"
           data-title="${escapeHtml(track.title)}" data-artist="${escapeHtml(track.artist || '')}"
           data-cover="${escapeHtml(track.cover || '')}"
           title="${preview ? t('musicPreview') : t('musicNoPreview')}">
        <div class="track-cover track-cover-fallback" aria-hidden="true">🎵</div>
        <div class="track-meta">
          <div class="track-title">${escapeHtml(track.title)}</div>
          <div class="track-artist">${escapeHtml(track.artist || '')}</div>
        </div>
        <button type="button" class="track-use-btn" data-action="select-track" data-idx="${idx}"
                title="${t('musicUse')}">✓</button>
      </div>`;
  }).join('');
}

/** 手机端悬浮按钮：平滑滚回发布表单并聚焦输入框 */
function focusComposer() {
  const composer = document.querySelector('.composer');
  if (composer) composer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  setTimeout(() => {
    const content = document.getElementById('content');
    if (content) {
      content.focus({ preventScroll: true });
      const end = content.value.length;
      try { content.setSelectionRange(end, end); } catch { /* 部分浏览器不支持 */ }
    }
  }, 450);
}

async function searchMusic() {
  const input = document.getElementById('musicSearchInput');
  const box = document.getElementById('musicSearchResults');
  const btn = document.getElementById('musicSearchBtn');
  const keyword = input.value.trim();
  if (!keyword) {
    input.focus();
    return;
  }
  btn.disabled = true;
  box.classList.remove('hidden');
  box.innerHTML = `<div class="hint">${t('musicSearching')}</div>`;
  try {
    const data = await api(`/music?q=${encodeURIComponent(keyword)}&lang=${state.lang}`);
    state.searchResults = data.tracks || [];
    renderMusicResults();
  } catch (err) {
    box.innerHTML = `<div class="hint">${escapeHtml(err.message)}</div>`;
  } finally {
    btn.disabled = false;
  }
}

function selectTrack(idx) {
  const track = state.searchResults[idx];
  if (!track) return;
  state.selectedTrack = { ...track };
  renderSelectedTrack();
  document.getElementById('musicSearchResults').classList.add('hidden');
}

function clearTrack() {
  state.selectedTrack = null;
  renderSelectedTrack();
}

function syncAudioUI() {
  renderList();
  if (!document.getElementById('musicSearchResults').classList.contains('hidden')) renderMusicResults();
  renderJukebox();
  document.body.classList.toggle(
    'is-music-on',
    !!(state.currentAudio && state.currentPlayingKey && !state.currentAudio.paused)
  );
}

/* ---------------- 全站点唱机小组件 ---------------- */

function renderJukebox() {
  const titleEl = document.getElementById('jukeboxTitle');
  const artistEl = document.getElementById('jukeboxArtist');
  const discEl = document.getElementById('jukeboxDisc');
  const playEl = document.getElementById('jukeboxPlay');
  if (!titleEl || !playEl) return;

  const track = state.currentTrack;
  const playing = !!(state.currentAudio && state.currentPlayingKey && !state.currentAudio.paused);

  titleEl.textContent = track && track.title ? track.title : t('jukeboxIdleTitle');
  artistEl.textContent = track && track.artist ? track.artist : t('jukeboxIdleArtist');
  discEl.classList.toggle('is-spinning', playing);
  playEl.innerHTML = getPlayIcon(playing);
  playEl.setAttribute('aria-label', playing ? t('musicPause') : t('musicPreview'));
  playEl.disabled = !state.currentAudio;
  playEl.classList.toggle('is-playing', playing);
}

function updateJukeboxProgress() {
  const bar = document.getElementById('jukeboxProgress');
  const audio = state.currentAudio;
  if (!bar || !audio) return;
  const duration = audio.duration || 30;
  const pct = Math.min(100, Math.max(0, (audio.currentTime / duration) * 100));
  bar.style.width = `${pct}%`;
}

/* ---- 音频引擎（移动端兼容：iOS Safari / 微信内置浏览器） ----
 * 关键经验：
 * 1. 复用单例 audio 元素换源播放，比每次 new Audio() 成功率高得多（iOS 实测）
 * 2. 千万不要在设置 src 后手动调 load() —— 它会打断进行中的加载，
 *    让紧接着的 play() 以 AbortError 被拒绝（手机弱网下几乎必现）
 * 3. iOS / 微信 X5 内核要求首次播放前先用用户手势"解锁"音频权限
 */
const SILENT_AUDIO_SRC =
  'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
let mobileAudioUnlocked = false;

/** 移除 Netlify 免费套餐边缘注入的「Powered by Netlify」推广徽章/弹窗（隔离 iframe 渲染） */
function initBadgeRemover() {
  const isBadgeNode = (node) => {
    if (node.nodeType !== 1) return false;
    const tag = node.tagName || '';
    const src = (node.getAttribute && node.getAttribute('src')) || '';
    const id = node.id || '';
    const cls = typeof node.className === 'string' ? node.className : '';
    return (
      (tag === 'IFRAME' && /netlify\./i.test(src)) ||
      /^netlify/i.test(tag) ||
      /netlify[-_]?badge|netlify[-_]?hud|netlify[-_]?cta/i.test(`${id} ${cls}`)
    );
  };
  const sweep = (root) => {
    if (!root.querySelectorAll) return;
    root.querySelectorAll('iframe[src*="netlify."], [id*="netlify" i], [class*="netlify-badge" i], [class*="netlify-hud" i]')
      .forEach((el) => el.remove());
  };
  sweep(document);
  new MutationObserver((mutations) => {
    for (const m of mutations) {
      m.addedNodes.forEach((n) => {
        if (isBadgeNode(n)) n.remove();
        else if (n.nodeType === 1) sweep(n);
      });
    }
  }).observe(document.documentElement, { childList: true, subtree: true });
}

function initMobileAudioUnlock() {
  const unlock = () => {
    if (mobileAudioUnlocked) return;
    const silent = new Audio(SILENT_AUDIO_SRC);
    silent.volume = 0;
    const done = () => { mobileAudioUnlocked = true; };
    silent.addEventListener('ended', done, { once: true });
    silent.play().then(done).catch(() => { /* 解锁失败不影响后续手势内播放 */ });
  };
  document.addEventListener('touchstart', unlock, { passive: true });
  document.addEventListener('click', unlock);
  // 微信 Android X5 内核：WeixinJSBridgeReady 之后音频能力才可用
  if (/MicroMessenger/i.test(navigator.userAgent)) {
    document.addEventListener('WeixinJSBridgeReady', unlock, false);
  }
}

function ensureAudioElement() {
  if (state.currentAudio) return state.currentAudio;
  const audio = new Audio();
  audio.preload = 'auto';
  audio.setAttribute('playsinline', '');
  audio.setAttribute('webkit-playsinline', '');
  document.body.appendChild(audio);
  audio.addEventListener('play', syncAudioUI);
  audio.addEventListener('pause', syncAudioUI);
  // 播完保留 currentTrack / key：点唱机可以原地重播
  audio.addEventListener('ended', () => syncAudioUI());
  audio.addEventListener('timeupdate', updateJukeboxProgress);
  state.currentAudio = audio;
  return audio;
}

function playCurrent() {
  const audio = state.currentAudio;
  if (!audio) return;
  const attempt = audio.play();
  if (attempt && typeof attempt.catch === 'function') {
    attempt.catch((err) => {
      if (err && err.name === 'NotAllowedError') {
        // 被自动播放策略拦截：不清 key，引导用户再点一次即可恢复
        toast(t('musicTapAgain'));
      } else {
        toast(t('musicPlayFail'));
        state.currentPlayingKey = null;
        syncAudioUI();
      }
    });
  }
}

function toggleAudio(key, url, meta) {
  const safe = safeHttpUrl(url);
  if (!safe) {
    toast(t('musicNoPreview'));
    return;
  }

  if (state.currentPlayingKey === key && state.currentAudio) {
    if (state.currentAudio.paused) playCurrent();
    else state.currentAudio.pause();
    syncAudioUI();
    return;
  }

  const audio = ensureAudioElement();
  audio.pause();
  // 复用同一元素换源；不手动 load()，play() 会接管加载流程
  audio.src = safe;
  state.currentPlayingKey = key;
  state.currentTrack = meta || state.currentTrack || { title: '', artist: '' };
  playCurrent();
  syncAudioUI();
}

/* ---------------- 行为 ---------------- */

async function submitMessage() {
  const nickname = document.getElementById('nickname').value.trim();
  const content = document.getElementById('content').value.trim();
  const music = state.selectedTrack
    ? {
        title: state.selectedTrack.title,
        artist: state.selectedTrack.artist || '',
        cover: state.selectedTrack.cover || '',
        previewUrl: state.selectedTrack.previewUrl || '',
      }
    : null;

  if (!content && !music) {
    toast(t('contentEmpty'));
    return;
  }

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  setText('sendBtnText', t('sendingBtn'));
  try {
    await api('/messages', {
      method: 'POST',
      body: JSON.stringify({ nickname, content, music }),
    });
    document.getElementById('content').value = '';
    document.getElementById('musicSearchInput').value = '';
    document.getElementById('musicSearchResults').classList.add('hidden');
    state.searchResults = [];
    clearTrack();
    updateCharCount();
    await loadMessages({ reset: true });
    toast(t('sendSuccess'));
  } catch (err) {
    toast(err.message);
  } finally {
    btn.disabled = false;
    setText('sendBtnText', t('sendBtn'));
  }
}

async function submitReply(postId) {
  const nickEl = document.getElementById('modal-reply-nick');
  const contentEl = document.getElementById('modal-reply-content');
  if (!nickEl || !contentEl) return;
  const content = contentEl.value.trim();
  if (!content) {
    toast(t('replyEmpty'));
    return;
  }

  const post = state.posts.find((p) => p.id === postId);
  const target = state.modalReplyTarget || {
    name: post ? displayName(post) : t('anon'),
    replyToId: postId,
  };
  const finalContent = target.replyToId !== postId
    ? `${t('replyPrefix')} @${target.name} : ${content}`
    : content;
  const btn = document.querySelector('.reply-submit');
  if (btn) btn.disabled = true;

  try {
    await api(`/messages/${postId}/replies`, {
      method: 'POST',
      body: JSON.stringify({ nickname: nickEl.value.trim(), content: finalContent, replyToId: target.replyToId }),
    });
    await loadMessages({ reset: true });
    renderModal();
    toast(t('replySuccess'));
  } catch (err) {
    toast(err.message);
  } finally {
    if (btn) btn.disabled = false;
  }
}

function updateLocalCounts(id, up, down) {
  for (const post of state.posts) {
    if (post.id === id) {
      post.up_count = up;
      post.down_count = down;
      return;
    }
    for (const reply of post.replies || []) {
      if (reply.id === id) {
        reply.up_count = up;
        reply.down_count = down;
        return;
      }
    }
  }
}

async function handleReaction(id, type) {
  try {
    const result = await api(`/messages/${id}/reactions`, {
      method: 'POST',
      body: JSON.stringify({ voterId: state.voterId, type }),
    });
    updateLocalCounts(id, result.up_count, result.down_count);
    if (result.myReaction) state.myReactions[id] = result.myReaction;
    else delete state.myReactions[id];
    renderList();
  } catch (err) {
    toast(err.message);
  }
}

/* ---------------- 管理员登录 / 删除 ---------------- */

const ADMIN_TOKEN_KEY = 'dnyucun_board_admin_token';

/** 连点卡片 5 次触发删除：已登录直接进入确认，否则先验证暗号 */
function handleFiveClicks(id) {
  if (state.config && state.config.adminEnabled === false) return;
  const now = Date.now();
  const rec = state.clickTracker[id] || { count: 0, last: 0 };
  rec.count = now - rec.last > 2000 ? 1 : rec.count + 1;
  rec.last = now;
  state.clickTracker[id] = rec;
  if (rec.count >= 5) {
    rec.count = 0;
    state.adminTargetId = id;
    openAdminModal('delete');
  }
}

function updateAdminButton() {
  const btn = document.getElementById('adminLoginBtn');
  if (btn) btn.textContent = state.adminToken ? '🔓' : '🔑';
}

function restoreAdminSession() {
  try {
    state.adminToken = localStorage.getItem(ADMIN_TOKEN_KEY);
  } catch { /* 隐私模式 */ }
  updateAdminButton();
}

function openAdminModal(mode) {
  if (state.config && state.config.adminEnabled === false) {
    toast(t('loginFailed'));
    return;
  }
  state.adminMode = mode;
  state.adminTargetId = null;

  const input = document.getElementById('adminTokenInput');
  const confirmBtn = document.getElementById('adminConfirmText');

  if (mode === 'login') {
    setText('adminTitle', t('loginTitle'));
    setText('adminDesc', t('loginDesc'));
    setText('adminCancelText', t('adminCancel'));
    setText('adminConfirmText', t('loginConfirm'));
    setPlaceholder('adminTokenInput', t('adminTokenPlaceholder'));
    input.classList.remove('hidden');
    input.value = '';
    confirmBtn.classList.remove('danger-btn');
    confirmBtn.classList.add('primary-btn');
  } else if (mode === 'logout') {
    setText('adminTitle', t('logoutTitle'));
    setText('adminDesc', t('logoutDesc'));
    setText('adminCancelText', t('adminCancel'));
    setText('adminConfirmText', t('logoutConfirm'));
    input.classList.add('hidden');
    confirmBtn.classList.remove('danger-btn');
    confirmBtn.classList.add('primary-btn');
  } else {
    setText('adminTitle', t('adminTitle'));
    setText('adminDesc', t('adminDesc'));
    setText('adminCancelText', t('adminCancel'));
    setText('adminConfirmText', t('adminConfirm'));
    if (state.adminToken) {
      input.classList.add('hidden');
      input.value = '';
    } else {
      input.classList.remove('hidden');
      input.value = '';
      setPlaceholder('adminTokenInput', t('adminTokenPlaceholder'));
    }
    confirmBtn.classList.add('danger-btn');
    confirmBtn.classList.remove('primary-btn');
  }

  document.getElementById('adminModal').classList.remove('hidden');
  if (!input.classList.contains('hidden')) {
    setTimeout(() => input.focus(), 60);
  }
}

function closeAdminModal() {
  document.getElementById('adminModal').classList.add('hidden');
  state.adminTargetId = null;
}

async function verifyAdminToken(token) {
  try {
    await api('/admin/verify', {
      method: 'POST',
      headers: { 'x-admin-token': token },
    });
    return true;
  } catch (err) {
    return false;
  }
}

async function confirmAdminAction() {
  const mode = state.adminMode;

  if (mode === 'logout') {
    state.adminToken = null;
    try { localStorage.removeItem(ADMIN_TOKEN_KEY); } catch { /* ignore */ }
    updateAdminButton();
    closeAdminModal();
    toast(t('loggedOut'));
    return;
  }

  const input = document.getElementById('adminTokenInput');
  const token = state.adminToken || input.value.trim();
  if (!token) {
    toast(t('adminEmpty'));
    return;
  }

  // 登录模式或未记住暗号时，先验证
  if (mode === 'login' || !state.adminToken) {
    const ok = await verifyAdminToken(token);
    if (!ok) {
      toast(t('loginFailed'));
      input.value = '';
      if (mode === 'login') setTimeout(() => input.focus(), 60);
      return;
    }
    state.adminToken = token;
    try { localStorage.setItem(ADMIN_TOKEN_KEY, token); } catch { /* ignore */ }
    updateAdminButton();
  }

  if (mode === 'login') {
    closeAdminModal();
    toast(t('loginSuccess'));
    return;
  }

  // delete 模式
  try {
    await api(`/messages/${state.adminTargetId}`, {
      method: 'DELETE',
      headers: { 'x-admin-token': token },
    });
    closeAdminModal();
    closeModal();
    await loadMessages({ reset: true });
    toast(t('deleteSuccess'));
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      state.adminToken = null;
      try { localStorage.removeItem(ADMIN_TOKEN_KEY); } catch { /* ignore */ }
      updateAdminButton();
    }
    toast(err.message);
  }
}

function updateCharCount() {
  const content = document.getElementById('content');
  const max = state.config?.maxContent || 2000;
  setText('charCount', String(content.value.length));
  const counter = document.querySelector('.counter');
  if (counter) counter.classList.toggle('is-over', content.value.length > max);
}

/* ---------------- 事件绑定 ---------------- */

function bindEvents() {
  document.addEventListener('click', (event) => {
    const el = event.target.closest('[data-action]');
    if (!el) return;
    const { action, id, type, idx, key, url, name } = el.dataset;

    switch (action) {
      case 'toggle-lang': toggleLanguage(); break;
      case 'toggle-theme': toggleTheme(); break;
      case 'submit-message': submitMessage(); break;
      case 'mobile-compose': focusComposer(); break;
      case 'search-music': searchMusic(); break;
      case 'select-track': selectTrack(Number(idx)); break;
      case 'clear-track': clearTrack(); break;
      case 'preview':
        toggleAudio(key, url, {
          title: el.dataset.title || '',
          artist: el.dataset.artist || '',
          cover: el.dataset.cover || '',
        });
        break;
      case 'jukebox-toggle': {
        if (state.currentAudio && state.currentPlayingKey) {
          if (state.currentAudio.paused) state.currentAudio.play().catch(() => {});
          else state.currentAudio.pause();
          syncAudioUI();
        }
        break;
      }
      case 'load-more': loadMore(); break;
      case 'open': openModal(Number(id)); break;
      case 'open-reply': openModal(Number(id), true); break;
      case 'react': handleReaction(Number(id), type); break;
      case 'card-head': handleFiveClicks(Number(id)); break;
      case 'close-modal': closeModal(); break;
      case 'reply-to':
        state.modalReplyTarget = { name, replyToId: Number(el.dataset.replyId) };
        renderModal(true);
        setTimeout(() => document.getElementById('modal-reply-content')?.focus(), 60);
        break;
      case 'submit-reply': submitReply(Number(id)); break;
      case 'admin-cancel': closeAdminModal(); break;
      case 'admin-confirm': confirmAdminAction(); break;
      case 'admin-login': openAdminModal(state.adminToken ? 'logout' : 'login'); break;
      default: break;
    }
  });

  document.getElementById('content').addEventListener('input', updateCharCount);

  document.getElementById('content').addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      submitMessage();
    }
  });

  document.getElementById('musicSearchInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      searchMusic();
    }
  });

  document.getElementById('messageSearch').addEventListener('input', (e) => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.query = e.target.value.trim();
      loadMessages({ reset: true });
    }, 300);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!document.getElementById('adminModal').classList.contains('hidden')) closeAdminModal();
    else if (state.modalPostId) closeModal();
  });

  document.getElementById('adminTokenInput').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      confirmAdminAction();
    }
  });
}

/* ---------------- 启动 ---------------- */

async function init() {
  initTheme();
  initMobileAudioUnlock();
  initBadgeRemover();
  document.documentElement.lang = state.lang === 'zh' ? 'zh-CN' : 'en';
  applyStaticTranslations();
  bindEvents();
  restoreAdminSession();
  renderJukebox();

  try {
    state.config = await api('/config');
    applySiteConfig();
  } catch (err) {
    console.warn('[init] 站点配置读取失败，使用默认配置:', err.message);
  }

  await loadMessages({ reset: true });
  await loadMyReactions();
  connectSse();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
