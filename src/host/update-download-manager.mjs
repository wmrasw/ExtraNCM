// 更新下载状态机：一次只允许一个下载，进度供管理器轮询。
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { downloadUpdateFile } from './update-download.mjs';

export function createUpdateDownloadManager(opts) {
  const dataDir = String(opts.dataDir || '');
  const check = opts.check;
  const download = opts.download || downloadUpdateFile;
  const updatesDir = join(dataDir, 'updates');
  let state = { status: 'idle', kind: null, downloaded: 0, total: 0, percent: 0, error: '', file: '', verified: false };
  let controller = null;
  let pending = null;
  let starting = false;

  function snapshot() { return Object.assign({}, state); }

  function safeVersion(v) { return String(v || '').replace(/[^0-9A-Za-z._-]/g, '').slice(0, 40); }

  async function start(kind) {
    const k = String(kind || '');
    if (k !== 'installer' && k !== 'portable') throw new Error('未知更新包类型');
    if (starting || state.status === 'downloading') throw new Error('已有更新包正在下载');
    // 互斥检查必须在第一个 await 之前同步占位：check(false) 缓存冷时两个并发 start 会共享
    // 同一个 pending check，否则二者都会通过上方检查并写同一个下载文件。
    starting = true;
    try {
      const result = await check(false);
      if (!result.updateAvailable) throw new Error('当前已是最新版本');
      const pkg = result.packages && result.packages[k];
      if (!pkg) throw new Error('update.json 缺少 ' + k + ' 包');
      const version = safeVersion(result.latestVersion);
      const filename = k === 'installer' ? 'ExtraNCM-Setup-' + version + '.exe' : 'ExtraNCM-' + version + '-win-x64.zip';
      mkdirSync(updatesDir, { recursive: true });
      const file = join(updatesDir, filename);
      controller = new AbortController();
      state = { status: 'downloading', kind: k, downloaded: 0, total: pkg.size || 0, percent: 0, error: '', file: file, verified: false, version: result.latestVersion, startedAt: new Date().toISOString() };
      pending = download({
        url: pkg.url,
        file: file,
        expectedSize: pkg.size,
        expectedSha256: pkg.sha256,
        signal: controller.signal,
        onProgress: function (p) {
          const total = Number(p.total) || state.total || 0;
          state.downloaded = Number(p.downloaded) || 0;
          state.total = total;
          state.percent = total > 0 ? Math.min(100, Math.floor((state.downloaded / total) * 100)) : 0;
        }
      }).then(function (r) {
        state = Object.assign({}, state, { status: 'done', downloaded: r.size, total: r.size, percent: 100, file: r.file, sha256: r.sha256, verified: true });
        return snapshot();
      }).catch(function (e) {
        const aborted = e && (e.name === 'AbortError' || String(e.message || '').indexOf('aborted') >= 0);
        state = Object.assign({}, state, { status: aborted ? 'cancelled' : 'error', error: aborted ? '下载已取消' : String((e && e.message) || e) });
        return snapshot();
      }).finally(function () { pending = null; controller = null; });
      return snapshot();
    } finally {
      starting = false;
    }
  }

  function cancel() {
    if (!controller) return snapshot();
    try { controller.abort(); } catch (e) {}
    return Object.assign({}, state, { status: 'cancelling' });
  }

  return {
    start: start,
    cancel: cancel,
    status: snapshot,
    async wait() { if (pending) await pending; return snapshot(); }
  };
}
