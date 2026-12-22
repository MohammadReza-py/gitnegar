'use strict';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const ICONS = {
  branch: '<line x1="6" x2="6" y1="3" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
  commit: '<circle cx="12" cy="12" r="3"/><path d="M3 12h6M15 12h6"/>',
  cloudUpload: '<path d="M12 13v8"/><path d="m8 17 4-4 4 4"/><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/>',
  cloudDownload: '<path d="M12 13v8"/><path d="m8 17 4 4 4-4"/><path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/>',
  cloudCheck: '<path d="M4 14.899A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.5 8.242"/><path d="m9 16.5 2 2 4-4"/>',
  cloud: '<path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z"/>',
  refresh: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M3 21v-5h5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  alertTriangle: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4M12 17h.01"/>',
  alertCircle: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4M12 8h.01"/>',
  sparkles: '<path d="m12 3-1.9 5.8a2 2 0 0 1-1.3 1.3L3 12l5.8 1.9a2 2 0 0 1 1.3 1.3L12 21l1.9-5.8a2 2 0 0 1 1.3-1.3L21 12l-5.8-1.9a2 2 0 0 1-1.3-1.3Z"/><path d="M5 3v4M3 5h4M19 17v4M17 19h4"/>',
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  folderOpen: '<path d="m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2"/>',
  folderPlus: '<path d="M12 10v6M9 13h6"/><path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  fileText: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>',
  history: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronLeft: '<path d="m15 18-6-6 6-6"/>',
  copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6"/>',
  tag: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".8" fill="currentColor"/>',
  shield: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>',
  power: '<path d="M12 2v10"/><path d="M18.4 6.6a9 9 0 1 1-12.77.04"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  dot: '<circle cx="12" cy="12" r="8"/>',
};

const FA_NUM = new Intl.NumberFormat('fa-IR');
const RTF = new Intl.RelativeTimeFormat('fa-IR', { numeric: 'auto' });
const CLOCK_FMT = new Intl.DateTimeFormat('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
const DATE_FMT = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeStyle: 'short' });
const ESC_MAP = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

const ACTION_ERROR_TITLES = {
  commit: 'ثبت کامیت انجام نشد',
  pull: 'دریافت تغییرات ناموفق بود',
  push: 'ارسال به ریموت ناموفق بود',
  fetch: 'واکشی از ریموت ناموفق بود',
  checkout: 'فعال‌سازی شاخه انجام نشد',
  stage: 'استیج فایل انجام نشد',
  unstage: 'خارج کردن فایل از استیج انجام نشد',
  stageAll: 'استیج همهٔ فایل‌ها انجام نشد',
  unstageAll: 'خارج کردن همهٔ فایل‌ها از استیج انجام نشد',
};

const REPO_TONES = ['mint', 'amber', 'sky', 'violet', 'rose'];
const AVATAR_TONES = ['av-0', 'av-1', 'av-2', 'av-3', 'av-4'];
const STATUS_CLASS = { M: 'st-mod', A: 'st-add', D: 'st-del', R: 'st-ren', C: 'st-copy', T: 'st-mod', '?': 'st-new', '!': 'st-conflict' };
const FLAG_LABELS = {
  merging: 'ادغام (Merge) در جریان است؛ پس از رفع تعارض‌ها فایل‌ها را استیج و کامیت کن.',
  rebasing: 'ریبیس (Rebase) در جریان است؛ تعارض‌ها را حل کن و سپس ادامه بده.',
  'cherry-picking': 'انتخاب کامیت (Cherry-pick) در جریان است؛ تعارض‌ها را بررسی کن.',
  reverting: 'بازگردانی کامیت (Revert) در جریان است؛ تغییرات را کامل کن.',
  bisecting: 'عملیات Bisect در جریان است؛ وضعیت مخزن موقت است.',
};

const state = {
  repos: [],
  activeRepo: null,
  snapshot: null,
  activeError: null,
  bootError: null,
  gitVersion: '',
  app: null,
  desktop: false,
  booting: true,
  loading: false,
  refreshing: false,
  switchingBranch: false,
  progress: false,
  busy: null,
  pendingFiles: new Set(),
  drafts: new Map(),
  changeFilter: 'all',
  remoteOpen: false,
  autoRefresh: readAutoRefresh(),
  theme: readTheme(),
  connectionLost: false,
  lastUpdatedAt: null,
  selectedRef: null,
  animateNextRender: true,
  requestSeq: 0,
  sheet: null,
  sheetToken: 0,
  modalBusy: false,
  confirmHandler: null,
  clientId: randomId(),
};

const scrollPositions = new Map();

function randomId() {
  try {
    if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  } catch (error) {
    /* ignore */
  }
  return `c-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function readAutoRefresh() {
  try {
    const value = localStorage.getItem('gitnegar.autoRefresh');
    return value === null ? true : value === '1';
  } catch (error) {
    return true;
  }
}

function readTheme() {
  try {
    return localStorage.getItem('gitnegar.theme') === 'light' ? 'light' : 'dark';
  } catch (error) {
    return 'dark';
  }
}

function esc(value) {
  return String(value === null || value === undefined ? '' : value).replace(/[&<>"']/g, (character) => ESC_MAP[character]);
}

function icon(name, extraClass = '') {
  const body = ICONS[name] || ICONS.dot;
  return `<svg class="icon ${extraClass}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
}

function faNum(value) {
  const number = Number(value);
  return Number.isFinite(number) ? FA_NUM.format(number) : '۰';
}

function relativeTime(iso) {
  const timestamp = Date.parse(iso);
  if (!Number.isFinite(timestamp)) return '—';
  const diff = timestamp - Date.now();
  const abs = Math.abs(diff);
  if (abs < 45000) return 'همین حالا';
  if (abs < 3600000) return RTF.format(Math.round(diff / 60000), 'minute');
  if (abs < 86400000) return RTF.format(Math.round(diff / 3600000), 'hour');
  if (abs < 604800000) return RTF.format(Math.round(diff / 86400000), 'day');
  if (abs < 2592000000) return RTF.format(Math.round(diff / 604800000), 'week');
  if (abs < 31536000000) return RTF.format(Math.round(diff / 2592000000), 'month');
  return RTF.format(Math.round(diff / 31536000000), 'year');
}

function exactDate(iso) {
  const timestamp = Date.parse(iso);
  return Number.isFinite(timestamp) ? DATE_FMT.format(new Date(timestamp)) : '—';
}

function clockTime(date) {
  return date instanceof Date && !Number.isNaN(date.getTime()) ? CLOCK_FMT.format(date) : '';
}

function pathKey(value) {
  return String(value || '').replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
}

function sameRepoPath(left, right) {
  return Boolean(left && right) && pathKey(left) === pathKey(right);
}

function baseName(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/').replace(/\/+$/, '');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? normalized : normalized.slice(index + 1);
}

function dirName(filePath) {
  const normalized = String(filePath || '').replace(/\\/g, '/');
  const index = normalized.lastIndexOf('/');
  return index === -1 ? '' : normalized.slice(0, index);
}

function hashString(value) {
  let hash = 0;
  const text = String(value || '');
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function initialOf(name) {
  const text = String(name || '').trim();
  return text ? Array.from(text)[0].toUpperCase() : '؟';
}

function avatarTone(name) {
  return AVATAR_TONES[hashString(name) % AVATAR_TONES.length];
}

function repoTone(name) {
  return REPO_TONES[hashString(name) % REPO_TONES.length];
}

function draftKeyFor(repoPath, ref) {
  return `${pathKey(repoPath)}::${ref || ''}`;
}

function currentDraftKey() {
  return draftKeyFor(state.activeRepo, state.selectedRef);
}

function isBusy(type, file = null) {
  if (!state.busy || state.busy.type !== type) return false;
  return file === null ? true : state.busy.file === file;
}

async function api(url, options = {}) {
  const method = options.method || 'GET';
  const init = { method, headers: {} };
  if (options.body !== undefined) {
    init.headers['Content-Type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  if (method !== 'GET') init.headers['X-Gitnegar'] = '1';
  let response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    const networkError = new Error('ارتباط با سرور گیت‌نگر برقرار نشد. مطمئن شو برنامه هنوز باز است.');
    networkError.network = true;
    throw networkError;
  }
  let data = null;
  try {
    data = await response.json();
  } catch (error) {
    data = null;
  }
  if (!response.ok) {
    const apiError = new Error((data && data.error) || 'پاسخ نامعتبری از سرور دریافت شد.');
    apiError.detail = (data && data.detail) || '';
    apiError.status = response.status;
    throw apiError;
  }
  return data || {};
}

function toast({ type = 'success', title = '', message = '', detail = '', duration = 0 }) {
  const root = $('#toastRoot');
  if (!root) return;
  while (root.children.length >= 4) root.firstElementChild.remove();
  const iconName = type === 'error' ? 'alertTriangle' : type === 'info' ? 'info' : 'check';
  const node = document.createElement('div');
  node.className = `toast is-${type}`;
  node.setAttribute('role', type === 'error' ? 'alert' : 'status');
  const hasDetail = Boolean(detail && String(detail).trim());
  node.innerHTML = `
    <span class="toast-icon">${icon(iconName)}</span>
    <div class="toast-content">
      <div class="toast-title">${esc(title)}</div>
      ${message ? `<div class="toast-message">${esc(message)}</div>` : ''}
      ${hasDetail ? `<details class="toast-detail"><summary>جزئیات فنی</summary><pre>${esc(detail)}</pre></details>` : ''}
    </div>
    <button type="button" class="toast-close" aria-label="بستن اعلان">${icon('x')}</button>
  `;
  root.appendChild(node);
  const remove = () => {
    if (!node.isConnected || node.classList.contains('is-leaving')) return;
    node.classList.add('is-leaving');
    setTimeout(() => node.remove(), 240);
  };
  $('.toast-close', node).addEventListener('click', remove);
  setTimeout(remove, duration || (type === 'error' ? (hasDetail ? 12000 : 9000) : 4800));
}

function toastApiError(error, title = 'خطایی رخ داد') {
  toast({
    type: 'error',
    title,
    message: (error && error.message) || 'خطای نامشخصی رخ داد.',
    detail: (error && error.detail) || '',
  });
}

function applyThemeUI() {
  document.documentElement.dataset.theme = state.theme;
  $$('.theme-option').forEach((button) => {
    const active = button.dataset.setTheme === state.theme;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
}

function setTheme(theme) {
  state.theme = theme === 'light' ? 'light' : 'dark';
  try {
    localStorage.setItem('gitnegar.theme', state.theme);
  } catch (error) {
    /* ignore */
  }
  applyThemeUI();
}

function openSidebar() {
  $('#sidebar')?.classList.add('is-open');
  $('#sidebarScrim')?.classList.add('is-open');
}

function closeSidebar() {
  $('#sidebar')?.classList.remove('is-open');
  $('#sidebarScrim')?.classList.remove('is-open');
}

function syncBodyLock() {
  const locked = Boolean(state.sheet) || Boolean($('#modalRoot')?.children.length);
  document.body.classList.toggle('no-scroll', locked);
}

function renderSidebar() {
  const count = $('#repoCount');
  if (count) count.textContent = faNum(state.repos.length);
  const list = $('#repoList');
  if (list) {
    if (!state.repos.length) {
      list.innerHTML = '<div class="repo-empty">هنوز مخزنی اضافه نکردی.<br>از دکمهٔ + بالا شروع کن.</div>';
    } else {
      list.innerHTML = state.repos
        .map((repo) => {
          const active = state.activeRepo && sameRepoPath(repo.path, state.activeRepo);
          return `
            <div class="repo-item ${active ? 'is-active' : ''}">
              <button type="button" class="repo-open" data-action="activate-repo" data-path="${esc(repo.path)}" title="${esc(repo.path)}">
                <span class="repo-badge tone-${repoTone(repo.name)}">${esc(initialOf(repo.name))}</span>
                <span class="repo-meta">
                  <span class="repo-name">${esc(repo.name)}</span>
                  <span class="repo-path" dir="ltr">${esc(repo.path)}</span>
                </span>
              </button>
              <button type="button" class="repo-remove" data-action="remove-repo" data-path="${esc(repo.path)}" title="حذف از فهرست" aria-label="حذف ${esc(repo.name)} از فهرست">
                ${icon('trash')}
              </button>
            </div>
          `;
        })
        .join('');
    }
  }
  const versionLabel = $('#gitVersionLabel');
  if (versionLabel) versionLabel.textContent = state.gitVersion ? `موتور Git · ${state.gitVersion}` : 'موتور Git · آماده';
  const quitButton = $('#quitBtn');
  if (quitButton) quitButton.hidden = !state.desktop;
}

function statusStamp() {
  if (state.bootError) return { text: 'سرور در دسترس نیست', cls: 'is-error' };
  if (state.connectionLost) return { text: 'ارتباط قطع شد', cls: 'is-error' };
  if (state.loading) return { text: 'در حال خواندن مخزن…', cls: 'is-warn' };
  if (state.busy) return { text: 'در حال اجرای عملیات…', cls: 'is-warn' };
  if (state.switchingBranch) return { text: 'در حال خواندن شاخه…', cls: 'is-warn' };
  if (state.activeError) return { text: 'خطا در خواندن مخزن', cls: 'is-error' };
  if (state.lastUpdatedAt) return { text: `همگام تا ${clockTime(state.lastUpdatedAt)}`, cls: '' };
  return { text: 'آماده', cls: '' };
}

function renderTopbar() {
  const snapshot = state.snapshot;
  const activeEntry = state.repos.find((repo) => state.activeRepo && sameRepoPath(repo.path, state.activeRepo));
  const repoName = snapshot ? snapshot.repo.name : activeEntry ? activeEntry.name : state.activeRepo ? baseName(state.activeRepo) : '';
  const crumbRepo = $('#crumbRepo');
  if (crumbRepo) crumbRepo.textContent = repoName || 'بدون مخزن';

  const crumbBranch = $('#crumbBranch');
  if (crumbBranch) {
    if (snapshot && snapshot.selected && !state.loading) {
      crumbBranch.hidden = false;
      crumbBranch.innerHTML = `${icon('branch')}<span dir="auto">${esc(snapshot.selected.name)}</span>`;
    } else {
      crumbBranch.hidden = true;
      crumbBranch.innerHTML = '';
    }
  }

  const stamp = statusStamp();
  const stampEl = $('#syncStamp');
  if (stampEl) {
    stampEl.classList.toggle('is-warn', stamp.cls === 'is-warn');
    stampEl.classList.toggle('is-error', stamp.cls === 'is-error');
  }
  const stampText = $('#syncStampText');
  if (stampText) stampText.textContent = stamp.text;

  const autoToggle = $('#autoRefreshToggle');
  if (autoToggle) autoToggle.checked = state.autoRefresh;

  const refreshBtn = $('#refreshBtn');
  if (refreshBtn) {
    const working = state.loading || state.refreshing || state.switchingBranch;
    refreshBtn.disabled = working || Boolean(state.busy);
    refreshBtn.classList.toggle('is-busy', working);
    $('#refreshIcon')?.classList.toggle('is-spinning', working);
  }

  $('#topProgress')?.classList.toggle('is-active', Boolean(state.loading || state.refreshing || state.progress || state.switchingBranch));

  document.title = snapshot && snapshot.selected ? `${snapshot.selected.name} · ${snapshot.repo.name} | گیت‌نگر` : 'گیت‌نگر | داشبورد گیت';
}

function saveScrollPositions() {
  $$('#view [data-scroll-key]').forEach((element) => {
    scrollPositions.set(element.dataset.scrollKey, element.scrollTop);
  });
}

function restoreScrollPositions() {
  $$('#view [data-scroll-key]').forEach((element) => {
    const saved = scrollPositions.get(element.dataset.scrollKey);
    if (typeof saved === 'number') element.scrollTop = saved;
  });
}

function renderAll() {
  renderSidebar();
  renderTopbar();
  renderView();
}

function renderView() {
  const view = $('#view');
  if (!view) return;
  saveScrollPositions();
  let html;
  if (state.booting || state.loading) html = skeletonHTML();
  else if (state.bootError) html = bootErrorHTML(state.bootError);
  else if (state.activeError && !state.snapshot) html = repoErrorHTML(state.activeError);
  else if (!state.snapshot) html = onboardingHTML();
  else html = dashboardHTML(state.snapshot);

  const animate = state.animateNextRender;
  view.classList.remove('animate-in');
  view.innerHTML = html;
  if (animate) {
    void view.offsetWidth;
    view.classList.add('animate-in');
    state.animateNextRender = false;
  }
  restoreScrollPositions();
  autoGrowComposer();
}

function errorStateHTML({ iconName = 'alertTriangle', title, message, detail = '', actions = '' }) {
  return `
    <section class="state-card">
      <div class="state-icon">${icon(iconName)}</div>
      <h2>${esc(title)}</h2>
      <p>${esc(message)}</p>
      ${detail ? `<pre class="state-detail">${esc(detail)}</pre>` : ''}
      <div class="state-actions">${actions}</div>
    </section>
  `;
}

function bootErrorHTML(error) {
  return errorStateHTML({
    title: 'ارتباط با سرور گیت‌نگر برقرار نشد',
    message: (error && error.message) || 'سرور محلی پاسخ نمی‌دهد.',
    detail: (error && error.detail) || '',
    actions: `<button type="button" class="btn btn-primary" data-action="retry-boot">${icon('refresh')}<span>تلاش دوباره</span></button>`,
  });
}

function repoErrorHTML(error) {
  const path = state.activeRepo || '';
  return errorStateHTML({
    title: 'دسترسی به این مخزن ممکن نشد',
    message: (error && error.message) || 'خواندن وضعیت مخزن ممکن نشد.',
    detail: (error && error.detail) || '',
    actions: `
      <button type="button" class="btn btn-primary" data-action="refresh">${icon('refresh')}<span>تلاش دوباره</span></button>
      ${path ? `<button type="button" class="btn btn-ghost" data-action="remove-repo" data-path="${esc(path)}">${icon('trash')}<span>حذف از فهرست</span></button>` : ''}
      <button type="button" class="btn btn-ghost" data-action="open-add-modal">${icon('plus')}<span>افزودن مخزن دیگر</span></button>
    `,
  });
}

function connectEvents() {
  if (!('EventSource' in window)) return;
  try {
    const source = new EventSource(`/api/events?client=${encodeURIComponent(state.clientId)}`);
    source.onerror = () => {
      /* the browser reconnects automatically */
    };
  } catch (error) {
    /* ignore */
  }
}
