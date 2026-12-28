// Host 单例锁：保证同一用户最多只有一个框架进程（也就最多一个注入器）。
import { readFileSync, writeFileSync, unlinkSync, openSync, closeSync, writeSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// 旧版（<=1.1.28）把 host.lock 放在各自 app root 的 runtime/ 下。新版本启动前检查这些遗留锁，
// 避免滚动升级期间新 host 看不到旧 host 而发生双 host。
export function legacyHostLockCandidates(opts) {
  const out = [];
  const seen = new Set();
  function add(file) {
    if (!file || seen.has(file)) return;
    try { if (existsSync(file)) { seen.add(file); out.push(file); } } catch (e) {}
  }
  add(join(opts.runtimeDir, 'host.lock'));
  const appDirs = [];
  if (opts.packageBaseDir) appDirs.push(join(opts.packageBaseDir, 'app'));
  if (opts.localAppData) appDirs.push(join(opts.localAppData, 'Programs', 'ExtraNCM', 'app'));
  for (const dir of appDirs) {
    try {
      for (const ent of readdirSync(dir, { withFileTypes: true })) {
        if (ent && ent.isDirectory && ent.isDirectory()) add(join(dir, ent.name, 'runtime', 'host.lock'));
      }
    } catch (e) {}
  }
  return out;
}

export function pidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

export async function acquireHostLock(opts) {
  const file = opts.file;
  const isHealthy = (opts && opts.isHealthy) || async function () { return false; };
  const waitMs = Number(opts && opts.waitMs) || 6000;
  const staleMs = Number(opts && opts.staleMs) || 120000;
  const deadline = Date.now() + waitMs;
  for (;;) {
    try {
      const fd = openSync(file, 'wx');
      const payload = Object.assign({ pid: process.pid, startedAt: new Date().toISOString() }, (opts && opts.info && typeof opts.info === 'object') ? opts.info : {});
      writeSync(fd, JSON.stringify(payload));
      closeSync(fd);
      return { acquired: true, file: file };
    } catch (e) {
      if (!e || e.code !== 'EEXIST') throw e;
      let lock = null;
      try { lock = JSON.parse(readFileSync(file, 'utf8')); } catch (err) {}
      if (lock && lock.pid && pidAlive(lock.pid)) {
        while (Date.now() < deadline) {
          if (await isHealthy(lock)) return { acquired: false, existing: lock, unhealthy: false, file: file };
          await sleep(200);
        }
        // 优先不产生双 host：存活 PID 健康检查超时，只在锁明显过期后才接管。
        const started = Date.parse(String(lock.startedAt || ''));
        const age = Number.isFinite(started) ? Date.now() - started : Infinity;
        if (age <= staleMs) return { acquired: false, existing: lock, unhealthy: true, file: file };
        try { unlinkSync(file); } catch (err) {}
        continue;
      }
      try { unlinkSync(file); } catch (err) {}
      if (Date.now() > deadline) throw new Error('host lock busy: ' + file);
      await sleep(80);
    }
  }
}

export function releaseHostLock(file) {
  try {
    const lock = JSON.parse(readFileSync(file, 'utf8'));
    if (lock && lock.pid === process.pid) unlinkSync(file);
  } catch (e) {}
}
