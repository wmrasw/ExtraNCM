import http from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, resolve, relative, isAbsolute, sep } from 'node:path';
import { join } from 'node:path';

const MIME = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.html': 'text/html; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.woff': 'font/woff', '.woff2': 'font/woff2',
  '.ttf': 'font/ttf', '.otf': 'font/otf', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4', '.webm': 'video/webm'
};

function mimeFor(file) {
  const i = file.lastIndexOf('.');
  return i >= 0 ? (MIME[file.slice(i).toLowerCase()] || 'application/octet-stream') : 'application/octet-stream';
}

const PLUGIN_PAGE_CSP = "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'none'; media-src 'self' data: blob:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-src 'none';";

const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': '*',
  'access-control-allow-methods': 'GET,POST,OPTIONS'
};

function isInside(root, file) {
  const rel = relative(root, file);
  return rel === '' || (rel !== '..' && !rel.startsWith('..' + sep) && !isAbsolute(rel));
}

function requestCapability(req, opts) {
  try {
    const ticket = req.headers['x-extrancm-capability'];
    if (!ticket) return null;
    const cap = opts.resolveCapability ? opts.resolveCapability(String(ticket)) : null;
    if (!cap) throw new Error('无效的插件能力票据');
    return cap;
  } catch (e) { throw e; }
}

function requireSlugPermission(req, opts, body, permission) {
  const cap = requestCapability(req, opts);
  const bodySlug = String((body && body.slug) || '');
  if (cap) {
    if (bodySlug && bodySlug !== cap.slug) throw new Error('插件能力票据与 slug 不匹配');
    opts.requirePermission(cap.slug, permission);
    return cap.slug;
  }
  if (bodySlug) opts.requirePermission(bodySlug, permission);
  return bodySlug;
}

function rejectV2CompatApi(req, opts) {
  if (requestCapability(req, opts)) throw new Error('v2 插件不能调用 v1 兼容 API');
}

// secrets 的“本插件命名空间”约束：只对带 slug 的调用生效（capability 或 v1 body.slug）；
// 无 slug 的 v1 legacy 通道保持原样，不破坏既有插件与管理器 UI。
function secretPrefixFor(slug) {
  const s = String(slug || '');
  return s ? 'plugin.' + s + '.' : '';
}

function assertSecretKeyInNamespace(slug, key) {
  const raw = String(key == null ? '' : key);
  const prefix = secretPrefixFor(slug);
  if (!prefix) return raw;
  if (raw.indexOf(prefix) !== 0 || raw.length === prefix.length) {
    throw new Error('密钥不在当前插件命名空间（需要 ' + prefix + ' 前缀）: ' + slug);
  }
  return raw;
}

function secretListPrefixFor(slug, prefix) {
  const ns = secretPrefixFor(slug);
  const raw = String(prefix == null ? '' : prefix);
  if (!ns) return raw;
  if (!raw) return ns;
  if (raw.indexOf(ns) !== 0) throw new Error('密钥前缀不在当前插件命名空间（需要 ' + ns + ' 前缀）: ' + slug);
  return raw;
}

function sendRouteError(res, e) {
  try {
    if (!res || res.writableEnded || res.destroyed) return;
    const status = Number(e && e.statusCode) || 200;
    // 4xx（尤其 413）响应后关闭连接：请求体可能还没读完，不应复用到下一条请求。
    if (status >= 400) { try { res.setHeader('connection', 'close'); } catch (e2) {} }
    sendJSON(res, status, { ok: false, error: String((e && e.message) || e) });
  } catch (e2) {}
}

function sendJSON(res, code, obj) {
  res.writeHead(code, Object.assign({ 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' }, CORS));
  res.end(JSON.stringify(obj));
}

function readRawBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const limit = Number(limitBytes) || 768 * 1024 * 1024;
    const chunks = [];
    let size = 0;
    let done = false;
    function fail(err) {
      if (done) return;
      done = true;
      chunks.length = 0;
      // 超限时不能先 req.destroy()：调用方还需要在 catch 里回 413；改为丢弃剩余请求体，
      // 响应由 sendRouteError 的 connection: close 结束后关闭。
      if (err && err.statusCode === 413) { try { req.resume(); } catch (e) {} }
      reject(err);
    }
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) { const e = new Error('文件过大'); e.statusCode = 413; fail(e); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { if (done) return; done = true; resolve(Buffer.concat(chunks)); });
    req.on('error', fail);
  });
}

function readBodyWithLimit(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let done = false;
    const limit = Number(limitBytes) > 0 ? Number(limitBytes) : 256 * 1024 * 1024;
    function fail(err) {
      if (done) return;
      done = true;
      chunks.length = 0;
      // 同 readRawBody：不要先 destroy，否则 413 无法送达客户端。
      if (err && err.statusCode === 413) { try { req.resume(); } catch (e) {} }
      reject(err);
    }
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) { const e = new Error('请求体过大'); e.statusCode = 413; fail(e); return; }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (done) return;
      done = true;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { resolve({}); }
    });
    req.on('error', fail);
  });
}

export function startHost(opts) {
  const token = opts.token;
  const jsonBodyLimit = Number(opts && opts.jsonBodyLimitBytes) > 0 ? Number(opts.jsonBodyLimitBytes) : 256 * 1024 * 1024;
  // 局部同名 readBody：默认 256MB 与历史一致；测试用 startHost({ jsonBodyLimitBytes }) 注入小上限。
  function readBody(req) { return readBodyWithLimit(req, jsonBodyLimit); }
  async function handleRequest(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    if (req.method === 'OPTIONS') { sendJSON(res, 204, {}); return; }
    const route = url.pathname;
    if (route.indexOf('/mount/') === 0) {
      const m = route.match(/^\/mount\/([^/]+)\/([fd])\/([^/]+)(?:\/(.*))?$/);
      if (!m || m[1] !== token) { sendJSON(res, 403, { ok: false, error: 'forbidden' }); return; }
      const r = opts.mountResolve(m[2], m[3], m[4] || '');
      if (!r || !r.ok) { sendJSON(res, 404, { ok: false, error: (r && r.error) || 'not found' }); return; }
      try {
        res.writeHead(200, { 'content-type': mimeFor(r.file), 'cache-control': 'no-store' });
        res.end(readFileSync(r.file));
      } catch (e) { sendJSON(res, 500, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/hijacks') { sendJSON(res, 200, Object.assign({ ok: true }, opts.getHijackStatus())); return; }
    if (route === '/api/health') { sendJSON(res, 200, { ok: true, uptime: process.uptime() }); return; }
    if (route.indexOf('/local/') === 0) {
      try {
        const rel = decodeURIComponent(route.slice('/local/'.length));
        const root = resolve(opts.localDir || '');
        let file = resolve(root, rel);
        if (isInside(root, file) && !existsSync(file) && rel.indexOf('plugins/') === 0) {
          const pluginSlug = rel.split('/')[1];
          if (opts.ensurePluginFiles) await opts.ensurePluginFiles(pluginSlug);
          file = resolve(root, rel);
        }
        if (!opts.localDir || !isInside(root, file) || !existsSync(file)) { sendJSON(res, 404, { ok: false, error: 'not found' }); return; }
        let content = readFileSync(file);
        let mime = mimeFor(file);
        res.writeHead(200, { 'content-type': mime, 'cache-control': 'no-store', 'content-security-policy': PLUGIN_PAGE_CSP, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' });
        res.end(content);
      } catch (e) { sendJSON(res, 500, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/ui') { res.writeHead(302, { location: '/ui/' }); res.end(); return; }
    if (route.indexOf('/ui/') === 0) {
      try {
        const rel = route.slice(4) || 'index.html';
        const root = resolve(opts.uiDir);
        const file = resolve(root, rel);
        if (!isInside(root, file)) { sendJSON(res, 403, { ok: false, error: 'forbidden' }); return; }
        if (!existsSync(file)) {
          sendJSON(res, 503, { ok: false, error: '管理器官网资源未构建，请运行: npm run build:ui' });
          return;
        }
        const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8' };
        res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' });
        res.end(readFileSync(file));
      } catch (e) {
        sendJSON(res, 500, { ok: false, error: 'manager ui error: ' + String((e && e.message) || e) });
      }
      return;
    }
    const queryTokenOk = (route === '/api/audio/fft/stream' || route === '/api/audio/stream/events' || route === '/api/runtime/actions/stream') && req.method === 'GET' && url.searchParams.get('token') === token;
    if (route.indexOf('/api/') === 0 && !queryTokenOk && req.headers['x-extrancm-token'] !== token && req.headers['betterncm_api_key'] !== token) {
      sendJSON(res, 401, { ok: false, error: 'bad token' }); return;
    }
    if (typeof opts.noteActivity === 'function') { try { opts.noteActivity(); } catch (e) {} }
    if (route === '/api/host/shutdown' && req.method === 'POST') {
      if (typeof opts.shutdownHost !== 'function') { sendJSON(res, 501, { ok: false, error: 'shutdown unavailable' }); return; }
      sendJSON(res, 200, { ok: true, stopping: true });
      setTimeout(function () { try { opts.shutdownHost(); } catch (e) {} }, 30);
      return;
    }
    if (route === '/api/fs/read_file_text' && req.method === 'GET') {
      try {
        const filePath = url.searchParams.get('path') || '';
        const text = opts.pluginFs.readFileText(filePath);
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
        res.end(String(text));
      } catch (e) { sendJSON(res, 404, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/fs/write_file_text' && req.method === 'POST') {
      try {
        const filePath = url.searchParams.get('path') || '';
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        opts.pluginFs.writeFileText(filePath, Buffer.concat(chunks).toString('utf8'));
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' }); res.end('ok');
      } catch (e) { sendJSON(res, 500, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/app/open-folder' && req.method === 'POST') {
      try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: await opts.openFolder(String(body.kind || 'data')) }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/app/open-url' && req.method === 'POST') {
      try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: opts.openExternalUrl(String(body.url || '')) }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/logs/tail' && req.method === 'GET') {
      try {
        const lines = Math.max(1, Math.min(1000, Number(url.searchParams.get('lines')) || 300));
        sendJSON(res, 200, { ok: true, result: await opts.getLogsTail(lines) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/diagnostics/export' && req.method === 'POST') {
      try { sendJSON(res, 200, { ok: true, result: opts.exportDiagnostics() }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugins/inspect-local-binary' && req.method === 'POST') {
      try {
        const buf = await readRawBody(req, 768 * 1024 * 1024);
        if (!buf.length) throw new Error('空文件');
        const filename = url.searchParams.get('filename') || '';
        sendJSON(res, 200, { ok: true, result: opts.inspectLocalPlugin(buf, filename) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugins/install-local-binary' && req.method === 'POST') {
      try {
        const buf = await readRawBody(req, 768 * 1024 * 1024);
        if (!buf.length) throw new Error('空文件');
        const filename = url.searchParams.get('filename') || '';
        sendJSON(res, 200, { ok: true, result: await opts.installLocalPlugin(buf, filename) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugins/install-local' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const buf = Buffer.from(String(body.fileBase64 || ''), 'base64');
        if (!buf.length) throw new Error('空文件');
        sendJSON(res, 200, { ok: true, result: await opts.installLocalPlugin(buf, String(body.filename || '')) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/app/show-console' && req.method === 'POST') {
      try { sendJSON(res, 200, { ok: true, result: !!(await opts.showClientConsole()) }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/app/rounded-corner' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: await opts.setWindowRoundedCorner(!!body.enable) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/process/spawn' && req.method === 'POST') {
      try {
        const cap = requestCapability(req, opts);
        if (!cap) throw new Error('process.spawn 需要插件能力票据');
        opts.requirePermission(cap.slug, 'process.spawn');
        const body = await readBody(req);
        const result = await opts.spawnPluginProcess(cap.slug, body);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/process/kill' && req.method === 'POST') {
      try {
        const cap = requestCapability(req, opts);
        if (!cap) throw new Error('process.kill 需要插件能力票据');
        opts.requirePermission(cap.slug, 'process.spawn');
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: { killed: opts.killPluginProcess(cap.slug, Number(body.pid) || 0) } });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/helper/status') { sendJSON(res, 200, Object.assign({ ok: true }, opts.getHelperStatus())); return; }
    if (route === '/api/helper/rpc' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const cap = requestCapability(req, opts);
        const slug = requireSlugPermission(req, opts, body, 'helper.overlay');
        const method = String(body.method || '');
        if (!method) { sendJSON(res, 200, { ok: false, error: 'missing method' }); return; }
        // 被识别到插件（v2 票据或带 slug）的调用只允许悬浮窗方法：helper.overlay 不等于其它 helper 能力。
        if (slug && method.indexOf('overlay.') !== 0) throw new Error('helper.overlay 只允许 overlay.* 方法: ' + method);
        const result = await opts.helperCall(method, body.params || {}, { slug: slug || '', v2: !!cap });
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/safety') { sendJSON(res, 200, { ok: true, state: opts.getSafety() }); return; }
    if (route === '/api/safety/mode' && req.method === 'POST') {
      const body = await readBody(req);
      sendJSON(res, 200, { ok: true, state: opts.setSafeMode(!!body.safeMode) });
      return;
    }
    if (route === '/api/client/path' && req.method === 'GET') {
      try { sendJSON(res, 200, { ok: true, result: opts.getClientPath() }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/client/path' && req.method === 'POST') {
      try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: opts.saveClientPath(body.path) }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/client/detect' && req.method === 'GET') {
      try { sendJSON(res, 200, { ok: true, result: opts.detectClientPath() }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/client/pick-path' && req.method === 'POST') {
      try { sendJSON(res, 200, { ok: true, result: await opts.pickClientPath() }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/client/status') { sendJSON(res, 200, Object.assign({ ok: true }, opts.getClientStatus())); return; }
    if (route === '/api/client/focus' && req.method === 'POST') { try { opts.focusClient(); sendJSON(res, 200, { ok: true }); } catch (e) { sendRouteError(res, e); } return; }
    if (route === '/api/client/activate' && req.method === 'POST') { try { sendJSON(res, 200, Object.assign({ ok: true }, await opts.activateClient())); } catch (e) { sendRouteError(res, e); } return; }
    if (route === '/api/client/start' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, await opts.launchClient())); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/client/stop' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, opts.stopClient())); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugins/toggle' && req.method === 'POST') {
      const body = await readBody(req);
      sendJSON(res, 200, { ok: true, state: opts.setPluginDisabled(String(body.slug || ''), !!body.disabled) });
      return;
    }
    if (route === '/api/plugin-capabilities' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: opts.setPluginCapabilities(String(body.slug || ''), body.capabilities || {}) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugin-data/writeFileBinary' && req.method === 'POST') {
      try {
        const slug = requireSlugPermission(req, opts, { slug: url.searchParams.get('slug') || '' }, 'files');
        if (!slug) throw new Error('缺少 slug');
        const result = await opts.pluginData.writeFileBinary(slug, url.searchParams.get('path') || '', req, 768 * 1024 * 1024);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 500, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugin-data/pick-file' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'files');
        if (!slug) throw new Error('缺少 slug');
        const result = await opts.pickPluginFile(slug, { accept: body.accept, maxBytes: body.maxBytes });
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugin-data' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'files');
        if (!slug) throw new Error('缺少 slug');
        sendJSON(res, 200, { ok: true, result: opts.pluginData.run(slug, String(body.op || ''), body) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/audio/fft' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'audio.fft');
        const action = String(body.action || '');
        if (['start', 'read', 'stop'].indexOf(action) < 0) throw new Error('unknown action: ' + action);
        const result = await opts.audioFft(action, body.params || {}, { slug: slug || '' });
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/audio/fft/status' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.audioFftStatus() }); return; }
    if (route === '/api/audio/stream' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'audio.stream');
        const action = String(body.action || '');
        if (['start', 'stop', 'read', 'peek'].indexOf(action) < 0) throw new Error('unknown action: ' + action);
        const result = await opts.audioStream(action, body.params || {}, { slug: slug || '' });
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/audio/stream/status' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.audioStreamStatus() }); return; }
    if (route === '/api/audio/fft/stream' && req.method === 'GET') {
      try {
        if (url.searchParams.get('token') !== token) throw new Error('forbidden');
        const cap = opts.resolveCapability(url.searchParams.get('capability') || '');
        if (!cap) throw new Error('无效的插件能力票据');
        opts.requirePermission(cap.slug, 'audio.fft');
        const streamIdRaw = url.searchParams.get('streamId') || '';
        const streamId = Number(streamIdRaw);
        if (!streamIdRaw || !Number.isFinite(streamId)) throw new Error('缺少或无效的 streamId');
        // 多订阅：每个 streamId 只能由所属插件（capability slug）订阅；未启动或不属于该插件时拒绝。
        const pre = await opts.audioFft('read', { streamId: streamId }, { slug: cap.slug });
        if (!pre || pre.available === false) throw new Error((pre && pre.error) || 'audio.fft 未启动');
        res.writeHead(200, Object.assign({}, CORS, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          'connection': 'keep-alive',
          'x-accel-buffering': 'no'
        }));
        res.write(': connected\n\n');
        const targetInterval = Math.max(5, Math.floor(1000 / Math.max(1, Number(pre.fps) || 20)));
        const minInterval = Math.max(5, targetInterval - 4);
        let closed = false;
        let timer = null;
        let lastFrameKey = '';
        let lastSentAt = 0;
        let lastErrorKey = '';
        const stop = function () { closed = true; if (timer) { clearTimeout(timer); timer = null; } };
        const schedule = function (ms) { if (!closed) timer = setTimeout(send, Math.max(1, ms)); };
        const writeData = function (obj) { try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { stop(); } };
        const send = function () {
          if (closed) return;
          timer = null;
          Promise.resolve(opts.audioFft('read', { streamId: streamId }, { slug: cap.slug })).then(function (result) {
            if (closed) return;
            const now = Date.now();
            if (!result || result.available === false) {
              const errText = String((result && result.error) || 'audio.fft 不可用');
              const key = 'err:' + errText;
              if (key !== lastErrorKey) {
                lastErrorKey = key;
                lastFrameKey = '';
                writeData({ available: false, error: errText, streamId: streamId, sentAt: now });
              }
              // 订阅已不存在/不属于该插件：发送终态错误后结束 SSE，避免空转定时器。
              if (/订阅不存在|不属于当前插件|未订阅/.test(errText)) {
                try { res.end(); } catch (e) {}
                stop();
                return;
              }
              schedule(25);
              return;
            }
            lastErrorKey = '';
            // 新 helper 带采集侧 seq；旧 helper 退回 at。同一帧不重复推送。
            const hasSeq = result.seq != null && Number.isFinite(Number(result.seq));
            const frameKey = hasSeq ? ('s:' + Number(result.seq)) : ('a:' + (result.at != null ? result.at : now));
            if (frameKey === lastFrameKey) { schedule(4); return; }
            const due = lastSentAt ? lastSentAt + minInterval : 0;
            if (now < due) { schedule(due - now); return; }
            lastFrameKey = frameKey;
            lastSentAt = now;
            writeData(Object.assign({}, result, { sentAt: now }));
            schedule(Math.max(1, targetInterval - Math.max(0, Date.now() - now)));
          }).catch(function (e) {
            if (closed) return;
            writeData({ available: false, error: String((e && e.message) || e), streamId: streamId });
            schedule(25);
          });
        };
        req.on('close', stop);
        send();
      } catch (e) {
        sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) });
      }
      return;
    }
    if (route === '/api/audio/stream/events' && req.method === 'GET') {
      try {
        if (url.searchParams.get('token') !== token) throw new Error('forbidden');
        const cap = opts.resolveCapability(url.searchParams.get('capability') || '');
        if (!cap) throw new Error('无效的插件能力票据');
        opts.requirePermission(cap.slug, 'audio.stream');
        const streamIdRaw = url.searchParams.get('streamId') || '';
        const streamId = Number(streamIdRaw);
        if (!streamIdRaw || !Number.isFinite(streamId)) throw new Error('缺少或无效的 streamId');
        const pre = await opts.audioStream('peek', { streamId: streamId }, { slug: cap.slug });
        if (!pre || pre.available === false) throw new Error((pre && pre.error) || 'audio.stream 未启动');
        res.writeHead(200, Object.assign({}, CORS, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          'connection': 'keep-alive',
          'x-accel-buffering': 'no'
        }));
        res.write(': connected\n\n');
        const pollMs = Math.max(4, Math.min(20, Math.floor((Number(pre.chunkMs) || 40) / 4)));
        let closed = false;
        let timer = null;
        let lastErrorKey = '';
        const stop = function () { closed = true; if (timer) { clearTimeout(timer); timer = null; } };
        const schedule = function (ms) { if (!closed) timer = setTimeout(send, Math.max(1, ms)); };
        const writeData = function (obj) { try { res.write('data: ' + JSON.stringify(obj) + '\n\n'); } catch (e) { stop(); } };
        const send = function () {
          if (closed) return;
          timer = null;
          Promise.resolve(opts.audioStream('read', { streamId: streamId }, { slug: cap.slug })).then(function (result) {
            if (closed) return;
            const now = Date.now();
            if (!result || result.available === false) {
              const errText = String((result && result.error) || 'audio.stream 不可用');
              const key = 'err:' + errText;
              if (key !== lastErrorKey) { lastErrorKey = key; writeData({ available: false, error: errText, streamId: streamId, sentAt: now }); }
              if (/订阅不存在|不属于当前插件|未启动/.test(errText)) { try { res.end(); } catch (e) {} stop(); return; }
              schedule(25);
              return;
            }
            lastErrorKey = '';
            if (result.pending) { schedule(pollMs); return; }
            writeData({ available: true, seq: result.seq, at: result.at, sentAt: now, streamId: streamId, channels: result.channels, sampleRate: result.sampleRate, frames: result.frames, pcm: result.pcm });
            schedule(pollMs);
          }).catch(function (e) {
            if (closed) return;
            writeData({ available: false, error: String((e && e.message) || e), streamId: streamId });
            schedule(25);
          });
        };
        req.on('close', stop);
        send();
      } catch (e) {
        sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) });
      }
      return;
    }
    if (route === '/api/plugin/market-sources' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'market.sources');
        if (!slug) throw new Error('缺少 slug');
        sendJSON(res, 200, { ok: true, result: await opts.pluginMarketSource(slug, body) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugins/inspect-local' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const buf = Buffer.from(String(body.fileBase64 || ''), 'base64');
        if (!buf.length) throw new Error('空文件');
        sendJSON(res, 200, { ok: true, result: opts.inspectLocalPlugin(buf, String(body.filename || '')) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/sources' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.getMarketSources() }); return; }
    if (route === '/api/market/sources' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        let result;
        if (body.action === 'remove') result = opts.removeMarketSource(body.id);
        else result = await opts.addMarketSource(body.baseUrl, body.name);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/index') {
      try {
        const result = await opts.marketIndex(url.searchParams.get('source') || '', url.searchParams.get('refresh') === '1');
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/plan') {
      try { sendJSON(res, 200, { ok: true, result: await opts.marketPlan(url.searchParams.get('slug') || '', url.searchParams.get('source') || '') }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/updates') {
      try { sendJSON(res, 200, { ok: true, result: await opts.marketUpdates(url.searchParams.get('source') || '') }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/preview' && req.method === 'GET') {
      try {
        const result = await opts.marketPreview(url.searchParams.get('source') || '', url.searchParams.get('path') || '');
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugin-storage/cleanup' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, await opts.cleanupPluginStorage(String(body.slug || '')));
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/install' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: await opts.marketInstall(String(body.slug || ''), body.source || '') });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/uninstall' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: await opts.marketUninstall(String(body.slug || ''), body) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/market/rollback' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: opts.marketRollback(String(body.slug || '')) });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/net/fetch' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'net.fetch');
        if (body && (body.savePath || body.allowSavePath)) throw new Error('savePath 不允许由插件指定');
        const result = await opts.netFetch(body);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/local/fetch' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const cap = requestCapability(req, opts);
        if (!cap) throw new Error('local.net 需要 v2 插件能力票据');
        if (body && body.slug && String(body.slug) !== cap.slug) throw new Error('插件能力票据与 slug 不匹配');
        opts.requirePermission(cap.slug, 'local.net');
        if (body && (body.savePath || body.allowSavePath)) throw new Error('savePath 不允许由插件指定');
        const result = await opts.localNetFetch(body);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/secrets/list') {
      try {
        const slug = requireSlugPermission(req, opts, { slug: url.searchParams.get('slug') || '' }, 'secrets');
        const prefix = secretListPrefixFor(slug, url.searchParams.get('prefix') || '');
        let keys = opts.listSecrets(prefix);
        if (slug) keys = (keys || []).filter(function (k) { return String(k).indexOf(secretPrefixFor(slug)) === 0; });
        sendJSON(res, 200, { ok: true, keys: keys, result: { keys: keys } });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/secrets/get' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'secrets');
        const key = assertSecretKeyInNamespace(slug, body.key);
        const value = opts.getSecret(key);
        sendJSON(res, 200, { ok: true, value: value === undefined ? null : value, result: { value: value === undefined ? null : value } });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/secrets/set' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'secrets');
        const key = assertSecretKeyInNamespace(slug, body.key);
        const saved = opts.setSecret(key, body.value);
        sendJSON(res, 200, { ok: true, saved: saved, result: { ok: saved, saved: saved } });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/secrets/remove' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'secrets');
        const key = assertSecretKeyInNamespace(slug, body.key);
        const removed = opts.removeSecret(key);
        sendJSON(res, 200, { ok: true, removed: removed, result: { ok: removed, removed: removed } });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/plugin-config' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!body.slug) { sendJSON(res, 200, { ok: false, error: 'missing slug' }); return; }
        const cap = requestCapability(req, opts);
        if (cap && String(body.slug) !== cap.slug) throw new Error('插件能力票据与 slug 不匹配');
        const saved = await opts.setPluginConfig(String(body.slug), body.config || {}, !!body.notify);
        sendJSON(res, 200, { ok: true, config: saved });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/runtime/actions') { sendJSON(res, 200, { ok: true, actions: opts.takeRuntimeActions() }); return; }
    if (route === '/api/runtime/actions/stream' && req.method === 'GET') {
      try {
        if (url.searchParams.get('token') !== token) { sendJSON(res, 403, { ok: false, error: 'forbidden' }); return; }
        res.writeHead(200, Object.assign({}, CORS, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          'connection': 'keep-alive',
          'x-accel-buffering': 'no'
        }));
        res.write(': connected\n\n');
        let closed = false;
        const timer = setInterval(function () {
          if (closed) return;
          try {
            const actions = opts.takeRuntimeActions();
            if (actions && actions.length) res.write('data: ' + JSON.stringify({ actions: actions }) + '\n\n');
          } catch (e) {}
        }, 150);
        const cleanup = function () { if (closed) return; closed = true; clearInterval(timer); };
        req.on('close', cleanup);
        req.on('aborted', cleanup);
      } catch (e) { try { res.end(); } catch (e2) {} }
      return;
    }
    if (route === '/api/runtime/config-page' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.slug) { sendJSON(res, 200, { ok: false, error: 'missing slug' }); return; }
      const n = opts.pushRuntimeAction({ type: 'config-page', slug: String(body.slug) });
      sendJSON(res, 200, { ok: true, queued: n });
      return;
    }
    if (route === '/api/runtime/plugin-status' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (opts.setPluginRuntimeStatus) opts.setPluginRuntimeStatus(body);
        sendJSON(res, 200, { ok: true });
      } catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/runtime/recover' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, opts.recoverRuntime())); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/runtime/reload-reason' && req.method === 'GET') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, opts.getPageReloadReason())); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/runtime/reload' && req.method === 'POST') {
      try { const result = await opts.reloadPage(); sendJSON(res, 200, Object.assign({ ok: true }, result)); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/manager/presence' && req.method === 'POST') {
      try { if (typeof opts.noteManagerPresence === 'function') opts.noteManagerPresence(); sendJSON(res, 200, { ok: true }); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    if (route === '/api/manager/open' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, await opts.openManager())); }
      catch (e) { sendRouteError(res, e); }
      return;
    }
    try {
      if (route === '/api/diagnostics') { sendJSON(res, 200, Object.assign({ ok: true }, opts.getDiagnostics())); return; }
    if (route === '/api/context') { sendJSON(res, 200, opts.getContext()); return; }
      if (route === '/api/snapshot') {
      try { sendJSON(res, 200, typeof opts.getSnapshot === 'function' ? opts.getSnapshot() : { ok: true, context: opts.getContext(), plugins: opts.getPlugins(), hijacks: opts.getHijackStatus() }); }
      catch (e) { sendJSON(res, 500, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
      if (route === '/api/open-orpheus/overview' && req.method === 'GET') {
        try {
          const provider = opts.getOpenOrpheusOverview;
          sendJSON(res, 200, typeof provider === 'function' ? await provider() : { ok: true, available: false, reason: 'provider-not-configured', message: 'Open Orpheus 宿主提供器未配置' });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/open-folder' && req.method === 'POST') {
        try {
          if (typeof opts.openOpenOrpheusFolder !== 'function') throw new Error('Open Orpheus 目录打开器未配置');
          const body = await readBody(req);
          sendJSON(res, 200, { ok: true, result: await opts.openOpenOrpheusFolder(String(body.kind || '')) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/adapter/latest' && req.method === 'GET') {
        try {
          if (typeof opts.getOpenOrpheusAdapterLatest !== 'function') throw new Error('Open Orpheus 兼容层版本查询未配置');
          sendJSON(res, 200, { ok: true, result: await opts.getOpenOrpheusAdapterLatest(url.searchParams.get('refresh') === '1') });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/adapter/inspect-local-binary' && req.method === 'POST') {
        try {
          if (typeof opts.inspectOpenOrpheusAdapter !== 'function') throw new Error('Open Orpheus 兼容层检查器未配置');
          const buf = await readRawBody(req, 32 * 1024 * 1024);
          if (!buf.length) throw new Error('空文件');
          sendJSON(res, 200, { ok: true, result: await opts.inspectOpenOrpheusAdapter(buf, url.searchParams.get('filename') || '') });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/adapter/install-local-binary' && req.method === 'POST') {
        try {
          if (typeof opts.installOpenOrpheusAdapter !== 'function') throw new Error('Open Orpheus 兼容层安装器未配置');
          const buf = await readRawBody(req, 32 * 1024 * 1024);
          if (!buf.length) throw new Error('空文件');
          sendJSON(res, 200, { ok: true, result: await opts.installOpenOrpheusAdapter(buf, url.searchParams.get('filename') || '') });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/adapter/install-release' && req.method === 'POST') {
        try {
          if (typeof opts.installOpenOrpheusAdapterRelease !== 'function') throw new Error('Open Orpheus 兼容层发布安装器未配置');
          const body = await readBody(req);
          sendJSON(res, 200, { ok: true, result: await opts.installOpenOrpheusAdapterRelease(String(body.tagName || '')) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/adapter/uninstall' && req.method === 'POST') {
        try {
          if (typeof opts.uninstallOpenOrpheusAdapter !== 'function') throw new Error('Open Orpheus 兼容层卸载器未配置');
          sendJSON(res, 200, { ok: true, result: await opts.uninstallOpenOrpheusAdapter() });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/snapshot' && req.method === 'GET') {
        try {
          if (typeof opts.getOpenOrpheusSnapshot !== 'function') throw new Error('Open Orpheus 快照提供器未配置');
          sendJSON(res, 200, await opts.getOpenOrpheusSnapshot());
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/plugins/inspect-local-binary' && req.method === 'POST') {
        try {
          if (typeof opts.inspectOpenOrpheusPlugin !== 'function') throw new Error('Open Orpheus 安装校验器未配置');
          const buf = await readRawBody(req, 64 * 1024 * 1024);
          if (!buf.length) throw new Error('空文件');
          const filename = url.searchParams.get('filename') || '';
          sendJSON(res, 200, { ok: true, result: await opts.inspectOpenOrpheusPlugin(buf, filename) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/plugins/install-local-binary' && req.method === 'POST') {
        try {
          if (typeof opts.installOpenOrpheusPlugin !== 'function') throw new Error('Open Orpheus 安装器未配置');
          const buf = await readRawBody(req, 64 * 1024 * 1024);
          if (!buf.length) throw new Error('空文件');
          const filename = url.searchParams.get('filename') || '';
          sendJSON(res, 200, { ok: true, result: await opts.installOpenOrpheusPlugin(buf, filename) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/plugins/uninstall' && req.method === 'POST') {
        try {
          if (typeof opts.uninstallOpenOrpheusPlugin !== 'function') throw new Error('Open Orpheus 卸载器未配置');
          const body = await readBody(req);
          sendJSON(res, 200, { ok: true, result: await opts.uninstallOpenOrpheusPlugin(String(body.slug || ''), { keepData: body.keepData === true }) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/market/plan' && req.method === 'GET') {
        try {
          if (typeof opts.planOpenOrpheusMarket !== 'function') throw new Error('Open Orpheus 市场计划器未配置');
          sendJSON(res, 200, { ok: true, result: await opts.planOpenOrpheusMarket(url.searchParams.get('slug') || '', url.searchParams.get('source') || '') });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/market/install' && req.method === 'POST') {
        try {
          if (typeof opts.installOpenOrpheusMarket !== 'function') throw new Error('Open Orpheus 市场安装器未配置');
          const body = await readBody(req);
          sendJSON(res, 200, { ok: true, result: await opts.installOpenOrpheusMarket(String(body.slug || ''), body.source || '') });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/open-orpheus/action' && req.method === 'POST') {
        try {
          if (typeof opts.runOpenOrpheusAction !== 'function') throw new Error('Open Orpheus 控制通道未配置');
          const body = await readBody(req);
          sendJSON(res, 200, { ok: true, result: await opts.runOpenOrpheusAction(body || {}) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/plugins') { sendJSON(res, 200, opts.getPlugins()); return; }
      if (route === '/api/plugins/changelog') {
        try {
          const slug = String(url.searchParams.get('slug') || '');
          const result = slug && typeof opts.getPluginChangelog === 'function' ? opts.getPluginChangelog(slug) : null;
          sendJSON(res, 200, { ok: true, result: result || null });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/plugin-source') {
        const slug = url.searchParams.get('slug') || '';
        const file = url.searchParams.get('file') || '';
        try { if (opts.ensurePluginFiles) await opts.ensurePluginFiles(slug); } catch (e) {}
        const asset = opts.getPluginSource(slug, file);
        if (!asset) sendJSON(res, 200, { ok: false, error: 'plugin file not found' });
        else sendJSON(res, 200, Object.assign({ ok: true }, asset));
        return;
      }
      if (route === '/api/app/info') { sendJSON(res, 200, { ok: true, info: opts.getAppInfo() }); return; }
      if (route === '/api/app/announcements' && req.method === 'GET') {
        try {
          if (typeof opts.getAnnouncements !== 'function') throw new Error('公告服务未初始化');
          sendJSON(res, 200, { ok: true, result: await opts.getAnnouncements(url.searchParams.get('refresh') === '1') });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/announcements/seen' && req.method === 'POST') {
        try {
          if (typeof opts.markAnnouncementsSeen !== 'function') throw new Error('公告服务未初始化');
          const body = await readBody(req);
          const ids = Array.isArray(body.ids) ? body.ids : null;
          if (!ids || ids.length > 100 || ids.some((x) => typeof x !== 'string' || x.length > 120)) {
            sendJSON(res, 400, { ok: false, error: 'invalid announcement ids' });
            return;
          }
          sendJSON(res, 200, { ok: true, result: opts.markAnnouncementsSeen(ids) });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/fonts') {
        try { sendJSON(res, 200, { ok: true, result: await opts.getSystemFonts() }); }
        catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/licenses') { sendJSON(res, 200, { ok: true, result: opts.getAppLicenses() }); return; }
      if (route === '/api/update/download/status' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.getUpdateDownload() }); return; }
      if (route === '/api/update/download' && req.method === 'POST') {
        try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: await opts.startUpdateDownload(String(body.kind || '')) }); }
        catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/update/clear-error' && req.method === 'POST') { sendJSON(res, 200, { ok: true, result: opts.clearUpdateError() }); return; }
      if (route === '/api/update/state' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.getUpdateState() }); return; }
      if (route === '/api/update/apply' && req.method === 'POST') {
        try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: await opts.applyUpdate(String(body.kind || '')) }); }
        catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/update/download/cancel' && req.method === 'POST') { sendJSON(res, 200, { ok: true, result: opts.cancelUpdateDownload() }); return; }
      if (route === '/api/update/check' && req.method === 'GET') {
        try { sendJSON(res, 200, { ok: true, result: await opts.checkUpdate(url.searchParams.get('refresh') === '1') }); }
        catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/license') { const data = opts.getAppLicense(url.searchParams.get('id') || ''); sendJSON(res, 200, data ? { ok: true, result: data } : { ok: false, error: '未知许可证' }); return; }
      if (route === '/api/app/config') {
        const body = await readBody(req);
        if (body.op === 'write') {
          const writeResult = opts.fs.configWrite(String(body.key), body.value);
          if (opts.onConfigWrite) { try { opts.onConfigWrite(String(body.key), body.value); } catch (e) {} }
          sendJSON(res, 200, { ok: true, result: writeResult });
        }
        else { sendJSON(res, 200, { ok: true, result: opts.fs.configRead(String(body.key), body.def) }); }
        return;
      }

      if (route === '/api/shortcuts/recreate' && req.method === 'POST') {
        try {
          await readBody(req);
          const result = await opts.recreateShortcuts();
          sendJSON(res, 200, { ok: true, result: result });
        } catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/bootmask-image' && req.method === 'POST') {
        try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: opts.readBootMaskImage(String(body.path || '')) }); }
        catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/pick-bootmask-image' && req.method === 'POST') {
        try { sendJSON(res, 200, { ok: true, result: await opts.pickBootMaskImage() }); }
        catch (e) { sendRouteError(res, e); }
        return;
      }
      if (route === '/api/app/exec' && req.method === 'POST') {
        rejectV2CompatApi(req, opts);
        const body = await readBody(req);
        const ok = await opts.execAppCommand(body);
        sendJSON(res, 200, { ok: true, result: !!ok });
        return;
      }
      if (route === '/api/fs/writeFileBinary' && req.method === 'POST') {
        rejectV2CompatApi(req, opts);
        try {
          const filePath = url.searchParams.get('path') || '';
          const result = await opts.pluginFs.writeFileBinary(filePath, req, 768 * 1024 * 1024);
          sendJSON(res, 200, { ok: true, result: result });
        } catch (e) { sendJSON(res, 500, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (route.indexOf('/api/fs/') === 0) {
        rejectV2CompatApi(req, opts);
        const body = await readBody(req);
        const op = route.slice('/api/fs/'.length);
        const fsImpl = opts.pluginFs || opts.fs;
        const map = {
          readDir: () => fsImpl.readDir(body.path),
          watchSnapshot: () => fsImpl.snapshotDir(body.path),
          readFileText: () => fsImpl.readFileText(body.path),
          writeFileText: () => fsImpl.writeFileText(body.path, body.content),
          readFileBase64: () => fsImpl.readFileBase64(body.path),
          writeFileBase64: () => fsImpl.writeFileBase64(body.path, body.base64),
          rename: () => fsImpl.rename(body.path, body.dest),
          exists: () => fsImpl.exists(body.path),
          mkdir: () => fsImpl.mkdir(body.path),
          remove: () => fsImpl.remove(body.path),
          unzip: () => fsImpl.unzip(body.zip || body.path, body.dest)
        };
        if (!map[op]) { sendJSON(res, 404, { ok: false, error: 'unknown fs op: ' + op }); return; }
        sendJSON(res, 200, { ok: true, result: map[op]() });
        return;
      }
      sendJSON(res, 404, { ok: false, error: 'not found' });
    } catch (e) {
      sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) });
    }
  }
  const server = http.createServer(function (req, res) {
    // 兜底：任何 async 路由抛出/拒绝（如 readBody 在断连或超限时 reject）都不能变成
    // unhandled rejection 杀掉 host；统一转成路由错误响应。
    handleRequest(req, res).catch(function (e) { sendRouteError(res, e); });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ port: server.address().port, close: () => server.close() });
    });
  });
}
