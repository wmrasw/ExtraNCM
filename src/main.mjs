import { readFileSync, mkdirSync, writeFileSync, existsSync, unlinkSync, rmSync, readdirSync, watch, cpSync, statSync } from 'node:fs';
import { promises as fsp } from 'node:fs';
import { join, dirname, basename, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes, createHash } from 'node:crypto';
import { safeUnzip, safeEntryRel } from './shared/zip.mjs';
import { resolveOverlayPage, overlayMessageDispatchExpression } from './shared/overlay-page.mjs';
import { spawn, execFile, exec } from 'node:child_process';
import { startHost } from './host/server.mjs';
import { acquireHostLock, releaseHostLock, pidAlive, legacyHostLockCandidates } from './host/singleton.mjs';
import { createEventLoopMonitor } from './host/event-loop.mjs';
import { startLoader } from './loader/index.mjs';
import { scanPlugins, readPluginCode, readPluginAsset, readPluginChangelog } from './host/plugins.mjs';
import { createFsApi } from './host/fsapi.mjs';
import { createPluginDataStore } from './host/plugin-data.mjs';
import { satisfies } from './shared/semver.mjs';
import { findSlotConflicts, resolveSlotConflicts } from './shared/plugin-slots.mjs';
import { argKey } from './shared/plugin-launch.mjs';
import { buildPluginExecEnv, ensureWindowsPlatformEnv, buildV2ProcessEnv } from './shared/plugin-exec-env.mjs';
import { incompatibleSlugs } from './shared/plugin-incompatible.mjs';
import { describeOpenOrpheusPluginCompat } from './shared/open-orpheus-compat.mjs';
import { normalizeBootMaskSettings } from './shared/boot-mask-settings.mjs';
import { readBootMaskImageDataUrl, resolveBootMaskImages } from './shared/boot-mask-images.mjs';
import { SLEEP_GAP_MS, RESUME_RECOVERY_GRACE_MS, RESUME_ATTACH_WAIT_MS, inResumeGrace } from './shared/sleep-recovery.mjs';
import { createPluginState } from './host/plugin-state.mjs';
import { createSafetyState } from './host/safety.mjs';
import { createHelperManager } from './host/helper.mjs';
import { createHelperOwnership } from './host/helper-ownership.mjs';
import { createAudioFftService } from './host/audio-fft-service.mjs';
import { createAudioStreamService } from './host/audio-stream-service.mjs';
import { notifyOverlayClosedOnHelperExit } from './host/helper-exit.mjs';
import { createMountResolver } from './host/mount.mjs';
import { createSecretStore } from './host/secrets.mjs';
import { createNetProxy, createLocalNetProxy } from './host/net.mjs';
import { createMarket, inspectPackage } from './host/market.mjs';
import { createStorageAudit } from './host/storage-audit.mjs';
import { uninstallPageExpression, parseUninstallPageResult } from './host/uninstall-page.mjs';
import { createUpdateChecker, DEFAULT_UPDATE_URL } from './host/update.mjs';
import { createAnnouncementService, DEFAULT_ANNOUNCEMENTS_URL } from './host/announcements.mjs';
import { createUpdateDownloadManager } from './host/update-download-manager.mjs';
import { stagePortableUpdate, commitPortableUpdate } from './host/update-apply.mjs';
import { cleanupOldAppVersions } from './host/app-cleanup.mjs';
import { normalizeAccept, buildDialogFilter, extensionAllowed, safeImportName, normalizeMaxBytes } from './host/plugin-pick.mjs';
import { createFileLogger } from './host/log-file.mjs';
import { getOpenOrpheusOverview, runOpenOrpheusAction, buildOpenOrpheusManagerSnapshot, resolveOpenOrpheusFolder, inspectOpenOrpheusPluginBuffer, installOpenOrpheusPluginBuffer, uninstallOpenOrpheusPlugin, cleanupOpenOrpheusPluginStorage } from './host/open-orpheus-host.mjs';
import { createOpenOrpheusAdapterLatestCache, inspectOpenOrpheusAdapterZip, installOpenOrpheusAdapterZip, uninstallOpenOrpheusAdapter, fetchLatestOpenOrpheusAdapterRelease, installOpenOrpheusAdapterRelease, writeOpenOrpheusManagerLink } from './host/open-orpheus-adapter.mjs';
import { atomicWriteFileSync } from './host/atomic.mjs';
import { listLicenses, readLicense } from './host/licenses.mjs';
import hijackBuiltins from '../data/hijack-builtins.json' with { type: 'json' };
import { log, sleep, setLogSink } from './shared/util.mjs';
import { findClientPath, isClientRunning, refreshClientProcess, killClient, listClientPids, pickPort, startClientInjected, cdpAlive, findClientDebugPort } from './client/launcher.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');
function readBuildInfo() {
  try { return JSON.parse(readFileSync(join(ROOT, 'build', 'build-info.json'), 'utf8')) || {}; }
  catch (e) { return {}; }
}

const CORE_VERSION = (function () {
  try { return String(JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version || '0.0.0'); }
  catch (e) { return '0.0.0'; }
})();

async function cdpPageReady(port) {
  try {
    const r = await fetch('http://127.0.0.1:' + port + '/json/list', { signal: AbortSignal.timeout(1200) });
    if (!r.ok) return false;
    const list = await r.json();
    return Array.isArray(list) && list.some(function (t) { return t && t.type === 'page' && String(t.url || '').indexOf('/pub/app.html') >= 0 && String(t.url || '').toLowerCase().indexOf('crashrestore') < 0; });
  } catch (e) { return false; }
}

async function hostHealthy(port) {
  try {
    const r = await fetch('http://127.0.0.1:' + port + '/api/health', { signal: AbortSignal.timeout(900) });
    return r.ok;
  } catch (e) { return false; }
}

function arg(name, fallback) {
  const hit = process.argv.find((a) => a === '--' + name || a.startsWith('--' + name + '='));
  if (!hit) return fallback;
  if (hit.indexOf('=') >= 0) return hit.split('=').slice(1).join('=');
  return true;
}

const ATTACH_MODE = arg('attach', false) === true;
const HOST_ONLY = arg('no-launch', false) === true;
const KEEP_ALIVE = arg('keep-alive', false) === true;
const MANAGER_STALE_MS = (function () { const v = Number(arg('manager-stale', 15)); return Number.isFinite(v) && v > 0 ? v * 1000 : 15000; })();
const EXIT_GRACE_MS = (function () { const v = Number(arg('exit-grace', 30)); return Number.isFinite(v) && v > 0 ? v * 1000 : 30000; })();
const IDLE_TIMEOUT_MS = (function () {
  if (KEEP_ALIVE) return 0;
  const v = Number(arg('idle-timeout', 600));
  return Number.isFinite(v) && v > 0 ? v * 1000 : 0;
})();
const FORCED_PORT = Number(arg('port', 0)) || 0;
const UPDATE_URL = typeof arg('update-url', process.env.EXTRANCM_UPDATE_URL || DEFAULT_UPDATE_URL) === 'string' ? String(arg('update-url', process.env.EXTRANCM_UPDATE_URL || DEFAULT_UPDATE_URL)) : DEFAULT_UPDATE_URL;
const UPDATE_FILE = typeof arg('update-file', process.env.EXTRANCM_UPDATE_FILE || '') === 'string' ? String(arg('update-file', process.env.EXTRANCM_UPDATE_FILE || '')) : '';
const ANNOUNCEMENTS_URL = typeof arg('announcements-url', process.env.EXTRANCM_ANNOUNCEMENTS_URL || DEFAULT_ANNOUNCEMENTS_URL) === 'string' ? String(arg('announcements-url', process.env.EXTRANCM_ANNOUNCEMENTS_URL || DEFAULT_ANNOUNCEMENTS_URL)) : DEFAULT_ANNOUNCEMENTS_URL;
const ANNOUNCEMENTS_FILE = typeof arg('announcements-file', process.env.EXTRANCM_ANNOUNCEMENTS_FILE || '') === 'string' ? String(arg('announcements-file', process.env.EXTRANCM_ANNOUNCEMENTS_FILE || '')) : '';
const LOCALAPPDATA = process.env.LOCALAPPDATA || join(ROOT, 'runtime');
const DATA_DIR = join(LOCALAPPDATA, 'ExtraNCM');
ensureWindowsPlatformEnv(process.env);
const fileLogger = createFileLogger({ dir: join(DATA_DIR, 'logs') });
setLogSink(function (line) { fileLogger.write(line); });
function readConfiguredClientPath() {
  try { return String(readFileSync(join(DATA_DIR, 'client-path.txt'), 'utf8') || '').trim(); } catch (e) { return ''; }
}
const PACKAGE_BASE_DIR = dirname(dirname(ROOT));
function detectInstallMode() {
  try {
    const installedRoot = join(LOCALAPPDATA, 'Programs', 'ExtraNCM');
    return ROOT.toLowerCase().indexOf(installedRoot.toLowerCase()) === 0 ? 'installer' : 'portable';
  } catch (e) { return 'portable'; }
}

let configuredClientPath = readConfiguredClientPath();
let NCM_PATH = findClientPath(configuredClientPath) || 'C:/Program Files/Netease/CloudMusic/cloudmusic.exe';
const PLUGINS_DIR = arg('plugins-dir', join(DATA_DIR, 'plugins'));
const PLUGINS_DEV_DIR = arg('plugins-dev-dir', join(DATA_DIR, 'plugins_dev'));
const RUNTIME_DIR = join(ROOT, 'runtime');

let clientFileVersion = null;
let clientFileVersionProbing = false;
function probeClientFileVersion() {
  if (clientFileVersionProbing || clientFileVersion) return;
  clientFileVersionProbing = true;
  if (!existsSync(NCM_PATH)) return;
  execFile('powershell.exe', ['-NoProfile', '-Command', '(Get-Item \'' + NCM_PATH.replace(/'/g, "''") + '\').VersionInfo.FileVersion'], { windowsHide: true }, (err, stdout) => {
    if (!err && stdout) clientFileVersion = String(stdout).trim() || null;
  });
}

function clientPathState() {
  return {
    path: NCM_PATH,
    configured: !!configuredClientPath,
    found: existsSync(NCM_PATH),
    source: configuredClientPath ? 'configured' : 'detected'
  };
}

function detectClientPath() {
  const found = findClientPath('');
  return found ? { path: found, found: true, source: 'detected' } : { path: '', found: false, source: 'none' };
}

function saveClientPath(rawPath) {
  const value = String(rawPath || '').trim();
  if (!value) throw new Error('客户端路径不能为空');
  if (!isAbsolute(value)) throw new Error('请填写绝对路径');
  if (!existsSync(value)) throw new Error('文件不存在: ' + value);
  if (!/\.exe$/i.test(value)) throw new Error('请选择网易云音乐的可执行文件 cloudmusic.exe');
  const normalized = value.replace(/\\/g, '/');
  configuredClientPath = normalized;
  NCM_PATH = normalized;
  clientFileVersion = null;
  clientFileVersionProbing = false;
  try {
    mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(join(DATA_DIR, 'client-path.txt'), normalized, 'utf8');
  } catch (e) {
    throw new Error('保存客户端路径失败: ' + ((e && e.message) || e));
  }
  probeClientFileVersion();
  return clientPathState();
}

mkdirSync(PLUGINS_DIR, { recursive: true });
mkdirSync(PLUGINS_DEV_DIR, { recursive: true });
mkdirSync(RUNTIME_DIR, { recursive: true });
mkdirSync(join(DATA_DIR, 'local'), { recursive: true });

const TOKEN = randomBytes(16).toString('hex');
const BOOT_ID = Date.now().toString(36) + '-' + randomBytes(3).toString('hex');
const RUNTIME_BUNDLE = join(ROOT, 'build', 'runtime.js');
if (!existsSync(RUNTIME_BUNDLE)) {
  console.error('[extrancm] 缺少构建产物 build/runtime.js，请先运行: npm run build');
  process.exit(1);
}
const RUNTIME_SOURCE = readFileSync(RUNTIME_BUNDLE, 'utf8');

const fsApi = createFsApi({ dataDir: DATA_DIR, allowDirs: [PLUGINS_DIR, PLUGINS_DEV_DIR] });
const pluginFsApi = createFsApi({ dataDir: DATA_DIR, allowAll: true });
const pluginDataStore = createPluginDataStore(DATA_DIR);
function recreateShortcutsNow() {
  return new Promise(function (resolve, reject) {
    const launcher = join(PACKAGE_BASE_DIR, 'ExtraNCM.exe');
    if (!existsSync(launcher)) { reject(new Error('未找到 ExtraNCM.exe 启动器；此功能仅在安装版/便携版可用')); return; }
    const errFile = join(DATA_DIR, 'shortcut-error.txt');
    try { unlinkSync(errFile); } catch (e) {}
    execFile(launcher, ['--recreate-shortcuts'], { windowsHide: true, timeout: 20000 }, function (err) {
      if (err) {
        let detail = String((err && err.message) || err);
        try { const e = String(readFileSync(errFile, 'utf8') || '').trim(); if (e) detail = e.split(/\r?\n/)[0]; } catch (e) {}
        reject(new Error('重建快捷方式失败：' + detail)); return;
      }
      resolve({ ok: true, hostMode: String(fsApi.configRead('app.managerHostMode', 'extrancm') || 'extrancm') });
    });
  });
}

const eventLoopMonitor = createEventLoopMonitor();
const pluginState = createPluginState(DATA_DIR);
const safety = createSafetyState(DATA_DIR);
const helper = createHelperManager({ rootDir: ROOT, onEvent: handleHelperEvent, onExit: handleHelperExit });
const secrets = createSecretStore(DATA_DIR);
const netFetch = createNetProxy({});
const localNetFetch = createLocalNetProxy({});
const updateChecker = createUpdateChecker({ currentVersion: CORE_VERSION, url: UPDATE_URL, file: UPDATE_FILE, netFetch: netFetch });
const announcements = createAnnouncementService({
  url: ANNOUNCEMENTS_URL,
  file: ANNOUNCEMENTS_FILE,
  netFetch: netFetch,
  dataDir: DATA_DIR,
  currentVersion: CORE_VERSION,
  readSeen: () => fsApi.configRead('app.announcementsSeen', []),
  writeSeen: (ids) => fsApi.configWrite('app.announcementsSeen', ids),
  log: log
});
const updateDownloads = createUpdateDownloadManager({ dataDir: DATA_DIR, check: (refresh) => updateChecker.check(!!refresh) });
const market = createMarket({ dataDir: DATA_DIR, pluginsDir: PLUGINS_DIR, netFetch: netFetch, pluginState: pluginState, keepUninstallBackup: () => !!fsApi.configRead('app.keepUninstallBackup', false) });

let host = null;
let loader = null;
let runtimeActions = [];
let pluginRuntimeStatus = { loaded: [], statuses: {}, at: null };

function pageStorageKeys() {
  return '(function(){try{return JSON.stringify({ok:true,keys:Object.keys(localStorage)})}catch(e){return JSON.stringify({ok:false,error:String(e)})}})()';
}
function pageRemoveStorageKeys(keys) {
  return '(function(){var keys=' + JSON.stringify(Array.isArray(keys) ? keys : []) + ';var removed=[],errors=[];keys.forEach(function(k){try{localStorage.removeItem(k);removed.push(k)}catch(e){errors.push({key:k,error:String(e)})}});return JSON.stringify({ok:true,removed:removed,errors:errors});})()';
}
async function readPageStorageKeys() {
  if (!loader || !loader.status || !loader.status.attached || !loader.evalPage) return null;
  try {
    const result = await Promise.race([
      loader.evalPage(pageStorageKeys()),
      new Promise(function (resolve) { setTimeout(function () { resolve({ ok: false, error: 'timeout' }); }, 2500); })
    ]);
    if (!result || !result.ok) return null;
    const parsed = JSON.parse(String(result.value || '{}'));
    return parsed.ok && Array.isArray(parsed.keys) ? parsed.keys : null;
  } catch (e) { return null; }
}
async function removePageStorageKeys(keys) {
  if (!loader || !loader.status || !loader.status.attached || !loader.evalPage) return { ok: false, error: 'client not attached' };
  try {
    const result = await Promise.race([
      loader.evalPage(pageRemoveStorageKeys(keys)),
      new Promise(function (resolve) { setTimeout(function () { resolve({ ok: false, error: 'timeout' }); }, 2500); })
    ]);
    if (!result || !result.ok) return { ok: false, error: (result && result.error) || 'page cleanup failed' };
    return JSON.parse(String(result.value || '{}'));
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
}
function isKnownClientStorageKey(key) {
  const k = String(key || '');
  if (!k) return true;
  if (k.indexOf('config.betterncm.') === 0) return true;
  return /^(WM_|NM_|config\.|config$|app[A-Z]|app$|abtest|currentTime_|playingInfo|lastPlaying|lastSessid|autoLoginCookies@|anonimousCookies@|anonimousHost@|stateHost|ncmcore\.|smtc|tutorial|lyric|search|vinyl|volumeDignose|pushNotify|musicDesk|cloudShell|download360|keepAwake|radioOrderMap|latestPlayVoiceMap|fmPlayCacheConfig|zeroCooperation|wpsCooperation|default:wm_|_mwapm_uid)/.test(k);
}
const pluginProcesses = new Map();

function pluginRecordForProcess(slug) {
  const safe = String(slug || '');
  if (!/^[A-Za-z0-9._-]+$/.test(safe)) throw new Error('非法插件 slug');
  const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
  const rec = scan.plugins.find(function (p) { return p.slug === safe; });
  if (!rec) throw new Error('插件不存在: ' + safe);
  return rec;
}
function stopPluginProcesses(slug) {
  const set = pluginProcesses.get(String(slug || ''));
  if (!set || !set.size) return;
  for (const child of Array.from(set)) {
    try {
      if (process.platform === 'win32' && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, function () {});
      else child.kill();
    } catch (e) {}
  }
  set.clear();
  pluginProcesses.delete(String(slug || ''));
}
let pluginPickerBusy = false;
async function pickPluginFile(slug, payload) {
  if (pluginPickerBusy) throw new Error('已有文件选择框打开');
  pluginPickerBusy = true;
  try {
    const accept = normalizeAccept(payload && payload.accept);
    const maxBytes = normalizeMaxBytes(payload && payload.maxBytes);
    const picked = await helper.request('app.openFileDialog', {
      filter: buildDialogFilter(accept),
      initialDir: '',
      clientPids: listClientPids()
    }, 120000);
    const selected = String((picked && picked.path) || '');
    if (!selected) throw new Error('未选择文件');
    let st;
    try { st = statSync(selected); } catch (e) { throw new Error('无法读取所选文件'); }
    if (!st.isFile()) throw new Error('所选路径不是文件');
    if (!extensionAllowed(selected, accept)) throw new Error('文件类型不在 accept 中');
    if (st.size > maxBytes) throw new Error('文件超过大小上限');
    const root = pluginDataStore.root(slug);
    const imports = join(root, 'imports');
    mkdirSync(imports, { recursive: true });
    const name = safeImportName(selected);
    const dest = join(imports, name);
    const tmp = dest + '.tmp-' + randomBytes(4).toString('hex');
    try {
      await fsp.copyFile(selected, tmp);
      await fsp.rename(tmp, dest);
    } catch (e) {
      try { await fsp.unlink(tmp); } catch (e2) {}
      throw e;
    }
    return { path: 'imports/' + name, name: basename(selected), storedName: name, size: st.size };
  } finally {
    pluginPickerBusy = false;
  }
}

async function pickBootMaskImage() {
  if (pluginPickerBusy) throw new Error('已有文件选择框打开');
  pluginPickerBusy = true;
  try {
    const accept = normalizeAccept(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.bmp', '.apng']);
    const picked = await helper.request('app.openFileDialog', {
      filter: buildDialogFilter(accept),
      initialDir: '',
      clientPids: listClientPids()
    }, 120000);
    const selected = String((picked && picked.path) || '');
    if (!selected) throw new Error('未选择文件');
    let st;
    try { st = statSync(selected); } catch (e) { throw new Error('无法读取所选文件'); }
    if (!st.isFile()) throw new Error('所选路径不是文件');
    if (!extensionAllowed(selected, accept)) throw new Error('文件类型不是支持的图片格式');
    if (st.size > 8 * 1024 * 1024) throw new Error('图片超过 8MB 上限');
    return { path: selected.replace(/\\/g, '/'), name: basename(selected), size: st.size };
  } finally {
    pluginPickerBusy = false;
  }
}

async function spawnPluginProcess(slug, payload) {
  const safe = String(slug || '');
  const rec = pluginRecordForProcess(safe);
  if (Number(rec.apiVersion) !== 2) throw new Error('process.spawn 仅支持 v2 插件');
  if ((rec.permissions || []).indexOf('process.spawn') < 0) throw new Error('插件未声明 process.spawn 权限');
  const binaryId = String((payload && payload.binary) || '');
  const binary = (rec.binaries || []).find(function (b) { return b && String(b.id) === binaryId; });
  if (!binary) throw new Error('未声明的二进制: ' + binaryId);
  if (binary.platform && String(binary.platform) !== process.platform + '-' + process.arch) throw new Error('平台不匹配: ' + binary.platform);
  if (!ensurePluginFiles(safe)) throw new Error('无法准备插件文件');
  const root = join(DATA_DIR, 'local', 'plugins', safe);
  const rel = safeEntryRel(String(binary.path || ''));
  if (!rel) throw new Error('非法二进制路径');
  const abs = join(root, rel);
  const relCheck = relative(root, abs);
  if (relCheck === '..' || relCheck.startsWith('..' + sep) || isAbsolute(relCheck)) throw new Error('二进制路径越界');
  if (!existsSync(abs)) throw new Error('二进制不存在: ' + rel);
  const sha = createHash('sha256').update(readFileSync(abs)).digest('hex');
  if (String(binary.sha256 || '').toLowerCase() !== sha) throw new Error('二进制 sha256 校验失败: ' + rel);
  const args = Array.isArray(payload && payload.args) ? payload.args.map(String).slice(0, 32) : [];
  if (args.some(function (a) { return a.length > 2048; })) throw new Error('参数过长');
  const cwd = pluginDataStore.root(safe);
  const env = buildV2ProcessEnv(process.env);
  const child = spawn(abs, args, { cwd: cwd, env: env, shell: false, windowsHide: true, stdio: 'ignore' });
  let set = pluginProcesses.get(safe);
  if (!set) { set = new Set(); pluginProcesses.set(safe, set); }
  set.add(child);
  child.on('exit', function () { try { set.delete(child); } catch (e) {} });
  child.on('error', function () { try { set.delete(child); } catch (e) {} });
  return { pid: child.pid || null, binary: binaryId, path: rel };
}
function killPluginProcess(slug, pid) {
  const set = pluginProcesses.get(String(slug || ''));
  if (!set) return false;
  const target = Number(pid);
  for (const child of Array.from(set)) {
    if (!target || child.pid === target) {
      try {
        if (process.platform === 'win32' && child.pid) execFile('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true }, function () {});
        else child.kill();
      } catch (e) {}
      set.delete(child);
      if (target) return true;
    }
  }
  return false;
}

const storageAudit = createStorageAudit({
  dataDir: DATA_DIR,
  readKeys: readPageStorageKeys,
  removeKeys: async function (keys) { return await removePageStorageKeys(keys); },
  ignoreKey: isKnownClientStorageKey
});
let lastResumeAt = null;
let lastPowerTick = Date.now();
let resumeAttachWatchdog = null;
const pluginCapabilities = new Map();
const pluginTickets = new Map();
const ticketSlugs = new Map();

function capabilityForPlugin(p) {
  if (!p || Number(p.apiVersion) !== 2 || !p.slug) return null;
  const slug = String(p.slug);
  const existing = pluginTickets.get(slug);
  if (existing) return existing;
  const ticket = randomBytes(18).toString('hex');
  pluginTickets.set(slug, ticket);
  ticketSlugs.set(ticket, slug);
  return ticket;
}

function resolveCapability(ticket) {
  const slug = ticketSlugs.get(String(ticket || ''));
  return slug ? { slug: slug } : null;
}
let currentCdpPort = FORCED_PORT || 9223;

const MANAGER_HOST_EXE = join(ROOT, 'build', 'manager-host', 'ExtraNCMManager.exe');

async function openManagerWindow() {
  if (!existsSync(MANAGER_HOST_EXE)) throw new Error('管理器宿主未构建，请先运行: npm run build:manager-host');
  const url = 'http://127.0.0.1:' + host.port + '/ui/?token=' + encodeURIComponent(TOKEN);
  // 已有同 URL 的 WebView2 管理器窗口：置顶聚焦，不重建。
  const marker = readManagerMarker();
  if (marker && marker.url === url) {
    const focusedCount = Number.parseInt(await runManagerAction('focus'), 10) || 0;
    if (focusedCount > 0) return { url: url, browser: 'webview2', focused: true };
  }
  await runManagerAction('close');
  const dataDir = join(RUNTIME_DIR, 'webview2');
  try { mkdirSync(dataDir, { recursive: true }); } catch (e) {}
  const child = spawn(MANAGER_HOST_EXE, ['--url', url, '--data', dataDir], { detached: true, stdio: 'ignore' });
  child.unref();
  writeManagerMarker(url);
  setTimeout(function () { runManagerAction('focus').catch(function () {}); }, 900);
  return { url: url, browser: 'webview2', focused: false };
}

// helper 资源归属（overlay 多 owner + FFT 多订阅）与 FFT 采集协调器。
const helperOwnership = createHelperOwnership();
const audioFftService = createAudioFftService({
  ownership: helperOwnership,
  requestHelper: function (method, params, timeoutMs) { return helper.request(method, params, timeoutMs); },
  resolveTargetPids: async function () {
    try { await refreshClientProcess(); } catch (e) {}
    return listClientPids();
  },
  log: log
});
function audioFft(action, params, context) { return audioFftService.action(action, params, context); }
const audioStreamService = createAudioStreamService({
  ownership: helperOwnership,
  requestHelper: function (method, params, timeoutMs) { return helper.request(method, params, timeoutMs); },
  resolveTargetPids: async function () {
    try { await refreshClientProcess(); } catch (e) {}
    return listClientPids();
  },
  log: log
});
function audioStream(action, params, context) { return audioStreamService.action(action, params, context); }

function handleHelperEvent(msg) {
  if (!msg) return;
  const ev = String(msg.event || '');
  if (ev !== 'overlay.message' && ev !== 'overlay.ready' && ev !== 'overlay.closed' && ev !== 'overlay.error') return;
  const d = msg.data || {};
  const slug = String(d.ownerSlug || '');
  const windowId = String(d.windowId || '');
  if (!slug || !windowId) return;
  let data = null;
  let kind = '';
  if (ev === 'overlay.message') {
    try { data = JSON.parse(String(d.dataJson == null ? 'null' : d.dataJson)); } catch (e) { return; }
  } else if (ev === 'overlay.ready') {
    kind = 'ready';
  } else if (ev === 'overlay.closed') {
    kind = 'closed';
    data = { reason: String(d.reason || 'host') };
    helperOwnership.onPageClosed(windowId, slug);
  } else if (ev === 'overlay.error') {
    kind = 'error';
    data = { message: String(d.message || 'error') };
  }
  try {
    if (!loader || typeof loader.evalPage !== 'function') { log('overlay ' + (kind || 'message') + ' skipped: loader not ready'); return; }
    loader.evalPage(overlayMessageDispatchExpression(slug, windowId, data, kind)).then(function (r) {
      if (!r || !r.ok) log('overlay ' + (kind || 'message') + ' skipped:', String((r && r.error) || 'unknown'));
    }).catch(function (e) { log('overlay dispatch error:', String((e && e.message) || e)); });
  } catch (e) { log('overlay dispatch error:', String((e && e.message) || e)); }
}

// helper 进程崩溃/被杀后窗口/采集已消失，清理本地 owner/订阅状态，避免永久占用或泄漏。
// helper 已无法再发 overlay.closed：对清理前仍登记的 page 窗口补发 onClosed('host')，避免插件保留永久“打开”的陈旧 handle。
function handleHelperExit(info) {
  const before = helperOwnership.overlayState();
  const released = helperOwnership.releaseAll();
  if (released.overlayOwners.length) log('helper.overlay owners released on helper exit:', released.overlayOwners.join(','), (info && info.code) || '');
  audioFftService.reset('helper exited');
  const pcmReleased = helperOwnership.pcmClear();
  audioStreamService.reset('helper exited');
  if (released.audioFft.removedStreamIds.length) log('audio.fft subscriptions released on helper exit:', released.audioFft.removedStreamIds.length);
  if (pcmReleased.removedStreamIds.length) log('audio.stream subscriptions released on helper exit:', pcmReleased.removedStreamIds.length);
  const pages = before && Array.isArray(before.pages) ? before.pages : [];
  if (pages.length) notifyOverlayClosedOnHelperExit(loader, pages, log);
}

function overlayOwnerHasResources(slug) {
  const st = helperOwnership.overlayState();
  if (!slug) return false;
  if (st.text === slug) return true;
  return (st.pages || []).some(function (p) { return p.slug === slug; });
}

// 插件页面卸载/禁用/更新后，释放它占用的 helper 资源（overlay 窗口/文本 + FFT 订阅）；页面运行时每次上报 loaded 时调用。
function releaseHelperResources(loaded) {
  const released = helperOwnership.releaseUnloaded(loaded);
  for (const owner of released.overlayOwners) {
    log('helper.overlay owner released:', owner);
    helper.request('overlay.close', { ownerSlug: owner, reason: 'host' }, 2500).catch(function () {});
  }
  audioFftService.afterSubscribersChange(released);
  const loadedSet = new Set(Array.isArray(loaded) ? loaded.map(String) : []);
  const pcmReleased = helperOwnership.pcmReleaseUnloaded(loadedSet);
  audioStreamService.afterSubscribersChange(pcmReleased);
}

// 页面 reload 后旧页面的 loaded 上报有 200ms 防抖（plugins.js scheduleRuntimeStatus），
// 新插件 onLoad 可能先到；所以 reload 前先清掉旧页面的 helper owner/订阅，避免误占资源，
// 同时把旧窗口/FFT 关掉（helper.request 在同一 stdin 上先于新页的 showPage/FFT start 入队）。
function releaseHelperResourcesBeforeReload(reason) {
  if (!helperOwnership.hasAny()) return;
  log('helper owners released before page reload:', String(reason || 'reload'));
  releaseHelperResources([]);
}

// runtime/plugin-status 是唯一被 token 直接写入并进入 snapshot 的页面数据：做形状与总量上限，
// 防止任意 payload 撑大 pluginRuntimeStatus / 快照，也避免未知字段被持久化。
function sanitizeRuntimeStatus(payload) {
  const rawLoaded = Array.isArray(payload && payload.loaded) ? payload.loaded : [];
  const loaded = rawLoaded.filter(function (s) { return typeof s === 'string' && s.length > 0 && s.length <= 128; }).slice(0, 1000);
  const rawStatuses = payload && payload.statuses && typeof payload.statuses === 'object' && !Array.isArray(payload.statuses) ? payload.statuses : {};
  const statuses = {};
  Object.keys(rawStatuses).slice(0, 1000).forEach(function (slug) {
    if (!slug || slug.length > 128) return;
    const st = rawStatuses[slug];
    if (!st || typeof st !== 'object' || Array.isArray(st)) return;
    statuses[slug] = { state: String(st.state || '').slice(0, 32), error: st.error == null ? null : String(st.error).slice(0, 500) };
  });
  return { loaded: loaded, statuses: statuses };
}

function enforceSlotConflicts(reason) {
  try {
    const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
    const conflicts = resolveSlotConflicts(scan.plugins, function (slug) { return pluginState.isDisabled(slug); }, function (rec) {
      try { return statSync(rec.file).mtimeMs; } catch (e) { return 0; }
    });
    if (!conflicts.length) return [];
    conflicts.forEach(function (c) { pluginState.setDisabled(c.slug, true); });
    log('槽位冲突，自动停用: ' + conflicts.map(function (c) { return c.slug + '(' + c.slots.join('+') + ')'; }).join(', ') + (reason ? ' [' + reason + ']' : ''));
    return conflicts.map(function (c) { return c.slug; });
  } catch (e) {
    log('槽位冲突检查失败:', String((e && e.message) || e));
    return [];
  }
}

function collectStartupScripts() {
  const s = safety.get();
  if (s.safeMode) return [];
  const st = pluginState.list();
  const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
  const out = [];
  let total = 0;
  for (const p of scan.plugins) {
    if (!p.ok || st.disabled[p.slug] || p.nativePlugin || !p.startupScript) continue;
    if (engineErrorFor(p)) continue; // engines 不满足的插件不执行 startup_script
    const asset = readPluginAsset(PLUGINS_DIR, PLUGINS_DEV_DIR, p.slug, p.startupScript);
    if (!asset || !asset.code) continue;
    if (total + asset.code.length > 512 * 1024) break;
    total += asset.code.length;
    out.push({ slug: p.slug, file: asset.file, code: asset.code });
  }
  return out;
}

const mountResolve = createMountResolver([DATA_DIR, PLUGINS_DIR, PLUGINS_DEV_DIR]);

function collectHijackRules() {
  const s = safety.get();
  if (s.safeMode) return [];
  const st = pluginState.list();
  const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
  const rules = [];
  for (const p of scan.plugins) {
    if (!p.ok || st.disabled[p.slug] || p.nativePlugin || !p.hijacks) continue;
    if (engineErrorFor(p)) continue; // engines 不满足的插件不应用 hijack 规则
    if (Number(p.apiVersion) === 2 && (p.permissions || []).indexOf('client.hijack') < 0) {
      log('忽略 v2 插件的 hijacks（未声明 client.hijack）:', p.slug);
      continue;
    }
    Object.keys(p.hijacks).forEach(function (range) {
      const urls = p.hijacks[range] || {};
      Object.keys(urls).forEach(function (url) {
        const list = Array.isArray(urls[url]) ? urls[url] : [urls[url]];
        list.forEach(function (a) {
          if (!a || typeof a !== 'object') return;
          var builtin = a.rule && String(a.rule).indexOf('builtin:') === 0 ? hijackBuiltins[String(a.rule)] : null;
          if (builtin) {
            const targets = Array.isArray(builtin.chunks) && builtin.chunks.length ? builtin.chunks : [String(url).indexOf('module:') === 0 ? '' : String(url)];
            targets.forEach(function (target) {
              rules.push({
                slug: p.slug,
                name: p.name,
                range: String(range),
                url: String(target || ''),
                type: String(builtin.type || 'replace'),
                from: String(builtin.from || ''),
                to: String(builtin.to || ''),
                code: '',
                id: String(a.id || a.rule || '')
              });
            });
            return;
          }
          if (!a || typeof a !== 'object') return;
          if (!a || typeof a !== 'object') return;
          rules.push({
            slug: p.slug,
            name: p.name,
            range: String(range),
            url: String(url),
            type: String(a.type || 'replace'),
            from: a.from !== undefined ? String(a.from) : '',
            to: a.to !== undefined ? String(a.to) : '',
            code: a.code !== undefined ? String(a.code) : '',
            id: a.id !== undefined ? String(a.id) : ''
          });
        });
      });
    });
  }
  return rules;
}

const FOCUS_SCRIPT = join(ROOT, 'scripts', 'focus-client.ps1');
const CLOSE_MANAGERS_SCRIPT = join(ROOT, 'scripts', 'manager-window.ps1');
const MANAGER_MARKER = join(RUNTIME_DIR, 'manager-window.json');

function runPowerShell(args, timeoutMs) {
  return new Promise(function (resolve, reject) {
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass'].concat(args), { encoding: 'utf8', windowsHide: true, timeout: timeoutMs || 15000 }, function (err, stdout) {
      if (err) reject(err);
      else resolve(String(stdout || ''));
    });
  });
}

let systemFontsCache = null;
let systemFontsPromise = null;
async function listSystemFonts() {
  if (systemFontsCache) return systemFontsCache;
  if (systemFontsPromise) return systemFontsPromise;
  systemFontsPromise = (async function () {
    if (process.platform !== 'win32') { systemFontsCache = { fonts: [], count: 0 }; return systemFontsCache; }
    const script = [
      '[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)',
      'Add-Type -AssemblyName System.Drawing',
      '$f = New-Object System.Drawing.Text.InstalledFontCollection',
      '@($f.Families | ForEach-Object { $_.Name }) | Sort-Object -Unique | ConvertTo-Json -Compress'
    ].join('; ');
    const out = await runPowerShell(['-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')], 30000);
    let parsed = JSON.parse(String(out || '').replace(/^\uFEFF/, '').trim() || '[]');
    if (typeof parsed === 'string') parsed = [parsed];
    const fonts = Array.from(new Set((Array.isArray(parsed) ? parsed : []).map((x) => String(x || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'zh-CN'));
    if (!fonts.length) throw new Error('未取得系统字体列表');
    systemFontsCache = { fonts, count: fonts.length };
    return systemFontsCache;
  })().finally(function () { systemFontsPromise = null; });
  return systemFontsPromise;
}

async function runManagerAction(action) {
  try {
    const out = await runPowerShell(['-File', CLOSE_MANAGERS_SCRIPT, '-Action', action], 15000);
    return String(out || '').trim();
  } catch (e) { return ''; }
}

function readManagerMarker() {
  try { return JSON.parse(readFileSync(MANAGER_MARKER, 'utf8')); } catch (e) { return null; }
}

function writeManagerMarker(url) {
  try { writeFileSync(MANAGER_MARKER, JSON.stringify({ url: url, at: new Date().toISOString() }, null, 2)); } catch (e) {}
}
const RUNTIME_FILE = join(RUNTIME_DIR, 'runtime.json');
const LOCK_FILE = join(DATA_DIR, 'host.lock'); // 跨 app 版本共享：同一用户最多一个 host，不随版本目录分家。

function managerLinkContext() {
  return {
    managerRoot: ROOT, runtimeFile: RUNTIME_FILE, managerHostExe: MANAGER_HOST_EXE,
    nodeExe: process.execPath, mainEntry: join(ROOT, 'src', 'main.mjs'), managerVersion: CORE_VERSION,
    clientPanel: !!fsApi.configRead('app.showClientPanel', false),
  };
}
let lastManagerActivity = Date.now();
let lastManagerSeen = Date.now();
let noClientSince = 0;
const HOST_STARTED_AT = Date.now();
let shuttingDown = false;
let launchInProgress = false;
let recoveryRestarting = false;
let lastRecoveryRestartAt = 0;
let recoveryRestartCount = 0;
let recoverySuspended = false;

function closeManagerWindows() {
  try {
    if (!host || !host.port) return;
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', CLOSE_MANAGERS_SCRIPT, '-Action', 'close'], { windowsHide: true }, function () {});
  } catch (e) {}
}

function stopAllPluginProcesses() {
  for (const slug of Array.from(pluginProcesses.keys())) stopPluginProcesses(slug);
}

function shutdown(reason) {
  if (shuttingDown) return;
  shuttingDown = true;
  log('shutting down:', reason);
  stopAllPluginProcesses();
  closeManagerWindows();
  try { loader && loader.stop(); } catch (e) {}
  try { helper.stop(); } catch (e) {}
  try { host && host.close(); } catch (e) {}
  try { if (existsSync(RUNTIME_FILE)) unlinkSync(RUNTIME_FILE); } catch (e) {}
  try { releaseHostLock(LOCK_FILE); } catch (e) {}
  try { eventLoopMonitor.stop(); } catch (e) {}
  fileLogger.flush().catch(function () {}).then(function () { setTimeout(function () { process.exit(0); }, 50); });
}

function focusClientWindow() {
  try {
    const hostMode = String(fsApi.configRead('app.managerHostMode', 'extrancm') || 'extrancm');
    const args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', FOCUS_SCRIPT];
    if (hostMode === 'open-orpheus') args.push('-ProcessName', 'open-orpheus');
    execFile('powershell.exe', args, { windowsHide: true }, function () {});
  } catch (e) {}
}

function runtimeConfig(extra) {
  return { clientPanel: !!fsApi.configRead('app.showClientPanel', false), reloadText: (extra && extra.reloadText) ? String(extra.reloadText) : null, hostUrl: 'http://127.0.0.1:' + host.port, token: TOKEN, bootId: BOOT_ID, dataPath: DATA_DIR, pluginFilesDir: join(DATA_DIR, 'local', 'plugins'), startupScripts: collectStartupScripts(), bootMask: resolveBootMaskImages(normalizeBootMaskSettings(fsApi.configRead('app.bootMask', null))) };
}

function normalizeEngineRange(range) {
  return String(range || '').trim().split(/\s+/).map(function (part) {
    const m = part.match(/^(\^|~|>=|<=|>|<|=)?(\d+)(?:\.(\d+))?$/);
    if (!m) return part;
    return (m[1] || '=') + m[2] + '.' + (m[3] || '0') + '.0';
  }).join(' ');
}

function engineErrorFor(p) {
  if (!p || !p.engines) return null;
  const client = clientStatus().version;
  if (p.engines.ncm && client && !satisfies(client, normalizeEngineRange(p.engines.ncm))) return '需要网易云 ' + p.engines.ncm + '，当前 ' + client;
  const extrancmReq = p.engines.extrancm;
  if (extrancmReq && !satisfies(CORE_VERSION, normalizeEngineRange(extrancmReq))) return '需要 ExtraNCM ' + extrancmReq + '，当前 ' + CORE_VERSION;
  if (p.engines.api && !satisfies('2.0.0', normalizeEngineRange(p.engines.api))) return '需要 ExtraNCM API ' + p.engines.api + '，当前 2.0';
  return null;
}

function countHijackRules(hijacks) {
  if (!hijacks || typeof hijacks !== 'object' || Array.isArray(hijacks)) return 0;
  let count = 0;
  Object.keys(hijacks).forEach(function (range) {
    const urls = hijacks[range];
    if (!urls || typeof urls !== 'object') return;
    Object.keys(urls).forEach(function (url) {
      const list = Array.isArray(urls[url]) ? urls[url] : [urls[url]];
      count += list.filter(function (a) { return a && typeof a === 'object'; }).length;
    });
  });
  return count;
}

function pluginsReport() {
  const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
  const st = pluginState.list();
  const provenance = market.installedProvenance();
  const plugins = scan.plugins.map((p) => Object.assign({}, p, { disabled: !!st.disabled[p.slug], config: fsApi.configRead('plugin.' + p.slug, {}) || {}, marketSource: provenance[p.slug] || null, engineError: engineErrorFor(p), capability: capabilityForPlugin(p), hasConfigPage: !!(pluginCapabilities.get(p.slug) && pluginCapabilities.get(p.slug).hasConfigPage), hijackCount: countHijackRules(p.hijacks), hijackRanges: p.hijacks ? Object.keys(p.hijacks) : [] }));
  return {
    dir: PLUGINS_DIR,
    devDir: PLUGINS_DEV_DIR,
    plugins: plugins,
    warnings: scan.warnings,
    pluginCount: scan.plugins.length,
    okCount: scan.plugins.filter((p) => p.ok).length,
    safeMode: safety.get().safeMode
  };
}

function hijackStatus() {
  return loader && loader.status ? (loader.status.hijacks || { enabled: false, applied: [], errors: [], rules: 0 }) : { enabled: false, applied: [], errors: [], rules: 0 };
}

// runtime.loaded 只在上报它的客户端仍然 attach 时才有意义；客户端关闭后不能保留旧的已加载状态。
function snapshotRuntimeStatus() {
  return loader && loader.status && loader.status.attached
    ? pluginRuntimeStatus
    : { loaded: [], statuses: {}, at: null };
}

function snapshotPayload() {
  const pr = pluginsReport();
  const ctx = context(pr);
  delete ctx.plugins;
  const stableCtx = Object.assign({}, ctx);
  delete stableCtx.eventLoop;
  const plugins = Object.assign(pr, { runtime: snapshotRuntimeStatus() });
  const hijacks = hijackStatus();
  const revision = createHash('sha256').update(JSON.stringify({ context: stableCtx, plugins: plugins, hijacks: hijacks })).digest('hex').slice(0, 16);
  return { ok: true, revision: revision, context: ctx, plugins: plugins, hijacks: hijacks };
}

function context(prArg) {
  const st = loader ? loader.status : { attached: false };
  const pr = prArg || pluginsReport();
  return {
    ok: true,
    bootId: BOOT_ID,
    runtimeVersion: CORE_VERSION,
    hostPort: host.port,
    cdpPort: currentCdpPort,
    attached: !!st.attached,
    attachState: st.attachState || null,
    attachAttempts: st.attachAttempts || 0,
    attachError: st.lastError || null,
    recoverySuspended: !!recoverySuspended,
    clientRunning: isClientRunning(),
    clientPids: listClientPids(),
    safeMode: safety.get().safeMode,
    lastCrashAt: safety.get().lastCrashAt,
    lastLaunchError: safety.get().lastLaunchError,
    crashed: !!(loader && loader.status.crashed),
    clientPath: NCM_PATH,
    clientPathConfigured: !!configuredClientPath,
    clientPathFound: existsSync(NCM_PATH),
    clientVersion: st.clientVersion || clientFileVersion || null,
    clientVersionSource: st.clientVersion ? 'live' : (clientFileVersion ? 'disk' : null),
    clientMatrix: clientMatrixStatus(st.clientVersion || clientFileVersion || null),
    target: st.target || null,
    pluginsDir: pr.dir,
    pluginsDevDir: pr.devDir,
    plugins: pr.plugins,
    pluginCount: pr.pluginCount,
    pluginsOkCount: pr.okCount,
    lastResumeAt: lastResumeAt,
    eventLoop: eventLoopMonitor.snapshot()
  };
}

setInterval(function () {
  const now = Date.now();
  const gap = now - lastPowerTick;
  lastPowerTick = now;
  if (gap > SLEEP_GAP_MS) {
    lastResumeAt = now;
    log('检测到系统休眠/长时间挂起，间隔 ' + Math.round(gap / 1000) + 's');
    scheduleResumeAttachWatchdog();
    setTimeout(function () {
      if (!isClientRunning()) log('唤醒后客户端未运行（可能随休眠退出），等待手动启动');
    }, 5000);
  }
}, 10000);

function diagnosticsReport() {
  const c = context();
  const st = loader ? loader.status : {};
  const pr = pluginsReport();
  const loaded = [];
  return {
    generatedAt: new Date().toISOString(),
    eventLoop: eventLoopMonitor.snapshot(),
    runtime: {
      version: c.runtimeVersion, bootId: c.bootId, uptimeSeconds: Math.round(process.uptime()),
      hostPort: c.hostPort, node: process.version, platform: process.platform + ' ' + process.arch,
      dataDir: DATA_DIR, pluginsDir: PLUGINS_DIR, safeMode: c.safeMode, lastResumeAt: c.lastResumeAt || null
    },
    client: {
      running: c.clientRunning, path: NCM_PATH, version: c.clientVersion, versionSource: c.clientVersionSource,
      cdpPort: c.cdpPort, attached: c.attached, target: c.target, crashed: c.crashed,
      lastCrashAt: c.lastCrashAt, lastLaunchError: c.lastLaunchError
    },
    hijacks: st.hijacks || { enabled: false, rules: 0, applied: [], errors: [], scripts: 0 },
    plugins: {
      count: pr.pluginCount, ok: pr.okCount, warnings: pr.warnings || [],
      invalid: pr.plugins.filter(function (p) { return !p.ok; }).map(function (p) { return { slug: p.slug || p.file, error: p.error }; }),
      native: pr.plugins.filter(function (p) { return p.nativePlugin; }).map(function (p) { return p.slug; }),
      disabled: pr.plugins.filter(function (p) { return p.disabled; }).map(function (p) { return p.slug; })
    },
    clientMatrix: c.clientMatrix || null,
    helper: helper.status(),
    manager: { hostExe: MANAGER_HOST_EXE, hostBuilt: existsSync(MANAGER_HOST_EXE) },
    hotkey: { accelerator: String(fsApi.configRead('app.managerHotkey', 'Ctrl+Alt+Shift+M') || ''), mode: 'helper-global+dom-fallback' }
  };
}

function folderPath(kind) {
  const map = {
    plugins: PLUGINS_DIR,
    data: DATA_DIR,
    manager: join(ROOT, 'build', 'manager-host'),
    runtime: RUNTIME_DIR,
    exports: join(DATA_DIR, 'exports'),
    logs: join(DATA_DIR, 'logs')
  };
  const dir = map[String(kind || 'data')];
  if (!dir) throw new Error('未知目录: ' + kind);
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  return dir;
}

async function openDirectory(dir) {
  try {
    const out = await runPowerShell(['-File', join(ROOT, 'scripts', 'open-folder.ps1'), '-Path', dir], 15000);
    const line = String(out || '').trim().split(/\r?\n/).filter(Boolean).pop() || '{}';
    let parsed = {};
    try { parsed = JSON.parse(line); } catch (e) {}
    if (parsed.ok !== false) return { path: dir, via: parsed.via || 'shellcom', hwnd: parsed.hwnd || null };
    throw new Error(parsed.error || '资源管理器窗口未打开');
  } catch (comErr) {
    try { await helper.request('app.openFolder', { path: dir }, 5000); return { path: dir, via: 'helper', error: String((comErr && comErr.message) || comErr) }; }
    catch (e) {
      const child = spawn('explorer.exe', [dir], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
      return { path: dir, via: 'spawn', error: String((comErr && comErr.message) || comErr) };
    }
  }
}

async function openFolder(kind) {
  const requested = String(kind || 'data');
  const hostMode = String(fsApi.configRead('app.managerHostMode', 'extrancm') || 'extrancm');
  let dir;
  if (hostMode === 'open-orpheus') {
    const mapped = resolveOpenOrpheusFolder(requested);
    if (mapped) {
      dir = mapped;
      if (!existsSync(dir)) throw new Error('目录不存在：' + dir);
    } else if (requested === 'manager') {
      dir = folderPath(requested);
    } else {
      throw new Error('未知目录: ' + requested);
    }
  } else {
    dir = folderPath(requested);
  }
  return await openDirectory(dir);
}
function launchExternalTarget(target) {
  // 不经过 shell：Windows 用 CreateProcess 直接启动 rundll32 url.dll,FileProtocolHandler，
  // 避免 cmd.exe /c start 把 URL 里的 & | 等解析成第二条命令（命令注入/链接截断）。
  let file;
  let args;
  if (process.platform === 'win32') { file = 'rundll32.exe'; args = ['url.dll,FileProtocolHandler', target]; }
  else if (process.platform === 'darwin') { file = 'open'; args = [target]; }
  else { file = 'xdg-open'; args = [target]; }
  const child = spawn(file, args, { detached: true, stdio: 'ignore', windowsHide: true });
  child.unref();
  return { file: file, args: args };
}

function openExternalUrl(rawUrl) {
  let url;
  try { url = new URL(String(rawUrl || '')); } catch (e) { throw new Error('URL 无效'); }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error('只允许 http/https 链接');
  const target = url.toString();
  launchExternalTarget(target);
  return { url: target };
}

function exportDiagnosticsFile() {
  const dir = join(DATA_DIR, 'exports');
  mkdirSync(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = join(dir, 'diagnostics-' + stamp + '.json');
  writeFileSync(file, JSON.stringify(diagnosticsReport(), null, 2) + '\n', 'utf8');
  return { path: file };
}

async function setWindowRoundedCorner(enable) {
  // v1 兼容占位：客户端自绘窗口圆角，DWM 属性无视觉作用，不执行任何操作。
  return { ok: true, noop: true, enabled: enable !== false, reason: '客户端自绘窗口圆角，DWM 设置无效' };
}

function writeRuntimeFile() {
  try {
    writeFileSync(join(RUNTIME_DIR, 'runtime.json'), JSON.stringify({
      pid: process.pid,
      bootId: BOOT_ID,
      hostPort: host ? host.port : null,
      cdpPort: currentCdpPort,
      token: TOKEN,
      pluginsDir: PLUGINS_DIR,
      pluginsDevDir: PLUGINS_DEV_DIR,
      startedAt: new Date().toISOString()
    }, null, 2));
  } catch (e) { log('write runtime.json failed:', String((e && e.message) || e)); }
}

function startLoaderOnPort(port) {
  if (loader) { try { loader.stop(); } catch {} }
  currentCdpPort = port;
  loader = startLoader({ port: port, runtimeSource: RUNTIME_SOURCE, runtimeConfigProvider: runtimeConfig, getHijackRules: collectHijackRules, onCrash: () => safety.noteCrash(), onStuck: (reason) => recoverRuntime(reason) });
  writeRuntimeFile();
  log('attaching to CDP port ' + port + ' ...');
}

async function waitClientExit(timeoutMs) {
  const end = Date.now() + (timeoutMs || 6000);
  while (Date.now() < end) {
    try { if (!(await refreshClientProcess()).running) return true; } catch (e) {}
    await sleep(200);
  }
  try { return !(await refreshClientProcess()).running; } catch (e) { return false; }
}

function collectClientLaunchArgs() {
  const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
  const picked = new Map();
  for (const rec of scan.plugins) {
    if (!rec.ok || rec.apiVersion !== 2) continue;
    if (!Array.isArray(rec.permissions) || rec.permissions.indexOf('client.launch') < 0) continue;
    if (pluginState.isDisabled(rec.slug)) continue;
    if (engineErrorFor(rec)) continue; // engines 不满足的插件不收集 client.launch 参数
    for (const arg of rec.launchArgs || []) {
      const key = argKey(arg);
      if (!picked.has(key)) picked.set(key, arg);
      else if (picked.get(key) !== arg) log('client.launch 参数冲突，保留先声明的值:', key, picked.get(key), '忽略', rec.slug, arg);
    }
  }
  return Array.from(picked.values());
}

async function launchClientInjected() {
  if (launchInProgress) throw new Error('客户端正在重启，请稍候');
  launchInProgress = true;
  try {
  try { await refreshClientProcess(); } catch (e) {}
  if (process.platform !== 'win32') throw new Error('客户端自动启动目前仅支持 Windows');
  if (isClientRunning()) {
    log('关闭正在运行的客户端（注入模式重启）...');
    killClient();
    if (!(await waitClientExit(6000))) throw new Error('旧客户端进程未能退出，请稍后重试或手动结束 cloudmusic.exe');
  }
  const port = await pickPort();
  log('以注入模式启动客户端: ' + NCM_PATH + ' (port ' + port + ')');
  const extraArgs = collectClientLaunchArgs();
  if (extraArgs.length) log('client.launch 启动参数:', extraArgs.join(' '));
  startClientInjected({ exe: NCM_PATH, port: port, extraArgs: extraArgs });
  for (let i = 0; i < 60; i++) {
    await sleep(500);
    if (await cdpAlive(port)) { startLoaderOnPort(port); return { port: port, clientPath: NCM_PATH }; }
  }
  throw new Error('客户端启动后调试端口未就绪（可能被拦截或启动失败）');
  } finally { launchInProgress = false; }
}

function scheduleResumeAttachWatchdog() {
  if (resumeAttachWatchdog) clearTimeout(resumeAttachWatchdog);
  resumeAttachWatchdog = setTimeout(async function () {
    resumeAttachWatchdog = null;
    if (shuttingDown || launchInProgress || recoveryRestarting) return;
    try { await refreshClientProcess(); } catch (e) { return; }
    if (!isClientRunning()) return;
    let attached = false;
    try { attached = !!(loader && loader.status && loader.status.attached); } catch (e) {}
    if (attached) return;
    log('唤醒后 ' + Math.round(RESUME_ATTACH_WAIT_MS / 1000) + 's 仍未能重新连接客户端，自动以注入模式重启客户端');
    recoverySuspended = false;
    recoveryRestartCount = 0;
    try { await launchClientInjected(); log('唤醒恢复完成：客户端已重启并重新注入'); }
    catch (e) { log('唤醒后自动恢复失败:', String((e && e.message) || e)); }
  }, RESUME_ATTACH_WAIT_MS);
}

function recoverRuntime(reason) {
  if (recoverySuspended) return { ok: false, reason: '自动恢复已暂停，请手动以注入模式重启' };
  if (recoveryRestarting) return { ok: true, restarting: true, reason: 'already restarting' };
  if (inResumeGrace(lastResumeAt, Date.now(), RESUME_RECOVERY_GRACE_MS)) {
    log('休眠唤醒恢复宽限期内，暂不自动重启客户端');
    return { ok: true, deferred: true, reason: 'resume-grace' };
  }
  if (recoveryRestartCount >= 2) {
    recoverySuspended = true;
    log('自动恢复已连续失败，暂停自动重启；等待手动以注入模式重启');
    return { ok: false, reason: '自动恢复已暂停，请手动以注入模式重启' };
  }
  if (Date.now() - lastRecoveryRestartAt < 90000) {
    // 刚重启过仍异常：退回禁用 hijack 保 UI，避免无限重启
    const r = loader ? loader.recover(String(reason || 'repeat recovery')) : { ok: false };
    return Object.assign({ ok: true, fallback: 'disable-hijack' }, r || {});
  }
  recoveryRestarting = true;
  recoveryRestartCount += 1;
  lastRecoveryRestartAt = Date.now();
  log('页面持续无法渲染，自动以注入模式重启客户端:', String(reason || ''));
  setTimeout(async function () {
    try { await launchClientInjected(); log('恢复完成：客户端已重启并重新注入'); }
    catch (e) { log('自动恢复重启失败:', String((e && e.message) || e)); }
    finally { recoveryRestarting = false; }
  }, 600);
  return { ok: true, restarting: true };
}

async function initialCdpPort() {
  if (FORCED_PORT) return FORCED_PORT;
  if (HOST_ONLY && !isClientRunning()) return 9223;
  if (ATTACH_MODE) return 9223;
  if (isClientRunning()) {
    const discovered = await findClientDebugPort();
    if (discovered) {
      log('检测到客户端已在运行：使用 CDP 端口 ' + discovered);
      return discovered;
    }
    log('检测到客户端已在运行：未发现可用调试端口，尝试 9223');
    return 9223;
  }
  log('客户端未运行：自动以注入模式启动');
  try { const r = await launchClientInjected(); return r.port; }
  catch (e) { safety.noteLaunchError(String((e && e.message) || e)); log('自动启动客户端失败:', String((e && e.message) || e)); return 9223; }
}

function clientMatrixStatus(version) {
  try {
    const matrix = JSON.parse(readFileSync(join(ROOT, 'data', 'client-matrix.json'), 'utf8'));
    const build = (matrix.builds || []).find(function (b) { return String(b.appver) === String(version || ''); });
    if (!build) return { known: false, status: 'unknown', version: version || null, notes: '' };
    return { known: true, status: build.status || 'partial', version: build.appver, date: build.date || null, notes: build.notes || '' };
  } catch (e) {
    return { known: false, status: 'unknown', version: version || null, notes: '' };
  }
}

function clientStatus() {
  return {
    running: isClientRunning(),
    injected: !!(loader && loader.status.attached),
    cdpPort: currentCdpPort,
    path: NCM_PATH,
    version: (loader && loader.status.clientVersion) || clientFileVersion || null
  };
}

// 滚动升级过渡：旧版（<=1.1.28）没有共享锁，只在各 app root/runtime/host.lock 记录自己。
// 新版本启动前探测这些遗留锁；健康的旧 host 直接复用 URL，正在启动/不健康的旧 host 不抢占。
async function checkLegacyHostBeforeLock() {
  const files = legacyHostLockCandidates({ runtimeDir: RUNTIME_DIR, packageBaseDir: PACKAGE_BASE_DIR, localAppData: LOCALAPPDATA });
  if (!files.length) return;
  const deadline = Date.now() + 15000;
  let found = null;
  for (;;) {
    found = null;
    for (const file of files) {
      let lk = null;
      try { lk = JSON.parse(readFileSync(file, 'utf8')); } catch (e) { continue; }
      if (!lk || !lk.pid || !pidAlive(lk.pid)) continue;
      const runtimeFile = join(dirname(file), 'runtime.json');
      let rt = null;
      try { rt = JSON.parse(readFileSync(runtimeFile, 'utf8')); } catch (e) {}
      if (rt && rt.hostPort && await hostHealthy(rt.hostPort)) { found = { healthy: true, file: file, lock: lk, runtimeFile: runtimeFile, rt: rt }; break; }
      if (!found) found = { healthy: false, file: file, lock: lk, runtimeFile: runtimeFile, rt: rt };
    }
    if (!found) return;
    if (found.healthy || Date.now() >= deadline) break;
    await sleep(200);
  }
  if (!found.healthy) { log('另一个旧版本 host 正在启动，稍后重试'); process.exit(0); }
  let url = '';
  try { if (found.rt && found.rt.token) url = 'http://127.0.0.1:' + found.rt.hostPort + '/ui/?token=' + found.rt.token; } catch (e) {}
  log('检测到旧版本框架在运行，复用现有实例' + (url ? '：' + url : ''));
  process.exit(0);
}

await checkLegacyHostBeforeLock();
const lock = await acquireHostLock({
  file: LOCK_FILE,
  waitMs: 15000,
  info: { runtimeFile: RUNTIME_FILE, coreVersion: CORE_VERSION },
  isHealthy: async function (existing) {
    try {
      // 共享锁记录锁主的 runtime.json（可能在另一个 app 版本目录），用它的 hostPort 做健康检查。
      const runtimeFile = (existing && existing.runtimeFile) || RUNTIME_FILE;
      const rt = JSON.parse(readFileSync(runtimeFile, 'utf8'));
      return !!(rt && rt.hostPort && await hostHealthy(rt.hostPort));
    } catch (e) { return false; }
  }
});
if (!lock.acquired) {
  if (lock.unhealthy) {
    log('另一个 host 正在启动，稍后重试');
    process.exit(0);
  }
  let url = '';
  try {
    const runtimeFile = (lock.existing && lock.existing.runtimeFile) || RUNTIME_FILE;
    const rt = JSON.parse(readFileSync(runtimeFile, 'utf8'));
    url = 'http://127.0.0.1:' + rt.hostPort + '/ui/?token=' + rt.token;
  } catch (e) {}
  log('已有框架在运行，复用现有实例' + (url ? '：' + url : ''));
  process.exit(0);
}

function ensurePluginFiles(slug) {
  try {
    const safe = String(slug || '');
    if (!/^[A-Za-z0-9._-]+$/.test(safe)) return false;
    const dest = join(DATA_DIR, 'local', 'plugins', safe);
    const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
    const devRec = scan.plugins.find(function (p) { return p.ok && p.source === 'dev' && p.slug === safe; });
    const rec = devRec || scan.plugins.find(function (p) { return p.ok && p.source === 'packed' && (p.slug === safe || basename(p.file).toLowerCase().indexOf(safe.toLowerCase() + '-') === 0); });
    if (!rec) return false;
    let signature = '';
    try {
      const st = statSync(rec.file);
      signature = [rec.source, rec.version || '', rec.fileSize || '', Math.round(st.mtimeMs)].join(':');
    } catch (e) { signature = [rec.source, rec.version || ''].join(':'); }
    const okFile = join(dest, '.ok');
    if (existsSync(okFile)) {
      try { if (readFileSync(okFile, 'utf8') === signature) return true; } catch (e) {}
    }
    rmSync(dest, { recursive: true, force: true });
    mkdirSync(dirname(dest), { recursive: true });
    if (devRec) {
      cpSync(devRec.file, dest, { recursive: true });
    } else {
      const entries = safeUnzip(new Uint8Array(readFileSync(rec.file)));
      Object.keys(entries).forEach(function (name) {
        const norm = safeEntryRel(name);
        if (!norm) return;
        const target = join(dest, norm);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, entries[name]);
      });
    }
    writeFileSync(okFile, signature);
    return true;
  } catch (e) { return false; }
}

function acceleratorToHotkey(acc) {
  const parts = String(acc || '').split('+').map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!parts.length) return null;
  const key = parts.pop();
  let mods = 0;
  if (parts.indexOf('alt') >= 0) mods |= 1;
  if (parts.indexOf('ctrl') >= 0 || parts.indexOf('control') >= 0) mods |= 2;
  if (parts.indexOf('shift') >= 0) mods |= 4;
  if (parts.indexOf('win') >= 0 || parts.indexOf('meta') >= 0) mods |= 8;
  let vk = 0;
  if (/^[a-z0-9]$/.test(key)) vk = key.toUpperCase().charCodeAt(0);
  else if (/^f([1-9]|1[0-9]|2[0-4])$/.test(key)) vk = 0x70 + Number(key.slice(1)) - 1;
  else if (key === 'space') vk = 0x20;
  else if (key === 'tab') vk = 0x09;
  else if (key === 'escape' || key === 'esc') vk = 0x1b;
  else if (key === 'enter') vk = 0x0d;
  else return null;
  return { mods: mods, vk: vk };
}

function applyGlobalHotkey() {
  try {
    const acc = String(fsApi.configRead('app.managerHotkey', 'Ctrl+Alt+Shift+M') || 'Ctrl+Alt+Shift+M');
    const hk = acceleratorToHotkey(acc);
    if (!hk) { log('全局热键格式无效:', acc); return; }
    helper.request('hotkey.register', { mods: hk.mods, vk: hk.vk, url: 'http://127.0.0.1:' + host.port + '/api/manager/open', token: TOKEN }, 4000)
      .then((r) => { if (r && r.registered) log('全局热键已注册:', acc); else log('全局热键注册失败:', acc); })
      .catch((e) => { log('全局热键注册异常:', String((e && e.message) || e)); });
  } catch (e) { log('全局热键初始化失败:', String((e && e.message) || e)); }
}

let pluginReloadTimer = null;
let lastPageReload = null;

function reloadReasonText(reason) {
  const r = String(reason || '');
  if (r.indexOf('dev-change:') === 0) return '正在应用开发插件变更…';
  if (r.indexOf('local-install:') === 0 || r.indexOf('install:') === 0) return '正在安装插件…';
  if (r.indexOf('uninstall:') === 0) return '正在卸载插件…';
  if (r.indexOf('rollback:') === 0) return '正在回滚插件…';
  if (r.indexOf('toggle:') === 0) return '正在应用插件状态…';
  if (r === 'recovery') return '正在恢复注入…';
  if (r === 'manual') return '正在重新加载客户端…';
  return '正在重新加载客户端…';
}

function markPageReload(reason) {
  lastPageReload = { reason: String(reason || 'unknown'), text: reloadReasonText(reason), at: Date.now() };
  return lastPageReload;
}

function pageReloadReason() {
  if (!lastPageReload) return { ok: true, text: null };
  if (Date.now() - lastPageReload.at > 15000) return { ok: true, text: null, stale: true };
  return { ok: true, reason: lastPageReload.reason, text: lastPageReload.text, at: lastPageReload.at };
}
function pluginForReloadReason(reason) {
  const text = String(reason || '');
  const i = text.indexOf(':');
  if (i < 0) return null;
  const slug = text.slice(i + 1).split(/[\\/]/)[0];
  if (!slug) return null;
  try {
    return scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR).plugins.find(function (p) { return p.slug === slug; }) || null;
  } catch (e) { return null; }
}

function schedulePluginReload(reason) {
  if (pluginReloadTimer) clearTimeout(pluginReloadTimer);
  pluginReloadTimer = setTimeout(function () {
    pluginReloadTimer = null;
    try {
      enforceSlotConflicts(reason);
      const target = pluginForReloadReason(reason);
      if (target && target.requireRestart) {
        log('插件声明需要重启客户端，跳过页面重载:', target.slug);
        return;
      }
      if (loader && loader.status && loader.status.attached) {
        log('插件状态变化，自动重载客户端页面:', reason);
        releaseHelperResourcesBeforeReload(reason);
        const reloadInfo = markPageReload(reason);
        loader.reloadPage(reloadInfo.text);
      }
    } catch (e) { log('自动重载失败:', String((e && e.message) || e)); }
  }, 700);
}

let devWatcher = null;
function devChangeSuppressed(rel) {
  const top = String(rel || '').replace(/\\/g, '/').split('/')[0];
  if (!top) return false;
  try {
    const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
    const rec = scan.plugins.find(function (p) { return p.source === 'dev' && basename(p.file || '') === top; });
    return !!(rec && rec.noDevReload);
  } catch (e) { return false; }
}
function startDevWatcher() {
  if (devWatcher) return;
  const startedAt = Date.now();
  try {
    devWatcher = watch(PLUGINS_DEV_DIR, { recursive: true }, function (event, filename) {
      const rel = String(filename || '').replace(/\\/g, '/');
      if (rel && /(^|\/)(\.|~|#)/.test(rel)) return;
      // Windows fs.watch 偶尔会在启动后回放一次旧写入事件；按文件 mtime 过滤。
      try {
        const st = statSync(join(PLUGINS_DEV_DIR, rel));
        if (st.mtimeMs < startedAt - 1500) { log('忽略启动前的插件文件事件:', rel); return; }
      } catch (e) {}
      if (rel && devChangeSuppressed(rel)) { log('开发插件已禁用自带重载，忽略变化:', rel); return; }
      log('plugins_dev changed:', event || 'change', rel || '(unknown)');
      schedulePluginReload('dev-change:' + (rel || 'unknown'));
    });
    log('插件开发目录监听已启动:', PLUGINS_DEV_DIR);
  } catch (e) { log('插件开发目录监听不可用:', String((e && e.message) || e)); }
}

function openClientDevTools() {
  return fetch('http://127.0.0.1:' + currentCdpPort + '/json/list', { signal: AbortSignal.timeout(5000) })
    .then(function (r) { return r.json(); })
    .then(function (list) {
      const page = (list || []).find(function (t) { return t.type === 'page' && String(t.url || '').indexOf('/pub/app.html') >= 0; }) || (list || []).find(function (t) { return t.type === 'page'; });
      if (!page || !page.devtoolsFrontendUrl) return false;
      const rel = String(page.devtoolsFrontendUrl);
      const url = 'http://127.0.0.1:' + currentCdpPort + (rel.charAt(0) === '/' ? rel : '/' + rel);
      launchExternalTarget(url);
      return true;
    })
    .catch(function () { return false; });
}

async function cleanupPluginPage(slug) {
  if (!loader || !loader.evalPage) return { ok: false, error: '客户端未注入', hooks: 0, errors: [], removedKeys: [] };
  try {
    const raw = await Promise.race([
      loader.evalPage(uninstallPageExpression(slug)),
      new Promise(function (resolve) { setTimeout(function () { resolve({ ok: false, error: 'timeout' }); }, 2000); })
    ]);
    if (raw && raw.ok === false) return { ok: false, error: raw.error === 'timeout' ? '页面清理超时' : String(raw.error || '页面清理失败'), hooks: 0, errors: [], removedKeys: [] };
    const result = parseUninstallPageResult(raw && raw.ok === true && 'value' in raw ? raw.value : raw);
    if (!result.ok && result.error === 'timeout') result.error = '页面清理超时';
    return result;
  } catch (e) { return { ok: false, error: String((e && e.message) || e), hooks: 0, errors: [], removedKeys: [] }; }
}

function cleanupPluginHostData(slug) {
  stopPluginProcesses(slug);
  try { fsApi.configRemove('plugin.' + slug); } catch (e) {}
  try { secrets.list('plugin.' + slug + '.').forEach(function (key) { secrets.remove(key); }); } catch (e) {}
  try { pluginDataStore.clear(slug); } catch (e) {}
  try { pluginCapabilities.delete(slug); } catch (e) {}
  try { const t = pluginTickets.get(slug); if (t) { pluginTickets.delete(slug); ticketSlugs.delete(t); } } catch (e) {}
  try { rmSync(join(DATA_DIR, 'local', 'plugins', slug), { recursive: true, force: true }); } catch (e) {}
  runtimeActions.push({ at: Date.now(), type: 'plugin-uninstalled', slug: slug });
}

async function uninstallPlugin(slug, options) {
  const keepData = !!(options && options.keepData);
  const slugStr = String(slug || '');
  market.precheckUninstall(slugStr);
  let pageCleanup = { ok: false, hooks: 0, errors: [], removedKeys: [] };
  let runtimeCleanup = false;
  let storageResidue = null;
  if (!keepData) {
    pageCleanup = await cleanupPluginPage(slugStr);
    runtimeCleanup = !!pageCleanup.ok;
    cleanupPluginHostData(slugStr);
    try { storageResidue = await storageAudit.residue(slugStr); } catch (e) { storageResidue = { ok: false, error: String((e && e.message) || e) }; }
  }
  const result = market.uninstall(slugStr);
  const sourceCleanup = market.removeSourcesByOwner(slugStr);
  if (keepData) {
    storageAudit.clearBaseline(slugStr);
    runtimeActions.push({ at: Date.now(), type: 'plugin-uninstalled', slug: slugStr, keepData: true });
  }
  schedulePluginReload('uninstall:' + slugStr);
  const residueKeys = storageResidue && storageResidue.ok && Array.isArray(storageResidue.keys) ? storageResidue.keys : [];
  return Object.assign({}, result, {
    sourcesRemoved: sourceCleanup.removed,
    dataCleaned: !keepData,
    runtimeCleanup: keepData ? null : runtimeCleanup,
    storageResidue: storageResidue,
    fileAction: result.deleted ? 'deleted' : 'backed-up',
    cleanup: keepData ? null : { ok: runtimeCleanup, hooks: pageCleanup.hooks || 0, hookErrors: pageCleanup.errors || [], errors: pageCleanup.errors || [], removedKeys: pageCleanup.removedKeys || [], unloaded: null, residueKeys: residueKeys, error: pageCleanup.ok ? '' : (pageCleanup.error || '') },
  });
}

function readBaseCurrentVersion() {
  try { return readFileSync(join(PACKAGE_BASE_DIR, 'current.txt'), 'utf8').trim(); } catch (e) { return ''; }
}

function readUpdateState() {
  let state = null;
  try { state = JSON.parse(readFileSync(join(DATA_DIR, 'update-state.json'), 'utf8')); } catch (e) {}
  let lastError = '';
  try { lastError = String(readFileSync(join(DATA_DIR, 'update-error.txt'), 'utf8')).trim(); } catch (e) {}
  return Object.assign({}, state || {}, lastError ? { lastError: lastError } : {});
}

function clearUpdateError() {
  try { unlinkSync(join(DATA_DIR, 'update-error.txt')); } catch (e) {}
  return readUpdateState();
}

function writeUpdateMarker(kind, state) {
  try { writeFileSync(join(DATA_DIR, 'update-state.json'), JSON.stringify(Object.assign({ kind: kind, at: new Date().toISOString() }, state || {}), null, 2), 'utf8'); } catch (e) {}
}

function launchDetached(launcher, args) {
  spawn(launcher, args || [], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
}

async function waitForFile(file, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (existsSync(file)) return true;
    await new Promise(function (resolve) { setTimeout(resolve, 250); });
  }
  return existsSync(file);
}

async function applyDownloadedUpdate(kind) {
  clearUpdateError();
  const state = updateDownloads.status();
  if (!state || state.status !== 'done' || !state.verified) throw new Error('更新包尚未下载并校验');
  if (!state.file || !existsSync(state.file)) throw new Error('更新包文件不存在');
  const mode = detectInstallMode();
  const launcher = join(PACKAGE_BASE_DIR, 'ExtraNCM.exe');
  if (!existsSync(launcher)) throw new Error('当前不是可更新的便携版/安装版目录，找不到 ExtraNCM.exe');
  if (mode === 'installer') {
    if (kind !== 'installer') throw new Error('安装版必须使用安装包更新');
    try {
      writeUpdateMarker('installer', { file: state.file, version: state.version, previousVersion: readBaseCurrentVersion() });
      launchDetached(launcher, ['--update-setup', state.file]);
    } catch (e) { throw new Error('启动更新安装器失败: ' + ((e && e.message) || e)); }
    setTimeout(function () { shutdown('update installer'); }, 500);
    return { mode: 'installer', source: state.file, restarting: true };
  }
  if (kind !== 'portable') throw new Error('便携版必须使用便携包更新');
  let staged = null;
  try {
    staged = stagePortableUpdate(state.file, PACKAGE_BASE_DIR, state.version);
    const committed = commitPortableUpdate(staged, PACKAGE_BASE_DIR);
    writeUpdateMarker('portable', { previousVersion: committed.previousVersion, version: committed.version });
    try {
      launchDetached(launcher, ['--manager', '--restart-manager']);
    } catch (e) {
      try { atomicWriteFileSync(join(PACKAGE_BASE_DIR, 'current.txt'), (committed.previousVersion || '') + '\r\n'); } catch (err) {}
      throw new Error('启动新版本失败: ' + ((e && e.message) || e));
    }
    const started = await waitForFile(join(committed.path, 'runtime', 'runtime.json'), 15000);
    if (!started) return { mode: 'portable', previousVersion: committed.previousVersion, version: committed.version, restarting: false, message: '新版本已切换，但管理器没有自动重启。请关闭当前管理器后重新打开 ExtraNCM。' };
    setTimeout(function () { shutdown('update portable'); }, 800);
    return { mode: 'portable', previousVersion: committed.previousVersion, version: committed.version, restarting: true };
  } catch (e) {
    if (staged && staged.staging) { try { rmSync(staged.staging, { recursive: true, force: true }); } catch (err) {} }
    throw e;
  }
}

enforceSlotConflicts('startup');
if (existsSync(join(PACKAGE_BASE_DIR, 'ExtraNCM.exe'))) {
  setTimeout(function () {
    try {
      const current = CORE_VERSION;
      const removed = cleanupOldAppVersions(PACKAGE_BASE_DIR, current);
      if (removed.length) log('已清理旧版本目录:', removed.join(', '));
    } catch (e) {}
  }, 8000).unref();
}
async function openOpenOrpheusFolder(kind) {
  const dir = resolveOpenOrpheusFolder(String(kind || ''));
  if (!dir) throw new Error('未知 Open Orpheus 目录: ' + kind);
  if (!existsSync(dir)) throw new Error('目录不存在：' + dir);
  return await openDirectory(dir);
}

async function planOpenOrpheusMarket(slug, source) {
  const overview = await getOpenOrpheusOverview();
  const installedList = (overview.plugins || []).map((p) => ({
    slug: p.slug, name: p.name, version: p.version, type: p.type, slots: p.slots || [], permissions: [],
  }));
  const plan = await market.planInstall(String(slug || ''), String(source || '') || undefined, { installedList, ignoreSlots: true });
  const adapterVersion = overview.adapter && overview.adapter.version ? String(overview.adapter.version) : '';
  for (const entry of plan.entries || []) {
    entry.ooCompat = describeOpenOrpheusPluginCompat({ adapterVersion, manifestVersion: entry.manifestVersion, permissions: entry.permissions, engines: entry.engines });
  }
  return plan;
}

async function installOpenOrpheusMarket(slug, source) {
  const prep = await market.prepareOpenOrpheusInstall(String(slug || ''), String(source || '') || undefined);
  const infos = prep.packages.map((pkg) => inspectOpenOrpheusPluginBuffer(pkg.buffer, pkg.fileName));
  const incompatible = infos.filter((info) => info && info.ooCompat && info.ooCompat.ok === false);
  if (incompatible.length) {
    const err = new Error('插件与当前 Open Orpheus 兼容层不兼容：' + incompatible.map((info) => (info.name || info.slug) + '：' + info.ooCompat.messages.join('；')).join('；') + '。请先更新兼容层插件（或选择兼容版本）后再安装。');
    err.statusCode = 400;
    throw err;
  }
  const installed = [];
  for (const pkg of prep.packages) {
    const res = installOpenOrpheusPluginBuffer(pkg.buffer, pkg.fileName);
    installed.push({ slug: pkg.slug, name: pkg.name, version: pkg.version, file: pkg.fileName, replaced: res.replaced || '' });
  }
  const target = installed[installed.length - 1] || null;
  return { ok: true, slug: String(slug || ''), version: target ? target.version : '', source: prep.source, sourceName: prep.sourceName, installed };
}

const openOrpheusAdapterLatestCache = createOpenOrpheusAdapterLatestCache({ fetchLatest: () => fetchLatestOpenOrpheusAdapterRelease(netFetch) });

host = await startHost({
  token: TOKEN,
  localDir: join(DATA_DIR, 'local'),
  ensurePluginFiles: ensurePluginFiles,
  noteActivity: () => { lastManagerActivity = Date.now(); },
  shutdownHost: () => shutdown('api host/shutdown'),
  noteManagerPresence: () => { lastManagerSeen = Date.now(); noClientSince = 0; },
  onConfigWrite: (key) => {
    if (String(key) === 'app.managerHotkey') applyGlobalHotkey();
    if (String(key) === 'app.showClientPanel') { try { writeOpenOrpheusManagerLink(managerLinkContext()); } catch (e) {} }
  },
  getContext: context,
  readBootMaskImage: (value) => ({ dataUrl: readBootMaskImageDataUrl(value) }),
  getSystemFonts: () => listSystemFonts(),
  pickBootMaskImage: () => pickBootMaskImage(),
  getOpenOrpheusOverview: () => getOpenOrpheusOverview(),
  getOpenOrpheusAdapterLatest: (refresh) => openOrpheusAdapterLatestCache.get(refresh === true),
  inspectOpenOrpheusAdapter: (buffer, fileName) => inspectOpenOrpheusAdapterZip(buffer, fileName),
  installOpenOrpheusAdapter: (buffer, fileName) => installOpenOrpheusAdapterZip(buffer, fileName, { manager: managerLinkContext() }),
  installOpenOrpheusAdapterRelease: (tagName) => installOpenOrpheusAdapterRelease(netFetch, tagName, { manager: managerLinkContext() }),
  uninstallOpenOrpheusAdapter: () => uninstallOpenOrpheusAdapter(),
  openOpenOrpheusFolder: (kind) => openOpenOrpheusFolder(kind),
  getOpenOrpheusSnapshot: async () => buildOpenOrpheusManagerSnapshot(await getOpenOrpheusOverview()),
  runOpenOrpheusAction: async (body) => {
    const result = await runOpenOrpheusAction(body);
    if (body && body.action === 'open-config') { try { focusClientWindow(); } catch (e) {} }
    return result;
  },
  planOpenOrpheusMarket: (slug, source) => planOpenOrpheusMarket(slug, source),
  installOpenOrpheusMarket: (slug, source) => installOpenOrpheusMarket(slug, source),
  inspectOpenOrpheusPlugin: (buffer, fileName) => inspectOpenOrpheusPluginBuffer(buffer, fileName),
  installOpenOrpheusPlugin: async (buffer, fileName) => installOpenOrpheusPluginBuffer(buffer, fileName),
  uninstallOpenOrpheusPlugin: async (slug, extra = {}) => uninstallOpenOrpheusPlugin(slug, { keepBackup: !!fsApi.configRead('app.keepUninstallBackup', false), keepData: !!(extra && extra.keepData) }),
  getSnapshot: snapshotPayload,
  getDiagnostics: diagnosticsReport,
  getPlugins: () => Object.assign(pluginsReport(), { runtime: snapshotRuntimeStatus() }),
  setPluginRuntimeStatus: (payload) => {
    const clean = sanitizeRuntimeStatus(payload);
    const loaded = clean.loaded;
    pluginRuntimeStatus = { loaded: loaded, statuses: clean.statuses, at: Date.now() };
    releaseHelperResources(loaded);
    return true;
  },
  getPluginSource: (slug, file) => file ? readPluginAsset(PLUGINS_DIR, PLUGINS_DEV_DIR, slug, file) : readPluginCode(PLUGINS_DIR, PLUGINS_DEV_DIR, slug),
  getPluginChangelog: (slug) => readPluginChangelog(PLUGINS_DIR, PLUGINS_DEV_DIR, slug),
  getClientPath: () => clientPathState(),
  recreateShortcuts: recreateShortcutsNow,
  detectClientPath: () => detectClientPath(),
  saveClientPath: (path) => saveClientPath(path),
  pickClientPath: async () => {
    const started = await helper.request('app.openFileDialog', { filter: 'cloudmusic.exe|cloudmusic.exe', initialDir: dirname(NCM_PATH) }, 120000);
    return started || null;
  },
  resolveCapability: resolveCapability,
  uiDir: join(ROOT, 'ui', 'dist'),
  openManager: openManagerWindow,
  setPluginDisabled: (slug, disabled) => {
    if (disabled) stopPluginProcesses(String(slug || ''));
    const r = pluginState.setDisabled(slug, disabled);
    const sourcesRemoved = disabled ? market.removeSourcesByOwner(String(slug || '')).removed : [];
    const disabledPlugins = [];
    if (!disabled) {
      const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
      const target = scan.plugins.find((p) => p.slug === slug);
      if (target) {
        findSlotConflicts(scan.plugins, target).forEach(function (other) {
          if (!pluginState.isDisabled(other.slug)) {
            pluginState.setDisabled(other.slug, true);
            disabledPlugins.push(other.slug);
          }
        });
      }
    }
    const disabledThemes = disabledPlugins.filter(function (otherSlug) {
      const rec = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR).plugins.find((p) => p.slug === otherSlug);
      return !!(rec && (rec.slots || []).indexOf('theme') >= 0);
    });
    schedulePluginReload('toggle:' + slug);
    return Object.assign({}, r, { disabledPlugins: disabledPlugins, disabledThemes: disabledThemes, sourcesRemoved: sourcesRemoved });
  },
  reloadPage: async () => {
    if (launchInProgress) throw new Error('客户端正在重启，请稍候');
    if (!loader) return { reloaded: false, reason: 'loader not ready' };
    const reloadInfo = markPageReload('manual');
    releaseHelperResourcesBeforeReload('manual');
    return await loader.reloadPage(reloadInfo.text);
  },
  recoverRuntime: (reason) => { markPageReload('recovery'); return recoverRuntime(reason || 'runtime request'); },
  pushRuntimeAction: (action) => { if (action && action.type === 'config-page') focusClientWindow(); runtimeActions.push(Object.assign({ at: Date.now() }, action)); return runtimeActions.length; },
  takeRuntimeActions: () => { var out = runtimeActions; runtimeActions = []; return out; },
  netFetch: (payload) => netFetch(payload),
  localNetFetch: (payload) => localNetFetch(payload),
  inspectLocalPlugin: (buffer, fileName) => {
    const check = inspectPackage(buffer, '');
    if (!check.ok) throw new Error('插件包无效: ' + check.error);
    const manifest = check.manifest || {};
    return { name: manifest.name || '', slug: manifest.slug || '', version: manifest.version || '', author: manifest.author ? String(manifest.author) : '', description: manifest.description ? String(manifest.description) : '', type: manifest.type ? String(manifest.type) : 'extension', manifestVersion: Number(manifest.manifest_version) || 0, fileSize: buffer ? buffer.length : 0, permissions: Array.isArray(manifest.permissions) ? manifest.permissions : [], requirements: Array.isArray(manifest.requirements) ? manifest.requirements.filter(function (x) { return typeof x === 'string'; }).slice(0, 32) : [], incompatibleWith: incompatibleSlugs(manifest), executables: Array.isArray(check.executables) ? check.executables : [], hasExecutables: !!check.hasExecutables, hijackCount: countHijackRules(manifest.hijacks), apiVersion: Number(manifest.manifest_version) === 2 ? 2 : 1, fileName: String(fileName || '') };
  },
  requirePermission: (slug, perm) => {
    const scan = scanPlugins(PLUGINS_DIR, PLUGINS_DEV_DIR);
    const rec = scan.plugins.find((p) => p.slug === slug);
    if (!rec) throw new Error('插件不存在: ' + slug);
    // v1 旧插件只展示权限提示，不做拦截
    if (rec.apiVersion === 2 && (rec.permissions || []).indexOf(perm) < 0) throw new Error('插件未声明权限: ' + perm);
  },
  getMarketSources: () => market.getSources(),
  addMarketSource: (baseUrl, name) => market.addSource(baseUrl, name),
  removeMarketSource: (id) => market.removeSource(id),
  audioFft: audioFft,
  audioFftStatus: () => audioFftService.status(),
  audioStream: audioStream,
  audioStreamStatus: () => audioStreamService.status(),
  pluginMarketSource: (slug, body) => {
    const action = String((body && body.action) || 'list');
    if (action === 'add') return market.addSource(body.url || body.baseUrl, body.name, { ownerSlug: slug });
    if (action === 'remove') return market.removeSource(body.id, slug);
    return market.listOwnSources(slug);
  },
  marketIndex: (baseUrl, refresh) => market.indexFor(baseUrl, refresh),
  marketUpdates: (baseUrl) => market.updates(baseUrl),
  marketPlan: (slug, baseUrl) => market.planInstall(slug, baseUrl),
  marketPreview: async (baseUrl, previewPath) => {
    const url = new URL(String(previewPath || ''), String(baseUrl || ''));
    if (url.protocol !== 'https:') throw new Error('预览图只允许 https');
    const res = await netFetch({ url: url.toString(), responseType: 'base64', maxBytes: 8 * 1024 * 1024, timeoutMs: 15000 });
    if (!res || !res.ok || !res.bodyBase64) throw new Error('预览图下载失败');
    return { mime: res.contentType || 'application/octet-stream', base64: res.bodyBase64 };
  },
  marketInstall: async (slug, baseUrl) => { stopPluginProcesses(String(slug || '')); try { await storageAudit.capture(String(slug || '')); } catch (e) {} const r = await market.install(slug, baseUrl); schedulePluginReload('install:' + slug); return r; },
  marketUninstall: (slug, options) => uninstallPlugin(slug, options),
  cleanupPluginStorage: (slug) => String(fsApi.configRead('app.managerHostMode', 'extrancm') || 'extrancm') === 'open-orpheus' ? cleanupOpenOrpheusPluginStorage(String(slug || '')) : storageAudit.cleanup(slug),
  spawnPluginProcess: spawnPluginProcess,
  killPluginProcess: killPluginProcess,
  marketRollback: (slug) => { const r = market.rollback(slug); schedulePluginReload('rollback:' + slug); return r; },
  getSecret: (key) => secrets.get(String(key)),
  setSecret: (key, value) => secrets.set(String(key), value),
  removeSecret: (key) => secrets.remove(String(key)),
  listSecrets: (prefix) => secrets.list(String(prefix || '')),
  setPluginCapabilities: (slug, caps) => {
    if (!slug) return false;
    pluginCapabilities.set(String(slug), Object.assign({}, pluginCapabilities.get(String(slug)) || {}, caps || {}));
    return true;
  },
  setPluginConfig: async (slug, config, notify) => {
    if (String(fsApi.configRead('app.managerHostMode', 'extrancm') || 'extrancm') === 'open-orpheus') {
      const overview = await getOpenOrpheusOverview();
      const target = Array.isArray(overview.plugins) ? overview.plugins.find((p) => p && p.slug === slug && p.apiVersion === 2) : null;
      if (target) {
        const r = await runOpenOrpheusAction({ action: 'set-plugin-config', slug, config: config || {} });
        const result = r && r.result && r.result.ok === true ? r.result : null;
        if (!result) throw new Error((r && r.error) || '保存 v2 插件配置失败');
        return result.config || config || {};
      }
    }
    fsApi.configWrite('plugin.' + slug, config || {});
    if (notify) runtimeActions.push({ at: Date.now(), type: 'config-changed', slug: slug, config: config || {} });
    return config || {};
  },
  getHijackStatus: hijackStatus,
  getClientStatus: clientStatus,
  focusClient: () => { focusClientWindow(); return true; },
  activateClient: async () => {
    try { await refreshClientProcess(); } catch (e) {}
    if (isClientRunning()) { focusClientWindow(); return { activated: true, started: false }; }
    try { const r = await launchClientInjected(); return Object.assign({ activated: true, started: true }, r); }
    catch (e) { if (isClientRunning()) { focusClientWindow(); return { activated: true, started: false }; } throw e; }
  },
  launchClient: async () => {
    try { recoverySuspended = false; recoveryRestartCount = 0; const r = await launchClientInjected(); safety.noteLaunchError(null); return r; }
    catch (e) { safety.noteLaunchError((e && e.message) || String(e)); throw e; }
  },
  getSafety: () => safety.get(),
  setSafeMode: (on) => safety.setSafeMode(on),
  stopClient: () => ({ stopped: killClient() }),
  execAppCommand: (payload) => {
    return new Promise(function (resolve) {
      try {
        // 插件可能用 app.exec 启动长期后台 daemon（例如 HideLyric.exe daemon）。
        // 这里不能用带 timeout 的 exec，否则 30 秒后 daemon 会被杀掉。
        // 同时必须保持 windowsHide，避免弹出 cmd 控制台窗口；stdout/stderr
        // 统一 drain 掉，避免 daemon 日志把管道写满后阻塞。
        // v1 子进程带 BETTERNCM_PROFILE=DATA_DIR：BetterNCM 生态伴生程序（如 skyline-lyric
        // 的 overlay.exe）据此定位数据目录，需与插件的 betterncm.app.getDataPath() 保持一致。
        const child = exec(String(payload && payload.command || ''), {
          windowsHide: !(payload && payload.showWindow),
          maxBuffer: 1024 * 1024,
          env: buildPluginExecEnv(process.env, DATA_DIR)
        }, function () {});
        try { if (child.stdout) child.stdout.resume(); } catch (e) {}
        try { if (child.stderr) child.stderr.resume(); } catch (e) {}
        child.once('error', function () { resolve(false); });
        child.once('spawn', function () { resolve(true); });
        setTimeout(function () { resolve(true); }, 150);
      } catch (e) { resolve(false); }
    });
  },
  getAppInfo: () => ({
    runtimeVersion: CORE_VERSION,
    buildCommit: String(readBuildInfo().commit || ''),
    dataPath: DATA_DIR,
    pluginsDir: PLUGINS_DIR,
    ncmPath: NCM_PATH,
    clientVersion: clientStatus().version,
    node: process.version,
    platform: process.platform + ' ' + process.arch,
    appRoot: ROOT,
    installMode: detectInstallMode()
  }),
  getAppLicenses: () => listLicenses(),
  getAppLicense: (id) => readLicense(ROOT, id),
  getAnnouncements: (refresh) => announcements.get(refresh === true),
  markAnnouncementsSeen: (ids) => announcements.markSeen(ids),
  checkUpdate: (refresh) => updateChecker.check(!!refresh),
  startUpdateDownload: (kind) => updateDownloads.start(kind),
  applyUpdate: (kind) => applyDownloadedUpdate(kind),
  getUpdateState: () => readUpdateState(),
  clearUpdateError: () => clearUpdateError(),
  getUpdateDownload: () => updateDownloads.status(),
  cancelUpdateDownload: () => updateDownloads.cancel(),
  mountResolve: mountResolve,
  getHelperStatus: () => {
    const owners = helperOwnership.owners();
    const actual = audioFftService.status().capture;
    owners.audioFft = {
      subscribers: owners.audioFft.subscribers,
      capture: actual ? { bins: actual.bins, fps: actual.fps, source: actual.source } : null
    };
    const streamActual = audioStreamService.status().capture;
    owners.audioStream = {
      subscribers: owners.audioStream ? owners.audioStream.subscribers : [],
      capture: streamActual ? { channels: streamActual.channels, chunkMs: streamActual.chunkMs, source: streamActual.source } : null
    };
    return Object.assign({}, helper.status(), { owners: owners });
  },
  getPageReloadReason: () => pageReloadReason(),
  setWindowRoundedCorner: (enable) => setWindowRoundedCorner(!!enable),
  openFolder: (kind) => openFolder(kind),
  openExternalUrl: (u) => openExternalUrl(u),
  exportDiagnostics: () => exportDiagnosticsFile(),
  installLocalPlugin: async (buffer, fileName) => { const check = inspectPackage(buffer, ''); const slug = String((check.manifest && check.manifest.slug) || ''); if (slug) { stopPluginProcesses(slug); try { await storageAudit.capture(slug); } catch (e) {} } const r = market.installLocal(buffer, fileName); schedulePluginReload('local-install:' + r.slug); return r; },
  showClientConsole: () => openClientDevTools(),
  helperCall: (method, params, context) => {
    const p = Object.assign({}, params || {});
    delete p.ownerSlug;
    const ctx = context || {};
    const slug = ctx.slug ? String(ctx.slug) : '';
    if (method.indexOf('app.window') === 0 || method === 'app.setRoundedCorner' || method === 'app.openFileDialog') p.clientPids = listClientPids();
    let timeoutMs = method === 'app.openFileDialog' ? 120000 : (method === 'app.captureScreen' ? 20000 : 4000);
    if (method === 'overlay.showPage') {
      if (!slug) throw new Error('overlay.showPage 需要插件上下文');
      const pageInfo = resolveOverlayPage(slug, p.page, { dataDir: DATA_DIR, hostPort: host.port, ensurePluginFiles: ensurePluginFiles });
      p.page = pageInfo.page;
      p.url = pageInfo.url;
      p.ownerSlug = slug;
      timeoutMs = 60000;
    }
    if (slug && method.indexOf('overlay.') === 0) p.ownerSlug = slug;
    const callHelper = function () { return helper.request(method, p, timeoutMs); };
    // overlay 归属检查/登记在 host：页面窗口多 owner 并存，旧文本 overlay 单例；失败/超时回滚，不污染状态。
    if (method.indexOf('overlay.') === 0) {
      const ticket = helperOwnership.beginOverlay(slug, method, p);
      return Promise.resolve().then(callHelper).then(function (result) {
        const applied = helperOwnership.commitOverlay(ticket, result);
        if (!applied && slug) {
          // 迟到的成功：owner 已被卸载/重载清理，补关 helper 侧可能新建的资源，避免遗留窗口或文本。
          const rid = result && (result.id != null ? result.id : result.windowId);
          if (rid != null && String(rid) !== '') helper.request('overlay.close', { ownerSlug: slug, id: String(rid), reason: 'host' }, 2500).catch(function () {});
          else if (!overlayOwnerHasResources(slug)) helper.request('overlay.close', { ownerSlug: slug, reason: 'host' }, 2500).catch(function () {});
          log('helper.overlay late result ignored:', method, slug, String(rid == null ? '' : rid));
        }
        return result;
      }, function (err) {
        helperOwnership.abortOverlay(ticket);
        if (slug) {
          // 超时/失败时 helper 可能已执行：best-effort 关闭本请求对应的资源（不误伤同 owner 已有资源）。
          if (ticket && ticket.id) helper.request('overlay.close', { ownerSlug: slug, id: ticket.id, reason: 'host' }, 2500).catch(function () {});
          else if (!overlayOwnerHasResources(slug) && !helperOwnership.hasActiveOverlay(slug)) helper.request('overlay.close', { ownerSlug: slug, reason: 'host' }, 2500).catch(function () {});
        }
        throw err;
      });
    }
    return callHelper();
  },
  fs: fsApi,
  pluginFs: pluginFsApi,
  pickPluginFile: (slug, payload) => pickPluginFile(slug, payload),
  getLogsTail: (lines) => fileLogger.tail(lines),
  pluginData: pluginDataStore
});
applyGlobalHotkey();
startDevWatcher();
writeRuntimeFile();
writeOpenOrpheusManagerLink(managerLinkContext());

await refreshClientProcess();
log('host listening on 127.0.0.1:' + host.port);
log('plugins dir:', PLUGINS_DIR);
log('client path:', NCM_PATH, '| running:', isClientRunning());
probeClientFileVersion();

let attachAttemptAt = 0;
let stableAttachedSince = 0;
let lastDebugPortProbeAt = 0;
const port = await initialCdpPort();
if (HOST_ONLY && !isClientRunning()) {
  currentCdpPort = 9223;
  writeRuntimeFile();
  log('host-only: 客户端未运行，管理器可独立使用；等待客户端启动后自动注入');
} else if (loader === null || currentCdpPort !== port) {
  startLoaderOnPort(port);
  attachAttemptAt = Date.now();
}

const CLIENT_POLL_MS = 3000;
setInterval(async function () {
  if (shuttingDown || launchInProgress) return;
  let running = false;
  try { running = (await refreshClientProcess()).running; } catch (e) { return; }
  if (running) {
    let attached = false;
    try { attached = !!(loader && loader.status && loader.status.attached); } catch (e) {}
    if (attached) {
      attachAttemptAt = 0;
      if (!stableAttachedSince) stableAttachedSince = Date.now();
      else if (recoveryRestartCount > 0 && Date.now() - stableAttachedSince > 5 * 60 * 1000) {
        recoveryRestartCount = 0;
        recoverySuspended = false;
        stableAttachedSince = 0;
        log('客户端已稳定运行 5 分钟，重置自动恢复计数');
      }
    } else {
      stableAttachedSince = 0;
    }
    if (!attached && Date.now() - attachAttemptAt > 15000) {
      const candidates = [];
      const addCandidate = function (p) { if (p && candidates.indexOf(p) < 0) candidates.push(p); };
      // 客户端可能由另一实例/旧版本以随机调试端口启动；此时不能只认 9223。
      if (Date.now() - lastDebugPortProbeAt > 10000) {
        lastDebugPortProbeAt = Date.now();
        try { addCandidate(await findClientDebugPort()); } catch (e) {}
      }
      addCandidate(currentCdpPort);
      addCandidate(9223);
      for (const p of candidates) {
        if (!(await cdpAlive(p))) continue;
        if (!(await cdpPageReady(p))) { log('客户端已启动，等待 app.html 加载完成后再注入'); continue; }
        if (loader && currentCdpPort === p) { attachAttemptAt = Date.now(); break; }
        try { attachAttemptAt = Date.now(); startLoaderOnPort(p); log('检测到客户端，已附加 CDP 端口 ' + p); } catch (e) {}
        break;
      }
    }
  } else if (loader) {
    try { loader.stop(); } catch (e) {}
    loader = null;
    attachAttemptAt = 0;
    log('客户端已退出：停止注入');
  }
  if (running) {
    noClientSince = 0;
  } else if (!KEEP_ALIVE) {
    const managerRecent = Date.now() - lastManagerSeen < MANAGER_STALE_MS;
    if (!managerRecent) {
      if (!noClientSince) noClientSince = Date.now();
      if (Date.now() - noClientSince >= EXIT_GRACE_MS && Date.now() - HOST_STARTED_AT > MANAGER_STALE_MS) {
        log('客户端与管理器均已关闭：静默退出框架');
        shutdown('client and manager closed');
        return;
      }
    } else {
      noClientSince = 0;
    }
  }
  const idle = KEEP_ALIVE ? 0 : IDLE_TIMEOUT_MS;
  if (idle > 0 && !running && Date.now() - lastManagerActivity > idle) {
    log('空闲超时：无客户端且管理器长时间未活动，关闭框架');
    shutdown('idle timeout');
  }
}, CLIENT_POLL_MS);

process.on('SIGINT', () => { shutdown('SIGINT (client left running)'); });
