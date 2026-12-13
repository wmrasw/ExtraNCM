const params = new URLSearchParams(location.search);
export const token = params.get('token') || '';

async function request(path, opts) {
  const options = Object.assign({}, opts || {});
  // 默认超时，避免旧管理器窗口指向已停止的 host 时刷新按钮永久转圈。
  const timeoutMs = Number(options.timeoutMs) || 15000;
  delete options.timeoutMs;
  let timer = null;
  let controller = null;
  if (timeoutMs > 0 && !options.signal) {
    controller = new AbortController();
    options.signal = controller.signal;
    timer = setTimeout(() => { try { controller.abort(); } catch (e) {} }, timeoutMs);
  }
  try {
    const r = await fetch(path, Object.assign({}, options, { headers: Object.assign({ 'x-extrancm-token': token }, (options && options.headers) || {}) }));
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  } catch (e) {
    if (e && e.name === 'AbortError') throw new Error('请求超时');
    throw e;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export function apiGet(path, opts) { return request(path, opts); }

export function apiPost(path, body, opts) {
  return request(path, Object.assign({}, opts || {}, { method: 'POST', headers: Object.assign({ 'content-type': 'application/json' }, (opts && opts.headers) || {}), body: JSON.stringify(body || {}) }));
}

export function apiPostBinary(path, body, opts) {
  return request(path, Object.assign({}, opts || {}, { method: 'POST', headers: Object.assign({ 'content-type': 'application/octet-stream' }, (opts && opts.headers) || {}), body: body, timeoutMs: (opts && opts.timeoutMs) || 300000 }));
}
