// 插件市场：兼容 BetterNCM PluginMarket 的 plugins.json 索引格式
import { readFileSync, writeFileSync, mkdirSync, existsSync, renameSync, rmSync, readdirSync, unlinkSync } from 'node:fs';
import { join, basename, dirname, resolve, relative, isAbsolute, sep } from 'node:path';
import { createHash } from 'node:crypto';
import { zipSync, strFromU8, strToU8 } from 'fflate';
import { safeUnzip } from '../shared/zip.mjs';
import { normalizeSlots, pluginSlots, slotIntersection } from '../shared/plugin-slots.mjs';
import { scanPlugins } from './plugins.mjs';
import { validateV2Manifest } from './plugin-validate.mjs';
import { incompatibleSlugs, mergeIncompatible } from '../shared/plugin-incompatible.mjs';
import {
  isNestedArchivePath,
  createNestedArchiveBudget,
  acceptNestedArchive,
  executablePathsFromArchive
} from './plugin-executables.mjs';

const DEFAULT_SOURCES = [
  { id: 'packed-github', name: 'BetterNCM 官方插件库（GitHub）', baseUrl: 'https://raw.githubusercontent.com/BetterNCM/BetterNCM-Packed-Plugins/master/' },
  { id: 'packed-unpkg', name: 'BetterNCM 官方插件库（unpkg）', baseUrl: 'https://unpkg.com/betterncm-packed-plugins/' },
  { id: 'leafmy', name: 'BetterNCM-v3 插件市场（Leafmy）', baseUrl: 'https://raw.githubusercontent.com/Leafmy/BetterNCM-PluginMarket/main/' },
  { id: 'extrancm', name: 'ExtraNCM 官方插件源', baseUrl: 'https://wmrasw.github.io/ExtraNCM-plugins/' }
];
// 插件 slug：首字符必须是字母/数字（避免 "."、".."、隐藏名），不允许路径分隔符，最长 64 字符。
const SAFE_SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;
const INDEX_TTL = 10 * 60 * 1000;

function isSafeSlug(value) { return SAFE_SLUG.test(String(value || '')); }

// 确认 target 位于 root 之内（词法判断；market 的写路径都应是 join(pluginsDir, 文件名)）。
function isInsideDir(root, target) {
  const rel = relative(resolve(root), resolve(target));
  return !!rel && rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel);
}

export function sourceKey(baseUrl) {
  try {
    const u = new URL(String(baseUrl || '').trim());
    const host = u.hostname.toLowerCase();
    const parts = u.pathname.split('/').filter(Boolean).map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
    if (host === 'github.com' && parts.length >= 2) return 'github:' + (parts[0] + '/' + parts[1].replace(/\.git$/i, '')).toLowerCase();
    if (host === 'raw.githubusercontent.com' && parts.length >= 2) return 'github:' + (parts[0] + '/' + parts[1]).toLowerCase();
    if (host === 'cdn.jsdelivr.net' && parts[0] === 'gh' && parts.length >= 3) return 'github:' + (parts[1] + '/' + parts[2].split('@')[0]).toLowerCase();
    return 'url:' + (host + u.pathname.replace(/\/+$/, '')).toLowerCase();
  } catch (e) { return 'invalid:' + String(baseUrl || ''); }
}

export function sourceDisplayName(baseUrl) {
  let u;
  try { u = new URL(String(baseUrl || '').trim()); } catch (e) { return String(baseUrl || ''); }
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const parts = u.pathname.split('/').filter(Boolean).map(function (p) { try { return decodeURIComponent(p); } catch (e) { return p; } });
  if (host === 'github.com' && parts.length >= 2) return parts[0] + '/' + parts[1].replace(/\.git$/i, '');
  if (host === 'raw.githubusercontent.com' && parts.length >= 2) return parts[0] + '/' + parts[1];
  if (host === 'cdn.jsdelivr.net' && parts[0] === 'gh' && parts.length >= 3) return parts[1] + '/' + parts[2].split('@')[0];
  const text = host + (parts.length ? '/' + parts.join('/') : '');
  return text.length > 64 ? text.slice(0, 63) + '…' : text;
}

export function normalizeIndex(raw) {
  const list = Array.isArray(raw) ? raw : (raw && Array.isArray(raw.plugins) ? raw.plugins : []);
  // 丢弃非法 slug 的索引项：例如 ../evil（依赖链也不允许借此越界写）。
  return list.filter((e) => e && e.slug && e.name && SAFE_SLUG.test(String(e.slug))).map((e) => ({
    slug: String(e.slug),
    name: String(e.name),
    version: String(e.version || ''),
    author: String(e.author || ''),
    description: String(e.description || ''),
    type: String(e.type || 'extension'),
    manifestVersion: Number(e.manifest_version || e.manifestVersion || 0) || null,
    apiVersion: Number(e.api_version || e.apiVersion || (Number(e.manifest_version || e.manifestVersion) === 2 ? 2 : 0)) || null,
    slots: normalizeSlots(e.slots, { type: e.type }),
    userVisible: e.userVisible !== false,
    file: e.file ? String(e.file) : '',
    fileUrl: e['file-url'] ? String(e['file-url']) : (e.file ? 'plugins/' + e.file : ''),
    preview: e.preview ? String(e.preview) : '',
    repo: e.repo ? String(e.repo) : '',
    sha256: e.sha256 ? String(e.sha256).toLowerCase() : '',
    size: Number(e.size) || 0,
    requirements: Array.isArray(e.requirements) ? e.requirements.map(String) : [],
    ncm3Compatible: e['ncm3-compatible'] === true ? true : (e['ncm3-compatible'] === false ? false : null),
    native: e.native === true,
    bundled: !!e.bundled,
    incompatibleWith: incompatibleSlugs(e)
  }));
}

export function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.\-+]/).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
  const pb = String(b || '').replace(/^v/i, '').split(/[.\-+]/).map((x) => (/^\d+$/.test(x) ? Number(x) : x));
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] === undefined ? 0 : pa[i];
    const y = pb[i] === undefined ? 0 : pb[i];
    if (typeof x === 'number' && typeof y === 'number') { if (x !== y) return x < y ? -1 : 1; }
    else { const sx = String(x); const sy = String(y); if (sx !== sy) return sx < sy ? -1 : 1; }
  }
  return 0;
}

function collectPackageExecutables(entries) {
  const nested = [];
  const budget = createNestedArchiveBudget();
  for (const rawName of Object.keys(entries || {})) {
    const name = String(rawName || '').replace(/\\/g, '/').replace(/^\.\/+/, '');
    if (!isNestedArchivePath(name)) continue;
    const data = entries[rawName];
    if (!data || !acceptNestedArchive(budget, data.byteLength)) continue;
    nested.push({ path: name, buffer: data });
  }
  return executablePathsFromArchive(Object.keys(entries || {}), nested);
}

export function inspectPackage(buffer, expectedSlug) {
  let entries;
  try { entries = safeUnzip(new Uint8Array(buffer)); } catch (e) { return { ok: false, error: '不是合法的 zip: ' + String((e && e.message) || e) }; }
  if (!entries['manifest.json']) return { ok: false, error: 'manifest.json 不在压缩包根目录' };
  let manifest;
  try { manifest = JSON.parse(strFromU8(entries['manifest.json'])); } catch { return { ok: false, error: 'manifest.json 解析失败' }; }
  if (!manifest || typeof manifest !== 'object') return { ok: false, error: 'manifest 无效' };
  if (expectedSlug && manifest.slug && String(manifest.slug) !== String(expectedSlug)) return { ok: false, error: 'slug 不匹配: ' + manifest.slug };
  const executables = collectPackageExecutables(entries);
  if (Number(manifest.manifest_version) === 2) {
    const errors = validateV2Manifest(manifest, function (rel) { return !!(entries[rel] || entries['./' + rel]); });
    const declared = new Set((Array.isArray(manifest.binaries) ? manifest.binaries : []).map(function (b) { return String(b && b.path || '').replace(/\\/g, '/').replace(/^\.\/+/, ''); }).filter(Boolean));
    const undeclared = executables.filter(function (f) { return !declared.has(f); });
    if (undeclared.length) errors.push('v2 插件包含未声明可执行文件: ' + undeclared.join(', '));
    if (errors.length) return { ok: false, error: errors[0], manifest: manifest, executables: executables };
  }
  return { ok: true, manifest: manifest, executables: executables, hasExecutables: executables.length > 0, binaries: Array.isArray(manifest.binaries) ? manifest.binaries.slice(0, 32) : [] };
}

export function createMarket(opts) {
  const dataDir = opts.dataDir;
  const pluginsDir = opts.pluginsDir;
  const netFetch = opts.netFetch;
  const pluginState = opts.pluginState;
  const sourcesFile = join(dataDir, 'market-sources.json');
  const replacedDir = join(dataDir, '_replaced');
  const uninstalledDir = join(dataDir, '_uninstalled');
  const cache = new Map();
  const provenanceFile = join(dataDir, 'plugin-sources.json');
  const keepUninstallBackup = typeof opts.keepUninstallBackup === 'function' ? opts.keepUninstallBackup : function () { return false; };

  function builtinSources() {
    return DEFAULT_SOURCES.map(function (s) { return Object.assign({}, s, { builtIn: true }); });
  }
  function readSources() {
    let saved = [];
    try {
      const j = JSON.parse(readFileSync(sourcesFile, 'utf8'));
      if (Array.isArray(j)) saved = j.filter((s) => s && s.baseUrl);
    } catch {}
    const out = builtinSources();
    const seen = new Set(out.map((s) => sourceKey(s.baseUrl)));
    for (const s of saved) {
      const key = sourceKey(s.baseUrl);
      if (seen.has(key)) continue; // 内置源始终以 DEFAULT_SOURCES 为准；同仓库/同地址的旧重复项忽略
      let url;
      try { url = new URL(String(s.baseUrl)); } catch (e) { continue; }
      let name = String(s.name || '').trim();
      if (!name || name === url.hostname.toLowerCase()) name = sourceDisplayName(s.baseUrl);
      out.push({ id: String(s.id || createHash('sha1').update(s.baseUrl).digest('hex').slice(0, 8)), name: name, baseUrl: s.baseUrl, ownerSlug: s.ownerSlug ? String(s.ownerSlug) : null, builtIn: false });
      seen.add(key);
    }
    return out;
  }
  function saveSources(list) {
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(sourcesFile, JSON.stringify(list, null, 2) + '\n', 'utf8');
    return list;
  }
  function normalizeSource(baseUrl, name, ownerSlug) {
    const url = new URL(String(baseUrl || '').trim());
    if (url.protocol !== 'https:') throw new Error('源必须是 https');
    if (url.username || url.password) throw new Error('源地址不能包含凭据');
    if (/\/plugins\.json$/i.test(url.pathname)) url.pathname = url.pathname.replace(/plugins\.json$/i, '');
    url.hash = '';
    const base = url.toString().endsWith('/') ? url.toString() : url.toString() + '/';
    const display = String(name || '').trim() || sourceDisplayName(base);
    return { id: createHash('sha1').update(base).digest('hex').slice(0, 8), name: display, baseUrl: base, ownerSlug: ownerSlug ? String(ownerSlug) : null, builtIn: false };
  }
  function readProvenance() {
    try {
      const j = JSON.parse(readFileSync(provenanceFile, 'utf8'));
      return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
    } catch (e) { return {}; }
  }
  function writeProvenance(obj) {
    try { mkdirSync(dataDir, { recursive: true }); writeFileSync(provenanceFile, JSON.stringify(obj, null, 2) + '\n', 'utf8'); } catch (e) {}
  }
  function installedProvenance() { return readProvenance(); }
  function sourceNameFor(baseUrl) {
    const src = readSources().find((s) => s.baseUrl === baseUrl);
    return src ? src.name : baseUrl;
  }

  function getSources() { return { sources: readSources(), current: String(opts.defaultSourceId || 'packed-github') }; }
  async function addSource(baseUrl, name, options) {
    const ownerSlug = options && options.ownerSlug ? String(options.ownerSlug) : null;
    const list = readSources();
    if (ownerSlug) {
      const owned = list.filter(function (s) { return s.ownerSlug === ownerSlug; });
      if (owned.length >= 8) throw new Error('插件最多添加 8 个插件源');
    }
    const src = normalizeSource(baseUrl, name, ownerSlug);
    const key = sourceKey(src.baseUrl);
    const existing = list.find(function (s) { return s.id === src.id || sourceKey(s.baseUrl) === key; });
    if (existing) {
      if (existing.builtIn) throw new Error('该插件源已包含在内置源中: ' + existing.name);
      throw new Error('插件源已存在: ' + existing.name);
    }
    let idx;
    try { idx = await fetchIndex(src.baseUrl, true); }
    catch (e) { throw new Error('插件源无效（无法读取有效的 plugins.json）: ' + String((e && e.message) || e)); }
    list.push(src);
    saveSources(list);
    return { source: src, sources: readSources(), entryCount: idx.entries.length };
  }
  function removeSource(id, ownerSlug) {
    const list = readSources();
    const target = list.find(function (s) { return s.id === String(id); });
    if (!target) throw new Error('插件源不存在');
    if (target.builtIn) throw new Error('内置插件源不可移除');
    if (ownerSlug && target.ownerSlug !== String(ownerSlug)) throw new Error('不能移除其他插件添加的源');
    const next = list.filter(function (s) { return s.id !== target.id; });
    saveSources(next.length ? next : DEFAULT_SOURCES.slice());
    return { sources: readSources() };
  }
  function listOwnSources(ownerSlug) {
    return { sources: readSources().filter(function (s) { return s.ownerSlug === String(ownerSlug || ''); }) };
  }
  function removeSourcesByOwner(ownerSlug) {
    const owner = String(ownerSlug || '');
    if (!owner) return { removed: [], sources: readSources() };
    const list = readSources();
    const removed = list.filter(function (s) { return s.ownerSlug === owner; }).map(function (s) { return s.id; });
    if (!removed.length) return { removed: [], sources: list };
    const next = list.filter(function (s) { return s.ownerSlug !== owner; });
    saveSources(next.length ? next : DEFAULT_SOURCES.slice());
    return { removed: removed, sources: readSources() };
  }
  async function fetchIndex(baseUrl, refresh) {
    const base = baseUrl.endsWith('/') ? baseUrl : baseUrl + '/';
    const now = Date.now();
    const hit = cache.get(base);
    if (!refresh && hit && now - hit.at < INDEX_TTL) return { entries: hit.entries, cached: true, baseUrl: base };
    const res = await netFetch({ url: new URL('plugins.json', base).toString(), responseType: 'text', maxBytes: 5 * 1024 * 1024, timeoutMs: 15000 });
    if (!res || !res.ok) throw new Error('索引请求失败: ' + (res ? res.status : 'no response'));
    let raw = res.json;
    if (!raw) { try { raw = JSON.parse(res.text); } catch { throw new Error('索引不是 JSON'); } }
    if (!(Array.isArray(raw) || (raw && Array.isArray(raw.plugins)))) throw new Error('索引格式无效: plugins.json 必须是顶层数组');
    const entries = normalizeIndex(raw);
    cache.set(base, { at: now, entries });
    return { entries, cached: false, baseUrl: base };
  }
  async function indexFor(baseUrl, refresh) {
    let base = baseUrl;
    if (!base) { const src = readSources()[0]; if (!src) throw new Error('没有插件源'); base = src.baseUrl; }
    const idx = await fetchIndex(base, refresh);
    return idx;
  }
  function installedRecords() {
    return scanPlugins(pluginsDir, join(dataDir, '__no_dev__')).plugins.filter((p) => p.source === 'packed');
  }
  function findInstalled(slug) {
    const needle = String(slug || '').toLowerCase();
    return installedRecords().find(function (p) {
      if (p.slug === slug) return true;
      if (String(p.slug || '').toLowerCase() === needle) return true;
      if (String(p.name || '').toLowerCase() === needle) return true;
      const file = basename(p.file || '').toLowerCase();
      return file === needle + '.plugin' || file.startsWith(needle + '-');
    });
  }
  function backupFile(file, dir, slug) {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const target = join(dir, stamp);
    mkdirSync(target, { recursive: true });
    const dest = join(target, basename(file));
    renameSync(file, dest);
    return dest;
  }
  function resolvePlan(rootSlug, entries) {
    const map = new Map(entries.map((e) => [e.slug, e]));
    const plan = [];
    const visiting = new Set();
    const visited = new Set();
    function visit(slug2, chain) {
      if (!isSafeSlug(slug2)) throw new Error('非法依赖 slug: ' + slug2);
      if (visited.has(slug2)) return;
      if (visiting.has(slug2)) throw new Error('依赖成环: ' + chain.concat(slug2).join(' -> '));
      const entry = map.get(slug2);
      if (!entry) throw new Error('索引缺少依赖: ' + slug2);
      visiting.add(slug2);
      for (const dep of entry.requirements || []) visit(dep, chain.concat(slug2));
      visiting.delete(slug2);
      visited.add(slug2);
      plan.push(entry);
    }
    visit(rootSlug, []);
    return plan;
  }

  async function downloadPackage(entry, baseUrl) {
    if (!isSafeSlug(entry && entry.slug)) throw new Error('非法插件 slug: ' + (entry && entry.slug));
    if (!entry.fileUrl) throw new Error('索引缺少下载地址: ' + entry.slug);
    const pkgUrl = new URL(entry.fileUrl, baseUrl).toString();
    const downloadDir = join(dataDir, 'downloads');
    mkdirSync(downloadDir, { recursive: true });
    const tempFile = join(downloadDir, 'market-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.plugin');
    try {
      const res = await netFetch({ url: pkgUrl, responseType: 'file', savePath: tempFile, allowSavePath: true, maxBytes: 512 * 1024 * 1024, timeoutMs: 300000 });
      if (!res || !res.ok) throw new Error('插件包下载失败(' + entry.slug + '): ' + (res ? res.status : 'no response'));
      // 兼容自定义 netFetch / 旧测试桩：没有流式文件时接受 bodyBase64。
      if (!res.path && res.bodyBase64) writeFileSync(tempFile, Buffer.from(String(res.bodyBase64), 'base64'));
      const buf = readFileSync(tempFile);
      if (!buf.length) throw new Error('插件包为空: ' + entry.slug);
      if (entry.size && buf.length !== entry.size) throw new Error('大小校验失败: ' + entry.slug);
      if (entry.sha256) {
        const sha = createHash('sha256').update(buf).digest('hex');
        if (sha !== entry.sha256) throw new Error('sha256 校验失败: ' + entry.slug);
      }
      const check = inspectPackage(buf, entry.slug);
      if (!check.ok) throw new Error(entry.slug + ': ' + check.error);
      let finalBuf = buf;
      if (!check.manifest.slug) {
        // 兼容老插件：manifest 没写 slug 时，按市场索引 slug 补全，保证安装/更新/卸载一致
        try {
          const files = safeUnzip(new Uint8Array(buf));
          files['manifest.json'] = strToU8(JSON.stringify(Object.assign({}, check.manifest, { slug: entry.slug })));
          finalBuf = Buffer.from(zipSync(files));
          check.manifest.slug = entry.slug;
        } catch (e) {}
      }
      const fileName = (entry.file && /^[A-Za-z0-9._-]+\.plugin$/.test(entry.file)) ? entry.file : String(entry.slug) + '.plugin';
      if (!/^[A-Za-z0-9._-]+\.plugin$/.test(fileName) || basename(fileName) !== fileName) throw new Error('非法文件名: ' + entry.slug);
      return { entry, buffer: finalBuf, fileName, manifest: check.manifest, executables: check.executables || [], hasExecutables: !!check.hasExecutables };
    } finally {
      try { unlinkSync(tempFile); } catch (e) {}
    }
  }

  async function install(slug, baseUrl) {
    if (!SAFE_SLUG.test(String(slug || ''))) throw new Error('非法 slug');
    const idx = await indexFor(baseUrl, true);
    const plan = resolvePlan(slug, idx.entries);
    const provBefore = readProvenance();
    const conflicts = plan.filter(function (e) { return provBefore[e.slug] && provBefore[e.slug].baseUrl !== idx.baseUrl; });
    if (conflicts.length) {
      const names = conflicts.map(function (e) { return e.slug + '（' + (provBefore[e.slug].name || provBefore[e.slug].baseUrl) + '）'; });
      throw new Error('源冲突：' + names.join(', ') + ' 已从其他源安装；请先卸载这些插件再切换来源');
    }
    const packages = [];
    for (const entry of plan) packages.push(await downloadPackage(entry, idx.baseUrl));
    const nativePackages = packages.filter(function (pkg) { return !!(pkg.manifest && pkg.manifest.native_plugin); });
    if (nativePackages.length) throw new Error('依赖包含原生插件：' + nativePackages.map(function (pkg) { return pkg.entry.slug; }).join(', ') + '；ExtraNCM 不支持原生插件');
    mkdirSync(pluginsDir, { recursive: true });
    const installed = new Map(installedRecords().map((p) => [p.slug, p]));
    const now = Date.now();
    const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
    const stampDir = join(replacedDir, stamp);
    const result = { installed: [], themesDisabled: [], pluginsDisabled: [], backupDir: stampDir };
    const planSlugs = new Set(packages.map((p) => p.entry.slug));
    const pluginsToDisable = [];
    const themesToDisable = [];
    const plannedSlots = new Set();
    for (const pkg of packages) {
      const entrySlots = normalizeSlots(pkg.manifest.slots, { type: pkg.manifest.type });
      pkg.entry.slots = entrySlots.length ? entrySlots : normalizeSlots(pkg.entry.slots, { type: pkg.entry.type });
      pkg.entry.slots.forEach(function (s) { plannedSlots.add(s); });
    }
    if (plannedSlots.size) {
      for (const rec of installed.values()) {
        if (planSlugs.has(rec.slug)) continue;
        if (slotIntersection(Array.from(plannedSlots), pluginSlots(rec)).length) {
          pluginsToDisable.push(rec);
          if (pluginSlots(rec).indexOf('theme') >= 0) themesToDisable.push(rec);
        }
      }
    }
    const undo = [];
    const tempFiles = [];
    const move = function (from, to) {
      mkdirSync(dirname(to), { recursive: true });
      renameSync(from, to);
      undo.push(function () { if (existsSync(to)) renameSync(to, from); });
    };
    try {
      for (const rec of pluginsToDisable) {
        if (!existsSync(rec.file)) continue;
        const dest = join(uninstalledDir, stamp, basename(rec.file));
        move(rec.file, dest);
        result.pluginsDisabled.push(rec.slug);
        if (pluginSlots(rec).indexOf('theme') >= 0) result.themesDisabled.push(rec.slug);
      }
      for (const pkg of packages) {
        if (!isSafeSlug(pkg.entry.slug)) throw new Error('非法插件 slug: ' + pkg.entry.slug);
        const target = join(pluginsDir, pkg.fileName);
        const tmp = join(pluginsDir, '.extrancm-tmp-' + pkg.entry.slug + '.tmp');
        // 最终写入/重命名前再次确认路径始终在 pluginsDir 内（防未来改动回归）。
        if (!isInsideDir(pluginsDir, target)) throw new Error('插件目标路径越界: ' + pkg.fileName);
        if (!isInsideDir(pluginsDir, tmp)) throw new Error('插件临时路径越界: ' + pkg.entry.slug);
        const existing = installed.get(pkg.entry.slug);
        tempFiles.push(tmp);
        writeFileSync(tmp, pkg.buffer);
        if (existing && existsSync(existing.file)) {
          const dest = join(stampDir, basename(existing.file));
          move(existing.file, dest);
        }
        if (existsSync(target)) {
          const dest = join(stampDir, basename(target));
          move(target, dest);
        }
        renameSync(tmp, target);
        undo.push(function () { if (existsSync(target)) rmSync(target, { force: true }); });
        try { pluginState.setDisabled(pkg.entry.slug, false); } catch {}
        result.installed.push({ slug: pkg.entry.slug, version: pkg.entry.version, action: existing ? 'updated' : 'installed' });
      }
    } catch (e) {
      for (const fn of undo.reverse()) { try { fn(); } catch (err) {} }
      for (const tmp of tempFiles) { try { rmSync(tmp, { force: true }); } catch (err) {} }
      throw e;
    }
    try {
      const prov = readProvenance();
      for (const pkg of packages) {
        prov[pkg.entry.slug] = { baseUrl: idx.baseUrl, name: sourceNameFor(idx.baseUrl), version: pkg.entry.version, dependencies: Array.isArray(pkg.entry.requirements) ? pkg.entry.requirements.slice() : [], at: new Date().toISOString() };
      }
      writeProvenance(prov);
    } catch (e) {}
    const rootPkg = packages[packages.length - 1];
    const perms = Array.isArray(rootPkg.manifest && rootPkg.manifest.permissions) ? rootPkg.manifest.permissions : [];
    return { ok: true, slug, version: rootPkg.entry.version, installed: result.installed, pluginsDisabled: result.pluginsDisabled, themesDisabled: result.themesDisabled, permissions: perms };
  }

  function precheckUninstall(slug) {
    const rec = findInstalled(slug);
    if (!rec) throw new Error('未安装该插件');
    const prov = readProvenance();
    const dependents = installedRecords().filter(function (p) {
      const manifestDeps = Array.isArray(p.requirements) ? p.requirements : [];
      const marketDeps = (prov[p.slug] && Array.isArray(prov[p.slug].dependencies)) ? prov[p.slug].dependencies : [];
      return p.slug !== slug && (manifestDeps.indexOf(slug) >= 0 || marketDeps.indexOf(slug) >= 0);
    });
    if (dependents.length) throw new Error('该插件被依赖，无法直接卸载：' + dependents.map(function (p) { return p.slug; }).join(', '));
    return rec;
  }

  function uninstall(slug) {
    const rec = precheckUninstall(slug);
    const keep = !!keepUninstallBackup();
    let dest = null;
    if (keep) dest = backupFile(rec.file, uninstalledDir, slug);
    else { rmSync(rec.file, { force: true }); dest = null; }
    try { const prov = readProvenance(); if (prov[slug]) { delete prov[slug]; writeProvenance(prov); } } catch (e) {}
    try { pluginState.setDisabled(slug, false); } catch {}
    return { ok: true, slug, deleted: !keep, moved: dest };
  }
  function installLocal(buffer, fileName) {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer || []);
    const name = basename(String(fileName || 'local.plugin'));
    if (!/\.plugin$/i.test(name)) throw new Error('本地插件必须是 .plugin 文件');
    const check = inspectPackage(buf, '');
    if (!check.ok) throw new Error('插件包无效: ' + check.error);
    const manifest = check.manifest;
    const slug = String(manifest.slug || name.slice(0, -7));
    if (!SAFE_SLUG.test(slug)) throw new Error('非法 slug: ' + slug);
    const version = String(manifest.version || '0.0.0');
    mkdirSync(pluginsDir, { recursive: true });
    const installed = installedRecords();
    const existing = installed.find(function (p) { return p.slug === slug; });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const result = { ok: true, slug: slug, version: version, themesDisabled: [] };
    const isTheme = String(manifest.type || '') === 'theme';
    if (isTheme) {
      for (const other of installed) {
        if (other.type !== 'theme' || other.slug === slug || !existsSync(other.file)) continue;
        mkdirSync(join(uninstalledDir, stamp), { recursive: true });
        renameSync(other.file, join(uninstalledDir, stamp, basename(other.file)));
        result.themesDisabled.push(other.slug);
      }
    }
    if (existing && existsSync(existing.file)) backupFile(existing.file, replacedDir, slug);
    const safeVersion = version.replace(/[^A-Za-z0-9._-]/g, '_');
    const target = join(pluginsDir, slug + '-' + safeVersion + '.plugin');
    if (existsSync(target)) backupFile(target, replacedDir, slug);
    writeFileSync(target, buf);
    try { pluginState.setDisabled(slug, false); } catch (e) {}
    result.file = target;
    return result;
  }

  function listBackups(slug) {
    const out = [];
    for (const dir of [replacedDir, uninstalledDir]) {
      try { for (const sub of readdirSync(dir)) { const p = join(dir, sub); try { for (const f of readdirSync(p)) { if (f.indexOf(slug) >= 0) out.push({ dir: p, file: f }); } } catch {} } } catch {}
    }
    return out;
  }
  function rollback(slug) {
    const backups = listBackups(slug).sort((a, b) => String(b.dir).localeCompare(String(a.dir)));
    if (!backups.length) throw new Error('没有可回滚的备份');
    const src = backups[0];
    const rec = findInstalled(slug);
    if (rec) backupFile(rec.file, replacedDir, slug);
    const target = join(pluginsDir, basename(src.file));
    renameSync(join(src.dir, src.file), target);
    let restored = null;
    try { restored = scanPlugins(pluginsDir, join(dataDir, '__no_dev__')).plugins.find((p) => p.slug === slug) || null; } catch (e) {}
    const themesDisabled = [];
    if (restored && restored.type === 'theme') {
      for (const other of installedRecords()) {
        if (other.slug === slug || other.type !== 'theme' || !existsSync(other.file)) continue;
        backupFile(other.file, uninstalledDir, other.slug);
        themesDisabled.push(other.slug);
      }
    }
    return { ok: true, slug, restored: basename(src.file), themesDisabled: themesDisabled };
  }
  async function updates(baseUrl) {
    const idx = await indexFor(baseUrl, false);
    const map = new Map(idx.entries.map((e) => [e.slug, e]));
    return installedRecords().map((p) => {
      const entry = map.get(p.slug);
      const updateAvailable = !!(entry && compareVersions(p.version, entry.version) < 0);
      const targetCompatible = !!(entry && entry.ncm3Compatible === true && !entry.native);
      const installedCompatible = p.ncm3Compatible === true;
      const safeUpdate = updateAvailable && (!installedCompatible || targetCompatible);
      let blockedReason = null;
      if (updateAvailable && !safeUpdate) {
        blockedReason = entry.native ? '目标版本是原生插件' : (entry.ncm3Compatible === false ? '目标版本声明不支持 3.x' : '目标版本索引未声明 3.x');
      }
      return { slug: p.slug, installedVersion: p.version, marketVersion: entry ? entry.version : null, updateAvailable, safeUpdate, blockedReason, targetCompatible };
    });
  }

  async function planInstall(slug, baseUrl, options) {
    if (!SAFE_SLUG.test(String(slug || ''))) throw new Error('非法 slug');
    const idx = await indexFor(baseUrl, false);
    const entries = resolvePlan(slug, idx.entries);
    const installedList = options && Array.isArray(options.installedList) ? options.installedList : installedRecords();
    const installed = new Map(installedList.map((p) => [p.slug, p]));
    const prov = options && options.installedList ? {} : readProvenance();
    const conflicts = [];
    const planSlugs = new Set(entries.map((e) => e.slug));
    const themesToDisable = [];
    const pluginsToDisable = [];
    const plannedSlots = new Set();
    entries.forEach(function (e) { (normalizeSlots(e.slots, { type: e.type })).forEach(function (s) { plannedSlots.add(s); }); });
    if (plannedSlots.size && !(options && options.ignoreSlots)) {
      installed.forEach(function (rec) {
        if (planSlugs.has(rec.slug)) return;
        if (slotIntersection(Array.from(plannedSlots), pluginSlots(rec)).length) {
          pluginsToDisable.push({ slug: rec.slug, name: rec.name, slots: pluginSlots(rec) });
          if (pluginSlots(rec).indexOf('theme') >= 0) themesToDisable.push({ slug: rec.slug, name: rec.name });
        }
      });
    }
    const entriesOut = await Promise.all(entries.map(async function (e) {
      const rec = installed.get(e.slug);
      const prev = prov[e.slug];
      const conflict = !!(prev && prev.baseUrl !== idx.baseUrl);
      if (conflict) conflicts.push({ slug: e.slug, source: prev.name || prev.baseUrl });
      const installedPermissions = rec ? (rec.permissions || []) : [];
      let permissions = [];
      let incompatibleWith = [];
      let executables = [];
      let permissionError = null;
      try {
        const pkg = await downloadPackage(e, idx.baseUrl);
        permissions = Array.isArray(pkg.manifest.permissions) ? pkg.manifest.permissions.map(String) : [];
        incompatibleWith = mergeIncompatible(e, pkg.manifest);
        executables = Array.isArray(pkg.executables) ? pkg.executables.map(String) : [];
        const manifestSlots = normalizeSlots(pkg.manifest.slots, { type: pkg.manifest.type });
        if (manifestSlots.length) e.slots = manifestSlots;
        e.native = !!(pkg.manifest.native_plugin) || e.native === true;
      } catch (err) { permissionError = String((err && err.message) || err); }
      const addedPermissions = permissions.filter(function (x) { return installedPermissions.indexOf(x) < 0; });
      return { slug: e.slug, name: e.name, version: e.version, type: e.type || '', slots: normalizeSlots(e.slots, { type: e.type }), userVisible: e.userVisible !== false, ncm3Compatible: e.ncm3Compatible === true, native: e.native === true, installed: !!rec, installedVersion: rec ? rec.version : null, installedPermissions, permissions, addedPermissions, permissionError, conflict, executables: executables, hasExecutables: executables.length > 0, incompatibleWith: incompatibleWith };
    }));
    const nativeEntries = entriesOut.filter(function (e) { return e.native; });
    return { source: idx.baseUrl, sourceName: sourceNameFor(idx.baseUrl), entries: entriesOut, conflicts, pluginsToDisable, themesToDisable, blocked: nativeEntries.length > 0, blockedReason: nativeEntries.length ? ('依赖包含原生插件：' + nativeEntries.map(function (e) { return e.slug; }).join(', ') + '；ExtraNCM 不支持原生插件') : null };
  }

  async function prepareOpenOrpheusInstall(slug, baseUrl) {
    if (!SAFE_SLUG.test(String(slug || ''))) throw new Error('非法 slug');
    const idx = await indexFor(baseUrl, true);
    const plan = resolvePlan(slug, idx.entries);
    const packages = [];
    for (const entry of plan) {
      const pkg = await downloadPackage(entry, idx.baseUrl);
      packages.push({ slug: entry.slug, name: String(pkg.manifest.name || entry.name), version: String(pkg.manifest.version || entry.version), fileName: pkg.fileName, buffer: pkg.buffer });
    }
    return { source: idx.baseUrl, sourceName: sourceNameFor(idx.baseUrl), packages };
  }

  return { readSources, getSources, addSource, removeSource, listOwnSources, removeSourcesByOwner, fetchIndex, indexFor, install, planInstall, prepareOpenOrpheusInstall, installLocal, precheckUninstall, uninstall, rollback, updates, installedRecords, installedProvenance };
}
