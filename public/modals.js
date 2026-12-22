'use strict';

function setBtnBusy(button, busy, busyText) {
  if (!button) return;
  if (busy) {
    if (!button.dataset.originalHtml) button.dataset.originalHtml = button.innerHTML;
    button.classList.add('is-busy');
    button.disabled = true;
    button.innerHTML = `<span class="spinner"></span><span>${esc(busyText || 'لطفاً صبر کن…')}</span>`;
  } else {
    button.classList.remove('is-busy');
    button.disabled = false;
    if (button.dataset.originalHtml) {
      button.innerHTML = button.dataset.originalHtml;
      delete button.dataset.originalHtml;
    }
  }
}

function openAddRepoModal(prefill = '') {
  if (state.modalBusy) return;
  const root = $('#modalRoot');
  if (!root) return;
  root.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-wrap">
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="addRepoTitle">
        <button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="بستن">${icon('x')}</button>
        <div class="modal-icon">${icon('folderPlus')}</div>
        <h2 id="addRepoTitle">یک مخزن تازه به گیت‌نگر اضافه کن</h2>
        <p class="modal-desc">مسیر پوشهٔ پروژه‌ای که با Git مدیریت می‌شود را وارد کن، یا از سیستم انتخابش کن. اگر زیرپوشهٔ یک مخزن را بدهی، ریشهٔ مخزن خودکار پیدا می‌شود.</p>
        <form id="addRepoForm" novalidate>
          <label class="field-label" for="repoPathInput">مسیر مخزن</label>
          <div class="path-field">
            <span class="field-icon">${icon('folder')}</span>
            <input id="repoPathInput" type="text" dir="ltr" placeholder="C:\\Projects\\my-app" value="${esc(prefill)}" autocomplete="off" autocapitalize="off" spellcheck="false">
          </div>
          <p class="field-error" id="repoPathError" hidden></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-soft" id="browseFolderBtn" data-action="browse-folder">${icon('folderOpen')}<span>انتخاب از سیستم</span></button>
            <button type="submit" class="btn btn-primary" id="addRepoSubmit">${icon('plus')}<span>افزودن مخزن</span></button>
          </div>
        </form>
        <p class="modal-tip">${icon('shield')}<span>همه‌چیز روی همین سیستم می‌ماند؛ گیت‌نگر هیچ داده‌ای را به بیرون نمی‌فرستد و فقط با Git خودت کار می‌کند.</span></p>
      </div>
    </div>
  `;
  syncBodyLock();
  requestAnimationFrame(() => {
    const input = $('#repoPathInput');
    if (input) {
      input.focus();
      if (prefill) input.select();
    }
  });
}

function closeModal(force = false) {
  if (state.modalBusy && !force) return;
  const root = $('#modalRoot');
  if (root) root.innerHTML = '';
  state.modalBusy = false;
  state.confirmHandler = null;
  syncBodyLock();
}

function setModalError(message, detail = '') {
  const box = $('#repoPathError');
  if (!box) return;
  let detailEl = $('#repoPathErrorDetail');
  if (!message) {
    box.hidden = true;
    box.innerHTML = '';
    if (detailEl) detailEl.remove();
    return;
  }
  box.hidden = false;
  box.innerHTML = `${icon('alertCircle')}<span>${esc(message)}</span>`;
  if (detail) {
    if (!detailEl) {
      detailEl = document.createElement('pre');
      detailEl.id = 'repoPathErrorDetail';
      detailEl.className = 'field-error-detail';
      box.insertAdjacentElement('afterend', detailEl);
    }
    detailEl.textContent = detail;
    detailEl.hidden = false;
  } else if (detailEl) {
    detailEl.remove();
  }
}

function resetAddRepoBusy() {
  state.modalBusy = false;
  const submitBtn = $('#addRepoSubmit');
  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.classList.remove('is-busy');
    submitBtn.innerHTML = `${icon('plus')}<span>افزودن مخزن</span>`;
  }
  const browseBtn = $('#browseFolderBtn');
  if (browseBtn && !browseBtn.dataset.originalHtml) browseBtn.disabled = false;
  const closeBtn = $('#modalRoot .modal-close');
  if (closeBtn) closeBtn.disabled = false;
}

async function submitAddRepo(rawPath) {
  if (state.modalBusy) return;
  const input = $('#repoPathInput');
  const value = String(rawPath !== undefined && rawPath !== null ? rawPath : input ? input.value : '').trim();
  if (!value) {
    setModalError('مسیر مخزن را وارد کن یا با دکمهٔ «انتخاب از سیستم» پوشه را برگزین.');
    if (input) input.focus();
    return;
  }
  setModalError('');
  state.modalBusy = true;
  const submitBtn = $('#addRepoSubmit');
  const browseBtn = $('#browseFolderBtn');
  const closeBtn = $('#modalRoot .modal-close');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.classList.add('is-busy');
    submitBtn.innerHTML = '<span class="spinner"></span><span>در حال بررسی مخزن…</span>';
  }
  if (browseBtn) browseBtn.disabled = true;
  if (closeBtn) closeBtn.disabled = true;

  try {
    const data = await api('/api/repos', { method: 'POST', body: { path: value } });
    const name = (data.added && data.added.name) || baseName(value);
    closeModal(true);
    state.changeFilter = 'all';
    state.remoteOpen = false;
    scrollPositions.clear();
    if (state.sheet) closeSheet(false);
    applyStatePayload(data, { animate: true });
    toast({ type: 'success', title: `مخزن «${name}» به گیت‌نگر اضافه شد.` });
  } catch (error) {
    state.modalBusy = false;
    resetAddRepoBusy();
    setModalError(error.message || 'افزودن مخزن ممکن نشد.', error.detail || '');
    if (input) input.focus();
  }
}

async function browseFolder(button) {
  if (state.modalBusy) return;
  state.modalBusy = true;
  setBtnBusy(button, true, 'در حال باز کردن پنجره…');
  const submitBtn = $('#addRepoSubmit');
  const closeBtn = $('#modalRoot .modal-close');
  if (submitBtn) submitBtn.disabled = true;
  if (closeBtn) closeBtn.disabled = true;
  try {
    const data = await api('/api/browse', { method: 'POST', body: {} });
    state.modalBusy = false;
    setBtnBusy(button, false);
    if (submitBtn) submitBtn.disabled = false;
    if (closeBtn) closeBtn.disabled = false;
    if (data.path) {
      const input = $('#repoPathInput');
      if (input) input.value = data.path;
      await submitAddRepo(data.path);
    }
  } catch (error) {
    state.modalBusy = false;
    setBtnBusy(button, false);
    if (submitBtn) submitBtn.disabled = false;
    if (closeBtn) closeBtn.disabled = false;
    setModalError(error.message || 'باز کردن پنجرهٔ انتخاب پوشه ممکن نشد.', error.detail || '');
  }
}

function openConfirm({ iconName = 'alertTriangle', tone = 'warn', title, message, confirmLabel = 'تأیید', confirmTone = 'btn-danger', onConfirm }) {
  if (state.modalBusy) return;
  const root = $('#modalRoot');
  if (!root) return;
  state.confirmHandler = onConfirm;
  root.innerHTML = `
    <div class="modal-backdrop" data-action="close-modal"></div>
    <div class="modal-wrap">
      <div class="modal-card is-sm" role="alertdialog" aria-modal="true" aria-labelledby="confirmTitle" aria-describedby="confirmDesc">
        <button type="button" class="icon-btn modal-close" data-action="close-modal" aria-label="بستن">${icon('x')}</button>
        <div class="modal-icon is-${tone}">${icon(iconName)}</div>
        <h2 id="confirmTitle">${esc(title)}</h2>
        <p class="modal-desc" id="confirmDesc">${message}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">انصراف</button>
          <button type="button" class="btn ${confirmTone}" id="confirmModalBtn" data-action="modal-confirm">${esc(confirmLabel)}</button>
        </div>
      </div>
    </div>
  `;
  syncBodyLock();
  requestAnimationFrame(() => {
    const cancel = $('#modalRoot .modal-actions .btn-ghost');
    if (cancel) cancel.focus();
  });
}

async function handleModalConfirm(button) {
  if (state.modalBusy || !state.confirmHandler) return;
  const handler = state.confirmHandler;
  state.modalBusy = true;
  const cancel = $('#modalRoot .modal-actions .btn-ghost');
  const closeBtn = $('#modalRoot .modal-close');
  if (cancel) cancel.disabled = true;
  if (closeBtn) closeBtn.disabled = true;
  setBtnBusy(button, true, 'لطفاً صبر کن…');
  try {
    await handler();
  } catch (error) {
    toastApiError(error, 'عملیات انجام نشد');
  } finally {
    state.modalBusy = false;
    state.confirmHandler = null;
    closeModal(true);
  }
}

function requestRemoveRepo(path) {
  if (state.modalBusy) return;
  const entry = state.repos.find((repo) => sameRepoPath(repo.path, path));
  const name = entry ? entry.name : baseName(path);
  closeSidebar();
  openConfirm({
    iconName: 'trash',
    tone: 'danger',
    title: `حذف «${name}» از فهرست؟`,
    message: 'مخزن فقط از فهرست گیت‌نگر حذف می‌شود؛ فایل‌ها و تاریخچهٔ گیت روی دیسک کاملاً دست‌نخورده می‌مانند.',
    confirmLabel: 'حذف از فهرست',
    confirmTone: 'btn-danger',
    onConfirm: async () => {
      try {
        const data = await api('/api/repos/remove', { method: 'POST', body: { path } });
        state.changeFilter = 'all';
        state.remoteOpen = false;
        scrollPositions.clear();
        if (state.sheet) closeSheet(false);
        applyStatePayload(data, { animate: true });
        toast({ type: 'success', title: `«${name}» از فهرست حذف شد.` });
      } catch (error) {
        toastApiError(error, 'حذف مخزن انجام نشد');
      }
    },
  });
}

function showClosingScreen() {
  const overlay = document.createElement('div');
  overlay.className = 'closing-screen';
  overlay.innerHTML = `
    <div class="closing-card">
      <div class="brand-mark" aria-hidden="true">
        <svg viewBox="0 0 32 32" fill="none">
          <path d="M10 7.5v17" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M10 17c0-4.6 10-3.4 10-9.5" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="10" cy="6.5" r="2.6" fill="currentColor"/>
          <circle cx="10" cy="25.5" r="2.6" fill="currentColor"/>
          <circle cx="20" cy="6.5" r="2.6" fill="currentColor"/>
        </svg>
      </div>
      <h2>گیت‌نگر بسته شد</h2>
      <p>می‌توانی این پنجره را ببندی. اگر پنجره خودکار بسته نشد، همین تب را ببند.</p>
    </div>
  `;
  document.body.appendChild(overlay);
}

function requestQuitApp() {
  if (state.modalBusy) return;
  closeSidebar();
  openConfirm({
    iconName: 'power',
    tone: 'warn',
    title: 'از گیت‌نگر خارج می‌شوی؟',
    message: 'با بستن برنامه، سرور محلی گیت‌نگر هم متوقف می‌شود. هیچ تغییری در مخزن‌های تو ایجاد نمی‌شود.',
    confirmLabel: 'بستن برنامه',
    confirmTone: 'btn-danger',
    onConfirm: async () => {
      try {
        await api('/api/shutdown', { method: 'POST', body: {} });
      } catch (error) {
        /* server may close the connection before replying */
      }
      state.connectionLost = true;
      if (state.sheet) closeSheet(false);
      showClosingScreen();
      setTimeout(() => {
        try {
          window.close();
        } catch (error) {
          /* ignore */
        }
      }, 420);
    },
  });
}
