// 更新检查：只读取并校验 update.json，不下载/安装。
import { readFileSync } from 'node:fs';
import { parseVersion, compareVersions } from '../shared/semver.mjs';

export const DEFAULT_UPDATE_URL = 'https://raw.githubusercontent.com/wmrasw/ExtraNCM/master/update.json';
const CACHE_MS = 5 * 60 * 1000;

function cleanText(value, max) {
  return String(value == null ? '' : value).replace(/\r\n/g, '\n').trim().slice(0, max);
}

function cleanUrl(value) {
  try {
    const u = new URL(String(value || ''));
    return (u.protocol === 'https:' && !u.username && !u.password) ? u.toString() : null;
  } catch { return null; }
}

function cleanPackage(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const url = cleanUrl(raw.url);
  const sha256 = String(raw.sha256 || '').toLowerCase();
  const size = Number(raw.size) || 0;
  if (!url || !/^[a-f0-9]{64}$/.test(sha256) || size <= 0) return null;
  return { url: url, sha256: sha256, size: size };
}

export function normalizeUpdateManifest(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('update.json 格式无效');
  const version = String(raw.version || '').trim();
  if (!parseVersion(version)) throw new Error('update.json 的 version 不是严格 semver');
  const channel = cleanText(raw.channel || 'stable', 32) || 'stable';
  return {
    version: version,
    channel: channel,
    releasedAt: cleanText(raw.releasedAt || raw.released_at || '', 40) || null,
    notes: cleanText(raw.notes || '', 4000),
    installer: cleanPackage(raw.installer),
    portable: cleanPackage(raw.portable)
  };
}

export function createUpdateChecker(opts) {
  const currentVersion = String((opts && opts.currentVersion) || '0.0.0');
  const url = String((opts && opts.url) || DEFAULT_UPDATE_URL);
  const netFetch = opts && opts.netFetch;
  let cache = null;
  let pending = null;

  async function run() {
    let raw = null;
    if (opts && opts.file) {
      raw = JSON.parse(readFileSync(String(opts.file), 'utf8'));
    } else {
      if (typeof netFetch !== 'function') throw new Error('更新检查网络未初始化');
      const res = await netFetch({ url: url, responseType: 'text', maxBytes: 64 * 1024, timeoutMs: 10000 });
      if (!res || !res.ok) throw new Error('检查更新失败: ' + (res ? res.status : '无响应'));
      raw = res.json;
      if (!raw) { try { raw = JSON.parse(res.text); } catch (e) { throw new Error('update.json 不是 JSON'); } }
    }
    const manifest = normalizeUpdateManifest(raw);
    const available = compareVersions(manifest.version, currentVersion) > 0;
    return {
      currentVersion: currentVersion,
      latestVersion: manifest.version,
      channel: manifest.channel,
      releasedAt: manifest.releasedAt,
      notes: manifest.notes,
      updateAvailable: available,
      packages: { installer: manifest.installer, portable: manifest.portable },
      sourceUrl: url,
      checkedAt: new Date().toISOString()
    };
  }

  return {
    async check(refresh) {
      if (!refresh && cache && Date.now() - cache.at < CACHE_MS) return Object.assign({}, cache.result, { cached: true });
      if (pending) return pending;
      pending = run().then(function (result) {
        cache = { at: Date.now(), result: result };
        return Object.assign({}, result, { cached: false });
      }).finally(function () { pending = null; });
      return pending;
    }
  };
}
