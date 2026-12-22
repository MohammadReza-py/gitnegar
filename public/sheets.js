'use strict';

const MODE_LABELS = {
  staged: 'استیج‌شده',
  unstaged: 'تغییرات کارگاه',
  all: 'استیج + کارگاه',
  untracked: 'فایل جدید',
};

function sheetLoadingHTML() {
  return '<div class="sheet-loading"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>';
}

function sheetEmptyHTML(iconName, title, text) {
  return `<div class="sheet-empty"><span class="empty-icon">${icon(iconName)}</span><b>${esc(title)}</b><p>${esc(text)}</p></div>`;
}

function sheetErrorHTML(error) {
  return `
    <div class="sheet-empty">
      <span class="empty-icon">${icon('alertTriangle')}</span>
      <b>خواندن اطلاعات ممکن نشد</b>
      <p>${esc((error && error.message) || 'خطای نامشخصی رخ داد.')}</p>
      ${error && error.detail ? `<pre class="state-detail" style="width:100%;text-align:left;margin-top:8px">${esc(error.detail)}</pre>` : ''}
      <button type="button" class="btn btn-soft btn-sm" data-action="retry-sheet" style="margin-top:10px">${icon('refresh')}<span>تلاش دوباره</span></button>
    </div>
  `;
}

function parseDiffTitle(line) {
  if (line.startsWith('diff --git ')) {
    const rest = line.slice('diff --git '.length);
    const quoted = rest.match(/^"((?:[^"\\]|\\.)*)" "((?:[^"\\]|\\.)*)"$/);
    if (quoted) return quoted[2].replace(/^b\//, '').replace(/\\(.)/g, '$1');
    const index = rest.lastIndexOf(' b/');
    if (index !== -1) return rest.slice(index + 3).replace(/^"|"$/g, '');
    return rest;
  }
  return line.replace(/^diff --(?:cc|combined)\s+/, '');
}

function renderPatch(patch) {
  const lines = String(patch || '').replace(/\r\n/g, '\n').split('\n');
  const sections = [];
  let current = null;
  let added = 0;
  let deleted = 0;

  const startSection = (title) => {
    current = { title: title || 'فایل', rows: [], oldLine: 0, newLine: 0, inHunk: false };
    sections.push(current);
  };

  for (const line of lines) {
    if (line.startsWith('diff --git ') || line.startsWith('diff --cc ') || line.startsWith('diff --combined ')) {
      startSection(parseDiffTitle(line));
      continue;
    }
    if (!current) {
      if (!line.trim()) continue;
      startSection('تغییرات');
    }
    if (line.startsWith('@@')) {
      const match = line.match(/^@@+ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@+/);
      if (match) {
        current.oldLine = Number(match[1]);
        current.newLine = Number(match[2]);
        current.inHunk = true;
      }
      current.rows.push({ type: 'hunk', text: line });
      continue;
    }
    if (!current.inHunk) {
      if (line.startsWith('Binary files') || line.startsWith('GIT binary patch')) {
        current.rows.push({ type: 'meta', text: line });
      }
      continue;
    }
    if (line.startsWith('+')) {
      current.newLine += 1;
      added += 1;
      current.rows.push({ type: 'add', oldNo: '', newNo: current.newLine, sign: '+', text: line.slice(1) });
      continue;
    }
    if (line.startsWith('-')) {
      current.oldLine += 1;
      deleted += 1;
      current.rows.push({ type: 'del', oldNo: current.oldLine, newNo: '', sign: '−', text: line.slice(1) });
      continue;
    }
    if (line.startsWith(' ')) {
      current.oldLine += 1;
      current.newLine += 1;
      current.rows.push({ type: 'context', oldNo: current.oldLine, newNo: current.newLine, sign: ' ', text: line.slice(1) });
      continue;
    }
    if (line.startsWith('\\')) {
      current.rows.push({ type: 'meta', text: line });
      continue;
    }
    if (line === '') continue;
    current.rows.push({ type: 'meta', text: line });
  }

  const html = sections.map((section) => {
    const rows = section.rows.length
      ? section.rows.map((row) => {
          if (row.type === 'hunk') return `<div class="diff-line is-hunk">${esc(row.text)}</div>`;
          if (row.type === 'meta') return `<div class="diff-line is-meta">${esc(row.text)}</div>`;
          const cls = row.type === 'add' ? 'is-add' : row.type === 'del' ? 'is-del' : '';
          const sign = row.sign === ' ' ? '&nbsp;' : esc(row.sign);
          const code = row.text === '' ? '&nbsp;' : esc(row.text);
          return `<div class="diff-line ${cls}"><span class="ln">${row.oldNo === '' ? '' : faNum(row.oldNo)}</span><span class="ln">${row.newNo === '' ? '' : faNum(row.newNo)}</span><span class="sign">${sign}</span><span class="code">${code}</span></div>`;
        }).join('')
      : '<div class="diff-line is-meta">تغییری در محتوای این فایل نیست (احتمالاً تغییر نام یا مجوز فایل).</div>';
    return `
      <div class="diff-block">
        <div class="diff-file-head">${icon('fileText')}<span>${esc(section.title)}</span></div>
        <div class="diff-scroll"><div class="diff-lines">${rows}</div></div>
      </div>
    `;
  }).join('');

  return { html, added, deleted, files: sections.length };
}

function closeSheet(rerender = true) {
  const had = Boolean(state.sheet);
  state.sheet = null;
  state.sheetToken += 1;
  const root = $('#sheetRoot');
  if (root) root.innerHTML = '';
  syncBodyLock();
  if (rerender && had) renderView();
}

function renderDiffSheetShell(change) {
  const file = change.path;
  const name = baseName(file);
  const folder = dirName(file);
  const root = $('#sheetRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="sheet-backdrop" data-action="close-sheet"></div>
    <aside class="sheet" role="dialog" aria-modal="true" aria-label="نمایش تغییرات فایل">
      <header class="sheet-head">
        <div class="sheet-title-wrap">
          <span class="file-status ${STATUS_CLASS[change.code] || 'st-mod'}">${esc(change.code)}</span>
          <div class="sheet-title-copy">
            <div class="sheet-eyebrow">${icon('fileText')}<span>نمایش تغییرات فایل · ${esc(change.label)}</span></div>
            <h2 class="sheet-title" dir="auto">${esc(name)}</h2>
            <p class="sheet-path" dir="ltr">${esc(folder ? `${folder}/${name}` : name)}</p>
          </div>
        </div>
        <button type="button" class="icon-btn sheet-close" data-action="close-sheet" aria-label="بستن پنجرهٔ تغییرات">${icon('x')}</button>
      </header>
      <div class="sheet-body" id="sheetBody">${sheetLoadingHTML()}</div>
    </aside>
  `;
}

function openDiffSheet(file, mode) {
  const snapshot = state.snapshot;
  if (!snapshot || !snapshot.working.visible) return;
  if (state.busy) return;
  const change = snapshot.working.changes.find((item) => item.path === file);
  if (!change) {
    toast({ type: 'info', title: 'این فایل دیگر تغییری ندارد.', message: 'فهرست تغییرات به‌روزرسانی می‌شود.' });
    refreshSnapshot({ silent: true, force: true });
    return;
  }
  const token = ++state.sheetToken;
  state.sheet = { type: 'diff', file, mode: mode || 'auto', token, preview: change };
  renderDiffSheetShell(change);
  syncBodyLock();
  renderView();
  requestAnimationFrame(() => {
    const close = $('#sheetRoot .sheet-close');
    if (close) close.focus();
  });
  loadSheet(token);
}

function openCommitSheet(hash) {
  const snapshot = state.snapshot;
  if (!snapshot) return;
  const preview = (snapshot.history || []).find((commit) => commit.hash === hash) || null;
  const token = ++state.sheetToken;
  state.sheet = { type: 'commit', hash: preview ? preview.hash : hash, preview, token };
  const root = $('#sheetRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="sheet-backdrop" data-action="close-sheet"></div>
    <aside class="sheet" role="dialog" aria-modal="true" aria-label="جزئیات کامیت">
      <header class="sheet-head">
        <div class="sheet-title-wrap">
          <span class="icon-tile tone-mint">${icon('commit')}</span>
          <div class="sheet-title-copy">
            <div class="sheet-eyebrow">${icon('history')}<span>جزئیات کامیت</span>${preview ? pushedChip(preview.pushed) : ''}</div>
            <h2 class="sheet-title is-subject" id="sheetCommitTitle" dir="auto">${preview ? esc(preview.subject) : 'در حال خواندن کامیت…'}</h2>
            <p class="sheet-path" id="sheetCommitHash" dir="ltr">${esc(preview ? preview.shortHash : hash)}</p>
          </div>
        </div>
        <button type="button" class="icon-btn sheet-close" data-action="close-sheet" aria-label="بستن جزئیات کامیت">${icon('x')}</button>
      </header>
      <div class="sheet-body" id="sheetBody">${sheetLoadingHTML()}</div>
    </aside>
  `;
  syncBodyLock();
  requestAnimationFrame(() => {
    const close = $('#sheetRoot .sheet-close');
    if (close) close.focus();
  });
  loadSheet(token);
}

async function loadSheet(token) {
  const sheet = state.sheet;
  if (!sheet || sheet.token !== token) return;
  const body = $('#sheetBody');
  const snapshot = state.snapshot;
  if (!body || !snapshot) return;
  const repoPath = snapshot.repo.path;
  try {
    if (sheet.type === 'diff') {
      const params = new URLSearchParams({ path: repoPath, file: sheet.file, mode: sheet.mode || 'auto' });
      const data = await api(`/api/diff?${params.toString()}`);
      if (!state.sheet || state.sheet.token !== token) return;
      fillDiffSheet(data);
    } else if (sheet.type === 'commit') {
      const params = new URLSearchParams({ path: repoPath, hash: sheet.hash });
      const data = await api(`/api/commit?${params.toString()}`);
      if (!state.sheet || state.sheet.token !== token) return;
      fillCommitSheet(data);
    }
  } catch (error) {
    if (!state.sheet || state.sheet.token !== token) return;
    body.innerHTML = sheetErrorHTML(error);
  }
}

function retrySheet() {
  if (!state.sheet) return;
  const body = $('#sheetBody');
  if (body) body.innerHTML = sheetLoadingHTML();
  loadSheet(state.sheet.token);
}

function fillDiffSheet(data) {
  const body = $('#sheetBody');
  if (!body) return;
  const modeLabel = MODE_LABELS[data.mode] || 'تغییرات';
  const parsed = renderPatch(data.patch);
  const stats = data.binary
    ? '<span class="chip tone-info">فایل باینری</span>'
    : `<span class="diff-stat add">+${faNum(parsed.added)}</span><span class="diff-stat del">−${faNum(parsed.deleted)}</span>`;
  const summary = `
    <div class="sheet-summary">
      <span class="chip tone-muted">${icon('fileText')}<span>${esc(modeLabel)}</span></span>
      ${stats}
      ${data.truncated ? '<span class="chip tone-warn">نمایش محدود</span>' : ''}
    </div>
  `;
  let content;
  if (data.binary) content = sheetEmptyHTML('fileText', 'فایل باینری', 'این فایل باینری است و به‌صورت متنی قابل نمایش نیست.');
  else if (!String(data.patch || '').trim()) content = sheetEmptyHTML('fileText', 'تغییری برای نمایش نیست', 'ممکن است تغییر فقط در نام، مجوز یا متادیتای فایل باشد.');
  else content = parsed.html;
  const notice = data.truncated
    ? `<div class="diff-notice">${icon('alertTriangle')}<span>این دیف خیلی بزرگ بود؛ فقط بخشی از آن نمایش داده می‌شود. برای دیدن کامل، فایل را در ویرایشگر خودت باز کن.</span></div>`
    : '';
  body.innerHTML = `${summary}${content}${notice}`;
}

function fillCommitSheet(data) {
  const body = $('#sheetBody');
  if (!body) return;
  const sheet = state.sheet;
  const preview = sheet && sheet.preview;
  const commit = data.commit;
  const titleEl = $('#sheetCommitTitle');
  if (titleEl) titleEl.textContent = commit.subject;
  const hashEl = $('#sheetCommitHash');
  if (hashEl) hashEl.textContent = commit.shortHash;

  let extraBody = commit.body || '';
  if (extraBody.startsWith(commit.subject)) extraBody = extraBody.slice(commit.subject.length).trim();

  const meta = `
    <div class="commit-detail-meta">
      <span class="commit-detail-person">
        <span class="avatar avatar-lg ${avatarTone(commit.author.name)}">${esc(initialOf(commit.author.name))}</span>
        <span>${esc(commit.author.name)}</span>
      </span>
      <span title="${esc(exactDate(commit.authoredAt))}">${relativeTime(commit.committedAt)}</span>
      <span>${esc(exactDate(commit.committedAt))}</span>
      <button type="button" class="hash code-chip" data-action="copy-text" data-text="${esc(commit.hash)}" title="کپی هش کامل کامیت">${icon('copy')}<span>${esc(commit.shortHash)}</span></button>
      ${pushedChip(preview ? preview.pushed : null)}
      ${refChipsHTML(preview ? preview.refs : [])}
    </div>
  `;
  const message = extraBody ? `<div class="commit-message-box">${esc(extraBody)}</div>` : '';
  const parsed = renderPatch(data.patch);
  let content = '';
  if (data.binary) {
    content = sheetEmptyHTML('fileText', 'تغییر باینری', 'فایل‌های این کامیت باینری هستند و به‌صورت متنی قابل نمایش نیستند.');
  } else if (!String(data.patch || '').trim()) {
    content = sheetEmptyHTML('commit', 'دیفی برای نمایش نیست', 'این کامیت تغییری در محتوای فایل‌ها ایجاد نکرده است؛ ممکن است کامیت خالی، ادغامی یا فقط شامل تغییر نام باشد.');
  } else {
    content = `
      <div class="sheet-summary">
        <span class="chip tone-info">${icon('fileText')}<span>${faNum(parsed.files)} فایل تغییر کرد</span></span>
        <span class="diff-stat add">+${faNum(parsed.added)}</span>
        <span class="diff-stat del">−${faNum(parsed.deleted)}</span>
      </div>
      ${parsed.html}
    `;
  }
  const notice = data.truncated
    ? `<div class="diff-notice">${icon('alertTriangle')}<span>این دیف خیلی بزرگ بود؛ فقط بخشی از آن نمایش داده می‌شود.</span></div>`
    : '';
  body.innerHTML = `${meta}${message}${content}${notice}`;
}

async function copyText(text) {
  const value = String(text || '');
  if (!value) return;
  const showCopied = () => {
    const preview = value.length > 90 ? `${value.slice(0, 90)}…` : value;
    toast({ type: 'info', title: 'در کلیپ‌بورد کپی شد.', message: preview, duration: 2800 });
  };
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(value);
      showCopied();
      return;
    }
  } catch (error) {
    /* fall back */
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    if (ok) showCopied();
    else toast({ type: 'error', title: 'کپی کردن ممکن نشد.' });
  } catch (error) {
    toast({ type: 'error', title: 'کپی کردن ممکن نشد.' });
  }
}
