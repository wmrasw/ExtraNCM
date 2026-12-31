// Open Orpheus host provider for the ExtraNCM manager.
//
// The snapshot view is always available from the adapter's published files.
// When the adapter exposes its token-protected loopback control channel, the
// overview is enriched with live state and reload/plugin-toggle capabilities.
// Local v1/v2 .plugin inspect/install/uninstall is supported by the manager
// through the allowlisted plugin directory. Config editing and market remain unsupported.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { safeUnzip } from '../shared/zip.mjs';
import { atomicWriteFileSync } from './atomic.mjs';
import { incompatibleSlugs } from '../shared/plugin-incompatible.mjs';
import { validateV2Manifest } from './plugin-validate.mjs';
import { normalizeSlots } from '../shared/plugin-slots.mjs';
import { executablePathsFromEntryMap, executablePathsFromZipBuffer } from './plugin-executables.mjs';
import { describeOpenOrpheusPluginCompat } from '../shared/open-orpheus-compat.mjs';

export const OPEN_ORPHEUS_ADAPTER_ID = 'com.wmrasw.extrancm-openorpheus';

const CONTROL_FILE_NAME = 'control.json';
const CONTROL_HEADER = 'x-open-orpheus-control';
const CONTROL_TIMEOUT_MS = 1500;

// In-memory handoff between an OO uninstall response and the user's later
// "clean this residue" confirmation (mirrors the official storageAudit pending map).
const pendingOpenOrpheusStorageResidue = new Map();

const CAPABILITIES = Object.freeze({
  pluginList: true,
  pluginConfig: false,
  pluginConfigSave: false,
  pluginSecrets: false,
  pluginAssets: false,
  pluginToggle: false,
  pluginUninstall: false,
  pluginStorageCleanup: false,
  pluginInstall: false,
  market: false,
  reload: false,
  restart: false,
});

const READ_ONLY_HOST = Object.freeze({
  id: 'open-orpheus',
  name: 'Open Orpheus',
  mode: 'read-only',
  note: '只读接入：读取适配器最近一次 alpha-results 与版本守卫快照；启停、重载、配置写入、安装与市场暂不可用。',
  capabilities: CAPABILITIES,
});

const MAX_ERROR = 700;

function clip(value, max = MAX_ERROR) {
  const s = value == null ? '' : String(value);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

function strList(value) { return Array.isArray(value) ? value.filter((x) => typeof x === 'string' && x) : []; }

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function statMtimeMs(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return null; }
}

function isoFromMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isoFromValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return isoFromMs(value);
  if (typeof value === 'string' && value) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

function listPluginFiles(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.plugin$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch { return []; }
}

function tailLines(file, maxLines = 30) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return text.split(/\r?\n/).filter(Boolean).slice(-maxLines).map((line) => clip(line, 700));
  } catch { return []; }
}

const manifestMetaCache = new Map();

function fallbackSlugFromFileName(file) {
  return path.basename(file).replace(/\.plugin$/i, '').replace(/^\d+[-_]/, '').replace(/-\d[\w.-]*$/, '') || path.basename(file);
}

function readV1Manifest(file) {
  try {
    const st = fs.statSync(file);
    const cached = manifestMetaCache.get(file);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) return cached.meta;
    let meta = null;
    try {
      const entries = unzipSync(new Uint8Array(fs.readFileSync(file)), { filter: (f) => f.name === 'manifest.json' || f.name === './manifest.json' });
      const raw = entries['manifest.json'] || entries['./manifest.json'];
      if (raw) { const m = JSON.parse(strFromU8(raw)); if (m && typeof m === 'object') meta = m; }
    } catch {}
    manifestMetaCache.set(file, { mtimeMs: st.mtimeMs, size: st.size, meta });
    return meta;
  } catch { return null; }
}

function v1SlugOf(meta, file) {
  const fromMeta = meta && typeof meta.slug === 'string' ? meta.slug.trim() : '';
  return fromMeta || fallbackSlugFromFileName(file);
}

function installedOpenOrpheusAdapterVersion(paths) {
  try {
    const meta = readJsonFile(paths.metadataFile);
    return meta && typeof meta === 'object' && meta.version ? String(meta.version) : '';
  } catch { return ''; }
}

function manifestBySlugFor(pluginFilesDir) {
  const out = new Map();
  for (const file of listPluginFiles(pluginFilesDir)) {
    const full = path.join(pluginFilesDir, file);
    const meta = readV1Manifest(full);
    if (!meta) continue;
    const slug = v1SlugOf(meta, file);
    let fileSize = 0;
    try { fileSize = fs.statSync(full).size; } catch {}
    if (slug) out.set(slug, { meta, file, fileSize });
  }
  return out;
}

const pluginExecutableCache = new Map();

function executablesForPluginFile(file) {
  if (!file) return { executables: [], hasExecutables: false };
  try {
    const st = fs.statSync(file);
    const cached = pluginExecutableCache.get(file);
    if (cached && cached.mtimeMs === st.mtimeMs && cached.size === st.size) return cached.value;
    const executables = executablePathsFromZipBuffer(new Uint8Array(fs.readFileSync(file)));
    const value = { executables, hasExecutables: executables.length > 0 };
    pluginExecutableCache.set(file, { mtimeMs: st.mtimeMs, size: st.size, value });
    return value;
  } catch (e) {
    return { executables: [], hasExecutables: false };
  }
}

function normalizeV1Type(meta) {
  const type = meta && typeof meta.type === 'string' ? meta.type.toLowerCase() : '';
  if (type === 'theme' || type === 'player' || type === 'combo' || type === 'library') return type;
  return 'extension';
}

function slotsForV1Type(type) {
  if (type === 'theme') return ['theme'];
  if (type === 'player') return ['player'];
  if (type === 'combo') return ['theme', 'player'];
  return [];
}

function hijackManifestInfo(meta) {
  const h = meta && meta.hijacks;
  if (!h || typeof h !== "object" || Array.isArray(h)) return { hijackCount: 0, hijackRanges: [] };
  let count = 0;
  for (const range of Object.keys(h)) {
    const urls = h[range];
    if (!urls || typeof urls !== "object") continue;
    for (const url of Object.keys(urls)) {
      const list = Array.isArray(urls[url]) ? urls[url] : [urls[url]];
      count += list.filter((a) => a && typeof a === "object").length;
    }
  }
  return { hijackCount: count, hijackRanges: Object.keys(h) };
}

function v1ManifestExtras(meta, file, fileSize) {
  const links = meta && Array.isArray(meta.author_links) ? meta.author_links : [];
  let entry = '';
  try {
    const main = meta && meta.injects ? meta.injects.Main : null;
    const first = Array.isArray(main) ? main[0] : null;
    if (typeof first === 'string') entry = first;
    else if (first && typeof first.file === 'string') entry = first.file;
  } catch {}
  if (!entry && meta && typeof meta.startup_script === 'string') entry = meta.startup_script;
  const hinfo = hijackManifestInfo(meta);
  return {
    description: meta && typeof meta.description === 'string' ? clip(meta.description) : '',
    authorLink: meta && typeof meta.author_link === 'string' && meta.author_link ? meta.author_link : (links.find((x) => typeof x === 'string') || ''),
    homepage: meta && typeof meta.homepage === 'string' ? meta.homepage : '',
    repository: meta && typeof meta.repo === 'string' ? meta.repo : (meta && typeof meta.repository === 'string' ? meta.repository : (meta && meta.source && typeof meta.source.repo === 'string' ? meta.source.repo : '')),
    entry,
    file: file || '',
    fileSize: Number.isFinite(fileSize) ? fileSize : 0,
    requireRestart: !!(meta && meta.require_restart === true),
    betterNcmVersion: meta && typeof meta.betterncm_version === 'string' ? meta.betterncm_version : '',
    ncmVersionReq: meta && typeof meta['ncm-version-req'] === 'string' ? meta['ncm-version-req'] : '',
    hijackCount: hinfo.hijackCount,
    hijackRanges: hinfo.hijackRanges,
    incompatibleWith: incompatibleSlugs(meta),
  };
}

export function resolveOpenOrpheusFolder(kind, opts = {}) {
  const key = String(kind || '');
  const paths = openOrpheusPaths(opts || {});
  if (key === 'logs') return path.dirname(paths.logFile);
  const map = { plugins: 'userPluginsDir', data: 'dataDir', adapter: 'adapterDir' };
  return map[key] ? paths[map[key]] : null;
}

const OPEN_ORPHEUS_PLUGIN_MAX_BYTES = 64 * 1024 * 1024;

function normalizeV1UploadFileName(fileName) {
  const raw = String(fileName || '').trim();
  if (!raw) throw new Error('缺少插件文件名');
  if (/[\\/]/.test(raw)) throw new Error('插件文件名不能包含路径分隔符');
  if (!/\.plugin$/i.test(raw)) throw new Error('插件文件名必须以 .plugin 结尾');
  if (raw.length > 180 || /[\u0000-\u001f<>:"|?*]/.test(raw)) throw new Error('插件文件名无效');
  return raw;
}

function parseV1PluginBuffer(buffer, fileName) {
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
  if (!input.byteLength) throw new Error('空文件');
  if (input.byteLength > OPEN_ORPHEUS_PLUGIN_MAX_BYTES) throw new Error('插件包过大（上限 64 MB）');
  const safeName = normalizeV1UploadFileName(fileName);
  let entries;
  try { entries = safeUnzip(input); } catch (e) { throw new Error('插件包无效: ' + String((e && e.message) || e)); }
  const raw = entries['manifest.json'];
  if (!raw) throw new Error('插件包缺少 manifest.json');
  let meta;
  try { meta = JSON.parse(strFromU8(raw)); } catch { throw new Error('manifest.json 不是有效 JSON'); }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error('manifest.json 内容无效');
  const executablePaths = executablePathsFromEntryMap(entries);
  const mv = Number(meta.manifest_version);
  if (mv === 2) {
    const names = new Set(Object.keys(entries).map((n) => String(n).replace(/\\/g, '/').replace(/^\.\//, '')));
    const verr = validateV2Manifest(meta, (rel) => names.has(String(rel).replace(/^\\.\//, '')));
    if (verr.length) throw new Error('v2 manifest 无效: ' + verr.join('; '));
    const v2slug = String(meta.slug || '').trim();
    const v2name = String(meta.name || v2slug).trim();
    const v2version = String(meta.version || '').trim();
    const declared = new Set((Array.isArray(meta.binaries) ? meta.binaries : []).map((b) => String(b && b.path || '').replace(/\\/g, '/').replace(/^\.\/+/, '')).filter(Boolean));
    const undeclared = executablePaths.filter((f) => !declared.has(f));
    if (undeclared.length) throw new Error('v2 插件包含未声明可执行文件: ' + undeclared.join(', '));
    return { meta, name: v2name, version: v2version, slug: v2slug, fileName: safeName, buffer: input, manifestVersion: 2, apiVersion: 2, executables: executablePaths };
  }
  if (mv !== 1) throw new Error('仅支持 manifest_version: 1 或 2 的 .plugin');
  const name = String(meta.name || '').trim();
  const version = String(meta.version || '').trim();
  if (!name) throw new Error('manifest 缺少 name');
  if (!version) throw new Error('manifest 缺少 version');
  const slug = v1SlugOf(meta, safeName);
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(slug)) throw new Error('manifest slug 无效：' + slug);
  return { meta, name, version, slug, fileName: safeName, buffer: input, manifestVersion: 1, apiVersion: 1, executables: executablePaths };
}

function v1InstallInfo(parsed, opts = {}) {
  const paths = openOrpheusPaths(opts || {});
  const existing = manifestBySlugFor(paths.userPluginsDir).get(parsed.slug) || null;
  const dest = path.join(paths.userPluginsDir, parsed.fileName);
  let destSlug = '';
  try { const destMeta = readV1Manifest(dest); if (destMeta) destSlug = v1SlugOf(destMeta, parsed.fileName); } catch {}
  if (destSlug && destSlug !== parsed.slug) throw new Error('目标文件名已被另一个插件占用：' + parsed.fileName + '（' + destSlug + '）');
  const type = normalizeV1Type(parsed.meta);
  const isV2 = parsed.manifestVersion === 2;
  const slots = isV2 ? normalizeSlots(parsed.meta.slots, { isV2: true, type: parsed.meta.type }) : slotsForV1Type(type);
  const permissions = isV2 && Array.isArray(parsed.meta.permissions) ? Array.from(new Set(parsed.meta.permissions.filter((x) => typeof x === 'string').slice(0, 32))) : [];
  const requirements = isV2 && Array.isArray(parsed.meta.requirements) ? parsed.meta.requirements.filter((x) => typeof x === 'string' && x).slice(0, 64) : [];
  const hinfo = hijackManifestInfo(parsed.meta);
  const executables = Array.isArray(parsed.executables) ? parsed.executables : [];
  const engines = isV2 && parsed.meta.engines && typeof parsed.meta.engines === 'object' ? parsed.meta.engines : null;
  const ooCompat = describeOpenOrpheusPluginCompat({ adapterVersion: installedOpenOrpheusAdapterVersion(paths), manifestVersion: isV2 ? 2 : 1, permissions, engines });
  return {
    name: parsed.name, slug: parsed.slug, version: parsed.version,
    author: parsed.meta.author ? String(parsed.meta.author) : '',
    description: parsed.meta.description ? String(parsed.meta.description) : '',
    type, manifestVersion: parsed.manifestVersion || 1, apiVersion: parsed.apiVersion || 1,
    fileSize: parsed.buffer.byteLength, file: parsed.fileName,
    slots, permissions, requirements, incompatibleWith: incompatibleSlugs(parsed.meta), executables, hasExecutables: executables.length > 0,
    engines, ooCompat,
    hijackCount: hinfo.hijackCount, hijackRanges: hinfo.hijackRanges,
    existing: existing ? { file: existing.file, name: String(existing.meta && existing.meta.name || existing.file), version: String(existing.meta && existing.meta.version || '') } : null,
  };
}

/** Validate a local .plugin for Open Orpheus without writing or executing it. */
export function inspectOpenOrpheusPluginBuffer(buffer, fileName, opts = {}) {
  return v1InstallInfo(parseV1PluginBuffer(buffer, fileName), opts || {});
}

/** Install a validated v1/v2 .plugin into the Open Orpheus user plugin directory. */
export function installOpenOrpheusPluginBuffer(buffer, fileName, opts = {}) {
  const parsed = parseV1PluginBuffer(buffer, fileName);
  const info = v1InstallInfo(parsed, opts || {});
  if (info.ooCompat && info.ooCompat.ok === false) {
    const err = new Error('插件与当前 Open Orpheus 兼容层不兼容：' + info.ooCompat.messages.join('；') + '。请先更新兼容层插件（或选择兼容版本）后再安装。');
    err.statusCode = 400;
    throw err;
  }
  const paths = openOrpheusPaths(opts || {});
  const dir = paths.userPluginsDir;
  const dest = path.join(dir, parsed.fileName);
  fs.mkdirSync(dir, { recursive: true });
  const old = manifestBySlugFor(dir).get(parsed.slug) || null;
  atomicWriteFileSync(dest, parsed.buffer);
  manifestMetaCache.delete(dest);
  pluginExecutableCache.delete(dest);
  const removed = [];
  for (const file of listPluginFiles(dir)) {
    if (file === parsed.fileName) continue;
    const meta = readV1Manifest(path.join(dir, file));
    if (!meta) continue;
    if (v1SlugOf(meta, file) !== parsed.slug) continue;
    if (path.resolve(path.join(dir, file)).toLowerCase() === path.resolve(dest).toLowerCase()) continue;
    try { fs.rmSync(path.join(dir, file), { force: true }); removed.push(file); manifestMetaCache.delete(path.join(dir, file)); pluginExecutableCache.delete(path.join(dir, file)); } catch {}
  }
  return { ok: true, slug: parsed.slug, name: parsed.name, version: parsed.version, file: parsed.fileName, filePath: dest, replaced: old ? old.file : '', removed, info };
}

function removeUnpackedForSlug(paths, slug) {
  const safe = String(slug).replace(/[^a-zA-Z0-9._-]/g, '_');
  const removed = [];
  let entries = [];
  try { entries = fs.readdirSync(paths.unpackedDir, { withFileTypes: true }); } catch { return removed; }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const cut = entry.name.indexOf('-');
    if (cut < 1 || entry.name.slice(cut + 1) !== safe) continue;
    const prefix = entry.name.slice(0, cut);
    let numeric = prefix.length > 0;
    for (const ch of prefix) if (ch < '0' || ch > '9') numeric = false;
    if (!numeric) continue;
    const full = path.join(paths.unpackedDir, entry.name);
    try { fs.rmSync(full, { recursive: true, force: true }); removed.push(entry.name); } catch {}
  }
  return removed;
}

/** Delete all installed .plugin files that map to a slug. Path is derived by scanning.
 *  Before deletion, ask the live OO adapter to run plugin onUninstall hooks and clear
 *  framework-managed per-plugin storage. Cleanup is best-effort if control is down. */
export async function uninstallOpenOrpheusPlugin(slug, opts = {}) {
  const wanted = String(slug || '').trim();
  if (!wanted) throw new Error('缺少插件 slug');
  const keepData = opts.keepData === true;
  const paths = openOrpheusPaths(opts || {});
  const dir = paths.userPluginsDir;
  const files = [];
  const dependents = new Set();
  for (const file of listPluginFiles(dir)) {
    const full = path.join(dir, file);
    const meta = readV1Manifest(full);
    if (!meta) continue;
    const own = v1SlugOf(meta, file);
    if (own === wanted) files.push(file);
    else if (Array.isArray(meta.requirements) && meta.requirements.indexOf(wanted) >= 0) dependents.add(own);
  }
  if (!files.length) throw new Error('未找到已安装的插件：' + wanted);
  if (dependents.size) {
    const err = new Error('该插件被依赖，无法直接卸载：' + Array.from(dependents).join(', '));
    err.statusCode = 409;
    throw err;
  }
  let cleanupRaw = null;
  let cleanupError = '';
  try {
    cleanupRaw = await runOpenOrpheusAction({ action: 'uninstall-plugin', slug: wanted, keepData }, opts);
  } catch (e) {
    cleanupError = String((e && e.message) || e);
    cleanupRaw = { ok: false, error: cleanupError };
  }
  const detail = cleanupRaw && cleanupRaw.ok === true && cleanupRaw.result && typeof cleanupRaw.result === 'object' ? cleanupRaw.result : null;
  const cleanupOk = !!(detail && detail.ok !== false);
  const hookResults = detail && Array.isArray(detail.uninstallHookResults) ? detail.uninstallHookResults : [];
  const hookErrors = hookResults.filter((x) => x && x.ok === false).map((x) => String(x.error || 'onUninstall 失败'));
  const residueKeys = !keepData && cleanupOk && Array.isArray(detail.residueKeys) ? detail.residueKeys.filter((x) => typeof x === 'string') : [];
  if (residueKeys.length) pendingOpenOrpheusStorageResidue.set(wanted, { keys: residueKeys.slice(), at: Date.now() });
  else pendingOpenOrpheusStorageResidue.delete(wanted);
  const cleanup = {
    ok: cleanupOk,
    hooks: detail && Number.isFinite(detail.uninstallHookCount) ? detail.uninstallHookCount : 0,
    hookErrors: hookErrors,
    unloaded: !!(detail && detail.unloaded),
    removedKeys: detail && Array.isArray(detail.removedKeys) ? detail.removedKeys : [],
    residueKeys: residueKeys,
    error: cleanupOk ? '' : (cleanupError || '插件状态清理失败'),
  };
  const keepBackup = opts.keepBackup === true;
  const backupDir = keepBackup ? path.join(paths.dataDir, 'extrancm-openorheus', '_uninstalled') : '';
  if (keepBackup) fs.mkdirSync(backupDir, { recursive: true });
  const removed = [];
  const backedUp = [];
  for (const file of files) {
    const full = path.join(dir, file);
    if (keepBackup) {
      let dest = path.join(backupDir, file);
      if (fs.existsSync(dest)) dest = path.join(backupDir, file + '.' + Date.now());
      fs.renameSync(full, dest);
      backedUp.push(dest);
    } else {
      fs.rmSync(full, { force: true });
    }
    manifestMetaCache.delete(full);
    pluginExecutableCache.delete(full);
    removed.push(file);
  }
  const unpackedRemoved = removeUnpackedForSlug(paths, wanted);
  return {
    ok: true,
    slug: wanted,
    removed,
    backedUp,
    unpackedRemoved,
    fileAction: backedUp.length ? 'backed-up' : 'deleted',
    dataCleaned: !keepData,
    runtimeCleanup: keepData ? null : cleanupOk,
    cleanup,
    cleanupRaw,
    storageResidue: keepData ? null : (cleanupOk
      ? { ok: true, keys: residueKeys, baselineKnown: !!(detail && detail.baselineKnown === true) }
      : { ok: false, error: cleanupError || '插件状态清理失败' }),
  };
}

/** Confirm and remove the OO localStorage residue keys returned by the last uninstall. */
export async function cleanupOpenOrpheusPluginStorage(slug, opts = {}) {
  const wanted = String(slug || '').trim();
  if (!wanted) throw new Error('缺少插件 slug');
  const pending = pendingOpenOrpheusStorageResidue.get(wanted);
  if (!pending || !Array.isArray(pending.keys) || !pending.keys.length) return { ok: false, error: '没有待清理的残留' };
  let response = null;
  try {
    response = await runOpenOrpheusAction({ action: 'cleanup-storage-keys', slug: wanted, keys: pending.keys.slice() }, opts);
  } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
  const inner = response && response.ok === true && response.result && typeof response.result === 'object' ? response.result : null;
  if (!inner || inner.ok !== true) return { ok: false, error: (inner && inner.error) || (response && response.error) || '清理残留失败' };
  const removed = Array.isArray(inner.removed) ? inner.removed : [];
  const errors = Array.isArray(inner.errors) ? inner.errors : [];
  if (errors.length) return { ok: false, error: '部分残留 key 清理失败', removed, errors };
  pendingOpenOrpheusStorageResidue.delete(wanted);
  return { ok: true, removed, errors: [] };
}
export function resolveOpenOrpheusDataDir({ env = process.env, dataDir } = {}) {
  if (typeof dataDir === 'string' && dataDir.trim()) return path.resolve(dataDir);
  const custom = env && env.OPEN_ORPHEUS_CUSTOM_DATA_DIR;
  if (typeof custom === 'string' && custom.trim()) return path.resolve(custom);
  const appData = (env && env.APPDATA) || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'open-orpheus');
}

export function openOrpheusPaths({ env = process.env, dataDir } = {}) {
  const root = resolveOpenOrpheusDataDir({ env, dataDir });
  const adapterDir = path.join(root, 'plugins', OPEN_ORPHEUS_ADAPTER_ID);
  return {
    dataDir: root,
    adapterDir,
    userPluginsDir: path.join(root, 'extrancm-openorheus', 'plugins'),
    unpackedDir: path.join(root, 'extrancm-openorheus', 'unpacked'),
    logFile: path.join(adapterDir, 'alpha.log'),
    resultsFile: path.join(adapterDir, 'alpha-results.json'),
    resultsV2File: path.join(adapterDir, 'alpha-results-v2.json'),
    guardFile: path.join(adapterDir, 'alpha-guard.json'),
    metadataFile: path.join(adapterDir, 'metadata.json'),
  };
}

function pluginErrors(p) {
  const out = [];
  if (typeof p.sourceError === 'string' && p.sourceError) out.push({ kind: 'source', message: clip(p.sourceError) });
  if (typeof p.onLoadError === 'string' && p.onLoadError) out.push({ kind: 'onLoad', message: clip(p.onLoadError) });
  for (const err of Array.isArray(p.onLoadErrors) ? p.onLoadErrors : []) out.push({ kind: 'onLoad', message: clip(err) });
  if (typeof p.onAllLoadedError === 'string' && p.onAllLoadedError) out.push({ kind: 'onAllLoaded', message: clip(p.onAllLoadedError) });
  return out;
}

/** Build the cross-host overview payload. Pure aside from reading `paths`. */
export function readOpenOrpheusOverview({ env = process.env, dataDir, now = Date.now() } = {}) {
  const paths = openOrpheusPaths({ env, dataDir });
  const metadata = readJsonFile(paths.metadataFile);
  const guard = readJsonFile(paths.guardFile);
  const results = readJsonFile(paths.resultsFile);
  const resultMtimeMs = statMtimeMs(paths.resultsFile);
  const resultsV2 = readJsonFile(paths.resultsV2File);
  const resultV2MtimeMs = statMtimeMs(paths.resultsV2File);
  const pluginFiles = listPluginFiles(paths.userPluginsDir);
  const manifestBySlug = manifestBySlugFor(paths.userPluginsDir);
  const logTail = tailLines(paths.logFile);

  const dataDirExists = fs.existsSync(paths.dataDir);
  const adapterInstalled = !!(metadata && typeof metadata === 'object');
  let reason = 'ok';
  let message = '';
  if (!dataDirExists) { reason = 'data-dir-missing'; message = '未找到 Open Orpheus 数据目录：' + paths.dataDir; }
  else if (!adapterInstalled) { reason = 'adapter-not-installed'; message = '未找到 ExtraNCM OpenOrpheus 适配器：' + paths.adapterDir; }
  else if (!results || typeof results !== 'object') { reason = 'adapter-results-missing'; message = '适配器已安装，但还读不到 alpha-results.json（请启用适配器并等待主页面注入）。'; }
  const available = reason === 'ok';

  const guardObj = guard && typeof guard === 'object' ? guard : null;
  const guardErrors = Array.isArray(guardObj && guardObj.errors) ? guardObj.errors.map((x) => clip(x, 300)).filter(Boolean) : [];
  const actual = guardObj && guardObj.actual && typeof guardObj.actual === 'object' ? guardObj.actual : {};
  const environment = {
    guardOk: guardObj ? !!guardObj.ok : null,
    guardErrors,
    hostVersion: strList([actual.hostVersion])[0] || '',
    electronVersion: strList([actual.electronVersion])[0] || '',
    clientVersion: strList([actual.clientVersion])[0] || (results && strList([results.clientVersion])[0]) || '',
  };

  const v2ThemesDisabled = resultsV2 ? strList(resultsV2.themesDisabled) : [];
  const v2ThemesDisabledSet = new Set(v2ThemesDisabled);
  const loadedV1 = (results ? strList(results.loadedPluginsAfter) : []).filter((s) => !v2ThemesDisabledSet.has(s));
  const v2Loaded = resultsV2 ? strList(resultsV2.loadedPluginsAfter) : [];
  const loaded = Array.from(new Set(loadedV1.concat(v2Loaded)));
  const loadedSet = new Set(loaded);
  const pluginResults = results && Array.isArray(results.pluginResults) ? results.pluginResults.filter((p) => p && typeof p === 'object') : [];
  const v2PluginResults = resultsV2 && Array.isArray(resultsV2.pluginResults) ? resultsV2.pluginResults.filter((p) => p && typeof p === 'object') : [];
  const v2Disabled = v2PluginResults.filter((p) => p.state === 'disabled').map((p) => String(p.slug || '')).filter(Boolean);
  const disabled = Array.from(new Set((results ? strList(results.disabledPluginsAtStart) : []).concat(v2ThemesDisabled, v2Disabled)));
  const disabledSet = new Set(disabled);
  const plugins = pluginResults.map((p) => {
    const errors = pluginErrors(p);
    const slug = String(p.slug || p.name || '');
    const minfo = manifestBySlug.get(slug) || null;
    const meta = minfo ? minfo.meta : null;
    const type = normalizeV1Type(meta);
    const pluginFile = minfo ? path.join(paths.userPluginsDir, minfo.file) : '';
    const extras = v1ManifestExtras(meta, pluginFile, minfo ? minfo.fileSize : 0);
    const execInfo = executablesForPluginFile(pluginFile);
    return {
      slug,
      name: String(p.name || p.slug || slug),
      version: p.version == null ? '' : String(p.version),
      author: meta && meta.author != null ? String(meta.author) : '',
      type,
      slots: slotsForV1Type(type),
      apiVersion: 1,
      ...extras,
      ...execInfo,
      ncm3Compatible: meta ? meta['ncm3-compatible'] !== false : true,
      loaded: loadedSet.has(slug),
      disabled: disabledSet.has(slug) || p.skipped === 'disabled',
      sourceEvaluated: !!p.sourceEvaluated,
      hasConfig: p.onConfigDeclared === true,
      errors,
    };
  });
  const seen = new Set(plugins.map((p) => p.slug));
  for (const slug of loadedV1) {
    if (seen.has(slug)) continue;
    const minfo = manifestBySlug.get(slug) || null;
    const execInfo = minfo ? executablesForPluginFile(path.join(paths.userPluginsDir, minfo.file)) : { executables: [], hasExecutables: false };
    plugins.push({ slug, name: slug, version: '', author: '', type: 'extension', slots: [], apiVersion: 1, loaded: true, disabled: false, sourceEvaluated: true, ...execInfo, errors: [] });
  }
  for (const p of v2PluginResults) {
    const v2slug = String(p.slug || p.name || '');
    if (!v2slug || seen.has(v2slug)) continue;
    const errs = [];
    if (p.error) errs.push({ kind: 'v2', message: clip(p.error) });
    const v2type = normalizeV1Type({ type: p.type });
    const v2minfo = manifestBySlug.get(v2slug) || null;
    const v2meta = v2minfo ? v2minfo.meta : null;
    const v2exec = v2minfo ? executablesForPluginFile(path.join(paths.userPluginsDir, v2minfo.file)) : { executables: [], hasExecutables: false };
    plugins.push({
      slug: v2slug,
      name: String(p.name || (v2meta && v2meta.name) || v2slug),
      version: p.version == null ? String((v2meta && v2meta.version) || '') : String(p.version),
      author: String(p.author || (v2meta && v2meta.author) || ''),
      type: v2type,
      slots: Array.isArray(p.slots) ? strList(p.slots) : slotsForV1Type(v2type),
      apiVersion: 2,
      manifestVersion: 2,
      description: clip(String(p.description || (v2meta && v2meta.description) || '')),
      authorLink: '', homepage: String(p.homepage || (v2meta && v2meta.homepage) || ''), repository: String(p.repository || (v2meta && (v2meta.repository || v2meta.repo)) || ''),
      entry: String(p.entry || ''),
      file: v2minfo ? String(v2minfo.file || '') : '',
      fileSize: v2minfo ? (Number(v2minfo.fileSize) || 0) : 0,
      ncm3Compatible: true,
      loaded: loadedSet.has(v2slug),
      disabled: p.state === 'disabled',
      sourceEvaluated: p.state !== 'error',
      hasConfig: !!((p.configSchema && typeof p.configSchema === 'object') || p.configPage),
      configSchema: (p.configSchema && typeof p.configSchema === 'object') ? p.configSchema : null,
      configPage: String(p.configPage || ''),
      configPageUrl: String(p.configPageUrl || ''),
      config: (p.config && typeof p.config === 'object' && !Array.isArray(p.config)) ? p.config : {},
      permissions: strList(p.permissions),
      engines: v2minfo && v2minfo.meta && v2minfo.meta.engines && typeof v2minfo.meta.engines === 'object' ? v2minfo.meta.engines : null,
      ...v2exec,
      incompatibleWith: strList(p.incompatibleWith),
      hijackCount: 0, hijackRanges: [],
      requireRestart: false, betterNcmVersion: '', ncmVersionReq: '',
      errors: errs,
    });
    seen.add(v2slug);
  }
  // 已安装但尚未进入注入结果的插件（Open Orpheus 未运行 / 未注入、或刚安装尚未重载）也要出现在列表与市场中，
  // 标记为未加载；启动 Open Orpheus 并完成注入后由真实结果接管。
  for (const [slug, minfo] of manifestBySlug) {
    if (seen.has(slug)) continue;
    const meta = minfo.meta || {};
    const isV2 = Number(meta.manifest_version) === 2;
    const type = normalizeV1Type(meta);
    const pluginFile = path.join(paths.userPluginsDir, minfo.file);
    const extras = v1ManifestExtras(meta, pluginFile, minfo.fileSize);
    const execInfo = executablesForPluginFile(pluginFile);
    const row = {
      slug,
      name: String(meta.name || slug),
      version: meta.version == null ? '' : String(meta.version),
      author: meta.author != null ? String(meta.author) : '',
      type,
      slots: isV2 ? normalizeSlots(meta.slots, { isV2: true, type: meta.type }) : slotsForV1Type(type),
      apiVersion: isV2 ? 2 : 1,
      manifestVersion: isV2 ? 2 : 1,
      ...extras,
      ...execInfo,
      ncm3Compatible: meta['ncm3-compatible'] !== false,
      loaded: false,
      disabled: false,
      sourceEvaluated: false,
      hasConfig: false,
      permissions: isV2 ? strList(meta.permissions) : [],
      engines: isV2 && meta.engines && typeof meta.engines === 'object' ? meta.engines : null,
      errors: [],
      installedOnly: true,
    };
    if (isV2) {
      row.hijackCount = 0;
      row.hijackRanges = [];
      const cfg = meta.config && typeof meta.config === 'object' ? meta.config : null;
      row.configSchema = cfg && cfg.schema && typeof cfg.schema === 'object' ? cfg.schema : null;
      row.configPage = meta.configPage != null ? String(meta.configPage) : '';
      row.hasConfig = !!(row.configSchema || row.configPage);
    }
    plugins.push(row);
    seen.add(slug);
  }

  const v2RuntimeErrors = resultsV2 ? strList(resultsV2.runtimeErrors).map((x) => clip(x)).filter(Boolean) : [];
  const runtimeErrors = [...(results ? strList(results.runtimeErrors).map((x) => clip(x)).filter(Boolean) : []), ...v2RuntimeErrors];
  const preloadErrors = results ? strList(results.preloadErrors).map((x) => clip(x)).filter(Boolean) : [];
  const sourceErrors = plugins.flatMap((p) => p.errors.map((e) => ({ slug: p.slug, kind: e.kind, message: e.message })));
  const errors = [
    ...guardErrors.map((m) => ({ scope: 'guard', message: m })),
    ...runtimeErrors.map((m) => ({ scope: 'runtime', message: m })),
    ...preloadErrors.map((m) => ({ scope: 'preload', message: m })),
    ...sourceErrors.map((e) => ({ scope: e.kind, slug: e.slug, message: e.message })),
  ];
  const at = results ? isoFromValue(results.startedAt) : null;
  const v1PluginCount = results && typeof results.pluginCount === 'number' ? results.pluginCount : pluginResults.length;
  const v2PluginCount = resultsV2 && typeof resultsV2.pluginCount === 'number' ? resultsV2.pluginCount : v2PluginResults.length;
  const pluginCount = v1PluginCount + v2PluginCount;
  const loadOrder = Array.from(new Set((results ? strList(results.multiLoadOrder) : []).filter((s) => !v2ThemesDisabledSet.has(s)).concat(v2Loaded)));
  const v2Info = resultsV2 ? {
    hasResults: true,
    at: isoFromValue(resultsV2.startedAt),
    resultMtime: isoFromMs(resultV2MtimeMs),
    pluginCount: v2PluginCount,
    loadedCount: v2Loaded.length,
    loaded: v2Loaded,
    themesDisabled: v2ThemesDisabled,
    runtimeErrors: v2RuntimeErrors,
    errorCount: v2RuntimeErrors.length + v2PluginResults.filter((p) => p && p.error).length,
  } : null;
  const injection = {
    hasResults: !!results,
    at,
    resultMtime: isoFromMs(resultMtimeMs),
    pluginCount,
    loadedCount: loaded.length,
    loaded,
    disabled,
    loadOrder,
    runtimeErrors,
    preloadErrors,
    sourceErrors,
    errorCount: errors.length,
    errors,
    v2: v2Info,
  };

  const adapter = {
    id: metadata && metadata.id ? String(metadata.id) : OPEN_ORPHEUS_ADAPTER_ID,
    name: metadata && metadata.name ? String(metadata.name) : 'ExtraNCM OpenOrpheus',
    version: metadata && metadata.version ? String(metadata.version) : '',
    installed: adapterInstalled,
  };

  const hstats = results && results.hijackRuleStats && typeof results.hijackRuleStats === 'object' ? results.hijackRuleStats : {};
  const hijackSelected = Object.keys(hstats);
  const hijackApplied = hijackSelected.filter((key) => hstats[key] && Number(hstats[key].applied) > 0);
  const hijackErrors = hijackSelected.filter((key) => hstats[key] && hstats[key].error).map((key) => ({ key, error: String(hstats[key].error) }));
  if (results && results.hijackRuleError) hijackErrors.push({ key: 'hijackRuleError', error: String(results.hijackRuleError) });
  const hijack = { rulesSelected: results ? Number(results.hijackRulesSelected) || 0 : 0, selected: hijackSelected, applied: hijackApplied, errors: hijackErrors };

  return {
    ok: true,
    generatedAt: new Date(now).toISOString(),
    host: Object.assign({}, READ_ONLY_HOST),
    available,
    reason,
    message,
    adapter,
    environment,
    injection,
    hijack,
    plugins,
    pluginFiles,
    paths,
    logTail,
  };
}

function controlDescriptorFor(adapterDir) {
  const descriptor = readJsonFile(path.join(adapterDir, CONTROL_FILE_NAME));
  if (!descriptor || typeof descriptor !== 'object') return null;
  if (descriptor.schemaVersion !== 1 || descriptor.service !== 'extrancm-openorpheus-control') return null;
  if (typeof descriptor.token !== 'string' || !descriptor.token) return null;
  if (!Number.isInteger(descriptor.port) || descriptor.port <= 0 || descriptor.port > 65535) return null;
  return descriptor;
}

async function controlRequest(descriptor, pathname, { method = 'GET', body, timeoutMs = CONTROL_TIMEOUT_MS } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => { try { controller.abort(); } catch {} }, timeoutMs);
  try {
    const headers = { [CONTROL_HEADER]: descriptor.token };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const res = await fetch('http://127.0.0.1:' + descriptor.port + pathname, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    const text = await res.text();
    let parsed = null;
    try { parsed = text ? JSON.parse(text) : null; } catch {}
    if (!res.ok) {
      const err = new Error((parsed && parsed.error) || ('Open Orpheus 控制通道 HTTP ' + res.status));
      err.statusCode = res.status >= 400 && res.status < 500 ? 400 : 502;
      throw err;
    }
    return parsed;
  } catch (e) {
    if (e && e.name === 'AbortError') { const err = new Error('Open Orpheus 控制通道超时'); err.code = 'control-timeout'; throw err; }
    throw e;
  } finally { clearTimeout(timer); }
}

async function probeOpenOrpheusControl(adapterDir, timeoutMs = CONTROL_TIMEOUT_MS) {
  const descriptor = controlDescriptorFor(adapterDir);
  if (!descriptor) return { available: false, reason: 'no-control-file' };
  try {
    const health = await controlRequest(descriptor, '/v1/health', { timeoutMs });
    if (!health || health.ok !== true) return { available: false, reason: 'control-invalid-response' };
    return { available: true, reason: 'ok', descriptor, health };
  } catch (e) {
    return { available: false, reason: e && e.code === 'control-timeout' ? 'control-timeout' : 'control-unreachable' };
  }
}

/** Live overview: file snapshot plus the adapter control channel when reachable. */
export async function getOpenOrpheusOverview(options = {}) {
  const base = readOpenOrpheusOverview(options);
  const probe = await probeOpenOrpheusControl(base.paths.adapterDir);
  const health = probe.available ? probe.health : null;
  const caps = health && health.capabilities && typeof health.capabilities === 'object' ? health.capabilities : {};
  const capabilities = Object.assign({}, CAPABILITIES, {
    pluginConfig: probe.available && caps.pluginConfig === true,
    pluginConfigSave: probe.available && caps.pluginConfigSave === true,
    pluginSecrets: probe.available && caps.pluginSecrets === true,
    pluginAssets: probe.available && caps.pluginAssets === true,
    pluginToggle: probe.available && caps.pluginToggle === true,
    pluginUninstall: probe.available && caps.pluginUninstall === true,
    pluginStorageCleanup: probe.available && caps.pluginStorageCleanup === true,
    reload: probe.available && caps.reload === true,
    restart: probe.available && caps.restart === true,
    pluginInstall: true,
  });
  const host = Object.assign({}, READ_ONLY_HOST, {
    mode: probe.available ? 'controlled' : 'read-only',
    note: probe.available
      ? '控制通道已连接：可重载主页面、启用/停用 v1/v2 插件、打开兼容层插件配置页；可本地安装/卸载 v1/v2 .plugin；市场仍不支持（v2 配置表单暂未接）。'
      : READ_ONLY_HOST.note,
    capabilities,
  });
  const state = health && health.state && typeof health.state === 'object' ? health.state : null;
  return Object.assign({}, base, {
    host,
    control: {
      available: probe.available,
      reason: probe.reason || 'ok',
      startedAt: health && health.startedAt ? String(health.startedAt) : null,
      adapterId: health && health.adapterId ? String(health.adapterId) : null,
      pid: health && typeof health.pid === 'number' ? health.pid : null,
      state: state ? {
        active: !!state.active,
        injected: !!state.injected,
        tickCount: typeof state.tickCount === 'number' ? state.tickCount : 0,
        activatedAt: state.activatedAt || null,
        mainPageUrl: state.mainPageUrl || null,
        mainPageLoading: state.mainPageLoading === undefined ? null : !!state.mainPageLoading,
      } : null,
    },
  });
}

function controlUnavailableError(reason) {
  const messages = {
    'no-control-file': 'Open Orpheus 控制通道尚未启动（control.json 不存在）。请确认适配器已激活并运行在 Open Orpheus 中。',
    'control-timeout': 'Open Orpheus 控制通道无响应（超时）。',
    'control-unreachable': '无法连接 Open Orpheus 控制通道。适配器可能未运行或已退出。',
    'control-invalid-response': 'Open Orpheus 控制通道返回了无效响应。',
  };
  const err = new Error(messages[reason] || ('Open Orpheus 控制通道不可用：' + (reason || 'unknown')));
  err.statusCode = 503;
  return err;
}

/** Run one allowlisted manager action through the adapter's control channel. */
export async function runOpenOrpheusAction(input, options = {}) {
  const payload = input && typeof input === 'object' ? input : {};
  const action = typeof payload.action === 'string' ? payload.action : '';
  const paths = openOrpheusPaths(options);
  const probe = await probeOpenOrpheusControl(paths.adapterDir);
  if (!probe.available) throw controlUnavailableError(probe.reason);

  if (action === 'reload') {
    const result = await controlRequest(probe.descriptor, '/v1/actions/reload', { method: 'POST', body: {} });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '重载主页面失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'set-plugin-enabled') {
    const slug = typeof payload.slug === 'string' ? payload.slug : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(slug)) { const e = new Error('插件 slug 无效'); e.statusCode = 400; throw e; }
    if (typeof payload.enabled !== 'boolean') { const e = new Error('enabled 必须是布尔值'); e.statusCode = 400; throw e; }
    const result = await controlRequest(probe.descriptor, '/v1/actions/plugin-enabled', { method: 'POST', body: { slug, enabled: payload.enabled } });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '切换插件状态失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'set-plugin-config') {
    const slug = typeof payload.slug === 'string' ? payload.slug : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(slug)) { const e = new Error('插件 slug 无效'); e.statusCode = 400; throw e; }
    if (!payload.config || typeof payload.config !== 'object' || Array.isArray(payload.config)) { const e = new Error('config 必须是对象'); e.statusCode = 400; throw e; }
    const result = await controlRequest(probe.descriptor, '/v1/actions/plugin-config', { method: 'POST', body: { slug, config: payload.config } });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '保存 v2 插件配置失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'list-plugin-secrets' || action === 'set-plugin-secret' || action === 'remove-plugin-secret') {
    const slug = typeof payload.slug === 'string' ? payload.slug : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(slug)) { const e = new Error('插件 slug 无效'); e.statusCode = 400; throw e; }
    const secretOp = action === 'list-plugin-secrets' ? 'list' : action === 'set-plugin-secret' ? 'set' : 'remove';
    const body = { slug, op: secretOp };
    if (secretOp !== 'list') {
      if (typeof payload.name !== 'string' || !payload.name || payload.name.length > 200) { const e = new Error('密钥名无效'); e.statusCode = 400; throw e; }
      body.name = payload.name;
      if (secretOp === 'set') body.value = payload.value == null ? '' : String(payload.value);
    }
    const result = await controlRequest(probe.descriptor, '/v1/actions/plugin-secrets', { method: 'POST', body });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '插件密钥操作失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'restart') {
    const result = await controlRequest(probe.descriptor, '/v1/actions/restart', { method: 'POST', body: {} });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '重启 Open Orpheus 失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'open-config') {
    const slug = typeof payload.slug === 'string' ? payload.slug : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(slug)) { const e = new Error('插件 slug 无效'); e.statusCode = 400; throw e; }
    const result = await controlRequest(probe.descriptor, '/v1/actions/open-config', { method: 'POST', body: { slug } });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '打开插件配置失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'uninstall-plugin') {
    const slug = typeof payload.slug === 'string' ? payload.slug : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(slug)) { const e = new Error('插件 slug 无效'); e.statusCode = 400; throw e; }
    if (payload.keepData !== undefined && typeof payload.keepData !== 'boolean') { const e = new Error('keepData 必须是布尔值'); e.statusCode = 400; throw e; }
    const result = await controlRequest(probe.descriptor, '/v1/actions/uninstall-plugin', { method: 'POST', body: { slug, keepData: payload.keepData === true } });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '清理插件状态失败'); e.statusCode = 502; throw e; })();
  }
  if (action === 'cleanup-storage-keys') {
    const slug = typeof payload.slug === 'string' ? payload.slug : '';
    if (!/^[A-Za-z0-9._-]{1,120}$/.test(slug)) { const e = new Error('插件 slug 无效'); e.statusCode = 400; throw e; }
    const keys = Array.isArray(payload.keys) ? payload.keys : null;
    if (!keys || !keys.length || keys.length > 500 || keys.some((k) => typeof k !== 'string' || !k || k.length > 500)) { const e = new Error('待清理的 localStorage key 列表无效'); e.statusCode = 400; throw e; }
    const result = await controlRequest(probe.descriptor, '/v1/actions/cleanup-storage-keys', { method: 'POST', body: { slug, keys } });
    return result && result.ok === true ? result : (() => { const e = new Error((result && result.error) || '清理残留失败'); e.statusCode = 502; throw e; })();
  }
  const err = new Error('不支持的 Open Orpheus 操作: ' + (action || '(empty)'));
  err.statusCode = 400;
  throw err;
}

// Build the same snapshot shape the original ExtraNCM manager UI already consumes.
// This is the main seam for reusing plugins/config/diagnostics views in Open Orpheus mode.
export function buildOpenOrpheusManagerSnapshot(overview) {
  const o = overview && typeof overview === 'object' ? overview : {};
  const inj = o.injection && typeof o.injection === 'object' ? o.injection : {};
  const ctrl = o.control && typeof o.control === 'object' ? o.control : {};
  const state = ctrl.state && typeof ctrl.state === 'object' ? ctrl.state : null;
  const attached = !!(state && state.injected);
  // A deactivated adapter leaves the last alpha-results.json on disk. Those results are not
  // current load state: only trust loaded/status fields while the live control confirms injection.
  const loaded = attached ? strList(inj.loaded) : [];
  const loadedSet = new Set(loaded);
  const hijackSelected = attached ? strList(o.hijack && o.hijack.selected) : [];
  const hijackSelectedPlugins = new Set(hijackSelected.map((key) => String(key).split('::')[0]));
  const rows = Array.isArray(o.plugins) ? o.plugins : [];
  const adapterVersion = String(o.adapter && o.adapter.version || '');
  const plugins = rows.map((p) => {
    const errs = Array.isArray(p.errors) ? p.errors : [];
    const ooCompat = describeOpenOrpheusPluginCompat({ adapterVersion, manifestVersion: Number(p.manifestVersion) || (Number(p.apiVersion) === 2 ? 2 : 1), permissions: p.permissions, engines: p.engines });
    const errorText = errs.length ? String(errs[0].message || '') : '';
    const hijackCount = Number.isFinite(Number(p.hijackCount)) ? Number(p.hijackCount) : 0;
    const executables = Array.isArray(p.executables) ? strList(p.executables).slice(0, 200) : [];
    return {
      ok: true, slug: String(p.slug || ''), name: String(p.name || p.slug || ''), version: String(p.version || ''),
      author: String(p.author || ''), type: p.type === 'theme' || p.type === 'player' || p.type === 'combo' || p.type === 'library' ? p.type : 'extension',
      slots: Array.isArray(p.slots) ? strList(p.slots) : [],
      disabled: !!p.disabled, loaded: loadedSet.has(String(p.slug || '')), apiVersion: Number(p.apiVersion) === 2 ? 2 : 1, manifestVersion: Number(p.manifestVersion) === 2 ? 2 : 1,
      nativePlugin: false, ncm3Compatible: p.ncm3Compatible !== false, hasConfigPage: p.hasConfig === true, configSchema: p.configSchema || null, configPage: String(p.configPage || ''), configPageUrl: String(p.configPageUrl || ''),
      permissions: strList(p.permissions), hijackCount,
      hijackRestartRequired: !!(attached && hijackCount > 0 && !p.disabled && loadedSet.has(String(p.slug || '')) && !hijackSelectedPlugins.has(String(p.slug || ''))),
      hijackRanges: Array.isArray(p.hijackRanges) ? p.hijackRanges : [],
      hasExecutables: p.hasExecutables === true || executables.length > 0, executables, incompatibleWith: strList(p.incompatibleWith), requires: strList(p.requirements), loadAfter: strList(p.loadAfter), loadBefore: strList(p.loadBefore),
      description: String(p.description || ''), homepage: String(p.homepage || ''), repository: String(p.repository || ''), authorLink: String(p.authorLink || ''),
      config: (p.config && typeof p.config === 'object' && !Array.isArray(p.config)) ? p.config : {},
      entry: String(p.entry || ''), file: String(p.file || ''), fileSize: Number.isFinite(Number(p.fileSize)) ? Number(p.fileSize) : 0,
      requireRestart: !!p.requireRestart, betterNcmVersion: String(p.betterNcmVersion || ''), ncmVersionReq: String(p.ncmVersionReq || ''),
      ncm3Compatible: p.ncm3Compatible !== false,
      ooCompat,
      source: 'packed', error: errorText, errors: errs, fromOpenOrpheus: true,
    };
  });
  const statuses = {};
  if (attached) {
    for (const p of plugins) {
      const err = p.errors && p.errors.length ? String(p.errors[0].message || '') : '';
      if (err) statuses[p.slug] = { state: 'error', error: err };
      else if (!p.loaded && !p.disabled) statuses[p.slug] = { state: 'error', error: '插件未加载' };
    }
  }
  const generatedMs = Date.parse(o.generatedAt || '') || Date.now();
  // Session identity follows the latest injection, not the control endpoint: disabling the adapter
  // (or a transient control timeout) must not look like a new host session, otherwise the snapshot
  // gate rejects it once a previous disconnected session was already seen. New injection => new id.
  const bootId = 'open-orpheus:' + String(inj.at || ctrl.startedAt || (o.adapter && o.adapter.version) || 'unknown');
  const context = {
    hostMode: 'open-orpheus', hostName: 'Open Orpheus',
    clientVersion: String(o.environment && o.environment.clientVersion || ''),
    attached: attached, clientRunning: !!(state && state.active),
    safeMode: false, crashed: false, lastLaunchError: '',
    clientPath: '', clientPathFound: false, clientPathConfigured: true,
    pluginsDir: String(o.paths && o.paths.userPluginsDir || ''),
    dataDir: String(o.paths && o.paths.dataDir || ''), dataPath: String(o.paths && o.paths.dataDir || ''),
    runtimeVersion: String(o.adapter && o.adapter.version || ''), hostVersion: String(o.environment && o.environment.hostVersion || ''),
    adapterVersion: String(o.adapter && o.adapter.version || ''), guardOk: o.environment ? o.environment.guardOk : null,
    bootId,
    eventLoop: { at: generatedMs, samples: generatedMs },
    openOrpheus: {
      available: !!o.available, reason: o.reason || '', message: o.message || '',
      controlAvailable: !!ctrl.available, controlReason: ctrl.reason || '', control: ctrl,
      adapter: o.adapter || {}, environment: o.environment || {}, injection: inj, host: o.host || {},
      paths: o.paths || {}, pluginFiles: o.pluginFiles || [], logTail: o.logTail || [], generatedAt: o.generatedAt || '',
    },
  };
  return {
    ok: true,
    revision: 'oo:' + String(o.generatedAt || '') + ':' + String(state && state.tickCount || 0),
    context,
    plugins: { plugins, runtime: { loaded, statuses } },
    hijacks: {
      selected: hijackSelected,
      applied: attached ? strList(o.hijack && o.hijack.applied) : [],
      errors: attached && o.hijack && Array.isArray(o.hijack.errors) ? o.hijack.errors : [],
    },
  };
}
