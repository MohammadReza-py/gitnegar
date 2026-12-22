'use strict';

function pushedChip(pushed) {
  if (pushed === true) return `<span class="chip tone-ok">${icon('cloudCheck')}<span>روی ریموت</span></span>`;
  if (pushed === false) return `<span class="chip tone-warn">${icon('cloudUpload')}<span>فقط لوکال</span></span>`;
  return `<span class="chip tone-muted">${icon('cloud')}<span>نامشخص</span></span>`;
}

function refChipsHTML(refs) {
  if (!refs || !refs.length) return '';
  const shown = refs.slice(0, 4);
  const html = shown.map((ref) => {
    const cls = ref.type === 'head' ? 'ref-head' : ref.type === 'remote' ? 'ref-remote' : ref.type === 'tag' ? 'ref-tag' : 'ref-branch';
    const iconName = ref.type === 'head' ? 'commit' : ref.type === 'remote' ? 'cloud' : ref.type === 'tag' ? 'tag' : 'branch';
    return `<span class="ref-chip ${cls}" dir="auto">${icon(iconName)}<span>${esc(ref.name)}</span></span>`;
  }).join('');
  const more = refs.length > 4 ? `<span class="ref-more">+${faNum(refs.length - 4)}</span>` : '';
  return `${html}${more}`;
}

function historyPanelHTML(s) {
  const sel = s.selected;
  const history = s.history || [];
  const subtitle = history.length
    ? `آخرین ${faNum(history.length)} کامیت شاخهٔ <bdi dir="auto">${esc(sel.name)}</bdi>`
    : `تاریخچهٔ شاخهٔ <bdi dir="auto">${esc(sel.name)}</bdi>`;
  const body = history.length
    ? `<div class="commit-list" data-scroll-key="history">${history.map((commit, index) => commitItemHTML(commit, index)).join('')}</div>`
    : `
      <div class="empty-inline is-sky">
        <span class="empty-icon">${icon('history')}</span>
        <b>تاریخچه هنوز خالی است</b>
        <p>${sel.unborn ? 'اولین کامیت را که ثبت کنی، همین‌جا با جزئیات کامل نمایش داده می‌شود.' : 'کامیتی برای نمایش در این شاخه پیدا نشد.'}</p>
      </div>
    `;
  return `
    <section class="panel history-panel">
      <div class="panel-head">
        <div class="panel-title">
          <span class="icon-tile tone-amber">${icon('history')}</span>
          <div class="panel-title-copy">
            <h2>تاریخچهٔ تغییرات</h2>
            <p>${subtitle}</p>
          </div>
        </div>
        ${history.length ? `<span class="count-badge" title="تعداد کامیت‌های نمایش‌داده‌شده">${faNum(history.length)}</span>` : ''}
      </div>
      ${body}
    </section>
  `;
}

function commitItemHTML(commit, index) {
  const dotClass = commit.pushed === true ? 'is-pushed' : commit.pushed === false ? 'is-local' : '';
  const tags = [];
  if (commit.refs && commit.refs.length) tags.push(refChipsHTML(commit.refs));
  tags.push(pushedChip(commit.pushed));
  return `
    <button type="button" class="commit-item ${index === 0 ? 'is-latest' : ''}" data-action="open-commit" data-hash="${esc(commit.hash)}" title="مشاهدهٔ جزئیات و تغییرات این کامیت">
      <span class="commit-timeline"><span class="commit-dot ${dotClass}"></span></span>
      <span class="commit-body">
        <span class="commit-subject">${esc(commit.subject)}</span>
        <span class="commit-meta">
          <span class="commit-author"><span class="avatar ${avatarTone(commit.author.name)}">${esc(initialOf(commit.author.name))}</span><span>${esc(commit.author.name)}</span></span>
          <span class="dot-sep"></span>
          <span class="commit-time" title="${esc(exactDate(commit.committedAt))}">${relativeTime(commit.committedAt)}</span>
          <code class="hash" dir="ltr">${esc(commit.shortHash)}</code>
        </span>
        <span class="commit-tags">${tags.join('')}</span>
      </span>
      <span class="commit-open">${icon('chevronLeft')}</span>
    </button>
  `;
}

function branchesPanelHTML(s) {
  const local = s.localBranches || [];
  const remote = s.remoteBranches || [];
  const selectedRef = s.selectedRef;
  const localRows = local.length
    ? local.map((branch) => branchRowHTML(branch, selectedRef)).join('')
    : '<div class="branch-empty">هیچ شاخهٔ محلی پیدا نشد.</div>';
  const remoteSection = remote.length
    ? `
      <button type="button" class="remote-toggle ${state.remoteOpen ? 'is-open' : ''}" data-action="toggle-remote" aria-expanded="${state.remoteOpen ? 'true' : 'false'}">
        <span class="remote-toggle-count">${icon('cloud')}<span>شاخه‌های ریموت</span><span class="count-badge">${faNum(remote.length)}</span></span>
        ${icon('chevronDown')}
      </button>
      ${state.remoteOpen ? `<div class="remote-group">${remote.map((branch) => branchRowHTML(branch, selectedRef)).join('')}</div>` : ''}
    `
    : '';
  return `
    <section class="panel branches-panel">
      <div class="panel-head">
        <div class="panel-title">
          <span class="icon-tile tone-sky">${icon('branch')}</span>
          <div class="panel-title-copy">
            <h2>شاخه‌ها</h2>
            <p>وضعیت هر شاخه، جداگانه</p>
          </div>
        </div>
        <span class="count-badge" title="تعداد شاخه‌های محلی">${faNum(local.length)} محلی</span>
      </div>
      <div class="branch-list" data-scroll-key="branches">
        <div class="branch-group-label"><span>شاخه‌های محلی</span><span>${faNum(local.length)}</span></div>
        ${localRows}
        ${remoteSection}
      </div>
    </section>
  `;
}

function branchRowHTML(branch, selectedRef) {
  const selected = branch.ref === selectedRef;
  const meta = pushMeta(branch);
  const glyph = branch.kind === 'remote' ? 'cloud' : branch.kind === 'detached' ? 'commit' : 'branch';
  const classes = ['branch-row'];
  if (selected) classes.push('is-selected');
  if (branch.isCurrent) classes.push('is-current');
  if (branch.kind === 'remote') classes.push('is-remote');

  let note = '';
  if (branch.unborn) note = '<span class="mini-chip viewing">تازه</span>';
  else if (branch.isCurrent && branch.kind === 'detached') note = '<span class="mini-chip current">جدا‌شده</span>';
  else if (branch.isCurrent) note = '<span class="mini-chip current">فعال</span>';

  const subParts = [];
  if (branch.unborn) {
    subParts.push('<span class="branch-subject">هنوز کامیتی ندارد</span>');
  } else if (branch.lastCommit) {
    subParts.push(`<span>${relativeTime(branch.lastCommit.committedAt)}</span>`);
    subParts.push(`<span class="branch-subject">${esc(branch.lastCommit.subject)}</span>`);
  }
  const sync = branch.kind === 'local' && branch.hasUpstream
    ? `<span class="branch-sync">${branch.ahead > 0 ? `<span class="up">↑${faNum(branch.ahead)}</span>` : ''}${branch.behind > 0 ? `<span class="down">↓${faNum(branch.behind)}</span>` : ''}</span>`
    : '';

  return `
    <button type="button" class="${classes.join(' ')}" data-action="select-branch" data-ref="${esc(branch.ref)}" title="مشاهدهٔ وضعیت شاخهٔ ${esc(branch.name)}">
      <span class="branch-glyph">${icon(glyph)}</span>
      <span class="branch-info">
        <span class="branch-name-line">
          <bdi class="branch-name">${esc(branch.name)}</bdi>
          ${note}
        </span>
        <span class="branch-sub">${subParts.join('')}${sync}</span>
      </span>
      <span class="push-chip tone-${meta.tone}" title="${esc(meta.full)}">${icon(meta.icon)}<span>${esc(meta.short)}</span></span>
    </button>
  `;
}

function remoteRowHTML(remote) {
  if (!remote) return '';
  return `
    <div class="remote-row" title="${esc(remote.url || remote.name)}">
      ${icon('cloud')}
      <span class="remote-url" dir="ltr">${esc(remote.url || remote.name)}</span>
      ${remote.url ? `<button type="button" class="copy-btn" data-action="copy-text" data-text="${esc(remote.url)}" title="کپی آدرس ریموت" aria-label="کپی آدرس ریموت">${icon('copy')}</button>` : ''}
    </div>
  `;
}

function preferredRemote(s, sel) {
  const remotes = s.repo.remotes || [];
  if (!remotes.length) return null;
  if (sel && sel.kind === 'remote') {
    const matches = remotes.filter((remote) => sel.name === remote.name || sel.name.startsWith(`${remote.name}/`));
    if (matches.length) return matches.sort((a, b) => b.name.length - a.name.length)[0];
  }
  if (sel && sel.upstreamRemote) {
    const match = remotes.find((remote) => remote.name === sel.upstreamRemote);
    if (match) return match;
    return { name: sel.upstreamRemote, url: '' };
  }
  return remotes.find((remote) => remote.name === 'origin') || remotes[0];
}

function syncActionsHTML(s, opts = {}) {
  const disabled = !s.operations.canFetch || Boolean(state.busy);
  const label = opts.label || 'واکشی از ریموت';
  return `
    <div class="sync-actions">
      ${actionButton({
        action: 'git-fetch',
        label,
        iconName: 'refresh',
        cls: 'btn-soft btn-sm',
        disabled,
        extra: `title="${esc(s.operations.canFetch ? 'بررسی تغییرات ریموت بدون ادغام (Fetch)' : 'هیچ ریموتی برای این مخزن تنظیم نشده است')}"`,
      })}
    </div>
  `;
}

function syncHeaderHTML(subtitle) {
  return `
    <div class="panel-head">
      <div class="panel-title">
        <span class="icon-tile tone-sky">${icon('cloud')}</span>
        <div class="panel-title-copy">
          <h2>وضعیت ریموت</h2>
          <p>${subtitle}</p>
        </div>
      </div>
    </div>
  `;
}

function syncPanelHTML(s) {
  const sel = s.selected;
  const remotes = s.repo.remotes || [];

  if (sel.kind === 'remote') {
    const remote = preferredRemote(s, sel);
    const last = sel.lastCommit;
    return `
      <section class="panel sync-panel">
        ${syncHeaderHTML('شاخهٔ ریموت فقط خواندنی است')}
        <div class="sync-body">
          <div class="push-card">
            <div class="push-card-head">
              <span class="push-card-label">${icon('cloud')}<span>آخرین کامیت روی ریموت</span></span>
              <span class="chip tone-info">${icon('cloud')}<span>ریموت</span></span>
            </div>
            <div class="push-time">${last ? relativeTime(last.committedAt) : '—'}</div>
            <div class="push-exact">${last ? exactDate(last.committedAt) : 'زمانی ثبت نشده'}</div>
            ${last ? `<div class="push-commit"><span class="push-commit-label">آخرین کامیت</span><span class="push-commit-subject" title="${esc(last.subject)}">${esc(last.subject)}</span><span class="push-commit-meta"><span class="avatar ${avatarTone(last.author.name)}">${esc(initialOf(last.author.name))}</span><span>${esc(last.author.name)}</span><span class="dot-sep"></span><code class="hash" dir="ltr">${esc(last.shortHash)}</code></span></div>` : ''}
          </div>
          <div class="sync-empty">این شاخه مال ریموت است و فقط برای مشاهده انتخاب می‌شود. برای تغییر، یکی از شاخه‌های محلی را فعال کن.</div>
          ${remoteRowHTML(remote)}
          ${syncActionsHTML(s)}
        </div>
      </section>
    `;
  }

  if (sel.kind === 'detached') {
    const remote = preferredRemote(s, null);
    return `
      <section class="panel sync-panel">
        ${syncHeaderHTML('HEAD جدا‌شده؛ شاخهٔ فعالی وجود ندارد')}
        <div class="sync-body">
          <div class="push-card is-neutral">
            <div class="push-card-head">
              <span class="push-card-label">${icon('commit')}<span>وضعیت HEAD</span></span>
              <span class="chip tone-warn">${icon('alertTriangle')}<span>جدا‌شده</span></span>
            </div>
            <div class="push-time is-empty">روی هیچ شاخه‌ای نیستی</div>
            <p class="push-tip">برای ارسال، دریافت یا کامیتِ قابل پیگیری، اول یکی از شاخه‌های محلی را از فهرست شاخه‌ها فعال کن.</p>
          </div>
          ${remoteRowHTML(remote)}
          ${syncActionsHTML(s)}
        </div>
      </section>
    `;
  }

  const hasUp = Boolean(sel.hasUpstream);
  const moment = pushMoment(sel);
  const meta = pushMeta(sel);
  const remote = preferredRemote(s, sel);
  const diagram = `
    <div class="sync-diagram">
      <div class="sync-node">
        <span class="sync-dot"></span>
        <div class="sync-node-copy"><small>شاخهٔ محلی</small><bdi class="sync-name" title="${esc(sel.name)}">${esc(sel.name)}</bdi></div>
      </div>
      <div class="sync-mid">
        ${hasUp
          ? sel.ahead === 0 && sel.behind === 0
            ? `<span class="sync-pill is-ok">${icon('check')} هم‌گام</span>`
            : `${sel.ahead > 0 ? `<span class="sync-pill is-up">↑ ${faNum(sel.ahead)}</span>` : ''}${sel.behind > 0 ? `<span class="sync-pill is-down">↓ ${faNum(sel.behind)}</span>` : ''}`
          : sel.upstreamGone
            ? '<span class="sync-pill">حذف شده</span>'
            : '<span class="sync-pill">متصل نیست</span>'}
      </div>
      <div class="sync-node is-remote">
        <div class="sync-node-copy"><small>ریموت</small><bdi class="sync-name" title="${hasUp ? esc(sel.upstream) : ''}">${hasUp ? esc(sel.upstream) : '—'}</bdi></div>
        <span class="sync-dot remote ${hasUp ? 'is-on' : ''}"></span>
      </div>
    </div>
  `;

  let pushCard;
  if (hasUp) {
    const commit = moment && sel.lastPush ? sel.lastPush.commit : null;
    const sourceTip = moment && moment.source === 'tip'
      ? 'این زمان از آخرین کامیت موجود روی ریموت خوانده شده است؛ زمان دقیق push در تاریخچهٔ محلی ثبت نشده.'
      : 'این زمان، آخرین push ثبت‌شده در تاریخچهٔ محلی مخزن است.';
    pushCard = `
      <div class="push-card ${meta.tone === 'warn' ? 'is-warn' : ''}">
        <div class="push-card-head">
          <span class="push-card-label">${icon('cloudUpload')}<span>آخرین پوش</span></span>
          <span class="push-chip tone-${meta.tone}">${icon(meta.icon)}<span>${esc(meta.full)}</span></span>
        </div>
        <div class="push-time">${moment ? relativeTime(moment.iso) : '—'}</div>
        <div class="push-exact">${moment ? exactDate(moment.iso) : 'زمانی در دسترس نیست'}</div>
        <p class="push-tip">${sourceTip}</p>
        ${commit ? `
          <div class="push-commit">
            <span class="push-commit-label">آخرین کامیت روی ریموت</span>
            <span class="push-commit-subject" title="${esc(commit.subject)}">${esc(commit.subject)}</span>
            <span class="push-commit-meta">
              <span class="avatar ${avatarTone(commit.author.name)}">${esc(initialOf(commit.author.name))}</span>
              <span>${esc(commit.author.name)}</span>
              <span class="dot-sep"></span>
              <span>${relativeTime(commit.committedAt)}</span>
              <button type="button" class="hash code-chip" data-action="copy-text" data-text="${esc(commit.hash)}" title="کپی هش کامل کامیت">${esc(commit.shortHash)}</button>
            </span>
          </div>
        ` : ''}
      </div>
    `;
  } else if (sel.upstreamGone) {
    pushCard = `
      <div class="push-card is-warn">
        <div class="push-card-head">
          <span class="push-card-label">${icon('alertTriangle')}<span>اتصال ریموت</span></span>
          <span class="push-chip tone-danger">${icon('alertTriangle')}<span>ریموت حذف شد</span></span>
        </div>
        <div class="push-time is-empty">شاخهٔ ریموت دیگر وجود ندارد</div>
        <p class="push-tip">شاخهٔ ریموتِ این شاخه حذف شده است. با زدن دکمهٔ Push، شاخه دوباره روی ریموت ساخته و متصل می‌شود.</p>
      </div>
    `;
  } else {
    pushCard = `
      <div class="push-card is-neutral">
        <div class="push-card-head">
          <span class="push-card-label">${icon('cloudUpload')}<span>آخرین پوش</span></span>
          <span class="push-chip tone-muted">${icon('cloudUpload')}<span>پوش نشده</span></span>
        </div>
        <div class="push-time is-empty">هنوز پوش نشده</div>
        <p class="push-tip">${sel.unborn
          ? 'اولین کامیت را ثبت کن؛ بعد از آن می‌توانی این شاخه را به ریموت ارسال کنی.'
          : remotes.length
            ? 'با اولین Push، این شاخه به‌صورت خودکار به ریموت متصل می‌شود و از این به بعد وضعیت ارسالش همین‌جا نمایش داده می‌شود.'
            : 'برای این مخزن هنوز ریموتی تنظیم نشده است. اول با دستور زیر یک ریموت اضافه کن:'}</p>
        ${!remotes.length ? '<div class="sync-empty">هیچ ریموتی تنظیم نشده است.<br><code>git remote add origin &lt;remote-url&gt;</code></div>' : ''}
      </div>
    `;
  }

  return `
    <section class="panel sync-panel">
      ${syncHeaderHTML('آخرین ارسال و اتصال این شاخه')}
      <div class="sync-body">
        ${diagram}
        ${pushCard}
        ${remoteRowHTML(remote)}
        ${syncActionsHTML(s)}
      </div>
    </section>
  `;
}
