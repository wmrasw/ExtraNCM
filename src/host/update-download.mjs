// 更新包下载：HTTPS + 公网主机、重定向校验、进度、SHA256/大小校验。
import { createWriteStream, mkdirSync, statSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname } from 'node:path';
import { validateTargetUrl, assertPublicHost } from './net.mjs';

const MAX_UPDATE_BYTES = 512 * 1024 * 1024;

function cleanup(file) { try { unlinkSync(file); } catch (e) {} }

async function safeUrl(raw) {
  let current = String(raw || '');
  for (let hop = 0; hop <= 4; hop++) {
    const check = validateTargetUrl(current);
    if (!check.ok) throw new Error('更新包地址不安全: ' + check.error);
    await assertPublicHost(check.url.hostname);
    return check.url.toString();
  }
  throw new Error('更新包重定向次数过多');
}

export async function downloadUpdateFile(opts) {
  const url = await safeUrl(opts.url);
  const file = String(opts.file || '');
  if (!file) throw new Error('缺少下载目标文件');
  const expectedSize = Number(opts.expectedSize) || 0;
  const expectedSha256 = String(opts.expectedSha256 || '').toLowerCase();
  const controller = new AbortController();
  const idleMs = Number(opts.idleTimeoutMs) || 30000;
  let idleTimer = null;
  let idleTimedOut = false;
  function clearIdle() { if (idleTimer) { clearTimeout(idleTimer); idleTimer = null; } }
  function armIdle() {
    clearIdle();
    idleTimer = setTimeout(function () { idleTimedOut = true; try { controller.abort(); } catch (e) {} }, idleMs);
  }
  const onAbort = function () { try { controller.abort(); } catch (e) {} };
  if (opts.signal) {
    if (opts.signal.aborted) controller.abort();
    else opts.signal.addEventListener('abort', onAbort, { once: true });
  }
  mkdirSync(dirname(file), { recursive: true });
  cleanup(file);
  let current = url;
  let response = null;
  for (let hop = 0; hop <= 4; hop++) {
    const check = validateTargetUrl(current);
    if (!check.ok) throw new Error('更新包地址不安全: ' + check.error);
    await assertPublicHost(check.url.hostname);
    armIdle();
    response = await fetch(current, { redirect: 'manual', signal: controller.signal });
    if ([301, 302, 303, 307, 308].indexOf(response.status) >= 0) {
      const loc = response.headers.get('location');
      if (!loc) throw new Error('更新包重定向缺少 location');
      current = new URL(loc, current).toString();
      continue;
    }
    break;
  }
  if (!response || !response.ok) throw new Error('更新包下载失败: HTTP ' + (response ? response.status : '无响应'));
  if (!response.body || typeof response.body.getReader !== 'function') throw new Error('更新包响应不支持流式读取');
  const total = Number(response.headers.get('content-length')) || expectedSize || 0;
  const hash = createHash('sha256');
  let downloaded = 0;
  const out = createWriteStream(file);
  const writeFailed = new Promise(function (_, reject) { out.once('error', reject); });
  writeFailed.catch(function () {});
  const reader = response.body.getReader();
  try {
    while (true) {
      const step = await reader.read();
      if (step.done) break;
      armIdle();
      const chunk = Buffer.from(step.value);
      downloaded += chunk.length;
      if (downloaded > MAX_UPDATE_BYTES) throw new Error('更新包超过大小限制');
      if (expectedSize && downloaded > expectedSize) throw new Error('更新包大小超过声明值');
      hash.update(chunk);
      if (!out.write(chunk)) {
        await Promise.race([new Promise(function (resolve) { out.once('drain', resolve); }), writeFailed]);
      }
      if (typeof opts.onProgress === 'function') opts.onProgress({ downloaded: downloaded, total: total });
    }
    await Promise.race([
      new Promise(function (resolve, reject) { out.end(function () { resolve(); }); out.once('error', reject); }),
      writeFailed
    ]);
  } catch (e) {
    try { out.destroy(); } catch (err) {}
    cleanup(file);
    if (idleTimedOut) throw new Error('更新包下载超时');
    throw e;
  } finally {
    clearIdle();
    if (opts.signal) { try { opts.signal.removeEventListener('abort', onAbort); } catch (e) {} }
  }
  const actualSize = statSync(file).size;
  if (expectedSize && actualSize !== expectedSize) { cleanup(file); throw new Error('更新包大小校验失败'); }
  const actualSha256 = hash.digest('hex');
  if (expectedSha256 && actualSha256 !== expectedSha256) { cleanup(file); throw new Error('更新包 SHA256 校验失败'); }
  return { file: file, size: actualSize, sha256: actualSha256, downloaded: downloaded };
}
