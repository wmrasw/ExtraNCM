export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let logSink = null;
export function setLogSink(fn) { logSink = typeof fn === 'function' ? fn : null; }
function logValue(v) {
  if (typeof v === 'string') return v;
  if (v instanceof Error) return v.stack || v.message || String(v);
  try { return JSON.stringify(v); } catch (e) { return String(v); }
}
export function log(...args) {
  const line = new Date().toISOString() + ' [extrancm] ' + args.map(logValue).join(' ');
  console.log(line);
  if (logSink) { try { logSink(line); } catch (e) {} }
}

export function nowIso() { return new Date().toISOString(); }

export async function httpJSON(url, timeoutMs = 2000) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const r = await fetch(url, { signal: ac.signal });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  } finally {
    clearTimeout(t);
  }
}
