'use strict';

const { execFile } = require('node:child_process');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');

const FIELD = '\x1f';
const HISTORY_LIMIT = 30;
const DIFF_LIMIT = 120 * 1024;
const MAX_BUFFER = 24 * 1024 * 1024;

class AppError extends Error {
  constructor(message, detail = '', code = 'APP_ERROR') {
    super(message);
    this.name = 'AppError';
    this.detail = detail;
    this.code = code;
  }
}

class GitError extends Error {
  constructor(detail, meta = {}) {
    super(detail);
    this.name = 'GitError';
    this.detail = detail;
    Object.assign(this, meta);
  }
}

const baseEnv = {
  ...process.env,
  LC_ALL: 'C',
  LANG: 'C',
  LANGUAGE: 'C',
  GIT_TERMINAL_PROMPT: '0',
  GCM_INTERACTIVE: 'never',
  GIT_PAGER: 'cat',
  PAGER: 'cat',
  GIT_EDITOR: 'true',
};

function execGit(repoPath, args, options = {}) {
  const fullArgs = ['-C', repoPath, '-c', 'core.quotepath=false', ...args];
  return new Promise((resolve, reject) => {
    execFile(
      'git',
      fullArgs,
      {
        cwd: repoPath,
        env: { ...baseEnv, ...(options.env || {}) },
        encoding: 'utf8',
        maxBuffer: options.maxBuffer || MAX_BUFFER,
        windowsHide: true,
        timeout: options.timeout || 30000,
      },
      (error, stdout, stderr) => {
        if (error) {
          const detail = [stderr, stdout].filter(Boolean).join('\n').trim() || error.message;
          reject(
            new GitError(detail, {
              code: error.code,
              killed: Boolean(error.killed),
              signal: error.signal,
              stdout: stdout || '',
              stderr: stderr || '',
            })
          );
          return;
        }
        resolve({ stdout: stdout || '', stderr: stderr || '' });
      }
    );
  });
}

async function tryGit(repoPath, args, options) {
  try {
    return await execGit(repoPath, args, options);
  } catch (error) {
    if (error instanceof GitError) return null;
    throw error;
  }
}

function stripWrappingQuotes(value) {
  let text = String(value ?? '').trim();
  if (text.length >= 2 && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

async function openRepo(input, options = {}) {
  let target = stripWrappingQuotes(input);
  if (!target) throw new AppError('مسیر مخزن را وارد کن.');
  if (target === '~' || target.startsWith('~/') || target.startsWith('~\\')) {
    target = path.join(os.homedir(), target.slice(1));
  }
  let resolved = path.resolve(target);
  if (options.trusted) {
    if (path.basename(resolved) === '.git') resolved = path.dirname(resolved);
    return resolved;
  }
  let stat;
  try {
    stat = await fs.stat(resolved);
  } catch {
    throw new AppError('این مسیر روی سیستم پیدا نشد. مسیر را دوباره بررسی کن.');
  }
  if (stat.isFile()) resolved = path.dirname(resolved);
  if (path.basename(resolved) === '.git') resolved = path.dirname(resolved);

  let top;
  try {
    top = await execGit(resolved, ['rev-parse', '--show-toplevel'], { timeout: 10000 });
  } catch (error) {
    if (error instanceof GitError) {
      if (error.code === 'ENOENT') throw new AppError('Git روی سیستم نصب نیست یا در مسیر اجرایی قرار ندارد.');
      throw new AppError('این پوشه یک مخزن گیت نیست. پوشهٔ ریشهٔ پروژه را انتخاب کن.');
    }
    throw error;
  }

  const root = path.resolve(top.stdout.trim());
  const bare = await tryGit(root, ['rev-parse', '--is-bare-repository']);
  if (bare && bare.stdout.trim() === 'true') {
    throw new AppError('مخزن‌های Bare پشتیبانی نمی‌شوند؛ مخزنی با پوشهٔ کاری انتخاب کن.');
  }
  return root;
}

function samePath(a, b) {
  const left = path.resolve(a);
  const right = path.resolve(b);
  return process.platform === 'win32' ? left.toLowerCase() === right.toLowerCase() : left === right;
}

function sanitizeRemoteUrl(url) {
  return String(url || '').replace(/\/\/[^/@\s]+@/, '//***@');
}

async function resolveGitDir(repoPath) {
  const dotGit = path.join(repoPath, '.git');
  try {
    const stat = await fs.stat(dotGit);
    if (stat.isDirectory()) return dotGit;
    if (stat.isFile()) {
      const text = await fs.readFile(dotGit, 'utf8');
      const match = text.match(/^gitdir:\s*(.+?)\s*$/m);
      if (match) return path.resolve(repoPath, match[1]);
    }
  } catch {
    /* fall back to the conventional location */
  }
  return dotGit;
}

async function getHeadState(repoPath) {
  const [symbolic, head] = await Promise.all([
    tryGit(repoPath, ['symbolic-ref', '--quiet', '--short', 'HEAD']),
    tryGit(repoPath, ['rev-parse', '--verify', '--quiet', 'HEAD^{commit}']),
  ]);
  const branch = symbolic ? symbolic.stdout.trim() || null : null;
  const headHash = head ? head.stdout.trim() || null : null;
  const hasHead = Boolean(headHash);
  const detached = !branch && hasHead;
  const unborn = Boolean(branch) && !hasHead;
  const currentRef = branch ? `refs/heads/${branch}` : hasHead ? 'HEAD' : null;
  return { branch, headHash, hasHead, detached, unborn, currentRef };
}

const CODE_LABELS = {
  M: 'اصلاح‌شده',
  A: 'افزوده‌شده',
  D: 'حذف‌شده',
  R: 'تغییرنام‌یافته',
  C: 'کپی‌شده',
  T: 'تغییر نوع',
  '?': 'ردیابی‌نشده',
  '!': 'تعارض',
};

function conflictCodes() {
  return new Set(['DD', 'AU', 'UD', 'UA', 'DU', 'AA', 'UU']);
}

function parseStatusV2(stdout) {
  const tokens = stdout.split('\0');
  if (tokens.length && tokens[tokens.length - 1] === '') tokens.pop();

  const broken = conflictCodes();
  const changes = [];
  let oid = null;
  let headName = null;

  const addChange = (xy, filePath, origPath) => {
    const x = xy[0];
    const y = xy[1];
    const untracked = x === '?' && y === '?';
    const conflict = broken.has(xy) || x === 'U' || y === 'U';
    const staged = !untracked && !conflict && x !== '.';
    const unstaged = conflict || (!untracked && y !== '.');
    const code = conflict ? '!' : untracked ? '?' : x !== '.' ? x : y;
    if (!filePath) return;
    changes.push({
      path: filePath,
      origPath,
      x,
      y,
      code,
      kind: CODE_LABELS[code] ? code : 'M',
      label: CODE_LABELS[code] || CODE_LABELS.M,
      untracked,
      conflict,
      staged,
      unstaged,
      fullyStaged: staged && !unstaged && !untracked,
      partiallyStaged: staged && unstaged,
    });
  };

  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    if (!token) continue;
    if (token.startsWith('# ')) {
      const line = token.replace(/\r?\n$/, '');
      if (line.startsWith('# branch.oid ')) oid = line.slice(13).trim();
      else if (line.startsWith('# branch.head ')) headName = line.slice(14).trim();
      continue;
    }
    if (token.startsWith('1 ')) {
      const match = token.match(/^1 (\S\S) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (.*)$/s);
      if (match) addChange(match[1], match[8], null);
      continue;
    }
    if (token.startsWith('2 ')) {
      const match = token.match(/^2 (\S\S) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (.*)$/s);
      if (match) {
        const origPath = tokens[index + 1] === undefined ? null : tokens[index + 1];
        index += 1;
        addChange(match[1], match[9], origPath);
      }
      continue;
    }
    if (token.startsWith('u ')) {
      const match = token.match(/^u (\S\S) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (\S+) (.*)$/s);
      if (match) addChange(match[1], match[10], null);
      continue;
    }
    if (token.startsWith('? ')) {
      addChange('??', token.slice(2), null);
    }
  }

  changes.sort((a, b) => a.path.localeCompare(b.path, 'fa'));

  const branch = headName && headName !== '(detached)' && headName !== '(unknown)' ? headName : null;
  const headHash = oid && oid !== '(initial)' ? oid : null;
  const hasHead = Boolean(headHash);
  const detached = !branch && hasHead;
  const unborn = Boolean(branch) && !hasHead;
  const currentRef = branch ? `refs/heads/${branch}` : hasHead ? 'HEAD' : null;
  return {
    head: { branch, headHash, hasHead, detached, unborn, currentRef },
    changes,
  };
}

async function getStatusState(repoPath) {
  const { stdout } = await execGit(repoPath, ['status', '--porcelain=v2', '--branch', '-z', '--untracked-files=all']);
  return parseStatusV2(stdout);
}

async function getWorkingChanges(repoPath) {
  const state = await getStatusState(repoPath);
  return state.changes;
}

function summarizeChanges(changes) {
  const stats = {
    total: changes.length,
    staged: 0,
    unstaged: 0,
    untracked: 0,
    conflicts: 0,
    hasStaged: false,
    allStaged: changes.length > 0,
    clean: changes.length === 0,
  };
  for (const change of changes) {
    if (change.staged) stats.staged += 1;
    if (change.unstaged || change.untracked) stats.unstaged += 1;
    if (change.untracked) stats.untracked += 1;
    if (change.conflict) stats.conflicts += 1;
    if (!change.fullyStaged) stats.allStaged = false;
  }
  stats.hasStaged = stats.staged > 0;
  return stats;
}

function parseCount(text, word) {
  const match = String(text || '').match(new RegExp(`${word} (\\d+)`));
  return match ? Number(match[1]) : 0;
}

function makeCommit(fields) {
  return {
    hash: fields.hash,
    shortHash: fields.hash.slice(0, 7),
    subject: fields.subject || '(بدون عنوان)',
    author: { name: fields.author || 'ناشناس', email: fields.email || '' },
    committedAt: fields.committedAt,
  };
}

async function readReflogEntries(gitDir, ref) {
  try {
    const file = path.join(gitDir, 'logs', ...String(ref).split('/'));
    const text = await fs.readFile(file, 'utf8');
    const lines = text.split(/\r?\n/).filter(Boolean).slice(-16).reverse();
    const entries = [];
    for (const line of lines) {
      const tabIndex = line.indexOf('\t');
      const meta = tabIndex >= 0 ? line.slice(0, tabIndex) : line;
      const subject = tabIndex >= 0 ? line.slice(tabIndex + 1) : '';
      const match = meta.match(/^[0-9a-f]+ ([0-9a-f]+) .* (\d+) ([+-]\d{4})$/);
      if (!match) continue;
      entries.push({ hash: match[1], at: new Date(Number(match[2]) * 1000).toISOString(), subject });
    }
    return entries;
  } catch {
    return [];
  }
}

async function getRemotePushInfo(gitDir, remoteRef, tip) {
  if (!remoteRef || !tip) return null;
  const entries = await readReflogEntries(gitDir, remoteRef);
  const pushEntry = entries.find((entry) => /^update by push/i.test(entry.subject)) || null;
  const latest = entries[0] || null;
  let remoteUpdateType = null;
  if (latest) {
    if (/^update by push/i.test(latest.subject)) remoteUpdateType = 'push';
    else if (/^fetch\b/i.test(latest.subject)) remoteUpdateType = 'fetch';
    else remoteUpdateType = 'other';
  }
  return {
    pushedAt: pushEntry ? pushEntry.at : null,
    remoteTipAt: tip.committedAt || null,
    remoteUpdatedAt: latest ? latest.at : tip.committedAt || null,
    remoteUpdateType,
    commit: tip,
  };
}

async function mapLimit(items, limit, worker) {
  const results = new Array(items.length);
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const current = cursor;
      cursor += 1;
      results[current] = await worker(items[current], current);
    }
  });
  await Promise.all(runners);
  return results;
}

function pushStateFor(branch) {
  if (branch.kind === 'remote') return 'remote';
  if (branch.kind === 'detached') return 'detached';
  if (branch.upstreamGone) return 'gone';
  if (!branch.hasUpstream) return 'never';
  if (branch.ahead > 0) return 'ahead';
  return 'pushed';
}

async function getBranches(repoPath, head, workingStats, gitDir) {
  const actualGitDir = gitDir || (await resolveGitDir(repoPath));
  const format = [
    '%(refname)',
    '%(refname:short)',
    '%(objectname)',
    '%(committerdate:iso-strict)',
    '%(subject)',
    '%(authorname)',
    '%(authoremail)',
    '%(upstream)',
    '%(upstream:short)',
    '%(upstream:remotename)',
    '%(upstream:track)',
    '%(HEAD)',
    '%(symref)',
  ].join('%00');

  const { stdout } = await execGit(repoPath, ['for-each-ref', `--format=${format}`, 'refs/heads', 'refs/remotes']);
  const rows = stdout
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => line.split('\0'));

  const remotesByRef = new Map();
  const localRows = [];
  const remoteRows = [];

  for (const row of rows) {
    const [ref, name, hash, committedAt, subject, author, email, upstreamRef, upstreamShort, upstreamRemote, track, marker, symref] = row;
    const tip = {
      hash,
      shortHash: String(hash || '').slice(0, 7),
      subject: subject || '(بدون عنوان)',
      author: { name: author || 'ناشناس', email: email || '' },
      committedAt,
    };
    if (ref.startsWith('refs/heads/')) {
      const gone = /\[gone\]/i.test(track || '');
      const hasUpstream = Boolean(upstreamRef) && !gone;
      localRows.push({
        ref,
        name,
        kind: 'local',
        isCurrent: marker === '*' || (Boolean(head.branch) && ref === head.currentRef),
        upstream: upstreamShort || null,
        upstreamRef: upstreamRef || null,
        upstreamRemote: upstreamRemote || null,
        upstreamGone: Boolean(upstreamRef) && gone,
        hasUpstream,
        ahead: hasUpstream ? parseCount(track, 'ahead') : null,
        behind: hasUpstream ? parseCount(track, 'behind') : null,
        lastCommit: tip,
        lastPush: null,
        dirty: null,
        unborn: false,
      });
    } else if (ref.startsWith('refs/remotes/')) {
      if (symref || name.endsWith('/HEAD')) continue;
      const entry = {
        ref,
        name,
        kind: 'remote',
        isCurrent: false,
        upstream: null,
        upstreamRef: null,
        upstreamRemote: null,
        upstreamGone: false,
        hasUpstream: false,
        ahead: null,
        behind: null,
        lastCommit: tip,
        lastPush: null,
        dirty: null,
        unborn: false,
      };
      remotesByRef.set(ref, entry);
      remoteRows.push(entry);
    }
  }

  if (head.unborn && head.branch && !localRows.some((branch) => branch.ref === head.currentRef)) {
    localRows.push({
      ref: head.currentRef,
      name: head.branch,
      kind: 'local',
      isCurrent: true,
      upstream: null,
      upstreamRef: null,
      upstreamRemote: null,
      upstreamGone: false,
      hasUpstream: false,
      ahead: null,
      behind: null,
      lastCommit: null,
      lastPush: null,
      dirty: null,
      unborn: true,
    });
  }

  if (head.detached) {
    const detail = await tryGit(repoPath, [
      'log',
      '-1',
      `--format=%H${FIELD}%s${FIELD}%an${FIELD}%ae${FIELD}%cI`,
      'HEAD',
      '--',
    ]);
    let tip = null;
    if (detail) {
      const [hash, subject, author, email, committedAt] = detail.stdout.replace(/\r?\n$/, '').split(FIELD);
      tip = {
        hash,
        shortHash: String(hash || '').slice(0, 7),
        subject: subject || '(بدون عنوان)',
        author: { name: author || 'ناشناس', email: email || '' },
        committedAt,
      };
    }
    localRows.unshift({
      ref: 'HEAD',
      name: 'HEAD',
      kind: 'detached',
      isCurrent: true,
      upstream: null,
      upstreamRef: null,
      upstreamRemote: null,
      upstreamGone: false,
      hasUpstream: false,
      ahead: null,
      behind: null,
      lastCommit: tip,
      lastPush: null,
      dirty: null,
      unborn: false,
    });
  }

  const pushInfoByRef = new Map();
  await mapLimit([...localRows, ...remoteRows], 8, async (branch) => {
    if (branch.kind === 'detached') return;
    if (branch.kind === 'local') {
      if (branch.hasUpstream && branch.upstreamRef) {
        const tipEntry = remotesByRef.get(branch.upstreamRef);
        const tip = tipEntry ? tipEntry.lastCommit : branch.lastCommit;
        const info = await getRemotePushInfo(actualGitDir, branch.upstreamRef, tip);
        if (info) pushInfoByRef.set(branch.ref, info);
      }
      return;
    }
    const info = await getRemotePushInfo(actualGitDir, branch.ref, branch.lastCommit);
    if (info) pushInfoByRef.set(branch.ref, info);
  });

  for (const branch of [...localRows, ...remoteRows]) {
    if (branch.kind !== 'detached') {
      branch.lastPush = pushInfoByRef.get(branch.ref) || null;
      branch.pushState = pushStateFor(branch);
    } else {
      branch.pushState = 'detached';
    }
    if (branch.kind === 'local' && branch.isCurrent) {
      branch.dirty = !workingStats.clean;
    }
  }

  const byDate = (a, b) => {
    const left = a.lastCommit ? Date.parse(a.lastCommit.committedAt) || 0 : 0;
    const right = b.lastCommit ? Date.parse(b.lastCommit.committedAt) || 0 : 0;
    return right - left;
  };

  localRows.sort((a, b) => {
    if (a.isCurrent !== b.isCurrent) return a.isCurrent ? -1 : 1;
    return byDate(a, b);
  });
  remoteRows.sort(byDate);

  return { local: localRows, remote: remoteRows, all: [...localRows, ...remoteRows] };
}

function parseRefs(decoration, branches) {
  if (!decoration) return [];
  const remoteNames = new Set(branches.remote.map((branch) => branch.name));
  const refs = [];
  for (const raw of decoration.split(', ')) {
    const part = raw.trim();
    if (!part) continue;
    if (part.startsWith('tag: ')) {
      refs.push({ type: 'tag', name: part.slice(5) });
    } else if (part.startsWith('HEAD -> ')) {
      refs.push({ type: 'head', name: 'HEAD' });
      refs.push({ type: 'branch', name: part.slice(8) });
    } else if (part === 'HEAD') {
      refs.push({ type: 'head', name: 'HEAD' });
    } else if (part.endsWith('/HEAD')) {
      continue;
    } else if (remoteNames.has(part)) {
      refs.push({ type: 'remote', name: part });
    } else {
      refs.push({ type: 'branch', name: part });
    }
  }
  return refs;
}

async function getHistory(repoPath, selected, branches, limit = HISTORY_LIMIT) {
  if (!selected || selected.unborn) return [];
  const needsUnpushed = selected.kind === 'local' && selected.hasUpstream && selected.upstreamRef;
  const [raw, unpushedRaw] = await Promise.all([
    tryGit(repoPath, [
      'log',
      '-z',
      '-n',
      String(limit),
      '--date=iso-strict',
      `--format=%H${FIELD}%h${FIELD}%s${FIELD}%an${FIELD}%ae${FIELD}%aI${FIELD}%cI${FIELD}%D`,
      selected.ref,
      '--',
    ]),
    needsUnpushed
      ? tryGit(repoPath, [
          'rev-list',
          '-n',
          String(Math.max(limit * 2, 100)),
          selected.ref,
          '--not',
          selected.upstreamRef,
        ])
      : Promise.resolve(null),
  ]);
  if (!raw) return [];

  const records = raw.stdout.split('\0').filter((record) => record && record.trim());
  const commits = [];
  for (const record of records) {
    const fields = record.replace(/^\r?\n/, '').split(FIELD);
    if (fields.length < 8) continue;
    const [hash, shortHash, subject, author, email, authoredAt, committedAt, decoration] = fields;
    commits.push({
      hash,
      shortHash,
      subject: subject || '(بدون عنوان)',
      author: { name: author || 'ناشناس', email: email || '' },
      authoredAt,
      committedAt,
      refs: parseRefs(decoration, branches),
      pushed: null,
    });
  }

  if (selected.kind === 'remote') {
    for (const commit of commits) commit.pushed = true;
    return commits;
  }
  if (selected.kind === 'detached') {
    for (const commit of commits) commit.pushed = null;
    return commits;
  }
  if (!needsUnpushed) {
    for (const commit of commits) commit.pushed = false;
    return commits;
  }
  if (!unpushedRaw) {
    for (const commit of commits) commit.pushed = null;
    return commits;
  }
  const unpushed = new Set(unpushedRaw.stdout.split(/\s+/).filter(Boolean));
  for (const commit of commits) commit.pushed = !unpushed.has(commit.hash);
  return commits;
}

async function getRemotes(repoPath) {
  const { stdout } = await execGit(repoPath, ['remote', '-v']);
  const found = new Map();
  for (const line of stdout.split(/\r?\n/)) {
    const match = line.match(/^(\S+)\t(.*) \((fetch|push)\)$/);
    if (!match) continue;
    const name = match[1];
    if (match[3] === 'fetch' || !found.has(name)) found.set(name, match[2]);
  }
  return [...found.entries()].map(([name, url]) => ({ name, url: sanitizeRemoteUrl(url) }));
}

async function getRepoFlags(gitDir) {
  const markers = [
    ['MERGE_HEAD', 'merging'],
    ['CHERRY_PICK_HEAD', 'cherry-picking'],
    ['REVERT_HEAD', 'reverting'],
    ['BISECT_LOG', 'bisecting'],
  ];
  const flags = [];
  for (const [file, flag] of markers) {
    try {
      await fs.access(path.join(gitDir, file));
      flags.push(flag);
    } catch {
      // marker missing
    }
  }
  for (const dir of ['rebase-merge', 'rebase-apply']) {
    try {
      await fs.access(path.join(gitDir, dir));
      if (!flags.includes('rebasing')) flags.push('rebasing');
    } catch {
      // directory missing
    }
  }
  return flags;
}

async function getSnapshot(input, selectedRef = null, options = {}) {
  const repoPath = await openRepo(input, { trusted: Boolean(options.trustedPath) });
  const gitDir = await resolveGitDir(repoPath);
  const [statusState, remotes, flags] = await Promise.all([
    getStatusState(repoPath),
    getRemotes(repoPath),
    getRepoFlags(gitDir),
  ]);
  const head = statusState.head;
  const changes = statusState.changes;
  const workingStats = summarizeChanges(changes);
  const branchesData = await getBranches(repoPath, head, workingStats, gitDir);
  const branches = { local: branchesData.local, remote: branchesData.remote, all: branchesData.all };

  let selected = null;
  if (selectedRef) selected = branches.all.find((branch) => branch.ref === selectedRef) || null;
  if (!selected) selected = branches.all[0] || null;

  if (selected && selected.kind === 'local') {
    selected.pushState = pushStateFor(selected);
  }

  const history = await getHistory(repoPath, selected, branches, options.historyLimit || HISTORY_LIMIT);
  const showChanges = Boolean(selected && selected.isCurrent);
  const canStage = Boolean(selected && selected.isCurrent && changes.length > 0);
  const hasRemote = remotes.length > 0;
  const isLocalCurrent = Boolean(selected && selected.kind === 'local' && selected.isCurrent);
  const selectedHasUpstream = Boolean(selected && isLocalCurrent && selected.hasUpstream);

  const operations = {
    showChanges,
    canStage,
    canCommit: isLocalCurrent && workingStats.hasStaged,
    canPull: selectedHasUpstream && !head.unborn,
    canPush: isLocalCurrent && !head.unborn && (selectedHasUpstream || hasRemote),
    canFetch: hasRemote,
    canCheckout: Boolean(selected && selected.kind === 'local' && !selected.isCurrent),
    canCreateBranch: false,
    hasRemote,
    detached: head.detached,
    unborn: head.unborn,
  };

  return {
    repo: {
      name: path.basename(repoPath),
      path: repoPath,
      gitDir,
      remotes,
      flags,
    },
    head: {
      branch: head.branch,
      hash: head.headHash,
      hasHead: head.hasHead,
      detached: head.detached,
      unborn: head.unborn,
      currentRef: head.currentRef,
    },
    generatedAt: new Date().toISOString(),
    selectedRef: selected ? selected.ref : null,
    selected,
    branches: branches.all,
    localBranches: branches.local,
    remoteBranches: branches.remote,
    working: {
      changes,
      stats: workingStats,
      ownerRef: head.currentRef,
      visible: showChanges,
    },
    history,
    operations,
  };
}

function isInside(parent, child) {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

function toPatchForUntracked(relPath, content) {
  const normalized = relPath.replace(/\\/g, '/');
  const lines = content.split(/\r?\n/);
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  const header = [
    `diff --git a/${normalized} b/${normalized}`,
    'new file mode 100644',
    '--- /dev/null',
    `+++ b/${normalized}`,
  ];
  if (!lines.length) return header.join('\n');
  return [...header, `@@ -0,0 +1,${lines.length} @@`, ...lines.map((line) => `+${line}`)].join('\n');
}

function isBinaryBuffer(buffer) {
  const sample = buffer.subarray(0, Math.min(buffer.length, 8000));
  return sample.includes(0);
}

async function gitDiff(repoPath, args) {
  const result = await execGit(repoPath, [
    'diff',
    '--no-color',
    '--no-ext-diff',
    '--no-textconv',
    ...args,
  ]);
  return result.stdout;
}

function looksBinaryPatch(patch) {
  return /^Binary files .* differ$/m.test(patch) || /^GIT binary patch$/m.test(patch);
}

async function getWorkingDiff(input, file, requestedMode = 'auto', options = {}) {
  const repoPath = await openRepo(input, { trusted: Boolean(options.trustedPath) });
  const changes = await getWorkingChanges(repoPath);
  const item = changes.find((change) => change.path === file);
  if (!item) throw new AppError('این فایل دیگر تغییری ندارد؛ فهرست به‌روزرسانی شد.');

  const paths = [item.path, item.origPath].filter(Boolean);
  let mode = requestedMode || 'auto';

  if (item.untracked) {
    mode = 'untracked';
  } else if (mode === 'auto' || !['staged', 'unstaged'].includes(mode)) {
    mode = item.partiallyStaged ? 'all' : item.staged && !item.unstaged ? 'staged' : 'unstaged';
  } else if (mode === 'staged' && !item.staged) {
    mode = 'unstaged';
  } else if (mode === 'unstaged' && !item.unstaged) {
    mode = item.staged ? 'staged' : 'unstaged';
  }

  let patch = '';
  let binary = false;
  let truncated = false;

  if (mode === 'untracked') {
    const fullPath = path.resolve(repoPath, item.path);
    if (!isInside(repoPath, fullPath)) throw new AppError('مسیر فایل معتبر نیست.');
    let handle;
    try {
      handle = await fs.open(fullPath, 'r');
      const stat = await handle.stat();
      const length = Math.min(stat.size, DIFF_LIMIT + 1);
      const buffer = Buffer.alloc(length);
      await handle.read(buffer, 0, length, 0);
      if (isBinaryBuffer(buffer)) {
        binary = true;
      } else {
        truncated = stat.size > DIFF_LIMIT;
        const content = buffer.subarray(0, Math.min(buffer.length, DIFF_LIMIT)).toString('utf8');
        patch = toPatchForUntracked(item.path, content);
      }
    } catch {
      throw new AppError('خواندن محتوای این فایل ممکن نشد.');
    } finally {
      if (handle) await handle.close();
    }
  } else {
    let parts = [];
    if (mode === 'staged') {
      parts = [await gitDiff(repoPath, ['--cached', '--', ...paths])];
    } else if (mode === 'unstaged') {
      parts = [await gitDiff(repoPath, ['--', ...paths])];
    } else {
      const cached = await gitDiff(repoPath, ['--cached', '--', ...paths]);
      const worktree = await gitDiff(repoPath, ['--', ...paths]);
      parts = [cached, worktree].filter((part) => part.trim());
    }
    patch = parts.join('\n');
    binary = looksBinaryPatch(patch);
    if (binary) patch = '';
    if (patch.length > DIFF_LIMIT) {
      truncated = true;
      patch = patch.slice(0, DIFF_LIMIT);
    }
  }

  return {
    file: item.path,
    origPath: item.origPath,
    mode,
    patch,
    binary,
    truncated,
    change: item,
  };
}

function normalizeDetail(text) {
  return String(text || '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/\r\n/g, '\n')
    .trim()
    .slice(0, 6000);
}

async function getCommitDetail(input, hash, options = {}) {
  const repoPath = await openRepo(input, { trusted: Boolean(options.trustedPath) });
  if (!/^[0-9a-fA-F]{4,64}$/.test(String(hash || ''))) throw new AppError('شناسهٔ کامیت معتبر نیست.');
  const verified = await tryGit(repoPath, ['rev-parse', '--verify', '--quiet', `${hash}^{commit}`]);
  if (!verified) throw new AppError('این کامیت در مخزن پیدا نشد.');
  const fullHash = verified.stdout.trim();

  const metaResult = await execGit(repoPath, [
    'show',
    '-s',
    '--date=iso-strict',
    `--format=%H${FIELD}%h${FIELD}%s${FIELD}%an${FIELD}%ae${FIELD}%aI${FIELD}%cI${FIELD}%B`,
    fullHash,
  ]);
  const [full, shortHash, subject, author, email, authoredAt, committedAt, ...bodyParts] = metaResult.stdout.split(FIELD);
  const body = bodyParts.join(FIELD).trim();

  const patchResult = await execGit(
    repoPath,
    ['show', '--no-color', '--no-ext-diff', '--no-textconv', '--format=', '--first-parent', '-m', '--patch', fullHash],
    { maxBuffer: MAX_BUFFER }
  );
  let patch = patchResult.stdout.replace(/^\r?\n/, '');
  let binary = looksBinaryPatch(patch);
  let truncated = false;
  if (binary) patch = '';
  if (patch.length > DIFF_LIMIT) {
    truncated = true;
    patch = patch.slice(0, DIFF_LIMIT);
  }

  return {
    commit: {
      hash: full,
      shortHash,
      subject: subject || '(بدون عنوان)',
      body,
      author: { name: author || 'ناشناس', email: email || '' },
      authoredAt,
      committedAt,
    },
    patch,
    binary,
    truncated,
  };
}

function explainGitError(error, action) {
  const detail = error.detail || '';
  const tests = [
    [/not a git repository/i, 'این پوشه یک مخزن گیت نیست.'],
    [
      /could not read Username|Authentication failed|terminal prompts disabled|Permission denied \(publickey|Host key verification failed|HTTP Basic: Access denied|The requested URL returned error: (401|403)/i,
      'احراز هویت با ریموت انجام نشد. دسترسی، کلید SSH یا توکن مخزن را بررسی کن.',
    ],
    [
      /non-fast-forward|fetch first|Updates were rejected|failed to push some refs|tip of your current branch is behind|\[rejected\]/i,
      'ریموت جلوتر از شاخهٔ محلی است؛ اول تغییرات را دریافت (Pull) کن و دوباره ارسال کن.',
    ],
    [
      /CONFLICT|Automatic merge failed|fix conflicts|needs merge|unmerged|you need to resolve your current index first/i,
      'ادغام با تعارض روبه‌رو شد. فایل‌های دارای تعارض را دستی حل کن، استیج کن و سپس کامیت کن.',
    ],
    [
      /You have not concluded your merge|MERGE_HEAD exists|Exiting because of unfinished merge/i,
      'یک ادغام ناتمام در جریان است؛ ابتدا آن را کامل کن.',
    ],
    [
      /Your local changes .* would be overwritten|Please commit your changes or stash them|overwritten by checkout|cannot switch branch|would be overwritten/i,
      'تغییراتِ استیج‌نشده یا فایل‌های ردیابی‌نشده مانع این عملیات شدند. اول آن‌ها را کامیت یا استش کن.',
    ],
    [
      /no upstream branch|has no upstream branch|no tracking information|no upstream configured/i,
      'این شاخه به شاخهٔ ریموت متصل نیست؛ برای اتصال، یک بار آن را Push کن.',
    ],
    [
      /does not appear to be a git repository|Could not read from remote repository|repository .* not found|Repository not found/i,
      'ارتباط با ریموت برقرار نشد. آدرس ریموت و دسترسی شبکه را بررسی کن.',
    ],
    [
      /Please tell me who you are|unable to auto-detect email address|empty ident name/i,
      'هویت گیت تنظیم نشده است. با git config نام و ایمیل خود را مشخص کن.',
    ],
    [/nothing to commit|no changes added to commit/i, 'هیچ تغییری برای ثبت وجود ندارد.'],
    [/not fully merged|is not a valid branch|invalid reference/i, 'این شاخه برای این عملیات معتبر نیست.'],
    [/index\.lock|Unable to create .*index\.lock/i, 'فایل قفل مخزن (index.lock) مانع عملیات شد. اگر گیت دیگری باز نیست، آن را حذف کن.'],
  ];
  for (const [pattern, message] of tests) {
    if (pattern.test(detail)) return message;
  }
  if (error.killed) return 'عملیات بیش از حد طول کشید و متوقف شد. اتصال شبکه یا اندازهٔ مخزن را بررسی کن.';
  const fallbacks = {
    commit: 'ثبت کامیت انجام نشد.',
    pull: 'دریافت تغییرات ناموفق بود.',
    push: 'ارسال به ریموت ناموفق بود.',
    fetch: 'واکشی از ریموت ناموفق بود.',
    checkout: 'تغییر شاخه انجام نشد.',
    stage: 'استیج فایل انجام نشد.',
    unstage: 'خارج کردن فایل از استیج انجام نشد.',
    stageAll: 'استیج همهٔ فایل‌ها انجام نشد.',
    unstageAll: 'خارج کردن همهٔ فایل‌ها از استیج انجام نشد.',
  };
  return fallbacks[action] || 'عملیات گیت ناموفق بود.';
}

function wrapGitFailure(error, action) {
  if (error instanceof GitError) {
    return new AppError(explainGitError(error, action), normalizeDetail(error.detail), 'GIT_ERROR');
  }
  return error;
}

async function currentBranchName(repoPath) {
  const symbolic = await tryGit(repoPath, ['symbolic-ref', '--quiet', '--short', 'HEAD']);
  const branch = symbolic ? symbolic.stdout.trim() : '';
  if (!branch) throw new AppError('روی HEAD جدا‌شده هستی؛ برای این عملیات اول یکی از شاخه‌ها را فعال کن.');
  return { branch, detached: false };
}

async function stagePaths(repoPath, paths) {
  await execGit(repoPath, ['add', '-A', '--', ...paths], { timeout: 30000 });
}

async function runAction(input, action, payload = {}, options = {}) {
  const repoPath = await openRepo(input, { trusted: Boolean(options.trustedPath) });
  const requestedAction = String(action || '');
  try {
    if (requestedAction === 'stage') {
      const changes = await getWorkingChanges(repoPath);
      const item = changes.find((change) => change.path === payload.file);
      if (!item) throw new AppError('این فایل دیگر تغییری ندارد؛ فهرست را بازخوانی کن.');
      if (item.fullyStaged) return { ok: true, message: 'این فایل از قبل استیج شده است.' };
      await stagePaths(repoPath, [item.path, item.origPath].filter(Boolean));
      return { ok: true, message: `«${item.path}» استیج شد.` };
    }

    if (requestedAction === 'unstage') {
      const changes = await getWorkingChanges(repoPath);
      const item = changes.find((change) => change.path === payload.file);
      if (!item) throw new AppError('این فایل دیگر تغییری ندارد؛ فهرست را بازخوانی کن.');
      if (!item.staged) return { ok: true, message: 'این فایل چیزی در استیج ندارد.' };
      const head = await getHeadState(repoPath);
      const paths = [item.path, item.origPath].filter(Boolean);
      if (head.hasHead) {
        await execGit(repoPath, ['restore', '--staged', '--', ...paths]);
      } else {
        await execGit(repoPath, ['rm', '--cached', '-q', '-r', '--', ...paths]);
      }
      return { ok: true, message: `«${item.path}» از استیج خارج شد.` };
    }

    if (requestedAction === 'stageAll') {
      const changes = await getWorkingChanges(repoPath);
      if (!changes.length) return { ok: true, message: 'تغییری برای استیج وجود ندارد.' };
      await execGit(repoPath, ['add', '-A']);
      return { ok: true, message: 'همهٔ تغییرات استیج شدند.' };
    }

    if (requestedAction === 'unstageAll') {
      const changes = await getWorkingChanges(repoPath);
      const stats = summarizeChanges(changes);
      if (!stats.hasStaged) return { ok: true, message: 'چیزی در استیج نیست.' };
      const head = await getHeadState(repoPath);
      if (head.hasHead) {
        await execGit(repoPath, ['reset', '-q', 'HEAD', '--', '.']);
      } else {
        await execGit(repoPath, ['rm', '--cached', '-q', '-r', '--', '.']);
      }
      return { ok: true, message: 'همهٔ فایل‌ها از استیج خارج شدند.' };
    }

    if (requestedAction === 'commit') {
      const message = String(payload.message ?? '').trim();
      if (!message) throw new AppError('پیام کامیت را بنویس.');
      if (message.length > 8000) throw new AppError('پیام کامیت خیلی طولانی است.');
      await currentBranchName(repoPath);
      const result = await execGit(repoPath, ['commit', '-m', message], { timeout: 60000 });
      return { ok: true, message: 'کامیت با موفقیت ثبت شد.', detail: normalizeDetail([result.stdout, result.stderr].filter(Boolean).join('\n')) };
    }

    if (requestedAction === 'pull') {
      const head = await currentBranchName(repoPath);
      const upstream = await tryGit(repoPath, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{upstream}']);
      if (!upstream || !upstream.stdout.trim()) {
        throw new AppError('این شاخه به شاخهٔ ریموت متصل نیست؛ برای اتصال، یک بار آن را Push کن.');
      }
      const result = await execGit(repoPath, ['pull', '--no-edit'], { timeout: 180000 });
      const output = normalizeDetail([result.stdout, result.stderr].filter(Boolean).join('\n'));
      const upToDate = /Already up[ -]to[ -]date/i.test(output) || /up to date/i.test(output);
      return {
        ok: true,
        message: upToDate ? `شاخهٔ «${head.branch}» همین حالا هم به‌روز است.` : `تغییرات جدید با موفقیت روی «${head.branch}» دریافت شد.`,
        detail: output,
      };
    }

    if (requestedAction === 'push') {
      const head = await currentBranchName(repoPath);
      const remotes = await getRemotes(repoPath);
      if (!remotes.length) {
        throw new AppError('هیچ ریموتی برای این مخزن تنظیم نشده است. با git remote add origin <آدرس> یک ریموت اضافه کن.');
      }
      const upstreamOk = await tryGit(repoPath, ['rev-parse', '--verify', '--quiet', '@{upstream}^{commit}']);
      let args;
      let firstPush = false;
      if (upstreamOk && upstreamOk.stdout.trim()) {
        args = ['push'];
      } else {
        const configuredRemote = await tryGit(repoPath, ['config', '--get', `branch.${head.branch}.remote`]);
        const preferredName = configuredRemote ? configuredRemote.stdout.trim() : '';
        const remote =
          (preferredName && preferredName !== '.' ? remotes.find((item) => item.name === preferredName) : null) ||
          remotes.find((item) => item.name === 'origin') ||
          remotes[0];
        args = ['push', '--set-upstream', remote.name, head.branch];
        firstPush = true;
      }
      const result = await execGit(repoPath, args, { timeout: 180000 });
      const output = normalizeDetail([result.stdout, result.stderr].filter(Boolean).join('\n'));
      const upToDate = /Everything up-to-date/i.test(output);
      let message;
      if (upToDate) message = 'چیزی برای ارسال نبود؛ ریموت همین حالا هم به‌روز است.';
      else if (firstPush) message = `شاخهٔ «${head.branch}» به ریموت متصل و ارسال شد.`;
      else message = `کامیت‌های «${head.branch}» با موفقیت به ریموت ارسال شد.`;
      return { ok: true, message, detail: output };
    }

    if (requestedAction === 'fetch') {
      const remotes = await getRemotes(repoPath);
      if (!remotes.length) throw new AppError('هیچ ریموتی برای این مخزن تنظیم نشده است.');
      const result = await execGit(repoPath, ['fetch', '--all', '--prune'], { timeout: 180000 });
      return {
        ok: true,
        message: 'وضعیت ریموت‌ها به‌روز شد.',
        detail: normalizeDetail([result.stdout, result.stderr].filter(Boolean).join('\n')),
      };
    }

    if (requestedAction === 'checkout') {
      const ref = String(payload.ref || '');
      const branches = await getBranches(repoPath, await getHeadState(repoPath), { clean: true });
      const target = branches.local.find((branch) => branch.ref === ref && !branch.isCurrent);
      if (!target) throw new AppError('این شاخه برای فعال‌سازی پیدا نشد یا از قبل فعال است.');
      await execGit(repoPath, ['switch', target.name], { timeout: 60000 });
      return { ok: true, message: `شاخهٔ «${target.name}» فعال شد.` };
    }

    throw new AppError('عملیات درخواستی شناخته نشد.');
  } catch (error) {
    throw wrapGitFailure(error, requestedAction);
  }
}

module.exports = {
  AppError,
  GitError,
  HISTORY_LIMIT,
  getSnapshot,
  openRepo,
  samePath,
  getWorkingDiff,
  getCommitDetail,
  runAction,
  explainGitError,
  normalizeDetail,
};
