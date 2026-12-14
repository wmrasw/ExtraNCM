// host 受控网络代理：只允许 https + 公网目标，带超时/大小/重定向限制
import { promises as dns } from 'node:dns';
import { createWriteStream, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { finished } from 'node:stream/promises';

const BLOCKED_HOST_RE = /^(localhost|.*\.local|.*\.internal|.*\.lan)$/i;

function isPrivateIpv4(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  if (p[0] === 10) return true;
  if (p[0] === 127) return true;
  if (p[0] === 0) return true;
  if (p[0] === 169 && p[1] === 254) return true;
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
  if (p[0] === 192 && p[1] === 168) return true;
  if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
  return false;
}

function isPrivateIpv6(ip) {
  const s = ip.toLowerCase();
  return s === '::1' || s === '::' || s.startsWith('fc') || s.startsWith('fd') || s.startsWith('fe8') || s.startsWith('fe9') || s.startsWith('fea') || s.startsWith('feb');
}

function isPrivateIp(ip) {
  return ip.indexOf(':') >= 0 ? isPrivateIpv6(ip) : isPrivateIpv4(ip);
}

export function validateTargetUrl(input) {
  let url;
  try { url = new URL(String(input || '')); } catch { return { ok: false, error: 'invalid url' }; }
  if (url.protocol !== 'https:') return { ok: false, error: 'only https allowed' };
  if (url.username || url.password) return { ok: false, error: 'credentials in url not allowed' };
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!host || BLOCKED_HOST_RE.test(host)) return { ok: false, error: 'host not allowed' };
  if (host === '0.0.0.0' || host === '::1' || host === '::') return { ok: false, error: 'host not allowed' };
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) && isPrivateIpv4(host)) return { ok: false, error: 'private ip not allowed' };
  return { ok: true, url };
}

export async function assertPublicHost(hostname) {
  const host = hostname.replace(/^\[|\]$/g, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(host) || host.indexOf(':') >= 0) return;
  const addrs = await dns.lookup(host, { all: true });
  if (!addrs.length) throw new Error('dns lookup failed');
  for (const a of addrs) { if (isPrivateIp(a.address)) throw new Error('private address not allowed'); }
}

export function createNetProxy(opts) {
  const timeoutMs = (opts && opts.timeoutMs) || 12000;
  const maxBytes = (opts && opts.maxBytes) || 2 * 1024 * 1024;
  const SAFE_HEADERS = ['content-type', 'authorization', 'accept', 'user-agent', 'x-api-key'];
  return async function netFetch(input) {
    const method = String((input && input.method) || 'GET').toUpperCase();
    if (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].indexOf(method) < 0) throw new Error('method not allowed');
    let current = String((input && input.url) || '');
    for (let hop = 0; hop <= 3; hop++) {
      const v = validateTargetUrl(current);
      if (!v.ok) throw new Error('blocked: ' + v.error);
      await assertPublicHost(v.url.hostname);
      const headers = {};
      const src = (input && input.headers) || {};
      Object.keys(src).forEach((k) => {
        if (SAFE_HEADERS.indexOf(k.toLowerCase()) >= 0) headers[k] = String(src[k]);
      });
      const reqTimeout = Math.min(Number((input && input.timeoutMs) || timeoutMs) || timeoutMs, 600000);
      const reqMaxBytes = Math.min(Number((input && input.maxBytes) || maxBytes) || maxBytes, 512 * 1024 * 1024);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), reqTimeout);
      let res;
      try {
        res = await fetch(v.url, {
          method: method,
          headers: headers,
          body: (input && input.body) ? (typeof input.body === 'string' ? input.body : JSON.stringify(input.body)) : undefined,
          redirect: 'manual',
          signal: controller.signal
        });
      } catch (e) { clearTimeout(timer); throw e; }
      if ([301, 302, 303, 307, 308].indexOf(res.status) >= 0) {
        clearTimeout(timer);
        const loc = res.headers.get('location');
        if (!loc) throw new Error('redirect without location');
        current = new URL(loc, v.url).toString();
        continue;
      }
      const savePath = input && input.allowSavePath === true ? input.savePath : null;
      try {
        if (savePath) {
          if (!res.body || !res.body.getReader) throw new Error('empty response');
          const reader = res.body.getReader();
          const hash = createHash('sha256');
          const out = createWriteStream(savePath);
          let total = 0;
          try {
            while (true) {
              const step = await reader.read();
              if (step.done) break;
              const chunk = Buffer.from(step.value);
              total += chunk.length;
              if (total > reqMaxBytes) { try { reader.cancel(); } catch (e) {} throw new Error('response too large'); }
              hash.update(chunk);
              if (!out.write(chunk)) await new Promise((resolve, reject) => { out.once('drain', resolve); out.once('error', reject); });
            }
            out.end();
            await finished(out);
          } catch (e) {
            try { reader.cancel(); } catch (e2) {}
            try { out.destroy(); } catch (e2) {}
            try { unlinkSync(savePath); } catch (e2) {}
            throw e;
          }
          return {
            ok: res.ok,
            status: res.status,
            contentType: res.headers.get('content-type') || '',
            size: total,
            sha256: hash.digest('hex'),
            path: savePath,
            text: '',
            bodyBase64: null,
            json: null
          };
        }
        const reader = res.body && res.body.getReader ? res.body.getReader() : null;
        const chunks = [];
        let total = 0;
        if (reader) {
          while (true) {
            const step = await reader.read();
            if (step.done) break;
            total += step.value.byteLength;
            if (total > reqMaxBytes) { try { reader.cancel(); } catch (e) {} throw new Error('response too large'); }
            chunks.push(Buffer.from(step.value));
          }
        }
        const buf = Buffer.concat(chunks);
        const wantBase64 = input && input.responseType === 'base64';
        const text = wantBase64 ? '' : buf.toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (e) {}
        return {
          ok: res.ok,
          status: res.status,
          contentType: res.headers.get('content-type') || '',
          size: buf.length,
          text: wantBase64 ? '' : text.slice(0, 200000),
          bodyBase64: wantBase64 ? buf.toString('base64') : null,
          json: wantBase64 ? null : json
        };
      } finally { clearTimeout(timer); }
    }
    throw new Error('too many redirects');
  };
}
