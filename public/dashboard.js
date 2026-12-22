'use strict';

function skeletonHTML() {
  return `
    <div class="skeleton skeleton-hero"></div>
    <div class="skeleton-grid">
      <div>
        <div class="skeleton skeleton-panel tall" style="margin-bottom:22px"></div>
        <div class="skeleton skeleton-panel"></div>
      </div>
      <div class="skeleton-side">
        <div class="skeleton skeleton-panel tall"></div>
        <div class="skeleton skeleton-panel"></div>
      </div>
    </div>
  `;
}

function onboardingHTML() {
  return `
    <section class="empty-hero">
      <div class="empty-copy">
        <span class="eyebrow-chip">${icon('sparkles')} داشبورد زندهٔ گیت</span>
        <h1>مخزن گیتت را <span class="text-gradient">شفاف ببین</span>،<br>راحت مدیریت کن.</h1>
        <p>گیت‌نگر وضعیت شاخه‌ها، فایل‌های استیج‌شده، تاریخچهٔ کامیت‌ها و آخرین ارسال را زنده و فارسی برایت روایت می‌کند؛ دیگر لازم نیست بین ده‌ها دستور گیت دنبال جواب بگردی.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="open-add-modal">
            ${icon('folderPlus')}
            <span>افزودن اولین مخزن</span>
          </button>
        </div>
        <ul class="empty-points">
          <li>${icon('check')} نمای جداگانه برای هر شاخه</li>
          <li>${icon('check')} تاریخچه و دیف تغییرات</li>
          <li>${icon('check')} کامیت، دریافت و ارسال با یک کلیک</li>
        </ul>
      </div>
      <div class="empty-visual" aria-hidden="true">
        <div class="orbit-card orbit-a">
          <span class="orbit-icon tone-ok">${icon('cloudCheck')}</span>
          <div><b>شاخهٔ main</b><span>تمیز و هم‌گام</span></div>
        </div>
        <div class="orbit-card orbit-b">
          <span class="orbit-icon tone-warn">${icon('cloudUpload')}</span>
          <div><b>۲ کامیت در انتظار پوش</b><span>آمادهٔ ارسال به ریموت</span></div>
        </div>
        <div class="orbit-card orbit-c">
          <span class="orbit-icon tone-info">${icon('history')}</span>
          <div><b>تاریخچهٔ زنده</b><span>همه‌چیز روی یک نما</span></div>
        </div>
        <div class="mock-card">
          <div class="mock-head">
            <span class="mock-logo">${icon('branch')}</span>
            <div class="mock-head-copy">
              <b>main</b>
              <span>وضعیت زندهٔ مخزن</span>
            </div>
            <span class="chip tone-ok"><span class="chip-dot"></span>تمیز</span>
          </div>
          <div class="mock-graph">
            <svg viewBox="0 0 340 150" fill="none" xmlns="http://www.w3.org/2000/svg">
              <path class="mg-grid" d="M0 38h340M0 84h340M0 118h340" opacity=".55"/>
              <path class="mg-base" d="M28 38h286"/>
              <path class="mg-live" d="M222 38c0 27-40 20-40 46v32"/>
              <circle class="mg-ring" cx="300" cy="38" r="13"/>
              <circle class="mg-node mint" cx="300" cy="38" r="5.5"/>
              <circle class="mg-node mint" cx="254" cy="38" r="5.5"/>
              <circle class="mg-node amber" cx="184" cy="38" r="5.5"/>
              <circle class="mg-node mint" cx="122" cy="38" r="5.5"/>
              <circle class="mg-node" cx="54" cy="38" r="5.5"/>
              <circle class="mg-ring amber" cx="182" cy="100" r="11"/>
              <circle class="mg-node amber" cx="182" cy="100" r="5"/>
              <circle class="mg-ring" cx="132" cy="116" r="11"/>
              <circle class="mg-node mint" cx="132" cy="116" r="5"/>
              <path class="mg-warm" d="M222 38c0 26-40 15-40 62" opacity=".0"/>
            </svg>
          </div>
          <div class="mock-metrics">
            <div class="mock-metric"><span>شاخه‌های محلی</span><b>۳</b></div>
            <div class="mock-metric"><span>در انتظار پوش</span><b class="is-amber">۲</b></div>
            <div class="mock-metric"><span>تغییرات باز</span><b class="is-accent">۴</b></div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function pushMeta(branch) {
  if (!branch) return { tone: 'muted', icon: 'cloud', short: '—', full: '—' };
  if (branch.kind === 'remote') return { tone: 'info', icon: 'cloud', short: 'ریموت', full: 'شاخهٔ ریموت — فقط برای مشاهده' };
  if (branch.kind === 'detached') return { tone: 'muted', icon: 'commit', short: 'جدا‌شده', full: 'HEAD جدا‌شده' };
  if (branch.pushState === 'gone') return { tone: 'danger', icon: 'alertTriangle', short: 'ریموت حذف شد', full: 'شاخهٔ ریموت حذف شده است' };
  if (branch.pushState === 'never') return { tone: 'muted', icon: 'cloudUpload', short: 'پوش نشده', full: 'هنوز روی ریموت نیست' };
  if (branch.pushState === 'ahead') return { tone: 'warn', icon: 'cloudUpload', short: `${faNum(branch.ahead)} در انتظار`, full: `${faNum(branch.ahead)} کامیت در انتظار پوش` };
  return { tone: 'ok', icon: 'cloudCheck', short: 'پوش شده', full: 'همهٔ کامیت‌ها پوش شده‌اند' };
}

function pushMoment(branch) {
  if (!branch) return null;
  if (branch.kind === 'remote') {
    const lastPush = branch.lastPush;
    const iso = (lastPush && (lastPush.remoteTipAt || lastPush.remoteUpdatedAt)) || (branch.lastCommit && branch.lastCommit.committedAt);
    return iso ? { iso, source: 'remoteTip' } : null;
  }
  if (branch.kind === 'local' && branch.hasUpstream && branch.lastPush) {
    const lastPush = branch.lastPush;
    if (lastPush.pushedAt) return { iso: lastPush.pushedAt, source: 'push' };
    if (lastPush.remoteTipAt) return { iso: lastPush.remoteTipAt, source: 'tip' };
  }
  return null;
}

function pushMomentSub(branch, moment) {
  if (!branch) return '—';
  if (branch.kind === 'remote') return 'آخرین کامیت روی ریموت';
  if (branch.unborn) return 'هنوز کامیتی ثبت نشده';
  if (branch.upstreamGone) return 'شاخهٔ ریموت حذف شده';
  if (!branch.hasUpstream) return 'هنوز پوش نشده';
  if (!moment) return 'زمان پوش در دسترس نیست';
  return moment.source === 'push' ? 'آخرین push ثبت‌شده' : 'آخرین کامیتِ روی ریموت';
}

function selectionChip(s) {
  const sel = s.selected;
  const stats = s.working.stats;
  if (sel.kind === 'remote') return { tone: 'info', icon: 'cloud', label: 'فقط برای مشاهده' };
  if (sel.kind === 'detached') return { tone: 'warn', icon: 'alertTriangle', label: 'HEAD جدا‌شده' };
  if (!sel.isCurrent) return { tone: 'info', icon: 'search', label: 'در حال بررسی' };
  if (stats.conflicts > 0) return { tone: 'danger', icon: 'alertTriangle', label: `${faNum(stats.conflicts)} تعارض` };
  if (stats.total > 0) return { tone: 'warn', icon: 'fileText', label: `${faNum(stats.total)} تغییر باز` };
  if (sel.pushState === 'ahead') return { tone: 'warn', icon: 'cloudUpload', label: `${faNum(sel.ahead)} در انتظار پوش` };
  if (sel.behind > 0) return { tone: 'info', icon: 'cloudDownload', label: `${faNum(sel.behind)} کامیت عقب‌تر` };
  if (sel.unborn) return { tone: 'muted', icon: 'sparkles', label: 'شاخهٔ تازه' };
  if (sel.pushState === 'never' || sel.pushState === 'gone') return { tone: 'muted', icon: 'cloud', label: 'فقط لوکال' };
  return { tone: 'ok', icon: 'sparkles', label: 'تمیز و هم‌گام' };
}

function heroArtSVG() {
  return `
    <svg class="hero-branches" viewBox="0 0 470 280" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="hbMint" x1="0" y1="0" x2="470" y2="280" gradientUnits="userSpaceOnUse">
          <stop stop-color="#62e8b9" stop-opacity=".85"/>
          <stop offset="1" stop-color="#62e8b9" stop-opacity=".08"/>
        </linearGradient>
        <linearGradient id="hbAmber" x1="160" y1="20" x2="470" y2="220" gradientUnits="userSpaceOnUse">
          <stop stop-color="#ffc56d" stop-opacity=".8"/>
          <stop offset="1" stop-color="#ffc56d" stop-opacity=".06"/>
        </linearGradient>
      </defs>
      <path d="M-20 232C80 232 106 176 196 176s108 32 174 22 82-64 120-96" stroke="url(#hbMint)" stroke-width="2" stroke-linecap="round"/>
      <path d="M56 292c44-62 42-154 154-184 88-24 152 12 280-72" stroke="url(#hbMint)" stroke-width="1.4" stroke-linecap="round" opacity=".5"/>
      <path d="M196 176c48-18 46-62 106-78 54-14 86 26 138 22" stroke="url(#hbAmber)" stroke-width="1.7" stroke-linecap="round" opacity=".85"/>
      <path d="M302 98c28 38 64 54 108 82" stroke="url(#hbMint)" stroke-width="1.3" stroke-linecap="round" opacity=".5"/>
      <circle cx="196" cy="176" r="6.5" fill="none" stroke="#62e8b9" stroke-width="2.4"/>
      <circle cx="196" cy="176" r="2.2" fill="#62e8b9"/>
      <circle cx="302" cy="98" r="6" fill="none" stroke="#ffc56d" stroke-width="2.2"/>
      <circle cx="302" cy="98" r="2" fill="#ffc56d"/>
      <circle cx="370" cy="198" r="5" fill="none" stroke="#62e8b9" stroke-width="2" opacity=".8"/>
      <circle cx="92" cy="244" r="4.5" fill="none" stroke="#62e8b9" stroke-width="1.8" opacity=".6"/>
      <circle cx="434" cy="104" r="4" fill="#ffc56d" opacity=".7"/>
      <circle cx="258" cy="146" r="2.5" fill="#62e8b9" opacity=".55"/>
    </svg>
  `;
}

function actionButton({ action, label, iconName, cls = '', disabled = false, busyType = null, extra = '', badge = '' }) {
  const busy = isBusy(busyType || action);
  const isDisabled = disabled || Boolean(state.busy);
  return `<button type="button" class="btn ${cls} ${busy ? 'is-busy' : ''}" data-action="${action}" ${extra} ${isDisabled ? 'disabled' : ''}>${busy ? '<span class="spinner"></span>' : icon(iconName)}<span>${label}</span>${badge}</button>`;
}

function heroActionsHTML(s) {
  const sel = s.selected;
  const ops = s.operations;
  if (sel.kind === 'remote') return '';
  if (sel.kind === 'detached') return '';
  if (!sel.isCurrent) {
    return `
      <div class="hero-actions">
        ${actionButton({ action: 'checkout-branch', label: 'فعال‌سازی این شاخه', iconName: 'check', cls: 'btn-primary', extra: `data-ref="${esc(sel.ref)}"` })}
      </div>
    `;
  }
  let pushLabel = 'ارسال به ریموت';
  let pushDisabled = !ops.canPush;
  let pushTitle = 'کامیت‌های محلی را به ریموت ارسال کن';
  if (!ops.hasRemote) {
    pushLabel = 'ریموت تنظیم نشده';
    pushTitle = 'برای ارسال، اول یک ریموت به مخزن اضافه کن';
  } else if (ops.unborn) {
    pushLabel = 'هنوز کامیتی نداری';
    pushTitle = 'اول اولین کامیت را ثبت کن';
  } else if (sel.pushState === 'never' || sel.pushState === 'gone') {
    pushLabel = 'اتصال و ارسال به ریموت';
    pushTitle = 'این شاخه را به ریموت متصل و ارسال کن';
  } else if (sel.ahead > 0) {
    pushLabel = `ارسال ${faNum(sel.ahead)} کامیت`;
    pushTitle = 'کامیت‌های در انتظار را به ریموت بفرست';
  } else if (sel.behind > 0) {
    pushLabel = 'ارسال به ریموت';
  }
  const pullBadge = sel.hasUpstream && sel.behind > 0 ? `<span class="seg-count">${faNum(sel.behind)}</span>` : '';
  return `
    <div class="hero-actions">
      ${actionButton({ action: 'git-push', label: pushLabel, iconName: 'cloudUpload', cls: 'btn-push', disabled: pushDisabled, extra: `title="${esc(pushTitle)}"` })}
      ${actionButton({ action: 'git-pull', label: 'دریافت تغییرات', iconName: 'cloudDownload', cls: 'btn-soft', disabled: !ops.canPull, extra: `title="${esc(ops.canPull ? 'دریافت تغییرات جدید از ریموت (Pull)' : 'این شاخه به ریموت متصل نیست یا هنوز کامیتی ندارد')}"`, badge: pullBadge })}
      ${actionButton({ action: 'git-fetch', label: 'واکشی', iconName: 'refresh', cls: 'btn-ghost', disabled: !ops.canFetch, extra: `title="${esc(ops.canFetch ? 'بررسی تغییرات ریموت بدون ادغام (Fetch)' : 'هیچ ریموتی تنظیم نشده است')}"` })}
    </div>
  `;
}

function metricHTML({ label, iconName, value, small = '', sub = '', valueClass = '' }) {
  return `
    <div class="metric">
      <div class="metric-label">${icon(iconName)}<span>${label}</span></div>
      <div class="metric-value ${valueClass}">${value}${small ? `<small>${small}</small>` : ''}</div>
      <div class="metric-sub" title="${esc(sub)}">${esc(sub)}</div>
    </div>
  `;
}

function heroHTML(s) {
  const sel = s.selected;
  const chip = selectionChip(s);
  const last = sel.lastCommit;
  const stats = s.working.stats;
  const moment = pushMoment(sel);

  const eyebrow = sel.kind === 'remote'
    ? 'شاخهٔ ریموت'
    : sel.kind === 'detached'
      ? 'HEAD جدا‌شده'
      : sel.isCurrent
        ? (sel.unborn ? 'شاخهٔ تازه' : 'شاخهٔ فعال')
        : 'در حال بررسی شاخه';

  const commitLine = last
    ? `<span class="avatar ${avatarTone(last.author.name)}">${esc(initialOf(last.author.name))}</span>
       <span class="hero-commit-subject" title="${esc(last.subject)}">${esc(last.subject)}</span>
       <span class="hero-commit-meta">${esc(last.author.name)}<span class="dot-sep"></span>${relativeTime(last.committedAt)}<span class="dot-sep"></span><code class="hash" dir="ltr">${esc(last.shortHash)}</code></span>`
    : `<span class="hero-commit-meta">هنوز کامیتی روی این شاخه ثبت نشده است.</span>`;

  const aheadKnown = sel.kind === 'local' && sel.hasUpstream;
  const aheadValue = aheadKnown ? faNum(sel.ahead) : '—';
  const behindValue = aheadKnown ? faNum(sel.behind) : '—';
  const changesValue = s.working.visible ? faNum(stats.total) : '—';
  const changesSmall = s.working.visible && stats.total > 0 ? `${faNum(stats.staged)} استیج‌شده` : '';
  let changesSub;
  if (!s.working.visible) changesSub = s.head.branch ? `مخصوص شاخهٔ فعال (${s.head.branch})` : 'مخصوص شاخهٔ فعال';
  else if (stats.conflicts > 0) changesSub = `${faNum(stats.conflicts)} فایل دارای تعارض`;
  else if (stats.total === 0) changesSub = 'کارت تمیز است';
  else if (stats.untracked > 0) changesSub = `${faNum(stats.untracked)} فایل جدید ردیابی‌نشده`;
  else changesSub = 'در انتظار بررسی و استیج';

  let aheadSub;
  if (sel.kind !== 'local') aheadSub = 'فقط برای شاخه‌های محلی';
  else if (!sel.hasUpstream) aheadSub = sel.upstreamGone ? 'شاخهٔ ریموت حذف شده' : 'به ریموت متصل نیست';
  else aheadSub = sel.ahead > 0 ? 'کامیت در انتظار ارسال' : 'همه ارسال شده‌اند';

  let behindSub;
  if (sel.kind !== 'local') behindSub = 'فقط برای شاخه‌های محلی';
  else if (!sel.hasUpstream) behindSub = 'به ریموت متصل نیست';
  else behindSub = sel.behind > 0 ? 'کامیت تازه روی ریموت' : 'چیزی عقب نیست';

  const pushValue = moment ? relativeTime(moment.iso) : '—';
  const pushSub = pushMomentSub(sel, moment);
  const pushValueClass = moment ? `is-time ${moment.source === 'tip' ? 'is-accent' : ''}` : 'is-muted';

  const note = sel.isCurrent && sel.kind === 'local' && sel.ahead > 0 && sel.behind > 0
    ? `<div class="hero-note">${icon('alertTriangle')}<span>شاخهٔ محلی و ریموت از هم جدا شده‌اند. اول تغییرات ریموت را دریافت (Pull) کن، سپس ارسال (Push).</span></div>`
    : '';

  return `
    <section class="hero">
      ${heroArtSVG()}
      <div class="hero-inner">
        <div class="hero-top">
          <div class="hero-title-block">
            <div class="eyebrow">${eyebrow}</div>
            <div class="hero-title-row">
              <h1 class="branch-title" dir="${/^[\x00-\x7F]+$/.test(sel.name) ? 'ltr' : 'auto'}">${esc(sel.name)}</h1>
              <span class="chip tone-${chip.tone}">${icon(chip.icon)}<span>${esc(chip.label)}</span></span>
              ${sel.isCurrent && sel.kind === 'local' && !sel.unborn ? '<span class="chip tone-active">فعال</span>' : ''}
            </div>
            <div class="hero-commit-line">${commitLine}</div>
            ${note}
          </div>
          ${heroActionsHTML(s)}
        </div>
        <div class="hero-metrics">
          ${metricHTML({ label: 'جلوتر از ریموت', iconName: 'arrowUp', value: aheadValue, sub: aheadSub, valueClass: sel.ahead > 0 ? 'is-amber' : '' })}
          ${metricHTML({ label: 'عقب‌تر از ریموت', iconName: 'arrowDown', value: behindValue, sub: behindSub, valueClass: sel.behind > 0 ? 'is-sky' : '' })}
          ${metricHTML({ label: 'تغییرات باز', iconName: 'fileText', value: changesValue, small: changesSmall, sub: changesSub, valueClass: stats.conflicts > 0 ? 'is-amber' : '' })}
          ${metricHTML({ label: 'آخرین پوش', iconName: 'cloudUpload', value: pushValue, sub: pushSub, valueClass: pushValueClass })}
        </div>
      </div>
    </section>
  `;
}

function dashboardHTML(s) {
  if (!s || !s.selected) {
    return errorStateHTML({
      title: 'شاخه‌ای برای نمایش پیدا نشد',
      message: 'مخزن خوانده شد اما هیچ شاخهٔ محلی یا ریموتی پیدا نشد. یک بار دیگر تلاش کن.',
      actions: `<button type="button" class="btn btn-primary" data-action="refresh">${icon('refresh')}<span>بازخوانی</span></button>`,
    });
  }
  return `
    ${heroHTML(s)}
    <div class="dash-grid">
      ${changesPanelHTML(s)}
      ${historyPanelHTML(s)}
      <div class="side-stack">
        ${branchesPanelHTML(s)}
        ${syncPanelHTML(s)}
      </div>
    </div>
  `;
}

function changesPanelHTML(s) {
  const sel = s.selected;
  const working = s.working;
  const stats = working.stats;
  const visible = working.visible;
  let actionButtonHTML = '';
  if (visible && stats.total > 0 && sel.kind === 'local' && !state.busy) {
    const all = stats.allStaged;
    actionButtonHTML = actionButton({
      action: all ? 'unstage-all' : 'stage-all',
      label: all ? 'خارج کردن همه' : 'استیج همه',
      iconName: all ? 'x' : 'check',
      cls: 'btn-soft btn-sm',
      extra: `title="${all ? 'همهٔ فایل‌ها را از استیج خارج کن' : 'همهٔ تغییرات را برای کامیت استیج کن'}"`,
    });
  } else if (visible && stats.total > 0 && sel.kind === 'local' && state.busy) {
    const busyAll = isBusy('stage-all') || isBusy('unstage-all');
    const all = stats.allStaged;
    actionButtonHTML = `<button type="button" class="btn btn-soft btn-sm is-busy" disabled>${busyAll ? '<span class="spinner"></span>' : icon(all ? 'x' : 'check')}<span>${all ? 'خارج کردن همه' : 'استیج همه'}</span></button>`;
  }

  return `
    <section class="panel changes-panel">
      <div class="panel-head">
        <div class="panel-title">
          <span class="icon-tile tone-mint">${icon('fileText')}</span>
          <div class="panel-title-copy">
            <h2>میز کار تغییرات</h2>
            <p>فایل‌ها را بررسی، استیج و کامیت کن</p>
          </div>
        </div>
        ${actionButtonHTML}
      </div>
      <div class="changes-body">${changesBodyHTML(s)}</div>
    </section>
  `;
}

function changesBodyHTML(s) {
  const sel = s.selected;
  const working = s.working;
  const stats = working.stats;

  if (!working.visible) {
    if (sel.kind === 'remote') {
      return `
        <div class="scope-callout">
          <span class="icon-tile tone-sky">${icon('cloud')}</span>
          <div class="scope-copy">
            <b>شاخهٔ ریموت فقط برای مشاهده است</b>
            <p>تغییرات باز همیشه به شاخهٔ فعال تعلق دارند. برای استیج، کامیت یا Push یک شاخهٔ محلی را از فهرست شاخه‌ها انتخاب و فعال کن.</p>
          </div>
        </div>
      `;
    }
    return `
      <div class="scope-callout">
        <span class="icon-tile tone-amber">${icon('branch')}</span>
        <div class="scope-copy">
          <b><bdi dir="auto">${esc(sel.name)}</bdi> الان فعال نیست</b>
          <p>تغییرات باز و استیج همیشه مربوط به شاخهٔ فعال‌اند${s.head.branch ? ` (الان: <code>${esc(s.head.branch)}</code>)` : ''}. برای کار روی این شاخه، اول فعالش کن.</p>
          ${actionButton({ action: 'checkout-branch', label: 'فعال‌سازی این شاخه', iconName: 'check', cls: 'btn-primary btn-sm', extra: `data-ref="${esc(sel.ref)}"` })}
        </div>
      </div>
    `;
  }

  const banners = [];
  for (const flag of s.repo.flags || []) {
    if (FLAG_LABELS[flag]) banners.push(`<div class="repo-flag">${icon('alertTriangle')}<span>${esc(FLAG_LABELS[flag])}</span></div>`);
  }
  if (stats.conflicts > 0) {
    banners.push(`<div class="repo-flag is-danger">${icon('alertTriangle')}<span><strong>${faNum(stats.conflicts)} فایل دارای تعارض است.</strong> تعارض‌ها را در فایل‌ها حل کن، سپس آن‌ها را استیج و کامیت کن.</span></div>`);
  }

  const tabs = [
    { key: 'all', label: 'همه', count: stats.total },
    { key: 'staged', label: 'استیج‌شده', count: stats.staged },
    { key: 'unstaged', label: 'استیج‌نشده', count: stats.unstaged },
  ];
  const tabsHTML = `
    <div class="changes-toolbar">
      <div class="seg-tabs" role="tablist" aria-label="فیلتر فایل‌ها">
        ${tabs.map((tab) => `<button type="button" role="tab" aria-selected="${state.changeFilter === tab.key}" class="seg-tab ${state.changeFilter === tab.key ? 'is-active' : ''}" data-action="filter-changes" data-filter="${tab.key}"><span>${tab.label}</span><span class="seg-count">${faNum(tab.count)}</span></button>`).join('')}
      </div>
    </div>
  `;

  if (stats.total === 0) {
    return `
      ${banners.join('')}
      ${tabsHTML}
      <div class="empty-inline">
        <span class="empty-icon">${icon('sparkles')}</span>
        <b>کارت تمیز است!</b>
        <p>هیچ تغییر بازی برای استیج یا کامیت وجود ندارد. می‌توانی با خیال راحت به شاخه‌های دیگر سر بزنی یا تغییرات ریموت را واکشی کنی.</p>
      </div>
      ${composerHTML(s)}
    `;
  }

  let filtered = working.changes;
  if (state.changeFilter === 'staged') filtered = working.changes.filter((change) => change.staged);
  else if (state.changeFilter === 'unstaged') filtered = working.changes.filter((change) => change.unstaged || change.untracked);

  let listHTML;
  if (!filtered.length) {
    const label = state.changeFilter === 'staged' ? 'استیج‌شده' : 'استیج‌نشده';
    listHTML = `
      <div class="empty-inline ${state.changeFilter === 'staged' ? '' : 'is-amber'}">
        <span class="empty-icon">${icon('fileText')}</span>
        <b>فایلی در بخش «${label}» نیست</b>
        <p>برای دیدن همهٔ تغییرات، فیلتر را روی «همه» بگذار.</p>
        <button type="button" class="link-btn" data-action="filter-changes" data-filter="all">نمایش همهٔ فایل‌ها</button>
      </div>
    `;
  } else {
    const mode = state.changeFilter === 'staged' ? 'staged' : state.changeFilter === 'unstaged' ? 'unstaged' : 'auto';
    listHTML = `<div class="file-list" data-scroll-key="changes">${filtered.map((change) => fileRowHTML(change, mode)).join('')}</div>`;
  }

  return `
    ${banners.join('')}
    ${tabsHTML}
    ${listHTML}
    ${composerHTML(s)}
  `;
}

function fileRowHTML(change, mode) {
  const pending = state.pendingFiles.has(change.path) || isBusy('stage', change.path) || isBusy('unstage', change.path);
  const stageAction = change.fullyStaged ? 'unstage' : 'stage';
  const stageTitle = change.fullyStaged ? 'خارج کردن از استیج' : change.partiallyStaged ? 'استیج کردن باقی تغییرات' : 'استیج کردن فایل';
  const isOpen = Boolean(state.sheet && state.sheet.type === 'diff' && state.sheet.file === change.path);
  const name = baseName(change.path);
  const folder = dirName(change.path);
  const flags = [];
  if (change.conflict) flags.push('<span class="file-flag is-conflict">تعارض</span>');
  if (change.fullyStaged) flags.push('<span class="file-flag is-staged">استیج‌شده</span>');
  else if (change.partiallyStaged) flags.push('<span class="file-flag is-partial">استیج جزئی</span>');
  const subLine = folder ? `<span class="file-dir" dir="ltr">${esc(folder)}</span>` : '';
  const blocked = Boolean(state.busy) && !pending;
  return `
    <div class="file-row ${isOpen ? 'is-open' : ''}">
      <button type="button" class="file-open" data-action="open-diff" data-file="${esc(change.path)}" data-mode="${mode}" title="مشاهدهٔ تغییرات ${esc(change.path)}">
        <span class="file-status ${STATUS_CLASS[change.code] || 'st-mod'}" title="${esc(change.label)}">${esc(change.code)}</span>
        <span class="file-info">
          <span class="file-name-line">
            <span class="file-name" dir="auto">${esc(name)}</span>
            ${flags.join('')}
          </span>
          ${subLine}
        </span>
      </button>
      <button type="button" class="stage-btn ${change.fullyStaged ? 'is-staged' : ''}" data-action="${stageAction}" data-file="${esc(change.path)}" title="${esc(stageTitle)}" aria-label="${esc(stageTitle)} ${esc(name)}" ${blocked || pending ? 'disabled' : ''}>
        ${pending ? '<span class="spinner spinner-sm"></span>' : icon(change.fullyStaged ? 'check' : 'plus')}
      </button>
    </div>
  `;
}

function composerHTML(s) {
  const sel = s.selected;
  const stats = s.working.stats;
  const key = currentDraftKey();
  const draft = state.drafts.get(key) || '';
  const isLocal = sel.kind === 'local';
  const locked = !isLocal || Boolean(state.busy);
  const canCommit = s.operations.canCommit && draft.trim().length > 0 && !state.busy;
  let note;
  if (!isLocal) {
    note = 'برای کامیت، اول یک شاخهٔ محلی را فعال کن.';
  } else if (!stats.hasStaged) {
    note = 'برای فعال شدن دکمه، اول یک فایل را استیج کن.';
  } else {
    note = 'با Ctrl + Enter هم می‌توانی سریع ثبت کنی.';
  }
  return `
    <div class="composer">
      <div class="composer-box ${locked ? 'is-disabled' : ''}">
        <div class="composer-head">
          <label class="composer-label" for="commitMessage">${icon('commit')}<span>پیام کامیت</span></label>
          ${stats.hasStaged
            ? `<span class="composer-staged">${icon('check')} ${faNum(stats.staged)} فایل آمادهٔ ثبت</span>`
            : '<span class="composer-staged is-zero">بدون فایل استیج‌شده</span>'}
        </div>
        <textarea id="commitMessage" class="composer-input" rows="2" placeholder="چه چیزی تغییر کرد؟ یک خلاصهٔ روشن بنویس…" maxlength="8000" ${locked ? 'disabled' : ''}>${esc(draft)}</textarea>
        <div class="composer-foot">
          <span class="composer-note">${icon('info')}<span>${esc(note)}</span></span>
          <button type="button" class="btn btn-primary ${isBusy('commit') ? 'is-busy' : ''}" data-action="commit" ${canCommit ? '' : 'disabled'}>
            ${isBusy('commit') ? '<span class="spinner"></span>' : icon('commit')}
            <span>ثبت کامیت</span>
            <kbd>Ctrl ↵</kbd>
          </button>
        </div>
      </div>
    </div>
  `;
}

function autoGrowComposer() {
  const textarea = $('#commitMessage');
  if (!textarea) return;
  textarea.style.height = 'auto';
  textarea.style.height = `${Math.min(textarea.scrollHeight || 52, 160)}px`;
}
