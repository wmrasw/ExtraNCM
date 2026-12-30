// 只读公告：静态 JSON 拉取、校验、缓存与已读状态。
// 公告只作为纯文本数据展示；不支持 HTML、脚本、远程配置或任何自动操作。
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { atomicWriteFileSync } from './atomic.mjs';
import { compareVersions, parseVersion } from '../shared/semver.mjs';

export const DEFAULT_ANNOUNCEMENTS_URL = 'https://raw.githubusercontent.com/wmrasw/ExtraNCM/master/announcements.json';
export const ANNOUNCEMENTS_CACHE_FILE = 'announcements-cache.json';
export const ANNOUNCEMENTS_SEEN_KEY = 'app.announcementsSeen';
export const ALLOWED_LINK_HOSTS = Object.freeze(['github.com', 'www.github.com', 'raw.githubusercontent.com', 'wmrasw.github.io']);

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const MAX_FEED_BYTES = 64 * 1024;
const MAX_ITEMS = 50;
const MAX_TITLE = 120;
const MAX_BODY = 4000;
const MAX_LINK_LABEL = 40;
const MAX_SEEN = 200;
const FETCH_TIMEOUT_MS = 5000;
const LEVEL_RANK = { critical: 3, warning: 2, info: 1 };
const SAFE_ID = /^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/;

export function cleanAnnouncementText(value, max) {
  return String(value == null ? '' : value)
    .replace(/\r\n?/g, '\n')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .replace(/[\u202A-\u202E\u2066-\u2069]/g, '')
    .trim()
    .slice(0, max);
}

function parseDateField(value) {
  if (value == null || String(value).trim() === '') return { ok: true, value: null };
  const ms = Date.parse(String(value));
  if (!Number.isFinite(ms)) return { ok: false, value: null };
  return { ok: true, value: new Date(ms).toISOString() };
}

function parseVersionField(value) {
  if (value == null || String(value).trim() === '') return { ok: true, value: null };
  const s = String(value).trim();
  if (!parseVersion(s)) return { ok: false, value: null };
  return { ok: true, value: s };
}

function parseLink(raw) {
  if (raw == null) return { ok: true, value: null };
  if (typeof raw !== 'object' || Array.isArray(raw)) return { ok: false, value: null };
  let url;
  try { url = new URL(String(raw.url || '')); } catch (e) { return { ok: false, value: null }; }
  if (url.protocol !== 'https:' || url.username || url.password) return { ok: false, value: null };
  if (ALLOWED_LINK_HOSTS.indexOf(url.hostname.toLowerCase()) < 0) return { ok: false, value: null };
  return { ok: true, value: { label: cleanAnnouncementText(raw.label, MAX_LINK_LABEL) || '查看详情', url: url.toString() } };
}

// 单条公告严格校验：任何字段无效都忽略整条，避免展示半截/越界内容。
export function normalizeAnnouncement(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const id = cleanAnnouncementText(raw.id, 120);
  if (!SAFE_ID.test(id)) return null;
  const title = cleanAnnouncementText(raw.title, MAX_TITLE);
  const body = cleanAnnouncementText(raw.body, MAX_BODY);
  if (!title || !body) return null;
  const levelRaw = cleanAnnouncementText(raw.level, 20).toLowerCase();
  const level = LEVEL_RANK[levelRaw] ? levelRaw : 'info';
  const published = parseDateField(raw.publishedAt != null ? raw.publishedAt : raw.published_at);
  const expires = parseDateField(raw.expiresAt != null ? raw.expiresAt : raw.expires_at);
  const minVersion = parseVersionField(raw.minVersion != null ? raw.minVersion : raw.min_version);
  const maxVersion = parseVersionField(raw.maxVersion != null ? raw.maxVersion : raw.max_version);
  const link = parseLink(raw.link);
  if (!published.ok || !expires.ok || !minVersion.ok || !maxVersion.ok || !link.ok) return null;
  if (published.value && expires.value && Date.parse(expires.value) <= Date.parse(published.value)) return null;
  if (minVersion.value && maxVersion.value && compareVersions(minVersion.value, maxVersion.value) > 0) return null;
  return {
    id: id,
    level: level,
    title: title,
    body: body,
    publishedAt: published.value,
    expiresAt: expires.value,
    minVersion: minVersion.value,
    maxVersion: maxVersion.value,
    link: link.value
  };
}

// 解析整个 feed：数组或 { schemaVersion: 1, announcements: [...] }；坏条目忽略、按 id 去重。
export function parseAnnouncementFeed(raw) {
  let list = null;
  if (Array.isArray(raw)) list = raw;
  else if (raw && typeof raw === 'object') {
    if (raw.schemaVersion != null && Number(raw.schemaVersion) !== 1) throw new Error('不支持的公告 schemaVersion');
    if (Array.isArray(raw.announcements)) list = raw.announcements;
  }
  if (!list) throw new Error('公告格式无效');
  const out = [];
  const ids = new Set();
  for (const row of list.slice(0, MAX_ITEMS * 4)) {
    const item = normalizeAnnouncement(row);
    if (!item || ids.has(item.id)) continue;
    ids.add(item.id);
    out.push(item);
    if (out.length >= MAX_ITEMS) break;
  }
  return out;
}

export function normalizeAnnouncementSeen(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const value of raw) {
    const id = String(value == null ? '' : value);
    if (!SAFE_ID.test(id) || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.slice(-MAX_SEEN);
}

export function isAnnouncementActive(item, options = {}) {
  if (!item) return false;
  return !announcementInactiveReason(item, options) ? true : false;
}

// 返回未生效原因，供 UI 区分「尚未生效 / 已过期 / 不适用当前版本」。
export function announcementInactiveReason(item, options = {}) {
  if (!item) return 'invalid';
  const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.parse(options.now);
  const nowMs = Number.isFinite(now) ? now : Date.now();
  if (item.publishedAt && Date.parse(item.publishedAt) > nowMs) return 'scheduled';
  if (item.expiresAt && Date.parse(item.expiresAt) <= nowMs) return 'expired';
  const version = String(options.version || '');
  if (version) {
    if (item.minVersion && compareVersions(version, item.minVersion) < 0) return 'version';
    if (item.maxVersion && compareVersions(version, item.maxVersion) > 0) return 'version';
  }
  return null;
}

function compareAnnouncements(a, b) {
  if (a.active !== b.active) return a.active ? -1 : 1;
  if (a.active) {
    const ua = a.seen ? 1 : 0;
    const ub = b.seen ? 1 : 0;
    if (ua !== ub) return ua - ub;
  }
  const lr = (LEVEL_RANK[b.level] || 0) - (LEVEL_RANK[a.level] || 0);
  if (lr) return lr;
  const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
  const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
  if (ta !== tb) return tb - ta;
  return String(a.id).localeCompare(String(b.id));
}

// 公告服务：6 小时缓存 + 磁盘缓存回退；网络/解析失败静默使用旧缓存，不抛给启动路径。
export function createAnnouncementService(options = {}) {
  const url = String(options.url || DEFAULT_ANNOUNCEMENTS_URL);
  const file = options.file ? String(options.file) : '';
  const dataDir = options.dataDir ? String(options.dataDir) : '';
  const currentVersion = String(options.currentVersion || '0.0.0');
  const netFetch = options.netFetch;
  const log = typeof options.log === 'function' ? options.log : function () {};
  const readSeen = typeof options.readSeen === 'function' ? options.readSeen : function () { return []; };
  const writeSeen = typeof options.writeSeen === 'function' ? options.writeSeen : function () {};
  const now = typeof options.now === 'function' ? options.now : function () { return Date.now(); };
  const cacheFile = dataDir ? join(dataDir, ANNOUNCEMENTS_CACHE_FILE) : '';
  let memory = null;
  let pending = null;
  let lastError = '';

  function currentMs() {
    const value = now();
    const ms = typeof value === 'number' ? value : Date.parse(value);
    return Number.isFinite(ms) ? ms : Date.now();
  }
  function loadDiskCache() {
    if (!cacheFile || !existsSync(cacheFile)) return null;
    try {
      const raw = JSON.parse(readFileSync(cacheFile, 'utf8'));
      const at = Date.parse(raw && raw.fetchedAt);
      if (!Number.isFinite(at)) return null;
      const items = parseAnnouncementFeed({ schemaVersion: 1, announcements: Array.isArray(raw.items) ? raw.items : [] });
      return { fetchedAt: new Date(at).toISOString(), items: items };
    } catch (e) { return null; }
  }
  function saveDiskCache(entry) {
    if (!cacheFile) return;
    try { atomicWriteFileSync(cacheFile, JSON.stringify(entry, null, 2)); }
    catch (e) { log('[announcements] cache write failed:', String((e && e.message) || e)); }
  }
  async function fetchFeed() {
    let raw;
    if (file) raw = JSON.parse(readFileSync(file, 'utf8'));
    else {
      if (typeof netFetch !== 'function') throw new Error('公告网络未初始化');
      const res = await netFetch({ url: url, responseType: 'text', maxBytes: MAX_FEED_BYTES, timeoutMs: FETCH_TIMEOUT_MS });
      if (!res || !res.ok) throw new Error('公告拉取失败: ' + (res ? res.status : '无响应'));
      raw = res.json;
      if (!raw) { try { raw = JSON.parse(res.text); } catch (e) { throw new Error('公告不是 JSON'); } }
    }
    return parseAnnouncementFeed(raw);
  }
  async function refreshFeed() {
    if (pending) return pending;
    pending = (async function () {
      try {
        const items = await fetchFeed();
        const entry = { fetchedAt: new Date(currentMs()).toISOString(), items: items };
        memory = entry;
        lastError = '';
        if (!file) saveDiskCache(entry);
      } catch (e) {
        lastError = String((e && e.message) || e);
      } finally { pending = null; }
    })();
    return pending;
  }

  async function get(refresh) {
    const nowMs = currentMs();
    if (!memory) memory = loadDiskCache();
    const memoryAge = memory ? nowMs - Date.parse(memory.fetchedAt) : Infinity;
    const shouldFetch = !!refresh || !!file || !memory || memoryAge >= CACHE_TTL_MS;
    if (shouldFetch) await refreshFeed();
    const base = memory || { fetchedAt: null, items: [] };
    let seenList = [];
    try { seenList = normalizeAnnouncementSeen(readSeen()); } catch (e) {}
    const seenSet = new Set(seenList);
    const rows = base.items.map(function (item) {
      const inactiveReason = announcementInactiveReason(item, { now: nowMs, version: currentVersion });
      return Object.assign({}, item, {
        active: !inactiveReason,
        inactiveReason: inactiveReason,
        seen: seenSet.has(item.id)
      });
    });
    rows.sort(compareAnnouncements);
    const stillFresh = !!(memory && (nowMs - Date.parse(memory.fetchedAt)) < CACHE_TTL_MS);
    return {
      feedUrl: file ? null : url,
      fetchedAt: base.fetchedAt,
      cached: !!memory && !file && stillFresh && !lastError,
      stale: !!lastError,
      error: lastError || '',
      announcements: rows
    };
  }

  function markSeen(ids) {
    let existing = [];
    try { existing = normalizeAnnouncementSeen(readSeen()); } catch (e) {}
    const incoming = Array.isArray(ids) ? ids : [];
    const merged = normalizeAnnouncementSeen(existing.concat(incoming));
    try { writeSeen(merged); } catch (e) { log('[announcements] seen write failed:', String((e && e.message) || e)); }
    return merged;
  }

  return { get: get, markSeen: markSeen };
}
