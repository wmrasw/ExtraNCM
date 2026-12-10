// 插件 localStorage 残留审计：安装前记录 key 基线，卸载时对比新增 key。
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

export function createStorageAudit(options) {
  const dataDir = options.dataDir;
  const readKeys = options.readKeys;
  const removeKeys = options.removeKeys;
  const ignoreKey = typeof options.ignoreKey === 'function' ? options.ignoreKey : null;
  const file = join(dataDir, 'plugin-storage-baselines.json');
  const maxKeys = Math.max(1, Math.min(20000, Number(options.maxKeys) || 5000));
  const pending = new Map();

  function readAll() {
    try {
      if (!existsSync(file)) return {};
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch (e) {
      return {};
    }
  }

  function writeAll(all) {
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(all, null, 2) + '\n', 'utf8');
      return true;
    } catch (e) {
      return false;
    }
  }

  async function capture(slug) {
    if (!slug) return { ok: false, error: 'missing slug' };
    let keys;
    try { keys = await readKeys(); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    if (!Array.isArray(keys)) return { ok: false, error: 'client not attached' };
    const list = keys.map(String).slice(0, maxKeys);
    const all = readAll();
    all[String(slug)] = { keys: list, at: new Date().toISOString(), truncated: keys.length > maxKeys };
    return { ok: writeAll(all), count: list.length, truncated: keys.length > maxKeys };
  }

  async function residue(slug) {
    if (!slug) return { ok: false, error: 'missing slug' };
    const key = String(slug);
    const all = readAll();
    const baseline = all[key];
    if (!baseline || !Array.isArray(baseline.keys)) return { ok: false, reason: 'no-baseline' };
    let current;
    try { current = await readKeys(); } catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    if (!Array.isArray(current)) return { ok: false, error: 'client not attached' };
    const before = new Set(baseline.keys.map(String));
    const added = current.map(String).filter(function (k) { return !before.has(k) && !(ignoreKey && ignoreKey(k)); }).slice(0, maxKeys);
    delete all[key];
    writeAll(all);
    if (added.length) pending.set(key, { keys: added, at: Date.now() });
    return { ok: true, keys: added, baselineAt: baseline.at, truncated: !!baseline.truncated };
  }

  async function cleanup(slug) {
    const key = String(slug || '');
    const item = pending.get(key);
    if (!item) return { ok: false, error: '没有待清理的残留' };
    let removed;
    try { removed = await removeKeys(item.keys.slice()); }
    catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    pending.delete(key);
    return { ok: true, removed: removed && removed.removed ? removed.removed : (Array.isArray(removed) ? removed : item.keys), errors: removed && removed.errors ? removed.errors : [] };
  }

  function clearBaseline(slug) {
    const all = readAll();
    if (!slug || !all[String(slug)]) return false;
    delete all[String(slug)];
    return writeAll(all);
  }

  function listPending() {
    return Array.from(pending.entries()).map(function ([slug, item]) { return { slug: slug, keys: item.keys.slice(), at: item.at }; });
  }

  return { capture, residue, cleanup, clearBaseline, listPending };
}
