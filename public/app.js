'use strict';

function installSnapshot(snapshot, { animate = false } = {}) {
  const prevRepo = state.snapshot && state.snapshot.repo ? state.snapshot.repo.path : null;
  const prevRef = state.snapshot ? state.snapshot.selectedRef : null;
  const repoChanged = !prevRepo || !sameRepoPath(prevRepo, snapshot.repo.path);
  const refChanged = !prevRef || prevRef !== snapshot.selectedRef;
  if (repoChanged || refChanged) scrollPositions.clear();
  if (animate) state.animateNextRender = true;

  state.snapshot = snapshot;
  state.selectedRef = snapshot.selectedRef;
  state.activeError = null;
  state.connectionLost = false;
  state.bootError = null;
  state.loading = false;
  state.booting = false;
  state.lastUpdatedAt = new Date();

  if (state.sheet) {
    if (state.sheet.type === 'commit') {
      if (repoChanged) closeSheet(false);
    } else if (state.sheet.type === 'diff') {
      const stillExists = Boolean(snapshot.working.visible) && snapshot.working.changes.some((change) => change.path === state.sheet.file);
      if (repoChanged || refChanged || !stillExists) closeSheet(false);
    }
  }
}

function applyStatePayload(data, { animate = false } = {}) {
  if (!data) return;
  state.repos = Array.isArray(data.repos) ? data.repos : [];
  state.activeRepo = data.activeRepo || null;
  state.gitVersion = data.gitVersion || state.gitVersion || '';
  state.app = data.app || state.app;
  state.desktop = Boolean(data.desktop);
  if (animate) state.animateNextRender = true;

  if (data.snapshot) {
    installSnapshot(data.snapshot, { animate });
  } else {
    if (state.sheet) closeSheet(false);
    state.snapshot = null;
    state.selectedRef = null;
    state.loading = false;
    state.booting = false;
    state.connectionLost = false;
    state.activeError = data.activeRepo ? data.activeError || null : null;
    state.lastUpdatedAt = data.activeError ? null : new Date();
    scrollPositions.clear();
  }
  renderAll();
}

async function loadInitialState() {
  const seq = ++state.requestSeq;
  try {
    const data = await api('/api/state');
    if (seq !== state.requestSeq) return;
    state.booting = false;
    applyStatePayload(data, { animate: true });
  } catch (error) {
    if (seq !== state.requestSeq) return;
    state.booting = false;
    state.bootError = { message: error.message, detail: error.detail || '' };
    renderAll();
  }
}

async function reloadState() {
  if (state.loading) return;
  const seq = ++state.requestSeq;
  state.loading = true;
  state.bootError = null;
  renderAll();
  try {
    const data = await api('/api/state');
    if (seq !== state.requestSeq) return;
    state.loading = false;
    applyStatePayload(data, { animate: true });
  } catch (error) {
    if (seq !== state.requestSeq) return;
    state.loading = false;
    state.bootError = { message: error.message, detail: error.detail || '' };
    renderAll();
  }
}

async function refreshSnapshot({ silent = true, force = false, ref = state.selectedRef, animate = false } = {}) {
  if (!force && (state.loading || state.busy)) return false;
  if (!state.activeRepo) return false;
  const seq = ++state.requestSeq;
  const repoAtStart = state.activeRepo;
  if (!silent) {
    state.refreshing = true;
    state.progress = true;
    renderTopbar();
  }
  try {
    const params = new URLSearchParams();
    if (ref) params.set('ref', ref);
    const data = await api(`/api/snapshot?${params.toString()}`);
    if (seq !== state.requestSeq) return false;
    if (!state.activeRepo || !sameRepoPath(repoAtStart, state.activeRepo)) return false;
    installSnapshot(data.snapshot, { animate });
    state.refreshing = false;
    state.progress = false;
    renderTopbar();
    renderView();
    return true;
  } catch (error) {
    if (seq !== state.requestSeq) return false;
    if (error.network) {
      state.connectionLost = true;
      if (!silent) toast({ type: 'error', title: 'ارتباط برقرار نشد', message: error.message });
    } else if (!silent) {
      if (state.snapshot) toastApiError(error, 'بازخوانی وضعیت ناموفق بود');
      else {
        state.activeError = { message: error.message, detail: error.detail || '' };
        state.loading = false;
        renderAll();
      }
    }
    return false;
  } finally {
    state.refreshing = false;
    state.progress = false;
    renderTopbar();
  }
}

async function handleRefreshClick() {
  if (state.loading || state.refreshing || state.busy || state.switchingBranch) return;
  if (!state.snapshot) {
    await reloadState();
    return;
  }
  await refreshSnapshot({ silent: false, force: true });
}

async function activateRepo(path) {
  closeSidebar();
  if (!path || state.busy || state.loading) return;
  if (state.activeRepo && sameRepoPath(path, state.activeRepo) && state.snapshot) return;
  const seq = ++state.requestSeq;
  state.loading = true;
  state.bootError = null;
  if (state.sheet) closeSheet(false);
  renderTopbar();
  renderView();
  try {
    const data = await api('/api/repos/activate', { method: 'POST', body: { path } });
    if (seq !== state.requestSeq) return;
    state.loading = false;
    state.changeFilter = 'all';
    state.remoteOpen = false;
    scrollPositions.clear();
    applyStatePayload(data, { animate: true });
  } catch (error) {
    if (seq !== state.requestSeq) return;
    state.loading = false;
    renderTopbar();
    renderView();
    if (error.network) state.connectionLost = true;
    toastApiError(error, 'فعال‌سازی مخزن انجام نشد');
  }
}

async function selectBranch(ref) {
  closeSidebar();
  if (!state.snapshot || state.busy || state.loading || state.switchingBranch) return;
  if (ref === state.selectedRef) return;
  if (!state.snapshot.branches.some((branch) => branch.ref === ref)) return;
  const seq = ++state.requestSeq;
  const repoAtStart = state.activeRepo;
  state.switchingBranch = true;
  renderTopbar();
  try {
    const data = await api(`/api/snapshot?${new URLSearchParams({ ref }).toString()}`);
    if (seq !== state.requestSeq) return;
    if (!state.activeRepo || !sameRepoPath(repoAtStart, state.activeRepo)) return;
    state.switchingBranch = false;
    installSnapshot(data.snapshot);
    renderTopbar();
    renderView();
  } catch (error) {
    if (seq !== state.requestSeq) return;
    state.switchingBranch = false;
    if (error.network) state.connectionLost = true;
    renderTopbar();
    toastApiError(error, 'خواندن این شاخه ممکن نشد');
  } finally {
    state.switchingBranch = false;
    renderTopbar();
  }
}

function submitCommit() {
  if (state.busy || state.loading || state.switchingBranch) return;
  const snapshot = state.snapshot;
  if (!snapshot || !snapshot.selected) return;
  const sel = snapshot.selected;
  if (sel.kind !== 'local' || !sel.isCurrent) {
    toast({ type: 'error', title: 'کامیت روی این شاخه ممکن نیست', message: 'برای کامیت، اول یک شاخهٔ محلی را فعال کن.' });
    return;
  }
  const draft = (state.drafts.get(currentDraftKey()) || '').trim();
  if (!draft) {
    toast({ type: 'info', title: 'پیام کامیت را بنویس.', message: 'یک خلاصهٔ روشن از تغییرات بنویس تا تاریخچه خوانا بماند.' });
    const textarea = $('#commitMessage');
    if (textarea) textarea.focus();
    return;
  }
  if (!snapshot.working.stats.hasStaged) {
    toast({ type: 'error', title: 'چیزی برای کامیت نیست', message: 'اول حداقل یک فایل را استیج کن.' });
    return;
  }
  runAction('commit', { message: draft });
}

async function runAction(action, extra = {}) {
  if (state.busy || state.loading || state.switchingBranch) return;
  const snapshot = state.snapshot;
  if (!snapshot) return;
  const repoPath = snapshot.repo.path;
  state.busy = { type: action, file: extra.file || null };
  if (extra.file) state.pendingFiles.add(extra.file);
  renderTopbar();
  renderView();
  try {
    const result = await api('/api/action', { method: 'POST', body: { path: repoPath, action, ...extra } });
    if (result.ok) {
      if (action === 'commit') state.drafts.delete(draftKeyFor(repoPath, snapshot.selectedRef));
      if (action === 'checkout') {
        state.selectedRef = extra.ref;
        scrollPositions.clear();
      }
      await refreshSnapshot({
        silent: true,
        force: true,
        ref: action === 'checkout' ? extra.ref : state.selectedRef,
      });
      toast({ type: 'success', title: result.message || 'عملیات با موفقیت انجام شد.' });
    } else {
      toast({
        type: 'error',
        title: ACTION_ERROR_TITLES[action] || 'عملیات ناموفق بود',
        message: result.message || 'عملیات ناموفق بود.',
        detail: result.detail || '',
      });
      await refreshSnapshot({
        silent: true,
        force: true,
        ref: action === 'checkout' ? extra.ref : state.selectedRef,
      });
    }
  } catch (error) {
    if (error.network) state.connectionLost = true;
    toastApiError(error, ACTION_ERROR_TITLES[action] || 'عملیات ناموفق بود');
  } finally {
    state.busy = null;
    if (extra.file) state.pendingFiles.delete(extra.file);
    renderTopbar();
    renderView();
  }
}

function updateCommitButtonState() {
  const button = $('#view [data-action="commit"]');
  if (!button) return;
  const snapshot = state.snapshot;
  const draft = (state.drafts.get(currentDraftKey()) || '').trim();
  button.disabled = !(snapshot && snapshot.operations.canCommit && draft.length > 0 && !state.busy);
}

async function autoRefreshTick(force = false) {
  if (!state.autoRefresh && !force) return;
  if (document.hidden) return;
  if (state.booting || state.loading || state.refreshing || state.busy || state.switchingBranch) return;
  if ($('#modalRoot') && $('#modalRoot').children.length) return;
  if (state.sheet) return;
  const active = document.activeElement;
  if (active && (active.tagName === 'TEXTAREA' || active.tagName === 'INPUT')) return;
  if (!state.activeRepo || !state.snapshot) return;
  if (state.lastUpdatedAt && Date.now() - state.lastUpdatedAt.getTime() < 9000) return;
  await refreshSnapshot({ silent: true });
}

function handleDocumentClick(event) {
  const themeButton = event.target.closest('[data-set-theme]');
  if (themeButton) {
    setTheme(themeButton.dataset.setTheme);
    return;
  }
  const target = event.target.closest('[data-action]');
  if (!target) return;
  const action = target.dataset.action;

  switch (action) {
    case 'open-sidebar':
      openSidebar();
      break;
    case 'close-sidebar':
      closeSidebar();
      break;
    case 'open-add-modal':
      closeSidebar();
      openAddRepoModal();
      break;
    case 'activate-repo':
      activateRepo(target.dataset.path || '');
      break;
    case 'remove-repo':
      requestRemoveRepo(target.dataset.path || '');
      break;
    case 'refresh':
      handleRefreshClick();
      break;
    case 'retry-boot':
      reloadState();
      break;
    case 'git-push':
      runAction('push');
      break;
    case 'git-pull':
      runAction('pull');
      break;
    case 'git-fetch':
      runAction('fetch');
      break;
    case 'checkout-branch':
      runAction('checkout', { ref: target.dataset.ref || '' });
      break;
    case 'filter-changes':
      if (state.busy || state.loading) break;
      if (target.dataset.filter) {
        state.changeFilter = target.dataset.filter;
        renderView();
      }
      break;
    case 'open-diff':
      openDiffSheet(target.dataset.file || '', target.dataset.mode || 'auto');
      break;
    case 'stage':
    case 'unstage':
      runAction(action, { file: target.dataset.file || '' });
      break;
    case 'stage-all':
      runAction('stageAll');
      break;
    case 'unstage-all':
      runAction('unstageAll');
      break;
    case 'commit':
      submitCommit();
      break;
    case 'open-commit':
      openCommitSheet(target.dataset.hash || '');
      break;
    case 'close-sheet':
      closeSheet();
      break;
    case 'retry-sheet':
      retrySheet();
      break;
    case 'copy-text':
      copyText(target.dataset.text || '');
      break;
    case 'select-branch':
      selectBranch(target.dataset.ref || '');
      break;
    case 'toggle-remote':
      if (state.busy || state.loading) break;
      state.remoteOpen = !state.remoteOpen;
      renderView();
      break;
    case 'browse-folder':
      browseFolder(target);
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'modal-confirm':
      handleModalConfirm(target);
      break;
    case 'quit-app':
      requestQuitApp();
      break;
    default:
      break;
  }
}

function handleDocumentSubmit(event) {
  if (event.target && event.target.id === 'addRepoForm') {
    event.preventDefault();
    const input = $('#repoPathInput');
    submitAddRepo(input ? input.value : '');
  }
}

function handleDocumentKeydown(event) {
  if (event.key === 'Escape') {
    if ($('#modalRoot') && $('#modalRoot').children.length) {
      closeModal();
      return;
    }
    if (state.sheet) {
      closeSheet();
      return;
    }
    closeSidebar();
    return;
  }
  if (event.target && event.target.id === 'commitMessage' && event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
    event.preventDefault();
    submitCommit();
  }
}

function handleDocumentInput(event) {
  const target = event.target;
  if (!target) return;
  if (target.id === 'commitMessage') {
    state.drafts.set(currentDraftKey(), target.value);
    autoGrowComposer();
    updateCommitButtonState();
  } else if (target.id === 'repoPathInput') {
    if (!state.modalBusy) setModalError('');
  }
}

function handleDocumentChange(event) {
  const target = event.target;
  if (target && target.id === 'autoRefreshToggle') {
    state.autoRefresh = target.checked;
    try {
      localStorage.setItem('gitnegar.autoRefresh', state.autoRefresh ? '1' : '0');
    } catch (error) {
      /* ignore */
    }
    renderTopbar();
    if (state.autoRefresh) autoRefreshTick(true);
  }
}

function bindEvents() {
  document.addEventListener('click', handleDocumentClick);
  document.addEventListener('submit', handleDocumentSubmit);
  document.addEventListener('keydown', handleDocumentKeydown);
  document.addEventListener('input', handleDocumentInput);
  document.addEventListener('change', handleDocumentChange);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) autoRefreshTick(true);
  });
}

function boot() {
  applyThemeUI();
  bindEvents();
  connectEvents();
  renderAll();
  loadInitialState();
  setInterval(() => autoRefreshTick(false), 15000);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
