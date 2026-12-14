import { readdirSync, readFileSync, writeFileSync, existsSync, mkdirSync, rmSync, renameSync, statSync } from 'node:fs';
import { join, resolve, sep, isAbsolute, dirname } from 'node:path';
import { safeUnzip, safeEntryRel } from '../shared/zip.mjs';
import { atomicWriteFileSync, writeStreamAtomic } from './atomic.mjs';

function safeJSON(file, fallback) {
  try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return fallback; }
}

export function createFsApi(opts) {
  const dataDir = resolve(opts.dataDir);
  const allowed = [dataDir].concat(opts.allowDirs || []).map((d) => resolve(d));
  const allowAll = opts.allowAll === true;
  function checkPath(p) {
    const raw = String(p === undefined || p === null ? '.' : p);
    const abs = isAbsolute(raw) ? resolve(raw) : resolve(dataDir, raw);
    if (allowAll) return abs;
    const ok = allowed.some((root) => abs === root || abs.startsWith(root + sep));
    if (!ok) throw new Error('path not allowed: ' + raw);
    return abs;
  }
  const configFile = join(dataDir, 'config.json');
  return {
    readDir(p) { return readdirSync(checkPath(p)); },
    snapshotDir(p) {
      const dir = checkPath(p);
      return readdirSync(dir, { withFileTypes: true }).map(function (e) {
        const abs = join(dir, e.name);
        let st = null;
        try { st = statSync(abs); } catch (err) { return null; }
        return { name: e.name, dir: e.isDirectory(), mtimeMs: st.mtimeMs, size: st.size };
      }).filter(Boolean);
    },
    readFileText(p) { return readFileSync(checkPath(p), 'utf8'); },
    writeFileText(p, content) { atomicWriteFileSync(checkPath(p), String(content)); return true; },
    readFileBase64(p) { return readFileSync(checkPath(p)).toString('base64'); },
    unzip(zipPath, destPath) {
      const zip = checkPath(zipPath);
      const dest = checkPath(destPath);
      const entries = safeUnzip(new Uint8Array(readFileSync(zip)));
      Object.keys(entries).forEach(function (name) {
        const rel = safeEntryRel(name);
        if (!rel) return;
        const target = join(dest, rel);
        mkdirSync(dirname(target), { recursive: true });
        writeFileSync(target, entries[name]);
      });
      return true;
    },
    writeFileBase64(p, base64) { atomicWriteFileSync(checkPath(p), Buffer.from(String(base64 || ''), 'base64')); return true; },
    writeFileBinary(p, readable, limitBytes) {
      return writeStreamAtomic(checkPath(p), readable, limitBytes);
    },
    rename(p, dest) {
      const src = checkPath(p);
      if (dest === undefined || dest === null || dest === '') { mkdirSync(src, { recursive: true }); return true; }
      const dst = checkPath(dest);
      mkdirSync(dirname(dst), { recursive: true });
      renameSync(src, dst);
      return true;
    },
    exists(p) { return existsSync(checkPath(p)); },
    mkdir(p) { mkdirSync(checkPath(p), { recursive: true }); return true; },
    remove(p) { rmSync(checkPath(p), { recursive: true, force: true }); return true; },
    configRead(key, def) {
      const obj = safeJSON(configFile, {});
      return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : (def === undefined ? null : def);
    },
    configList(prefix) {
      const obj = safeJSON(configFile, {});
      const out = {};
      Object.keys(obj).forEach((k) => { if (!prefix || k.indexOf(prefix) === 0) out[k] = obj[k]; });
      return out;
    },
    configWrite(key, val) {
      const obj = safeJSON(configFile, {});
      obj[key] = val;
      atomicWriteFileSync(configFile, JSON.stringify(obj, null, 2));
      return true;
    },
    configRemove(key) {
      const obj = safeJSON(configFile, {});
      if (Object.prototype.hasOwnProperty.call(obj, key)) { delete obj[key]; atomicWriteFileSync(configFile, JSON.stringify(obj, null, 2)); }
      return true;
    },
    dataDir
  };
}
