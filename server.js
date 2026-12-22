'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = fs.promises;
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile, spawn } = require('node:child_process');
const { URL } = require('node:url');

const {
  AppError,
  getSnapshot,
  openRepo,
  samePath,
  getWorkingDiff,
  getCommitDetail,
  runAction,
  normalizeDetail,
} = require('./lib/git');

const APP_NAME = 'گیت‌نگر';
const APP_VERSION = '1.0.0';
const ROOT_DIR = __dirname;
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const STORE_FILE = path.join(DATA_DIR, 'repos.json');
const HOST = '127.0.0.1';
const BASE_PORT = Number(process.env.PORT) || 4173;
const DESKTOP_MODE = process.argv.includes('--desktop');
const OPEN_BROWSER = DESKTOP_MODE || process.argv.includes('--open');

const store = { repos: [], activeRepo: null };
let gitVersion = '';
let serverPort = BASE_PORT;
let sseClients = new Map();
let seenClient = false;
let idleTimer = null;
let shuttingDown = false;

function pathKey(value) {
  const resolved = path.resolve(String(value || ''));
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function loadStore() {
  try {
    const raw = fs.readFileSync(STORE_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed.repos)) {
      store.repos = parsed.repos.filter((item) => item && typeof item.path === 'string');
    }
    store.activeRepo = typeof parsed.activeRepo === 'string' ? parsed.activeRepo : null;
  } catch {
    store.repos = [];
    store.activeRepo = null;
  }
  if (store.activeRepo && !store.repos.some((item) => samePath(item.path, store.activeRepo))) {
    store.activeRepo = null;
  }
}

function saveStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const temp = `${STORE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(temp, JSON.stringify(store, null, 2), 'utf8');
    fs.renameSync(temp, STORE_FILE);
  } catch (error) {
    console.error('Could not save repository list:', error.message);
  }
}

function sortedRepos() {
  return [...store.repos].sort((a, b) => String(b.lastOpenedAt || '').localeCompare(String(a.lastOpenedAt || '')));
}

function publicRepo(item) {
  return { path: item.path, name: item.name || path.basename(item.path), addedAt: item.addedAt || null, lastOpenedAt: item.lastOpenedAt || null };
}

function clientError(error) {
  if (error instanceof AppError) return { message: error.message, detail: normalizeDetail(error.detail || '') };
  return { message: 'خطای غیرمنتظره‌ای رخ داد. یک بار دیگر تلاش کن.', detail: normalizeDetail(error && error.message ? error.message : String(error)) };
}

function sendJson(res, status, payload) {
  if (res.writableEnded) return;
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 256 * 1024) {
        reject(new AppError('حجم درخواست بیش از حد مجاز است.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        resolve(parsed && typeof parsed === 'object' ? parsed : {});
      } catch {
        reject(new AppError('ساختار درخواست معتبر نیست.'));
      }
    });
    req.on('error', reject);
  });
}

function activeRepoEntry() {
  if (!store.activeRepo) return null;
  return store.repos.find((item) => samePath(item.path, store.activeRepo)) || null;
}

async function buildState(ref = null, providedSnapshot = null) {
  const repos = sortedRepos().map(publicRepo);
  let activeRepo = store.activeRepo;
  let snapshot = null;
  let activeError = null;

  if (providedSnapshot && activeRepo) {
    snapshot = providedSnapshot;
  } else if (activeRepo) {
    try {
      snapshot = await getSnapshot(activeRepo, ref, { trustedPath: true });
    } catch (error) {
      activeError = clientError(error);
    }
  }

  return {
    repos,
    activeRepo,
    snapshot,
    activeError,
    gitVersion,
    desktop: DESKTOP_MODE,
    app: { name: APP_NAME, version: APP_VERSION },
  };
}

async function addRepository(input, ref = null) {
  const root = await openRepo(input);
  const now = new Date().toISOString();
  const existing = store.repos.find((item) => samePath(item.path, root));
  let entry;
  if (existing) {
    existing.path = root;
    existing.name = path.basename(root);
    existing.lastOpenedAt = now;
    entry = existing;
  } else {
    entry = { path: root, name: path.basename(root), addedAt: now, lastOpenedAt: now };
    store.repos.push(entry);
  }
  const snapshot = await getSnapshot(root, ref, { trustedPath: true });
  store.activeRepo = entry.path;
  saveStore();
  return { entry, snapshot };
}

async function activateRepository(input, ref = null) {
  const entry = store.repos.find((item) => samePath(item.path, input));
  if (!entry) throw new AppError('این مخزن در فهرست تو نیست. اول آن را اضافه کن.');
  const snapshot = await getSnapshot(entry.path, ref, { trustedPath: true });
  entry.lastOpenedAt = new Date().toISOString();
  store.activeRepo = entry.path;
  saveStore();
  return { entry, snapshot };
}

async function removeRepository(input, ref = null) {
  const before = store.repos.length;
  store.repos = store.repos.filter((item) => !samePath(item.path, input));
  if (store.repos.length === before) throw new AppError('این مخزن در فهرست پیدا نشد.');
  if (store.activeRepo && samePath(store.activeRepo, input)) {
    const next = sortedRepos()[0] || null;
    store.activeRepo = next ? next.path : null;
  }
  saveStore();
  return buildState(ref);
}

function gitVersionInfo() {
  execFile('git', ['--version'], { encoding: 'utf8', windowsHide: true, timeout: 5000 }, (error, stdout) => {
    if (!error && stdout) gitVersion = stdout.trim().replace(/^git version\s+/i, '');
  });
}

function pickFolder() {
  return new Promise((resolve, reject) => {
    if (process.platform !== 'win32') {
      reject(new AppError('پنجرهٔ انتخاب پوشه فقط در ویندوز در دسترس است؛ مسیر را دستی وارد کن.'));
      return;
    }
    const script = `
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$dialog = New-Object System.Windows.Forms.FolderBrowserDialog
$dialog.Description = 'پوشهٔ مخزن گیت را انتخاب کنید'
$dialog.ShowNewFolderButton = $true
$owner = New-Object System.Windows.Forms.Form
$owner.TopMost = $true
$owner.ShowInTaskbar = $false
$owner.FormBorderStyle = 'None'
$owner.Opacity = 0
$owner.StartPosition = 'Manual'
$owner.Location = New-Object System.Drawing.Point(-32000, -32000)
$owner.Size = New-Object System.Drawing.Size(1, 1)
$owner.Show()
$result = $dialog.ShowDialog($owner)
$owner.Close()
if ($result -eq [System.Windows.Forms.DialogResult]::OK) {
  [Console]::OutputEncoding = [System.Text.Encoding]::UTF8
  [Console]::Out.Write($dialog.SelectedPath)
}
`;
    const encoded = Buffer.from(script, 'utf16le').toString('base64');
    execFile(
      'powershell.exe',
      ['-NoProfile', '-STA', '-NonInteractive', '-EncodedCommand', encoded],
      { encoding: 'utf8', windowsHide: true, timeout: 0, maxBuffer: 256 * 1024 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new AppError('باز کردن پنجرهٔ انتخاب پوشه ممکن نشد؛ مسیر را دستی وارد کن.', normalizeDetail(stderr || error.message)));
          return;
        }
        const selected = String(stdout || '').replace(/^\uFEFF/, '').trim();
        resolve({ path: selected || null, cancelled: !selected });
      }
    );
  });
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

const STATIC_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy':
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
};

async function serveStatic(req, res, pathname) {
  let relative;
  try {
    relative = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }
  if (relative === '/' || relative === '') relative = '/index.html';
  const filePath = path.resolve(PUBLIC_DIR, `.${relative}`);
  if (!filePath.startsWith(PUBLIC_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }
  let stat;
  try {
    stat = await fsp.stat(filePath);
    if (!stat.isFile()) throw new Error('not a file');
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    ...STATIC_SECURITY_HEADERS,
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': ext === '.woff2' ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).on('error', () => res.destroy()).pipe(res);
}

function setupSse(req, res, url) {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-store, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  const id = url.searchParams.get('client') || crypto.randomUUID();
  const previous = sseClients.get(id);
  if (previous && previous !== res) {
    try {
      previous.end();
    } catch {
      // ignore
    }
  }
  sseClients.set(id, res);
  seenClient = true;
  if (idleTimer) {
    clearTimeout(idleTimer);
    idleTimer = null;
  }
  res.write(`event: hello\ndata: ${JSON.stringify({ ok: true })}\n\n`);
  const cleanup = () => {
    if (sseClients.get(id) === res) {
      sseClients.delete(id);
      if (DESKTOP_MODE && seenClient && sseClients.size === 0) scheduleIdleShutdown();
    }
  };
  req.on('close', cleanup);
  req.on('error', cleanup);
}

function scheduleIdleShutdown() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    idleTimer = null;
    if (DESKTOP_MODE && seenClient && sseClients.size === 0) {
      shutdown('desktop window closed');
    }
  }, 5000);
}

function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const client of sseClients.values()) {
    try {
      client.end();
    } catch {
      // ignore
    }
  }
  sseClients = new Map();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 800).unref();
  console.log(`GitNegar stopped (${reason}).`);
}

function findChromium() {
  const candidates = [];
  if (process.platform === 'win32') {
    const pf = process.env.ProgramFiles || 'C:\\Program Files';
    const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
    const local = process.env.LOCALAPPDATA || '';
    candidates.push(path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    candidates.push(path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    candidates.push(path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'));
    candidates.push(path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
    candidates.push(path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'));
  } else if (process.platform === 'darwin') {
    candidates.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome');
    candidates.push('/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge');
    candidates.push('/Applications/Chromium.app/Contents/MacOS/Chromium');
  } else {
    candidates.push('/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge');
  }
  return candidates.find((candidate) => candidate && fs.existsSync(candidate)) || null;
}

function appProfileDir() {
  if (process.platform === 'win32') {
    return path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local'), 'GitNegar', 'browser-profile');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'GitNegar', 'browser-profile');
  }
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'gitnegar', 'browser-profile');
}

function launchBrowser(url) {
  if (DESKTOP_MODE) {
    const browser = findChromium();
    if (browser) {
      try {
        fs.mkdirSync(appProfileDir(), { recursive: true });
        const child = spawn(
          browser,
          [`--app=${url}`, `--user-data-dir=${appProfileDir()}`, '--no-first-run', '--no-default-browser-check', '--window-size=1480,960'],
          { detached: true, stdio: 'ignore', windowsHide: false }
        );
        child.on('error', () => openDefaultBrowser(url));
        child.unref();
        return;
      } catch {
        // fall through to default browser
      }
    }
  }
  openDefaultBrowser(url);
}

function openDefaultBrowser(url) {
  try {
    let child;
    if (process.platform === 'win32') {
      child = spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
    } else if (process.platform === 'darwin') {
      child = spawn('open', [url], { detached: true, stdio: 'ignore' });
    } else {
      child = spawn('xdg-open', [url], { detached: true, stdio: 'ignore' });
    }
    child.on('error', () => {});
    child.unref();
  } catch {
    // ignore
  }
}

const hasOwn = (value, key) => Object.prototype.hasOwnProperty.call(value, key);

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method || 'GET';

  if (pathname === '/api/events' && method === 'GET') {
    setupSse(req, res, url);
    return;
  }

  if (pathname === '/api/health' && method === 'GET') {
    sendJson(res, 200, { ok: true, app: APP_NAME, version: APP_VERSION, desktop: DESKTOP_MODE });
    return;
  }

  if (method === 'POST' && req.headers['x-gitnegar'] !== '1') {
    sendJson(res, 403, { error: 'درخواست معتبر نیست.' });
    return;
  }

  if (pathname === '/api/state' && method === 'GET') {
    const ref = searchParams.get('ref') || null;
    sendJson(res, 200, await buildState(ref));
    return;
  }

  if (pathname === '/api/repos' && method === 'POST') {
    const body = await readJson(req);
    const { entry, snapshot } = await addRepository(body.path, body.ref || null);
    const state = await buildState(null, snapshot);
    sendJson(res, 200, { ok: true, added: publicRepo(entry), ...state });
    return;
  }

  if (pathname === '/api/repos/activate' && method === 'POST') {
    const body = await readJson(req);
    const { entry, snapshot } = await activateRepository(body.path, body.ref || null);
    const state = await buildState(null, snapshot);
    sendJson(res, 200, { ok: true, activated: publicRepo(entry), ...state });
    return;
  }

  if (pathname === '/api/repos/remove' && method === 'POST') {
    const body = await readJson(req);
    const state = await removeRepository(body.path, body.ref || null);
    sendJson(res, 200, { ok: true, ...state });
    return;
  }

  if (pathname === '/api/browse' && method === 'POST') {
    const picked = await pickFolder();
    sendJson(res, 200, { ok: true, ...picked });
    return;
  }

  if (pathname === '/api/snapshot' && method === 'GET') {
    const repo = searchParams.get('path') || store.activeRepo;
    if (!repo) throw new AppError('هیچ مخزنی فعال نیست.');
    const snapshot = await getSnapshot(repo, searchParams.get('ref') || null, { trustedPath: true });
    sendJson(res, 200, { ok: true, snapshot });
    return;
  }

  if (pathname === '/api/diff' && method === 'GET') {
    const repo = searchParams.get('path') || store.activeRepo;
    if (!repo) throw new AppError('هیچ مخزنی فعال نیست.');
    const file = searchParams.get('file') || '';
    if (!file) throw new AppError('فایلی برای نمایش انتخاب نشده است.');
    const diff = await getWorkingDiff(repo, file, searchParams.get('mode') || 'auto', { trustedPath: true });
    sendJson(res, 200, { ok: true, ...diff });
    return;
  }

  if (pathname === '/api/commit' && method === 'GET') {
    const repo = searchParams.get('path') || store.activeRepo;
    if (!repo) throw new AppError('هیچ مخزنی فعال نیست.');
    const detail = await getCommitDetail(repo, searchParams.get('hash') || '', { trustedPath: true });
    sendJson(res, 200, { ok: true, ...detail });
    return;
  }

  if (pathname === '/api/action' && method === 'POST') {
    const body = await readJson(req);
    const repo = body.path || store.activeRepo;
    if (!repo) throw new AppError('هیچ مخزنی فعال نیست.');
    const action = String(body.action || '');
    try {
      const result = await runAction(repo, action, body, { trustedPath: true });
      sendJson(res, 200, { ok: true, ...result });
    } catch (error) {
      if (error instanceof AppError) {
        const mapped = clientError(error);
        sendJson(res, 200, { ok: false, message: mapped.message, detail: mapped.detail, action });
      } else {
        throw error;
      }
    }
    return;
  }

  if (pathname === '/api/shutdown' && method === 'POST') {
    sendJson(res, 200, { ok: true });
    setTimeout(() => shutdown('requested from the app'), 120);
    return;
  }

  sendJson(res, 404, { error: 'این نشانی پیدا نشد.' });
}

async function handleRequest(req, res) {
  const hostHeader = String(req.headers.host || '');
  const hostName = hostHeader.replace(/:\d+$/, '').toLowerCase();
  if (hostName && !['127.0.0.1', 'localhost', '[::1]', '::1'].includes(hostName)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let url;
  try {
    url = new URL(req.url || '/', `http://${hostHeader || `${HOST}:${serverPort}`}`);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad request');
    return;
  }

  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else if (req.method === 'GET' || req.method === 'HEAD') {
      await serveStatic(req, res, url.pathname);
    } else {
      res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Method not allowed');
    }
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (error instanceof AppError) {
      sendJson(res, error.code === 'GIT_ERROR' ? 422 : 400, { error: error.message, detail: normalizeDetail(error.detail || '') });
      return;
    }
    console.error('Request failed:', error);
    sendJson(res, 500, { error: 'خطای غیرمنتظره‌ای در سرور رخ داد.', detail: normalizeDetail(error && error.message ? error.message : String(error)) });
  }
}

const server = http.createServer((req, res) => {
  handleRequest(req, res).catch((error) => {
    console.error('Unhandled request error:', error);
    if (!res.headersSent) sendJson(res, 500, { error: 'خطای غیرمنتظره‌ای رخ داد.' });
    else res.destroy();
  });
});

async function listenOnAvailablePort() {
  for (let port = BASE_PORT; port < BASE_PORT + 25; port += 1) {
    try {
      await new Promise((resolve, reject) => {
        const onError = (error) => {
          server.removeListener('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          server.removeListener('error', onError);
          resolve();
        };
        server.once('error', onError);
        server.once('listening', onListening);
        server.listen(port, HOST);
      });
      return port;
    } catch (error) {
      if (error.code !== 'EADDRINUSE' && error.code !== 'EACCES') throw error;
    }
  }
  throw new Error('No free port was found.');
}

async function main() {
  loadStore();
  fs.mkdirSync(DATA_DIR, { recursive: true });
  gitVersionInfo();

  const repoFlagIndex = process.argv.findIndex((arg) => arg === '--repo');
  if (repoFlagIndex !== -1 && process.argv[repoFlagIndex + 1]) {
    try {
      await addRepository(process.argv[repoFlagIndex + 1]);
    } catch (error) {
      console.error('Could not add repo from --repo:', error.message);
    }
  }

  serverPort = await listenOnAvailablePort();
  const url = `http://${HOST}:${serverPort}/`;
  console.log(`GitNegar ${APP_VERSION} is running at ${url}`);
  if (DESKTOP_MODE) console.log('Desktop mode: the server will stop after the app window closes.');
  else if (OPEN_BROWSER) console.log('Opening the dashboard in your browser...');
  if (OPEN_BROWSER) setTimeout(() => launchBrowser(url), 250);
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('uncaughtException', (error) => console.error('Uncaught exception:', error));
process.on('unhandledRejection', (error) => console.error('Unhandled rejection:', error));

main().catch((error) => {
  console.error('Could not start GitNegar:', error);
  process.exit(1);
});
