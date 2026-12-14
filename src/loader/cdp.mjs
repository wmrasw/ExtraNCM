import { sleep, httpJSON, log } from '../shared/util.mjs';

export async function findPageTarget(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const list = await httpJSON('http://127.0.0.1:' + port + '/json/list');
    if (Array.isArray(list)) {
      const page = list.find((t) => {
        const u = String((t && t.url) || '');
        return t && t.type === 'page' && t.webSocketDebuggerUrl && /\/pub\/app\.html(?:[?#]|$)/i.test(u) && !/crashrestore/i.test(u);
      });
      if (page) return page;
    }
    await sleep(500);
  }
  return null;
}

export async function listPageTargets(port) {
  try {
    const list = await httpJSON('http://127.0.0.1:' + port + '/json/list');
    if (!Array.isArray(list)) return [];
    return list.filter((t) => t && t.type === 'page' && t.webSocketDebuggerUrl);
  } catch (e) { return []; }
}

export async function cdpVersion(port) {
  return httpJSON('http://127.0.0.1:' + port + '/json/version', 3000);
}

export function connectCdp(wsUrl, timeoutMs = 10000) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    const openTimer = setTimeout(function () { try { ws.close(); } catch (e) {} reject(new Error('cdp connect timeout')); }, timeoutMs);
    let seq = 0;
    const pending = new Map();
    const listeners = [];
    const closeHandlers = [];
    ws.onmessage = (ev) => {
      let m;
      try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        if (m.error) p.reject(new Error(JSON.stringify(m.error)));
        else p.resolve(m.result);
        return;
      }
      listeners.forEach((fn) => { try { fn(m); } catch {} });
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(openTimer);
      closeHandlers.forEach((fn) => { try { fn(); } catch {} });
      for (const [, p] of pending) { try { p.reject(new Error('cdp socket closed')); } catch (e) {} }
      pending.clear();
      reject(new Error('cdp socket closed before open'));
    };
    ws.onopen = () => {
      clearTimeout(openTimer);
      const send = (method, params) => new Promise((res, rej) => {
        const id = ++seq;
        const timer = setTimeout(function () { pending.delete(id); rej(new Error('cdp timeout: ' + method)); }, timeoutMs);
        pending.set(id, { resolve: function (v) { clearTimeout(timer); res(v); }, reject: function (e) { clearTimeout(timer); rej(e); } });
        try { ws.send(JSON.stringify({ id, method, params: params || {} })); } catch (e) { clearTimeout(timer); pending.delete(id); rej(e); }
      });
      resolve({
        send,
        onEvent: (fn) => listeners.push(fn),
        onClose: (fn) => closeHandlers.push(fn),
        close: () => ws.close()
      });
    };
  });
}

export async function evalInPage(client, expression) {
  const r = await client.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true
  });
  if (r && r.exceptionDetails) {
    throw new Error('page eval failed: ' + JSON.stringify(r.exceptionDetails).slice(0, 400));
  }
  return r && r.result ? r.result.value : undefined;
}

export function attachPageLogging(client, prefix = 'page') {
  client.onEvent((m) => {
    if (m.method === 'Runtime.consoleAPICalled') {
      const args = (m.params.args || []).map((a) => (a.value !== undefined ? a.value : a.description)).join(' ');
      if (String(args).indexOf('[ncm-ui]') >= 0) log(prefix + ' console:', args);
    }
    if (m.method === 'Runtime.exceptionThrown') {
      const d = m.params.exceptionDetails || {};
      log(prefix + ' exception:', d.text || '', d.exception ? d.exception.description : '');
    }
    if (m.method === 'Inspector.targetCrashed') {
      log(prefix + ' CRASHED: renderer process crashed (page will need reload/client restart)');
    }
    if (m.method === 'Page.javascriptDialogOpening') {
      log(prefix + ' dialog:', m.params.message || '');
    }
  });
}
