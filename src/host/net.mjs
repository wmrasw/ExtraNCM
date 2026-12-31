// host 受控网络代理：只允许 https + 公网目标，带超时/大小/重定向限制
import { promises as dns } from 'node:dns';
import { isIP } from 'node:net';
import { request as httpRequest } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { createWriteStream, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { finished } from 'node:stream/promises';

const BLOCKED_HOST_RE = /^(localhost|.*\.local|.*\.internal|.*\.lan)$/i;
const LOCAL_HOST_RE = /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan)$/i;

function parseIpv4(ip) {
  const parts = String(ip).split('.');
  if (parts.length !== 4) return null;
  const nums = parts.map((x) => (/^\d{1,3}$/.test(x) ? Number(x) : NaN));
  if (nums.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return null;
  return nums;
}

function ipv4IsPrivate(p) {
  if (p[0] === 10) return true;
  if (p[0] === 127) return true;
  if (p[0] === 0) return true;
  if (p[0] === 169 && p[1] === 254) return true;
  if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
  if (p[0] === 192 && p[1] === 168) return true;
  if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
  if (p[0] === 192 && p[1] === 0 && p[2] === 0) return true;
  if (p[0] === 192 && p[1] === 0 && p[2] === 2) return true;
  // 注意：198.18.0.0/15 虽为基准测试保留段，但 Clash 等 fake-IP/TUN 代理常用；放行以免更新检查/市场在代理环境被误杀（1.0.5 回归，1.0.6 恢复）。
  if (p[0] === 198 && p[1] === 51 && p[2] === 100) return true;
  if (p[0] === 203 && p[1] === 0 && p[2] === 113) return true;
  if (p[0] === 192 && p[1] === 88 && p[2] === 99) return true;
  if (p[0] >= 224) return true; // multicast 224/4 + reserved 240/4 + broadcast
  return false;
}

function isPrivateIpv4(ip) {
  const p = parseIpv4(ip);
  if (!p) return true;
  return ipv4IsPrivate(p);
}

// 返回 IPv6 的 16 字节数组；不是合法 IPv6 时返回 null。
function ipv6Bytes(ip) {
  let s = String(ip).toLowerCase();
  const zone = s.indexOf('%');
  if (zone >= 0) s = s.slice(0, zone);
  if (!s) return null;
  if (s.indexOf('.') >= 0) {
    const i = s.lastIndexOf(':');
    if (i < 0) return null;
    const v4 = parseIpv4(s.slice(i + 1));
    if (!v4) return null;
    s = s.slice(0, i + 1) + ((v4[0] << 8) | v4[1]).toString(16) + ':' + ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = s.split('::');
  if (halves.length > 2) return null;
  let groups;
  if (halves.length === 2) {
    const left = halves[0] ? halves[0].split(':') : [];
    const right = halves[1] ? halves[1].split(':') : [];
    const missing = 8 - left.length - right.length;
    if (missing < 1) return null;
    groups = left.concat(new Array(missing).fill('0'), right);
  } else {
    groups = s.split(':');
    if (groups.length !== 8) return null;
  }
  if (groups.length !== 8) return null;
  const bytes = [];
  for (const g of groups) {
    if (!/^[0-9a-f]{1,4}$/.test(g)) return null;
    const n = parseInt(g, 16);
    bytes.push((n >> 8) & 0xff, n & 0xff);
  }
  return bytes;
}

function embeddedIpv4(bytes, start) {
  return [bytes[start], bytes[start + 1], bytes[start + 2], bytes[start + 3]];
}

function isPrivateIpv6(ip) {
  const b = ipv6Bytes(ip);
  if (!b) return true;
  // ::/128 unspecified、::1/128 loopback（也按内嵌 IPv4 0.0.0.0/8、127.0.0.0/8 规则拒绝）
  if (b.slice(0, 12).every((x) => x === 0)) return ipv4IsPrivate(embeddedIpv4(b, 12));
  // ff00::/8 multicast
  if (b[0] === 0xff) return true;
  // fc00::/7 ULA
  if ((b[0] & 0xfe) === 0xfc) return true;
  // fe80::/10 link-local
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0x80) return true;
  // fec0::/10 deprecated site-local
  if (b[0] === 0xfe && (b[1] & 0xc0) === 0xc0) return true;
  // ::ffff:0:0/96 IPv4-mapped：展开后按 IPv4 私网规则判断
  if (b.slice(0, 10).every((x) => x === 0) && b[10] === 0xff && b[11] === 0xff) {
    return ipv4IsPrivate(embeddedIpv4(b, 12));
  }
  // 2002::/16 6to4：内嵌 IPv4 在 [2..5]
  if (b[0] === 0x20 && b[1] === 0x02) return ipv4IsPrivate(embeddedIpv4(b, 2));
  // 64:ff9b::/96 NAT64 well-known：内嵌 IPv4 在 [12..15]
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && b.slice(4, 12).every((x) => x === 0)) {
    return ipv4IsPrivate(embeddedIpv4(b, 12));
  }
  // 64:ff9b:1::/48 local-use NAT64 与 2001::/32 Teredo：无正常公网服务场景，直接拒绝
  if (b[0] === 0x00 && b[1] === 0x64 && b[2] === 0xff && b[3] === 0x9b && b[4] === 0x00 && b[5] === 0x01) return true;
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x00 && b[3] === 0x00) return true;
  // 2001:db8::/32 documentation、100::/64 discard-only
  if (b[0] === 0x20 && b[1] === 0x01 && b[2] === 0x0d && b[3] === 0xb8) return true;
  if (b[0] === 0x01 && b[1] === 0x00 && b.slice(2, 8).every((x) => x === 0)) return true;
  return false;
}

function normalizeHost(hostname) {
  let h = String(hostname || '').trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  const zone = h.indexOf('%');
  if (zone >= 0) h = h.slice(0, zone);
  return h;
}

function isPrivateIp(ip) {
  const h = normalizeHost(ip);
  const kind = isIP(h);
  if (kind === 4) return isPrivateIpv4(h);
  if (kind === 6) return isPrivateIpv6(h);
  return true;
}

export function validateTargetUrl(input) {
  let url;
  try { url = new URL(String(input || '')); } catch { return { ok: false, error: 'invalid url' }; }
  if (url.protocol !== 'https:') return { ok: false, error: 'only https allowed' };
  if (url.username || url.password) return { ok: false, error: 'credentials in url not allowed' };
  const host = normalizeHost(url.hostname);
  const hostForBlock = host.replace(/\.$/, '');
  if (!host || BLOCKED_HOST_RE.test(hostForBlock)) return { ok: false, error: 'host not allowed' };
  const kind = isIP(host);
  if (kind === 4 && isPrivateIpv4(host)) return { ok: false, error: 'private ip not allowed' };
  if (kind === 6 && isPrivateIpv6(host)) return { ok: false, error: 'private ip not allowed' };
  return { ok: true, url };
}


// local.net：允许 v2 插件通过受控代理访问本机/局域网 HTTP(S) 服务（声明式权限，不做逐主机白名单）。
// 只接受私网/回环/链路本地目标；公网目标仍走 ctx.http.fetch + net.fetch。
export function validateLocalTargetUrl(input) {
  let url;
  try { url = new URL(String(input || '')); } catch { return { ok: false, error: 'invalid url' }; }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return { ok: false, error: 'only http/https allowed' };
  if (url.username || url.password) return { ok: false, error: 'credentials in url not allowed' };
  const host = normalizeHost(url.hostname);
  if (!host) return { ok: false, error: 'host not allowed' };
  const kind = isIP(host);
  if (kind === 4) return isPrivateIpv4(host) ? { ok: true, url } : { ok: false, error: 'not a local/private address' };
  if (kind === 6) return isPrivateIpv6(host) ? { ok: true, url } : { ok: false, error: 'not a local/private address' };
  return { ok: true, url }; // 域名由 assertLocalHost 检查最终解析结果
}

function makePinnedLookup(addresses) {
  return function pinnedLookup(hostname, options, callback) {
    let opts = options;
    if (typeof opts === 'function') { callback = opts; opts = {}; }
    if (typeof opts === 'number') opts = { family: opts };
    opts = opts || {};
    const family = Number(opts.family) || 0;
    const candidates = addresses.filter(function (a) { return !family || a.family === family; });
    if (!candidates.length) {
      const err = new Error('getaddrinfo ENOTFOUND ' + String(hostname || ''));
      err.code = 'ENOTFOUND';
      process.nextTick(function () { callback(err); });
      return;
    }
    if (opts.all === true) {
      const list = candidates.map(function (a) { return { address: a.address, family: a.family }; });
      process.nextTick(function () { callback(null, list); });
      return;
    }
    const pick = candidates[0];
    process.nextTick(function () { callback(null, pick.address, pick.family); });
  };
}

// 解析并校验目标主机，返回固定使用已校验地址的 lookup，供后续连接直接使用；
// 避免“校验时解析到公网地址、连接时重解析到内网地址”的 DNS rebinding TOCTOU。
export async function resolvePinnedHost(hostname, options = {}) {
  const localOnly = !!(options && options.localOnly);
  const lookup = options && typeof options.lookup === 'function' ? options.lookup : dns.lookup;
  const host = normalizeHost(hostname);
  const kind = isIP(host);
  if (kind === 4) {
    if (localOnly) { if (!isPrivateIpv4(host)) throw new Error('not a local address'); return { literal: true, addresses: [], lookup: null }; }
    if (isPrivateIpv4(host)) throw new Error('private address not allowed');
    return { literal: true, addresses: [], lookup: null };
  }
  if (kind === 6) {
    if (localOnly) { if (!isPrivateIpv6(host)) throw new Error('not a local address'); return { literal: true, addresses: [], lookup: null }; }
    if (isPrivateIpv6(host)) throw new Error('private address not allowed');
    return { literal: true, addresses: [], lookup: null };
  }
  const bare = host.replace(/\.$/, '');
  let addrs = [];
  try { addrs = await lookup(bare, { all: true }); } catch (e) {
    if (localOnly && LOCAL_HOST_RE.test(bare)) return { literal: false, addresses: [], lookup: null };
    throw e;
  }
  if (!Array.isArray(addrs)) addrs = addrs ? [addrs] : [];
  if (!addrs.length) {
    if (localOnly && LOCAL_HOST_RE.test(bare)) return { literal: false, addresses: [], lookup: null };
    throw new Error('dns lookup failed');
  }
  const pinned = [];
  for (const a of addrs) {
    const address = String(a && a.address || '');
    const family = isIP(address);
    if (!family) throw new Error(localOnly ? 'not a local address' : 'private address not allowed');
    if (localOnly ? !isPrivateIp(address) : isPrivateIp(address)) {
      throw new Error(localOnly ? 'not a local address' : 'private address not allowed');
    }
    pinned.push({ address, family });
  }
  if (!pinned.length) throw new Error(localOnly ? 'not a local address' : 'private address not allowed');
  return { literal: false, addresses: pinned, lookup: makePinnedLookup(pinned) };
}

export async function assertLocalHost(hostname) {
  await resolvePinnedHost(hostname, { localOnly: true });
}

export async function assertPublicHost(hostname) {
  await resolvePinnedHost(hostname, { localOnly: false });
}

export function createLocalNetProxy(opts) { return createNetProxy(Object.assign({}, opts || {}, { localOnly: true })); }

function headerValue(headers, name) {
  const v = headers ? headers[name] : '';
  return Array.isArray(v) ? v.join(', ') : String(v || '');
}

function requestOnce(urlObj, options, body) {
  return new Promise(function (resolve, reject) {
    const requestFn = urlObj.protocol === 'https:' ? httpsRequest : httpRequest;
    let req;
    try { req = requestFn(urlObj, options); } catch (e) { reject(e); return; }
    let responded = false;
    req.on('error', function (err) { if (!responded) reject(err); });
    req.once('response', function (res) { responded = true; resolve({ req: req, res: res }); });
    if (body != null) req.end(body); else req.end();
  });
}

export function createNetProxy(opts) {
  const localOnly = !!(opts && opts.localOnly);
  const timeoutMs = (opts && opts.timeoutMs) || 12000;
  const maxBytes = (opts && opts.maxBytes) || 2 * 1024 * 1024;
  const SAFE_HEADERS = ['content-type', 'authorization', 'accept', 'user-agent', 'x-api-key'];
  return async function netFetch(input) {
    const method = String((input && input.method) || 'GET').toUpperCase();
    if (['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].indexOf(method) < 0) throw new Error('method not allowed');
    let current = String((input && input.url) || '');
    for (let hop = 0; hop <= 3; hop++) {
      const v = localOnly ? validateLocalTargetUrl(current) : validateTargetUrl(current);
      if (!v.ok) throw new Error('blocked: ' + v.error);
      const pinned = localOnly ? await resolvePinnedHost(v.url.hostname, { localOnly: true }) : await resolvePinnedHost(v.url.hostname, { localOnly: false });
      const headers = {};
      const src = (input && input.headers) || {};
      Object.keys(src).forEach((k) => {
        if (SAFE_HEADERS.indexOf(k.toLowerCase()) >= 0) headers[k] = String(src[k]);
      });
      const reqTimeout = Math.min(Number((input && input.timeoutMs) || timeoutMs) || timeoutMs, 600000);
      const reqMaxBytes = Math.min(Number((input && input.maxBytes) || maxBytes) || maxBytes, 512 * 1024 * 1024);
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), reqTimeout);
      const reqOptions = { method: method, headers: headers, signal: controller.signal, agent: false };
      if (pinned && pinned.lookup) reqOptions.lookup = pinned.lookup;
      const body = (input && input.body) ? (typeof input.body === 'string' ? input.body : JSON.stringify(input.body)) : undefined;
      let res;
      try {
        const result = await requestOnce(v.url, reqOptions, body);
        res = result.res;
      } catch (e) { clearTimeout(timer); throw e; }
      const status = Number(res.statusCode) || 0;
      if ([301, 302, 303, 307, 308].indexOf(status) >= 0) {
        clearTimeout(timer);
        try { res.on('error', function () {}); res.resume(); } catch (e) {}
        const locRaw = res.headers && res.headers.location;
        const loc = Array.isArray(locRaw) ? locRaw[0] : locRaw;
        if (!loc) throw new Error('redirect without location');
        current = new URL(String(loc), v.url).toString();
        continue;
      }
      const savePath = input && input.allowSavePath === true ? input.savePath : null;
      const contentType = headerValue(res.headers, 'content-type');
      try {
        if (savePath) {
          const hash = createHash('sha256');
          const out = createWriteStream(savePath);
          let outError = null;
          out.on('error', function (err) { outError = err; try { res.destroy(err); } catch (e) {} });
          let total = 0;
          try {
            for await (const chunk of res) {
              if (outError) throw outError;
              const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
              total += buf.length;
              if (total > reqMaxBytes) throw new Error('response too large');
              hash.update(buf);
              if (!out.write(buf)) await new Promise((resolve, reject) => { out.once('drain', resolve); out.once('error', reject); });
            }
            if (outError) throw outError;
            out.end();
            await finished(out);
          } catch (e) {
            try { res.destroy(); } catch (e2) {}
            try { out.destroy(); } catch (e2) {}
            try { unlinkSync(savePath); } catch (e2) {}
            throw e;
          }
          return {
            ok: status >= 200 && status < 300,
            status: status,
            contentType: contentType,
            size: total,
            sha256: hash.digest('hex'),
            path: savePath,
            text: '',
            bodyBase64: null,
            json: null
          };
        }
        const chunks = [];
        let total = 0;
        for await (const chunk of res) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          total += buf.length;
          if (total > reqMaxBytes) { try { res.destroy(); } catch (e) {} throw new Error('response too large'); }
          chunks.push(buf);
        }
        const buf = Buffer.concat(chunks);
        const wantBase64 = input && input.responseType === 'base64';
        const text = wantBase64 ? '' : buf.toString('utf8');
        let json = null;
        try { json = JSON.parse(text); } catch (e) {}
        return {
          ok: status >= 200 && status < 300,
          status: status,
          contentType: contentType,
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
