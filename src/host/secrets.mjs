// 敏感字段存储（token 等）：独立于普通配置，避免进 localStorage/日志
import { readFileSync, mkdirSync } from 'node:fs';
import { atomicWriteFileSync } from './atomic.mjs';
import { join } from 'node:path';

export function createSecretStore(dataDir) {
  const file = join(dataDir, 'secrets.json');
  function read() {
    try {
      const j = JSON.parse(readFileSync(file, 'utf8'));
      return j && typeof j === 'object' && !Array.isArray(j) ? j : {};
    } catch { return {}; }
  }
  function write(state) {
    mkdirSync(dataDir, { recursive: true });
    atomicWriteFileSync(file, JSON.stringify(state, null, 2) + '\n');
  }
  return {
    get(key) { const s = read(); return Object.prototype.hasOwnProperty.call(s, key) ? s[key] : null; },
    set(key, value) { const s = read(); if (value === null || value === undefined) delete s[key]; else s[key] = String(value); write(s); return true; },
    remove(key) { const s = read(); delete s[key]; write(s); return true; },
    list(prefix) { const s = read(); return Object.keys(s).filter((k) => !prefix || k.indexOf(prefix) === 0); }
  };
}
