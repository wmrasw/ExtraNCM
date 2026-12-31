import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { strFromU8 } from 'fflate';
import { safeUnzip, safeEntryRel } from '../shared/zip.mjs';
import { validateV2Manifest } from './plugin-validate.mjs';
import { normalizeSlots } from '../shared/plugin-slots.mjs';
import { normalizeLaunchArgs } from '../shared/plugin-launch.mjs';
import { incompatibleSlugs } from '../shared/plugin-incompatible.mjs';
import {
  MAX_EXECUTABLES,
  isExecutablePath,
  isNestedArchivePath,
  createNestedArchiveBudget,
  acceptNestedArchive,
  executablePathsFromArchive,
  executablePathsFromNestedArchives
} from './plugin-executables.mjs';

function safeReaddir(dir) {
  try { return readdirSync(dir); } catch { return []; }
}

function normalizeRelPath(value) {
  return String(value || '').replace(/\\/g, '/').replace(/^\.\/+/ , '');
}

function normalizeHttpUrl(value) {
  const s = String(value == null ? '' : value).trim();
  if (!s) return null;
  try {
    const u = new URL(s);
    return (u.protocol === 'http:' || u.protocol === 'https:') ? u.toString() : null;
  } catch { return null; }
}

function findZipKey(entries, relPath) {
  const want = normalizeRelPath(relPath);
  if (!want) return null;
  return Object.keys(entries).find(function (k) {
    const key = normalizeRelPath(k);
    return key === want || key.endsWith('/' + want);
  }) || null;
}

function readPackageFromZip(file) {
  const buf = new Uint8Array(readFileSync(file));
  const entryNames = [];
  const nestedCandidates = [];
  const nestedBudget = createNestedArchiveBudget();
  const entries = safeUnzip(buf, {
    filter: function (info) {
      const raw = String(info && info.name || '');
      const name = normalizeRelPath(raw);
      if (name && !name.endsWith('/')) entryNames.push(name);
      if (/(^|\/)manifest\.json$/.test(name)) return true;
      if (isNestedArchivePath(name) && acceptNestedArchive(nestedBudget, info && info.originalSize)) {
        nestedCandidates.push({ path: name, raw: raw });
        return true;
      }
      return false;
    }
  });
  if (!entries['manifest.json']) {
    const nested = Object.keys(entries).filter((k) => /(^|\/)manifest\.json$/.test(k));
    throw new Error(nested.length ? 'manifest.json 不在压缩包根目录（发现 ' + nested[0] + '）' : '压缩包内没有 manifest.json');
  }
  const nestedArchives = nestedCandidates.map(function (item) {
    return { path: item.path, buffer: entries[item.raw] || entries[item.path] };
  }).filter(function (item) { return !!item.buffer; });
  return { manifest: JSON.parse(strFromU8(entries['manifest.json'])), entries: entries, entryNames: entryNames, nestedArchives: nestedArchives };
}
function executablePathsInDir(dir) {
  const out = [];
  const archives = [];
  const nestedBudget = createNestedArchiveBudget();
  function walk(path, rel) {
    let list = [];
    try { list = readdirSync(path); } catch { return; }
    for (const name of list) {
      if (out.length >= MAX_EXECUTABLES) return;
      const child = join(path, name);
      const childRel = rel ? rel + '/' + name : name;
      let st = null;
      try { st = statSync(child); } catch { continue; }
      if (st.isDirectory()) { if (name !== 'node_modules' && name !== '.git') walk(child, childRel); }
      else if (isExecutablePath(name)) out.push(childRel);
      else if (isNestedArchivePath(name) && acceptNestedArchive(nestedBudget, st.size)) {
        try {
          const data = readFileSync(child);
          if (data.byteLength > 0) archives.push({ path: childRel, buffer: new Uint8Array(data) });
        } catch (e) { /* 读取失败则跳过该归档 */ }
      }
    }
  }
  walk(dir, '');
  if (out.length >= MAX_EXECUTABLES) return out.slice(0, MAX_EXECUTABLES);
  return out.concat(executablePathsFromNestedArchives(archives)).slice(0, MAX_EXECUTABLES);
}

function normalizeConfigSchema(cfg) {
  if (!cfg || typeof cfg !== 'object') return null;
  if (cfg.schema && typeof cfg.schema === 'object') return cfg.schema;
  if (cfg.properties && typeof cfg.properties === 'object') return cfg;
  return null;
}

function normalizeInjects(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const out = {};
  Object.keys(raw).slice(0, 32).forEach(function (key) {
    const list = Array.isArray(raw[key]) ? raw[key] : [raw[key]];
    const files = list.map(function (item) {
      const file = typeof item === 'string' ? item : (item && item.file);
      return normalizeRelPath(file || '');
    }).filter(function (file) { return file && /\.(js|mjs)$/i.test(file); }).slice(0, 32);
    if (files.length) out[String(key)] = files;
  });
  return Object.keys(out).length ? out : null;
}

function normalize(manifest) {
  const isV2 = Number(manifest.manifest_version) === 2;
  const name = manifest.name ? String(manifest.name) : '';
  const slug = manifest.slug ? String(manifest.slug) : name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const injects = manifest.injects || {};
  const mainList = injects.Main || injects['/pub/app.html'] || [];
  const v2Entry = isV2 && manifest.entry && typeof manifest.entry === 'object' ? manifest.entry : {};
  const mainFile = Array.isArray(mainList) && mainList.length ? (typeof mainList[0] === 'string' ? mainList[0] : mainList[0].file) : null;
  const firstEntry = isV2 ? (v2Entry.main ? String(v2Entry.main) : (mainFile ? String(mainFile) : null)) : (mainFile ? String(mainFile) : null);
  return {
    slug: slug,
    name: name || slug,
    version: manifest.version ? String(manifest.version) : '0.0.0',
    author: manifest.author ? String(manifest.author) : 'unknown',
    homepage: normalizeHttpUrl(manifest.homepage),
    repository: normalizeHttpUrl(manifest.repository || manifest.repo),
    description: manifest.description ? String(manifest.description) : '',
    type: manifest.type ? String(manifest.type) : 'extension',
    slots: normalizeSlots(manifest.slots, { isV2: isV2, type: manifest.type }),
    userVisible: manifest.userVisible !== false,
    manifestVersion: manifest.manifest_version,
    ncm3Compatible: manifest['ncm3-compatible'] === true ? true : (manifest['ncm3-compatible'] === false ? false : null),
    ncmVersionReq: manifest['ncm-version-req'] ? String(manifest['ncm-version-req']) : null,
    betterncmVersion: manifest.betterncm_version ? String(manifest.betterncm_version) : null,
    apiVersion: isV2 ? 2 : 1,
    engines: (manifest.engines && typeof manifest.engines === 'object' && !Array.isArray(manifest.engines)) ? { ncm: manifest.engines.ncm ? String(manifest.engines.ncm) : null, extrancm: manifest.engines.extrancm ? String(manifest.engines.extrancm) : null, api: manifest.engines.api ? String(manifest.engines.api) : null } : null,
    entry: firstEntry ? normalizeRelPath(firstEntry) : null,
    startupScript: isV2 ? (v2Entry.startup ? normalizeRelPath(String(v2Entry.startup)) : (manifest.startup_script === false ? null : normalizeRelPath(manifest.startup_script || 'startup_script.js'))) : (manifest.startup_script === false ? null : normalizeRelPath(manifest.startup_script || 'startup_script.js')),
    preview: manifest.preview ? normalizeRelPath(String(manifest.preview)) : null,
    authorLink: manifest.author_link ? String(manifest.author_link) : (Array.isArray(manifest.author_links) && manifest.author_links.length ? String(manifest.author_links[0]) : null),
    forkOf: manifest.fork_of ? String(manifest.fork_of) : null,
    requireRestart: manifest.require_restart === true || !!manifest.native_plugin,
    noDevReload: manifest.noDevReload === true,
    configSchema: normalizeConfigSchema(manifest.config),
    configPage: isV2 && manifest.config && manifest.config.page ? normalizeRelPath(manifest.config.page) : null,
    injects: normalizeInjects(manifest.injects),
    hijacks: (manifest.hijacks && typeof manifest.hijacks === 'object' && !Array.isArray(manifest.hijacks)) ? manifest.hijacks : null,
    permissions: Array.isArray(manifest.permissions) ? Array.from(new Set(manifest.permissions.filter((x) => typeof x === 'string').slice(0, 32))) : [],
    binaries: Array.isArray(manifest.binaries) ? manifest.binaries.slice(0, 32) : [],
    library: manifest.library && typeof manifest.library === 'object' && !Array.isArray(manifest.library) ? { apiVersion: String(manifest.library.apiVersion || '') } : null,
    incompatibleWith: incompatibleSlugs(manifest),
    launchArgs: normalizeLaunchArgs(manifest.client && manifest.client.launchArgs),
    nativePlugin: manifest.native_plugin ? String(manifest.native_plugin) : null,
    requirements: Array.isArray(manifest.requirements) ? Array.from(new Set(manifest.requirements.filter((x) => typeof x === 'string' && x).slice(0, 64))) : [],
    loadAfter: Array.isArray(manifest.loadAfter) ? Array.from(new Set(manifest.loadAfter.filter((x) => typeof x === 'string' && x).slice(0, 64))) : [],
    loadBefore: Array.isArray(manifest.loadBefore) ? Array.from(new Set(manifest.loadBefore.filter((x) => typeof x === 'string' && x).slice(0, 64))) : []
  };
}

function findPluginRecord(pluginsDir, devDir, slug) {
  const scan = scanPlugins(pluginsDir, devDir);
  return scan.plugins.find((p) => p.slug === slug || (p.source === 'packed' && p.file.endsWith('/' + slug + '.plugin'))) || null;
}

export function readPluginAsset(pluginsDir, devDir, slug, filePath) {
  const rec = findPluginRecord(pluginsDir, devDir, slug);
  if (!rec || !rec.ok) return null;
  const rel = safeEntryRel(String(filePath || ''));
  if (!rel) return null;
  if (rec.source === 'dev') {
    const abs = join(rec.file, rel);
    if (!existsSync(abs)) return null;
    try { return { slug: rec.slug, file: rel, code: readFileSync(abs, 'utf8'), source: 'dev' }; } catch { return null; }
  }
  const entries = safeUnzip(new Uint8Array(readFileSync(rec.file)));
  const key = findZipKey(entries, rel);
  if (!key) return null;
  return { slug: rec.slug, file: rel, code: strFromU8(entries[key]), source: 'packed' };
}

export function readPluginCode(pluginsDir, devDir, slug) {
  const scan = scanPlugins(pluginsDir, devDir);
  const rec = scan.plugins.find((p) => p.slug === slug || (p.source === 'packed' && p.file.endsWith('/' + slug + '.plugin')));
  if (!rec) throw new Error('plugin not found: ' + slug);
  if (!rec.ok) throw new Error('plugin invalid: ' + (rec.error || 'unknown'));
  const entry = rec.entry;
  if (!entry) throw new Error('manifest 缺少 injects.Main 入口');
  if (rec.source === 'dev') {
    const code = readFileSync(join(rec.file, entry), 'utf8');
    return { slug: rec.slug, entry: entry, code: code, source: 'dev' };
  }
  const entries = safeUnzip(new Uint8Array(readFileSync(rec.file)));
  const key = findZipKey(entries, entry);
  if (!key) throw new Error('插件包内找不到入口文件: ' + entry);
  return { slug: rec.slug, entry: entry, code: strFromU8(entries[key]), source: 'packed' };
}

const CHANGELOG_MAX_BYTES = 64 * 1024;
const CHANGELOG_NAME_RE = /^changelog(?:\.(?:md|markdown|txt))?$/i;

function changelogName(name) {
  const rel = normalizeRelPath(name);
  return rel && rel.indexOf('/') < 0 && CHANGELOG_NAME_RE.test(rel);
}

function readClippedText(buf) {
  let text = Buffer.from(buf).toString('utf8');
  let truncated = false;
  if (Buffer.byteLength(text, 'utf8') > CHANGELOG_MAX_BYTES) {
    text = Buffer.from(text, 'utf8').slice(0, CHANGELOG_MAX_BYTES).toString('utf8');
    truncated = true;
  }
  return { text: text.replace(/^\uFEFF/, ''), truncated };
}

export function readPluginChangelog(pluginsDir, devDir, slug) {
  const rec = findPluginRecord(pluginsDir, devDir, slug);
  if (!rec || !rec.ok) return null;
  if (rec.source === 'dev') {
    const name = safeReaddir(rec.file).find(changelogName);
    if (!name) return null;
    try {
      const clipped = readClippedText(readFileSync(join(rec.file, name)));
      if (!clipped.text.trim()) return null;
      return { slug: rec.slug, filename: name, text: clipped.text, truncated: clipped.truncated };
    } catch { return null; }
  }
  try {
    const entries = safeUnzip(new Uint8Array(readFileSync(rec.file)), {
      filter: function (info) { return changelogName(info && info.name); }
    });
    const key = Object.keys(entries).find(function (k) { return changelogName(k); });
    if (!key) return null;
    const clipped = readClippedText(entries[key]);
    if (!clipped.text.trim()) return null;
    return { slug: rec.slug, filename: normalizeRelPath(key), text: clipped.text, truncated: clipped.truncated };
  } catch { return null; }
}

let scanCacheKey = null;
let scanCacheValue = null;

function scanSignature(pluginsDir, devDir) {
  const parts = [String(pluginsDir || ''), String(devDir || '')];
  for (const name of safeReaddir(pluginsDir)) {
    if (!name.endsWith('.plugin')) continue;
    try { const st = statSync(join(pluginsDir, name)); parts.push(name + ':' + (st.size || 0) + ':' + Math.floor(st.mtimeMs || 0)); }
    catch (e) { parts.push(name + ':missing'); }
  }
  for (const name of safeReaddir(devDir)) {
    try {
      const st = statSync(join(devDir, name));
      parts.push('dev:' + name + ':' + Math.floor(st.mtimeMs || 0));
      if (st.isDirectory()) {
        try { const m = statSync(join(devDir, name, 'manifest.json')); parts.push('manifest:' + name + ':' + (m.size || 0) + ':' + Math.floor(m.mtimeMs || 0)); } catch (e) {}
      }
    } catch (e) { parts.push('dev:' + name + ':missing'); }
  }
  return parts.join('|');
}

export function clearPluginScanCache() { scanCacheKey = null; scanCacheValue = null; }

export function scanPlugins(pluginsDir, devDir) {
  const key = scanSignature(pluginsDir, devDir);
  if (scanCacheKey === key && scanCacheValue) return structuredClone(scanCacheValue);
  const value = scanPluginsUncached(pluginsDir, devDir);
  scanCacheKey = key;
  scanCacheValue = value;
  return structuredClone(value);
}

function scanPluginsUncached(pluginsDir, devDir) {
  const plugins = [];
  const warnings = [];

  for (const name of safeReaddir(pluginsDir)) {
    if (!name.endsWith('.plugin')) continue;
    const file = join(pluginsDir, name);
    const rec = { source: 'packed', file: file, ok: false, error: null };
    try {
      rec.fileSize = statSync(file).size;
      const pkg = readPackageFromZip(file);
      const manifest = pkg.manifest;
      Object.assign(rec, normalize(manifest));
      rec.executables = executablePathsFromArchive(pkg.entryNames, pkg.nestedArchives);
      rec.hasExecutables = rec.executables.length > 0;
      const manifestVersion = Number(manifest.manifest_version);
      if (manifestVersion !== 1 && manifestVersion !== 2) {
        rec.ok = false;
        rec.error = '不支持的 manifest_version: ' + String(manifest.manifest_version);
      } else if (manifestVersion === 2) {
        const entryNames = pkg.entryNames || [];
        const errors = validateV2Manifest(manifest, function (rel) { return entryNames.some(function (name) { const n = normalizeRelPath(name); const want = normalizeRelPath(rel); return n === want || n.endsWith('/' + want); }); });
        const declared = new Set((Array.isArray(manifest.binaries) ? manifest.binaries : []).map(function (b) { return normalizeRelPath(b && b.path); }).filter(Boolean));
        const undeclared = rec.executables.filter(function (f) { return !declared.has(f); });
        if (undeclared.length) errors.push('v2 插件包含未声明可执行文件: ' + undeclared.join(', '));
        rec.validationErrors = errors;
        rec.ok = errors.length === 0;
        if (errors.length) rec.error = errors[0];
      } else {
        rec.ok = true;
      }
    } catch (e) {
      rec.error = String((e && e.message) || e);
      rec.slug = name.slice(0, -7);
      rec.name = rec.slug;
    }
    plugins.push(rec);
  }

  for (const name of safeReaddir(devDir)) {
    const dir = join(devDir, name);
    let st = null;
    try { st = statSync(dir); } catch { continue; }
    if (!st.isDirectory()) continue;
    const manifestPath = join(dir, 'manifest.json');
    const rec = { source: 'dev', file: dir, ok: false, error: null };
    if (!existsSync(manifestPath)) { rec.error = '缺少 manifest.json'; rec.slug = name; rec.name = name; plugins.push(rec); continue; }
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
      Object.assign(rec, normalize(manifest));
      rec.executables = executablePathsInDir(dir);
      rec.hasExecutables = rec.executables.length > 0;
      const mv = Number(manifest.manifest_version);
      rec.ok = mv === 1 || mv === 2;
      if (!rec.ok) rec.error = '不支持的 manifest_version: ' + String(manifest.manifest_version);
      else if (mv === 2) {
        const errors = validateV2Manifest(manifest, function (rel) { return existsSync(join(dir, rel)); });
        const declared = new Set((Array.isArray(manifest.binaries) ? manifest.binaries : []).map(function (b) { return normalizeRelPath(b && b.path); }).filter(Boolean));
        const undeclared = rec.executables.filter(function (f) { return !declared.has(f); });
        if (undeclared.length) errors.push('v2 插件包含未声明可执行文件: ' + undeclared.join(', '));
        rec.validationErrors = errors;
        rec.ok = errors.length === 0;
        if (errors.length) rec.error = errors[0];
      }
    } catch (e) {
      rec.error = String((e && e.message) || e);
      rec.slug = name; rec.name = name;
    }
    plugins.push(rec);
  }

  plugins.sort((a, b) => String(a.name).localeCompare(String(b.name), 'zh-Hans-CN'));
  return { plugins: plugins, warnings: warnings };
}
