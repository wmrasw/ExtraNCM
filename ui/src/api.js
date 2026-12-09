const params = new URLSearchParams(location.search);
export const token = params.get('token') || '';

async function request(path, opts) {
  const r = await fetch(path, Object.assign({}, opts || {}, { headers: Object.assign({ 'x-extrancm-token': token }, (opts && opts.headers) || {}) }));
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export function apiGet(path) { return request(path); }

export function apiPost(path, body) {
  return request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body || {}) });
}
