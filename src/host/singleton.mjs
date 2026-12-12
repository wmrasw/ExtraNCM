// Host 单例锁：保证同一用户最多只有一个框架进程（也就最多一个注入器）。
import { readFileSync, writeFileSync, unlinkSync, openSync, closeSync, writeSync } from 'node:fs';

export function pidAlive(pid) {
  if (!pid || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return !!(e && e.code === 'EPERM'); }
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

export async function acquireHostLock(opts) {
  const file = opts.file;
  const isHealthy = (opts && opts.isHealthy) || async function () { return false; };
  const waitMs = Number(opts && opts.waitMs) || 6000;
  const startedAt = Date.now();
  let deadline = startedAt + waitMs;
  for (;;) {
    try {
      const fd = openSync(file, 'wx');
      writeSync(fd, JSON.stringify({ pid: process.pid, startedAt: new Date().toISOString() }));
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
        // PID 可能被系统复用（例如锁里的 pid 现在是 msedge.exe），
        // 健康检查始终失败时按陈旧锁清理，继续尝试接管，不能直接退出。
        try { unlinkSync(file); } catch (err) {}
        deadline = Math.max(deadline, Date.now() + 2000);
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
