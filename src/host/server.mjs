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
      try { req.destroy(); } catch (e) {}
      reject(err);
    }
    req.on('data', (chunk) => {
      if (done) return;
      size += chunk.length;
      if (size > limit) { fail(new Error('文件过大')); return; }
      chunks.push(chunk);
    });
    req.on('end', () => { if (done) return; done = true; resolve(Buffer.concat(chunks)); });
    req.on('error', fail);
  });
}

function readBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    // 本地安装/对齐包需要 base64 上传；256MB 覆盖 99MB 模型分片。
    req.on('data', (c) => { raw += c; if (raw.length > 256 * 1024 * 1024) req.destroy(); });
    req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch { resolve({}); } });
  });
}

export function startHost(opts) {
  const token = opts.token;
  const server = http.createServer(async (req, res) => {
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
    const queryTokenOk = route === '/api/audio/fft/stream' && req.method === 'GET' && url.searchParams.get('token') === token;
    if (route.indexOf('/api/') === 0 && !queryTokenOk && req.headers['x-extrancm-token'] !== token && req.headers['betterncm_api_key'] !== token) {
      sendJSON(res, 401, { ok: false, error: 'bad token' }); return;
    }
    if (typeof opts.noteActivity === 'function') { try { opts.noteActivity(); } catch (e) {} }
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
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/app/open-url' && req.method === 'POST') {
      try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: opts.openExternalUrl(String(body.url || '')) }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/logs/tail' && req.method === 'GET') {
      try {
        const lines = Math.max(1, Math.min(1000, Number(url.searchParams.get('lines')) || 300));
        sendJSON(res, 200, { ok: true, result: await opts.getLogsTail(lines) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/diagnostics/export' && req.method === 'POST') {
      try { sendJSON(res, 200, { ok: true, result: opts.exportDiagnostics() }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugins/inspect-local-binary' && req.method === 'POST') {
      try {
        const buf = await readRawBody(req, 768 * 1024 * 1024);
        if (!buf.length) throw new Error('空文件');
        const filename = url.searchParams.get('filename') || '';
        sendJSON(res, 200, { ok: true, result: opts.inspectLocalPlugin(buf, filename) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugins/install-local-binary' && req.method === 'POST') {
      try {
        const buf = await readRawBody(req, 768 * 1024 * 1024);
        if (!buf.length) throw new Error('空文件');
        const filename = url.searchParams.get('filename') || '';
        sendJSON(res, 200, { ok: true, result: await opts.installLocalPlugin(buf, filename) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugins/install-local' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const buf = Buffer.from(String(body.fileBase64 || ''), 'base64');
        if (!buf.length) throw new Error('空文件');
        sendJSON(res, 200, { ok: true, result: await opts.installLocalPlugin(buf, String(body.filename || '')) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/app/show-console' && req.method === 'POST') {
      try { sendJSON(res, 200, { ok: true, result: !!(await opts.showClientConsole()) }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/app/rounded-corner' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: await opts.setWindowRoundedCorner(!!body.enable) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/process/kill' && req.method === 'POST') {
      try {
        const cap = requestCapability(req, opts);
        if (!cap) throw new Error('process.kill 需要插件能力票据');
        opts.requirePermission(cap.slug, 'process.spawn');
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: { killed: opts.killPluginProcess(cap.slug, Number(body.pid) || 0) } });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/helper/status') { sendJSON(res, 200, Object.assign({ ok: true }, opts.getHelperStatus())); return; }
    if (route === '/api/helper/rpc' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'helper.overlay');
        const method = String(body.method || '');
        if (!method) { sendJSON(res, 200, { ok: false, error: 'missing method' }); return; }
        const result = await opts.helperCall(method, body.params || {});
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/client/path' && req.method === 'POST') {
      try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: opts.saveClientPath(body.path) }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/client/detect' && req.method === 'GET') {
      try { sendJSON(res, 200, { ok: true, result: opts.detectClientPath() }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/client/pick-path' && req.method === 'POST') {
      try { sendJSON(res, 200, { ok: true, result: await opts.pickClientPath() }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/client/status') { sendJSON(res, 200, Object.assign({ ok: true }, opts.getClientStatus())); return; }
    if (route === '/api/client/focus' && req.method === 'POST') { try { opts.focusClient(); sendJSON(res, 200, { ok: true }); } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); } return; }
    if (route === '/api/client/activate' && req.method === 'POST') { try { sendJSON(res, 200, Object.assign({ ok: true }, await opts.activateClient())); } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); } return; }
    if (route === '/api/client/start' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, await opts.launchClient())); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/client/stop' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, opts.stopClient())); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugin-data' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const slug = requireSlugPermission(req, opts, body, 'files');
        if (!slug) throw new Error('缺少 slug');
        sendJSON(res, 200, { ok: true, result: opts.pluginData.run(slug, String(body.op || ''), body) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/audio/fft' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'audio.fft');
        const action = String(body.action || '');
        if (['start', 'read', 'stop'].indexOf(action) < 0) throw new Error('unknown action: ' + action);
        const result = await opts.audioFft(action, body.params || {});
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/audio/fft/status' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.audioFftStatus() }); return; }
    if (route === '/api/audio/fft/stream' && req.method === 'GET') {
      try {
        if (url.searchParams.get('token') !== token) throw new Error('forbidden');
        const cap = opts.resolveCapability(url.searchParams.get('capability') || '');
        if (!cap) throw new Error('无效的插件能力票据');
        opts.requirePermission(cap.slug, 'audio.fft');
        res.writeHead(200, Object.assign({}, CORS, {
          'content-type': 'text/event-stream; charset=utf-8',
          'cache-control': 'no-cache, no-transform',
          'connection': 'keep-alive',
          'x-accel-buffering': 'no'
        }));
        res.write(': connected\n\n');
        let closed = false;
        let busy = false;
        const send = function () {
          if (closed || busy) return;
          busy = true;
          Promise.resolve(opts.audioFft('read', {})).then(function (result) {
            if (!closed) res.write('data: ' + JSON.stringify(Object.assign({}, result || {}, { sentAt: Date.now() })) + '\n\n');
          }).catch(function (e) {
            if (!closed) res.write('data: ' + JSON.stringify({ available: false, error: String((e && e.message) || e) }) + '\n\n');
          }).finally(function () { busy = false; });
        };
        const timer = setInterval(send, 25);
        send();
        req.on('close', function () { closed = true; clearInterval(timer); });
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
        sendJSON(res, 200, { ok: true, result: opts.pluginMarketSource(slug, body) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugins/inspect-local' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const buf = Buffer.from(String(body.fileBase64 || ''), 'base64');
        if (!buf.length) throw new Error('空文件');
        sendJSON(res, 200, { ok: true, result: opts.inspectLocalPlugin(buf, String(body.filename || '')) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/sources' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.getMarketSources() }); return; }
    if (route === '/api/market/sources' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        const result = body.action === 'remove' ? opts.removeMarketSource(body.id) : opts.addMarketSource(body.baseUrl, body.name);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/index') {
      try {
        const result = await opts.marketIndex(url.searchParams.get('source') || '', url.searchParams.get('refresh') === '1');
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/plan') {
      try { sendJSON(res, 200, { ok: true, result: await opts.marketPlan(url.searchParams.get('slug') || '', url.searchParams.get('source') || '') }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/updates') {
      try { sendJSON(res, 200, { ok: true, result: await opts.marketUpdates(url.searchParams.get('source') || '') }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/preview' && req.method === 'GET') {
      try {
        const result = await opts.marketPreview(url.searchParams.get('source') || '', url.searchParams.get('path') || '');
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugin-storage/cleanup' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, await opts.cleanupPluginStorage(String(body.slug || '')));
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/install' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: await opts.marketInstall(String(body.slug || ''), body.source || '') });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/uninstall' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: await opts.marketUninstall(String(body.slug || ''), body) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/market/rollback' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        sendJSON(res, 200, { ok: true, result: opts.marketRollback(String(body.slug || '')) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/net/fetch' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'net.fetch');
        if (body && (body.savePath || body.allowSavePath)) throw new Error('savePath 不允许由插件指定');
        const result = await opts.netFetch(body);
        sendJSON(res, 200, { ok: true, result: result });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/secrets/list') {
      try {
        requireSlugPermission(req, opts, { slug: url.searchParams.get('slug') || '' }, 'secrets');
        sendJSON(res, 200, { ok: true, keys: opts.listSecrets(url.searchParams.get('prefix') || '') });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/secrets/get' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'secrets');
        sendJSON(res, 200, { ok: true, value: opts.getSecret(body.key) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/secrets/set' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'secrets');
        sendJSON(res, 200, { ok: true, saved: opts.setSecret(body.key, body.value) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/secrets/remove' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        requireSlugPermission(req, opts, body, 'secrets');
        sendJSON(res, 200, { ok: true, removed: opts.removeSecret(body.key) });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/plugin-config' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!body.slug) { sendJSON(res, 200, { ok: false, error: 'missing slug' }); return; }
        const cap = requestCapability(req, opts);
        if (cap && String(body.slug) !== cap.slug) throw new Error('插件能力票据与 slug 不匹配');
        const saved = opts.setPluginConfig(String(body.slug), body.config || {}, !!body.notify);
        sendJSON(res, 200, { ok: true, config: saved });
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/runtime/actions') { sendJSON(res, 200, { ok: true, actions: opts.takeRuntimeActions() }); return; }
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
      } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/runtime/recover' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, opts.recoverRuntime())); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/runtime/reload-reason' && req.method === 'GET') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, opts.getPageReloadReason())); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/runtime/reload' && req.method === 'POST') {
      try { const result = await opts.reloadPage(); sendJSON(res, 200, Object.assign({ ok: true }, result)); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/manager/presence' && req.method === 'POST') {
      try { if (typeof opts.noteManagerPresence === 'function') opts.noteManagerPresence(); sendJSON(res, 200, { ok: true }); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
      return;
    }
    if (route === '/api/manager/open' && req.method === 'POST') {
      try { sendJSON(res, 200, Object.assign({ ok: true }, await opts.openManager())); }
      catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
      if (route === '/api/plugins') { sendJSON(res, 200, opts.getPlugins()); return; }
      if (route === '/api/plugins/changelog') {
        try {
          const slug = String(url.searchParams.get('slug') || '');
          const result = slug && typeof opts.getPluginChangelog === 'function' ? opts.getPluginChangelog(slug) : null;
          sendJSON(res, 200, { ok: true, result: result || null });
        } catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
      if (route === '/api/app/licenses') { sendJSON(res, 200, { ok: true, result: opts.getAppLicenses() }); return; }
      if (route === '/api/update/download/status' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.getUpdateDownload() }); return; }
      if (route === '/api/update/download' && req.method === 'POST') {
        try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: await opts.startUpdateDownload(String(body.kind || '')) }); }
        catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (route === '/api/update/clear-error' && req.method === 'POST') { sendJSON(res, 200, { ok: true, result: opts.clearUpdateError() }); return; }
      if (route === '/api/update/state' && req.method === 'GET') { sendJSON(res, 200, { ok: true, result: opts.getUpdateState() }); return; }
      if (route === '/api/update/apply' && req.method === 'POST') {
        try { const body = await readBody(req); sendJSON(res, 200, { ok: true, result: await opts.applyUpdate(String(body.kind || '')) }); }
        catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (route === '/api/update/download/cancel' && req.method === 'POST') { sendJSON(res, 200, { ok: true, result: opts.cancelUpdateDownload() }); return; }
      if (route === '/api/update/check' && req.method === 'GET') {
        try { sendJSON(res, 200, { ok: true, result: await opts.checkUpdate(url.searchParams.get('refresh') === '1') }); }
        catch (e) { sendJSON(res, 200, { ok: false, error: String((e && e.message) || e) }); }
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
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ port: server.address().port, close: () => server.close() });
    });
  });
}
