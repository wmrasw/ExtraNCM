// Lifecycle for the ExtraNCM OpenOrpheus compatibility-layer plugin itself.
// Installs/updates a release zip into %APPDATA%\\open-orpheus\\plugins\\<id>,
// preserving alpha* runtime logs and control.json; uninstall removes only the
// adapter directory (user .plugin files under extrancm-openorheus/plugins stay).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { safeUnzip } from '../shared/zip.mjs';
import { parseVersion, compareVersions } from '../shared/semver.mjs';
import { openOrpheusPaths, OPEN_ORPHEUS_ADAPTER_ID } from './open-orpheus-host.mjs';

export const OPEN_ORPHEUS_ADAPTER_RELEASES_API = 'https://api.github.com/repos/wmrasw/ExtraNCM-OpenOrpheus/releases?per_page=20';
// GitHub REST API 要求所有请求带 User-Agent，否则直接 403（不是限流）。
export const OPEN_ORPHEUS_ADAPTER_GITHUB_USER_AGENT = 'ExtraNCM-Adapter-Update/1.0 (+https://github.com/wmrasw/ExtraNCM)';
const MAX_ADAPTER_ZIP_BYTES = 32 * 1024 * 1024;
export const OPEN_ORPHEUS_MANAGER_LINK_FILE = 'manager-link.json';
const STATE_FILE_RE = /^(?:alpha(?:[.-].*)?|control\.json|manager-link\.json)$/i;

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function currentAdapterVersion(opts) {
  try { const meta = readJsonFile(path.join(openOrpheusPaths(opts || {}).adapterDir, 'metadata.json')); return meta && meta.version ? String(meta.version) : null; } catch { return null; }
}

function parseAdapterZip(buffer, fileName) {
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
  if (!input.byteLength) throw new Error('兼容层插件包为空');
  if (input.byteLength > MAX_ADAPTER_ZIP_BYTES) throw new Error('兼容层插件包过大（上限 32 MB）');
  const name = String(fileName || '').trim();
  if (name && !/\.zip$/i.test(name)) throw new Error('兼容层插件包必须是 .zip');
  let entries;
  try { entries = safeUnzip(input); } catch (e) { throw new Error('兼容层插件包无效: ' + String((e && e.message) || e)); }
  const files = {};
  for (const rawName of Object.keys(entries)) {
    if (rawName.endsWith('/')) continue;
    const rel = rawName.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!rel || rel.includes('..')) throw new Error('兼容层插件包包含非法路径: ' + rawName);
    files[rel] = entries[rawName];
  }
  const names = Object.keys(files);
  const metaPaths = names.filter((n) => n === 'metadata.json' || /^[^/]+\/metadata\.json$/.test(n));
  if (metaPaths.length !== 1) throw new Error('兼容层插件包必须包含一个 metadata.json');
  const metaPath = metaPaths[0];
  const prefix = metaPath === 'metadata.json' ? '' : metaPath.slice(0, -'metadata.json'.length);
  for (const n of names) if (prefix && !n.startsWith(prefix)) throw new Error('兼容层插件包顶层目录不一致');
  let meta;
  try { meta = JSON.parse(Buffer.from(files[metaPath]).toString('utf8')); } catch { throw new Error('metadata.json 不是有效 JSON'); }
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) throw new Error('metadata.json 内容无效');
  if (String(meta.id || '') !== OPEN_ORPHEUS_ADAPTER_ID) throw new Error('这不是 ExtraNCM OpenOrpheus 兼容层插件（metadata.id=' + String(meta.id || '') + '）');
  const version = String(meta.version || '').trim();
  if (!parseVersion(version)) throw new Error('metadata.version 不是严格 semver: ' + version);
  const relFiles = {};
  let totalBytes = 0;
  for (const n of names) {
    const rel = n.slice(prefix.length);
    if (!rel) continue;
    relFiles[rel] = files[n];
    totalBytes += files[n].byteLength || 0;
  }
  const realms = meta.realms && typeof meta.realms === 'object' ? meta.realms : {};
  const required = [realms.main || 'main.mjs', realms.preload || 'preload.cjs', realms['plugin-manager'] || 'plugin-manager.cjs'];
  for (const req of required) {
    if (req && !relFiles[String(req).replace(/^\.\//, '')]) throw new Error('兼容层插件包缺少所需文件: ' + req);
  }
  const cfg = meta.configuration ? String(meta.configuration).replace(/^\.\//, '') : '';
  if (cfg && !relFiles[cfg] && !relFiles['assets/' + cfg]) throw new Error('兼容层插件包缺少所需配置页: ' + cfg);
  return { meta, version, relFiles, rootPrefix: prefix, fileCount: names.length, totalBytes };
}

function adapterSummary(parsed, buffer, opts) {
  const current = currentAdapterVersion(opts);
  return {
    id: String(parsed.meta.id), name: String(parsed.meta.name || parsed.meta.id), version: parsed.version,
    description: String(parsed.meta.description || ''), author: String(parsed.meta.author || ''),
    homepage: String(parsed.meta.homepage || ''), fileCount: parsed.fileCount, fileSize: buffer.byteLength,
    rootPrefix: parsed.rootPrefix || '', currentVersion: current,
    sameVersion: !!current && current === parsed.version,
    isUpdate: !!current && compareVersions(current, parsed.version) < 0,
    isDowngrade: !!current && compareVersions(current, parsed.version) > 0,
  };
}

export function inspectOpenOrpheusAdapterZip(buffer, fileName, opts = {}) {
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
  const parsed = parseAdapterZip(input, fileName);
  return adapterSummary(parsed, input, opts || {});
}

function copyStateFiles(fromDir, toDir) {
  const copied = [];
  let names = [];
  try { names = fs.readdirSync(fromDir); } catch { return copied; }
  for (const name of names) {
    if (!STATE_FILE_RE.test(name)) continue;
    try { fs.cpSync(path.join(fromDir, name), path.join(toDir, name), { recursive: true }); copied.push(name); } catch {}
  }
  return copied;
}

export function installOpenOrpheusAdapterZip(buffer, fileName, opts = {}) {
  const input = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer || []);
  const parsed = parseAdapterZip(input, fileName);
  const summary = adapterSummary(parsed, input, opts);
  const paths = openOrpheusPaths(opts || {});
  const adapterDir = paths.adapterDir;
  const parent = path.dirname(adapterDir);
  const stamp = Date.now() + '-' + process.pid;
  const stage = path.join(parent, '.omm-adapter-stage-' + stamp);
  const backup = path.join(parent, '.omm-adapter-old-' + stamp);
  fs.mkdirSync(parent, { recursive: true });
  let swapped = false;
  try {
    fs.mkdirSync(stage, { recursive: true });
    for (const rel of Object.keys(parsed.relFiles)) {
      const dest = path.join(stage, rel);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, Buffer.from(parsed.relFiles[rel]));
    }
    const hadOld = fs.existsSync(adapterDir);
    const preserved = hadOld ? copyStateFiles(adapterDir, stage) : [];
    if (hadOld) fs.renameSync(adapterDir, backup);
    try { fs.renameSync(stage, adapterDir); swapped = true; } catch (e) { if (hadOld) fs.renameSync(backup, adapterDir); throw e; }
    if (hadOld) { try { fs.rmSync(backup, { recursive: true, force: true }); } catch {} }
    if (opts && opts.manager && typeof opts.manager === 'object') writeOpenOrpheusManagerLink(opts.manager, opts);
    return Object.assign({ ok: true, installed: true, path: adapterDir, previousVersion: summary.currentVersion, preserved, restartRequired: true }, summary);
  } catch (e) {
    if (!swapped) { try { fs.rmSync(stage, { recursive: true, force: true }); } catch {} }
    throw e;
  }
}

export function writeOpenOrpheusManagerLink(manager = {}, opts = {}) {
  const paths = openOrpheusPaths(opts || {});
  if (!fs.existsSync(paths.adapterDir)) return false;
  const m = manager && typeof manager === 'object' ? manager : {};
  const payload = {
    schemaVersion: 1,
    managerRoot: String(m.managerRoot || ''),
    runtimeFile: String(m.runtimeFile || ''),
    managerHostExe: String(m.managerHostExe || ''),
    nodeExe: String(m.nodeExe || ''),
    mainEntry: String(m.mainEntry || ''),
    managerVersion: String(m.managerVersion || ''),
    clientPanel: m.clientPanel === true,
    updatedAt: new Date().toISOString(),
  };
  try { fs.writeFileSync(path.join(paths.adapterDir, OPEN_ORPHEUS_MANAGER_LINK_FILE), JSON.stringify(payload, null, 2) + '\n'); return true; } catch { return false; }
}

export function uninstallOpenOrpheusAdapter(opts = {}) {
  const paths = openOrpheusPaths(opts || {});
  const adapterDir = paths.adapterDir;
  const existed = fs.existsSync(adapterDir);
  if (existed) fs.rmSync(adapterDir, { recursive: true, force: true });
  return { ok: true, removed: existed, path: adapterDir, userPluginsDir: paths.userPluginsDir, preservedUserPlugins: true, restartRequired: true };
}

export function normalizeOpenOrpheusAdapterReleases(raw) {
  if (!Array.isArray(raw)) throw new Error('GitHub releases 返回格式无效');
  const out = [];
  for (const r of raw) {
    if (!r || r.draft || !r.tag_name) continue;
    const tagName = String(r.tag_name);
    const version = tagName.replace(/^v/i, '');
    if (!parseVersion(version)) continue;
    const assets = Array.isArray(r.assets) ? r.assets : [];
    const zipAsset = assets.find((a) => a && /\.zip$/i.test(String(a.name || '')) && !/manifest|sha256/i.test(String(a.name || '')));
    if (!zipAsset) continue;
    let sha256 = '';
    const digest = String(zipAsset.digest || '');
    if (/^sha256:[a-f0-9]{64}$/i.test(digest)) sha256 = digest.slice(7).toLowerCase();
    const downloadUrl = String(zipAsset.browser_download_url || '');
    try { const u = new URL(downloadUrl); if (u.protocol !== 'https:') continue; } catch { continue; }
    out.push({ tagName, version, name: String(r.name || tagName), prerelease: !!r.prerelease, publishedAt: r.published_at || null, notes: String(r.body || '').slice(0, 4000), zip: { name: String(zipAsset.name || ''), size: Number(zipAsset.size) || 0, sha256, downloadUrl } });
  }
  out.sort((a, b) => compareVersions(b.version, a.version) || String(b.publishedAt || '').localeCompare(String(a.publishedAt || '')));
  return out;
}

async function fetchOpenOrpheusAdapterReleases(netFetch) {
  if (typeof netFetch !== 'function') throw new Error('网络未初始化');
  // 可选 GITHUB_TOKEN（例如开发机 env）可把未登录的 60 次/小时提升为 5000 次/小时；不要写日志。
  const githubToken = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || '').trim();
  const headers = { 'user-agent': OPEN_ORPHEUS_ADAPTER_GITHUB_USER_AGENT, accept: 'application/vnd.github+json' };
  if (githubToken) headers.authorization = 'Bearer ' + githubToken;
  const req = { url: OPEN_ORPHEUS_ADAPTER_RELEASES_API, responseType: 'text', maxBytes: 2 * 1024 * 1024, timeoutMs: 15000, headers };
  const res = await netFetch(req);
  if (!res || !res.ok) {
    const apiMessage = res && res.json && typeof res.json.message === 'string' ? res.json.message : '';
    if (res && res.status === 403 && /api rate limit exceeded/i.test(apiMessage)) {
      throw new Error('GitHub API 未登录请求被限流（HTTP 403，每小时 60 次）。请稍后再点「检查更新」，或使用「从本地 ZIP 安装…」；限流通常会在约一小时内自动解除。');
    }
    if (res && res.status === 403 && /secondary rate limit/i.test(apiMessage)) {
      throw new Error('GitHub API 请求触发二次限流（HTTP 403）。请稍后重试，或使用「从本地 ZIP 安装…」。');
    }
    const detail = apiMessage ? '：' + String(apiMessage).slice(0, 200) : '';
    throw new Error('GitHub Releases 接口请求失败（HTTP ' + (res ? res.status : '无响应') + detail + '）');
  }
  let raw = res.json;
  if (!raw) { try { raw = JSON.parse(res.text); } catch { throw new Error('GitHub releases 不是 JSON'); } }
  const releases = normalizeOpenOrpheusAdapterReleases(raw);
  if (!releases.length) throw new Error('没有找到可用的兼容层 release');
  return releases;
}

export function createOpenOrpheusAdapterLatestCache({ fetchLatest, ttlMs = 10 * 60 * 1000, errorTtlMs = 60 * 1000, now = Date.now } = {}) {
  if (typeof fetchLatest !== 'function') throw new Error('fetchLatest 必须是函数');
  let value = null;
  let valueAt = 0;
  let failure = null;
  let failureAt = 0;
  return {
    async get(force) {
      const at = now();
      if (!force) {
        if (value && at - valueAt < ttlMs) return value;
        if (failure && at - failureAt < errorTtlMs) {
          if (value) return value;
          throw failure;
        }
      }
      try {
        const next = await fetchLatest();
        value = next;
        valueAt = now();
        failure = null;
        return next;
      } catch (e) {
        failure = e;
        failureAt = now();
        if (!force && value) return value;
        throw e;
      }
    }
  };
}

export async function fetchLatestOpenOrpheusAdapterRelease(netFetch) {
  const releases = await fetchOpenOrpheusAdapterReleases(netFetch);
  return releases[0];
}

export async function installOpenOrpheusAdapterRelease(netFetch, tagName, opts = {}) {
  const releases = await fetchOpenOrpheusAdapterReleases(netFetch);
  const wanted = String(tagName || '').trim();
  const rel = wanted ? releases.find((r) => r.tagName === wanted || r.version === wanted) : releases[0];
  if (!rel) throw new Error('未找到该兼容层版本: ' + wanted);
  if (!rel.zip.sha256) throw new Error('该 release 没有可用的 sha256 digest');
  const res = await netFetch({ url: rel.zip.downloadUrl, responseType: 'base64', maxBytes: MAX_ADAPTER_ZIP_BYTES, timeoutMs: 120000 });
  if (!res || !res.ok) throw new Error('下载兼容层插件包失败: ' + (res ? res.status : '无响应'));
  const buf = Buffer.from(String(res.bodyBase64 || ''), 'base64');
  if (!buf.length) throw new Error('下载的兼容层插件包为空');
  if (rel.zip.size && buf.length !== rel.zip.size) throw new Error('兼容层插件包大小校验失败');
  const sha = crypto.createHash('sha256').update(buf).digest('hex');
  if (sha !== rel.zip.sha256) throw new Error('兼容层插件包 sha256 校验失败');
  const installed = installOpenOrpheusAdapterZip(buf, rel.zip.name, opts || {});
  return Object.assign({ releaseTag: rel.tagName, releaseName: rel.name, notes: rel.notes, publishedAt: rel.publishedAt }, installed);
}
