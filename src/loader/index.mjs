import { connectCdp, findPageTarget, listPageTargets, cdpVersion, evalInPage, attachPageLogging } from './cdp.mjs';
import { applyHijackRules } from './hijack.mjs';
import { sleep, log } from '../shared/util.mjs';

// pet-desktop has a one-shot modalReady/runtime-input handshake. The extra-target hijack
// path reloads the page after installing breakpoints; the reload re-emits modalReady with
// pendingInputs already consumed -> rendererFailed missing-input -> 宠物渲染失败. Keep this
// internal window out of the extra-target scope so it behaves like it does without ExtraNCM.
export function isPetDesktopTarget(target) {
  const u = String((target && target.url) || '');
  if (u.indexOf('orpheus://') !== 0) return false;
  try {
    const url = new URL(u);
    return /\/pub\/subApp\.html$/i.test(url.pathname) && url.searchParams.get('route') === 'pet-desktop';
  } catch (e) { return false; }
}

export function isExtraTarget(target) {
  const u = String((target && target.url) || '');
  if (!(target && target.type === 'page' && target.webSocketDebuggerUrl)) return false;
  if (u.indexOf('orpheus://') !== 0) return false;
  if (isPetDesktopTarget(target)) return false;
  if (/crashrestore/i.test(u)) return false;
  if (/\/devtools\//i.test(u)) return false;
  return /\/pub\/[^?#\s]+\.html(?:[?#]|$)/i.test(u);
}

function escapeRegex(str) { return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }

function withTimeout(promise, ms, label) {
  return Promise.race([
    promise,
    new Promise((resolve, reject) => setTimeout(() => reject(new Error('timeout: ' + label)), ms))
  ]);
}

export function startLoader(opts) {
  const port = opts.port;
  const runtimeSource = opts.runtimeSource;
  const runtimeConfigProvider = opts.runtimeConfigProvider;
  const status = {
    attached: false, attachState: 'idle', attachAttempts: 0, clientVersion: null, target: null, lastError: null, crashed: false, port,
    hijacks: { enabled: false, rules: 0, applied: [], errors: [], scripts: 0 },
    recovery: { attempted: false, at: null, reason: null }
  };
  let stopped = false;
  let loopRunning = false;
  let retryDelay = 2000;
  let client = null;
  let mainWsUrl = null;
  let extraTimer = null;
  const extraClients = new Map();
  let hijackRules = [];
  let hijackRulesAt = 0;
  const scriptUrls = new Map();
  let healthTimer = null;
  let loadAt = 0;
  let recoveryAttempted = false;
  let registeredScriptId = null;

  function getRules() {
    const now = Date.now();
    if (now - hijackRulesAt > 5000) {
      try { hijackRules = (opts.getHijackRules ? opts.getHijackRules() : []) || []; } catch (e) { hijackRules = []; }
      hijackRulesAt = now;
    }
    return hijackRules;
  }

  async function probeClientVersion(c) {
    try {
      const v = await evalInPage(c, '(function(){ try { return (window.APP_CONF && window.APP_CONF.appver) || null; } catch (e) { return null; } })()');
      if (v) status.clientVersion = String(v);
    } catch (e) { /* ignore */ }
  }

  async function installHijack(c) {
    const rules = getRules();
    status.hijacks.rules = rules.length;
    if (!rules.length) return false;
    try { const en = await c.send('Debugger.enable'); log('debugger enabled:', JSON.stringify(en)); } catch (e) { log('debugger enable failed:', String((e && e.message) || e)); return false; }
    const prefixes = Array.from(new Set(rules.map((r) => r.url).filter(Boolean)));
    const matchAll = rules.some((r) => !r.url);
    if (matchAll) {
      await c.send('Debugger.setBreakpointByUrl', { lineNumber: 0, columnNumber: 0, urlRegex: '^orpheus://orpheus/pub/hybrid/' }).catch((e) => log('hijack global breakpoint failed:', String(e.message || e)));
    }
    for (const prefix of prefixes) {
      const urlRegex = '^' + escapeRegex(prefix);
      try {
        const bp = await c.send('Debugger.setBreakpointByUrl', { lineNumber: 0, columnNumber: 0, urlRegex });
        log('hijack breakpoint:', prefix, '->', JSON.stringify(bp).slice(0, 200));
      } catch (e) { log('hijack breakpoint failed:', prefix, String((e && e.message) || e)); }
    }
    status.hijacks.enabled = true;
    log('hijack enabled | rules', rules.length, '| prefixes', prefixes.length);
    return true;
  }

  async function refreshHijack() {
    if (!client || !status.attached) return false;
    hijackRulesAt = 0;
    status.hijacks.enabled = false;
    status.hijacks.applied = [];
    status.hijacks.errors = [];
    try { await client.send('Debugger.disable'); } catch (e) {}
    return installHijack(client);
  }

  async function handlePaused(c, m) {
    const watchdog = setTimeout(function () {
      try { log('pause watchdog: forcing Debugger.resume'); c.send('Debugger.resume').catch(function () {}); } catch (e) {}
    }, 20000);
    const frame = (m.params.callFrames || [])[0] || {};
    const scriptId = frame.location && frame.location.scriptId;
    const url = frame.url || (scriptId && scriptUrls.get(scriptId)) || '';
    try {
      const rules = getRules().filter((r) => !r.url || url.indexOf(r.url) === 0);
      if (!rules.length || !scriptId) return;
      if (!status.clientVersion) {
        try {
          const v = await withTimeout(evalInPage(c, '(function(){ try { return (window.APP_CONF && window.APP_CONF.appver) || null; } catch (e) { return null; } })()'), 2500, 'version');
          if (v) status.clientVersion = String(v);
        } catch (e) {}
      }
      const src = await withTimeout(c.send('Debugger.getScriptSource', { scriptId }), 4000, 'getScriptSource');
      const result = applyHijackRules(src.scriptSource || '', url, status.clientVersion, rules);
      if (result.code !== src.scriptSource) {
        await withTimeout(c.send('Debugger.setScriptSource', { scriptId, scriptSource: result.code }), 8000, 'setScriptSource');
        status.hijacks.scripts++;
      }
      result.applied.forEach((a) => {
        const keys = [a.slug + '::' + (a.id || '')];
        if (a.name) {
          keys.push(a.name + '::' + (a.id || ''));
          keys.push(a.name);
        }
        keys.forEach((key) => {
          if (status.hijacks.applied.indexOf(key) < 0) status.hijacks.applied.push(key);
        });
      });
      result.errors.forEach((e) => {
        if (status.hijacks.errors.length < 50) status.hijacks.errors.push(e);
      });
    } catch (e) {
      if (status.hijacks.errors.length < 50) status.hijacks.errors.push({ url, error: String((e && e.message) || e) });
      log('hijack apply failed:', String((e && e.message) || e));
    } finally {
      clearTimeout(watchdog);
      try { await withTimeout(c.send('Debugger.resume'), 2000, 'resume'); } catch (e) {}
    }
  }

  async function pageUsable(c) {
    try {
      const v = await withTimeout(evalInPage(c, '(function(){ try { var r=document.getElementById("root"); var ready=document.readyState; var body=document.body?String(document.body.innerText||"").length:0; return {root:r&&r.children?r.children.length:0,ready:ready,body:body,mask:!!document.getElementById("__extrancm_boot_mask__")}; } catch(e){ return {root:0,ready:"",body:0,mask:false}; } })()'), 3000, 'page health');
      return v || { root: 0, ready: '', body: 0, mask: false };
    } catch (e) { return { root: 0, ready: '', body: 0, mask: false }; }
  }

  function recover(reason) {
    if (stopped || !status.attached || !client) return { ok: false, reason: 'not attached' };
    if (recoveryAttempted) return { ok: false, reason: 'already attempted' };
    recoveryAttempted = true;
    status.recovery = { attempted: true, at: Date.now(), reason: String(reason || 'manual') };
    log('recover runtime: disable hijack + reload (' + String(reason || '') + ')');
    try { client.send('Debugger.disable').catch(function () {}); } catch (e) {}
    loadAt = Date.now();
    try { client.send('Page.reload', { ignoreCache: false }).catch(function () {}); } catch (e) {}
    return { ok: true };
  }

  function startHealthWatch() {
    if (healthTimer) clearInterval(healthTimer);
    healthTimer = setInterval(async function () {
      if (stopped || !status.attached || !client) return;
      if (recoveryAttempted) return;
      if (Date.now() - loadAt < 18000) return;
      try {
        const h = await pageUsable(client);
        if (!h || h.root > 0) return;
        if (h.mask) return; // boot mask 自己会在 15s 后请求恢复
        if (opts.onStuck) { try { opts.onStuck('page root empty after load'); } catch (e) {} }
        else recover('page root empty after load');
      } catch (e) { log('页面健康检查失败:', String((e && e.message) || e)); }
    }, 5000);
  }

  async function attachOnce() {
    status.attachState = 'attaching';
    status.attachAttempts++;
    const v = await cdpVersion(port);
    if (!v) return false;
    const target = await findPageTarget(port, 5000);
    if (!target) return false;
    const c = await connectCdp(target.webSocketDebuggerUrl);
    client = c;
    mainWsUrl = target.webSocketDebuggerUrl;
    attachPageLogging(c, 'page');
    await c.send('Page.enable').catch(() => {});
    await c.send('Runtime.enable').catch(() => {});
    await c.send('Inspector.enable').catch(() => {});
    await probeClientVersion(c);
    const config = runtimeConfigProvider();
    const source = 'window.__EXTRANCM_CONFIG__ = ' + JSON.stringify(config) + ';\n' + runtimeSource;
    const reg = await c.send('Page.addScriptToEvaluateOnNewDocument', { source });
    registeredScriptId = reg && reg.identifier;
    scriptUrls.clear();
    loadAt = Date.now();
    recoveryAttempted = false;
    status.recovery = { attempted: false, at: null, reason: null };
    c.onEvent((m) => {
      if (m.method === 'Page.frameNavigated' && m.params && m.params.frame && !m.params.frame.parentId) {
        const u = m.params.frame.url || '';
        if (u) status.target = u;
        // A main-frame navigation (including plugin-state / dev-change reloads) gives the new
        // document a fresh health grace window; without this the old loadAt makes the watchdog
        // treat a page that is still reloading as stuck and trigger a client restart.
        loadAt = Date.now();
      }
      if (m.method === 'Debugger.scriptParsed') scriptUrls.set(m.params.scriptId, m.params.url || '');
      if (m.method === 'Debugger.paused') handlePaused(c, m).catch((e) => log('pause handler failed:', String((e && e.message) || e)));
      if (m.method === 'Inspector.targetCrashed') {
        status.crashed = true;
        log('renderer crashed (Inspector.targetCrashed)');
        if (opts.onCrash) { try { opts.onCrash(); } catch (e) {} }
      }
    });
    const hijackActive = await installHijack(c);
    let staleRuntime = false;
    try {
      staleRuntime = !!(await evalInPage(c, '(function(){ try { var s = window.__EXTRANCM__; return !!(s && s.bootId && s.bootId !== ' + JSON.stringify(config.bootId) + '); } catch (e) { return false; } })()'));
    } catch (e) { log('stale check failed:', String(e.message || e)); }
    const pageState = await pageUsable(c).catch(function () { return { root: 0, ready: '', body: 0, mask: false }; });
    const pageRendered = !!(pageState && (pageState.root > 0 || (pageState.ready === 'complete' && pageState.body > 10)));
    // 已经渲染过的页面需要 reload 才能让 breakpoint 改写全部脚本；
    // 还在启动中的页面直接在当前文档注入 runtime，避免无意义的二次加载引发竞态。
    const needReload = staleRuntime || (hijackActive && pageRendered);
    if (needReload) {
      log(staleRuntime ? 'stale runtime detected (old bootId), reloading page once' : 'hijack bootstrap: page already rendered, reloading once');
      await c.send('Page.reload', { ignoreCache: false }).catch(function () {});
      loadAt = Date.now();
      await sleep(2500);
    } else {
      await evalInPage(c, source).catch((e) => log('immediate inject failed:', String(e.message || e)));
    }
    for (let i = 0; i < 20 && !status.clientVersion; i++) {
      await sleep(500);
      await probeClientVersion(c);
    }
    setTimeout(async function () {
      try {
        if (!status.attached || !hijackActive || status.hijacks.applied.length > 0) return;
        const href = await evalInPage(c, 'location.href').catch(function () { return ''; });
        if (String(href || '').indexOf('/pub/app.html') < 0) return;
        if (!status.clientVersion) return;
        const h = await pageUsable(c).catch(function () { return null; });
        if (!h || h.root < 1) { log('hijack fallback: page not rendered, skip reload (recovery will handle)'); return; }
        if (status.hijacks.errors.length > 0 && opts.onStuck) {
          log('hijack apply failed after reload, requesting client restart to restore hijack');
          opts.onStuck('hijack apply failed');
          return;
        }
        log('hijack fallback: no rules applied, reloading once (masked)');
        await c.send('Page.reload', { ignoreCache: false }).catch(function () {});
        loadAt = Date.now();
        await sleep(2500);
        if (status.hijacks.applied.length === 0) {
          log('hijack fallback: still no rules, retrying once');
          await c.send('Page.reload', { ignoreCache: false }).catch(function () {});
        }
      } catch (e) { log('hijack fallback failed:', String((e && e.message) || e)); }
    }, 10000);
    status.attached = true;
    status.attachState = 'attached';
    status.attachAttempts = 0;
    retryDelay = 2000;
    status.target = target.url;
    status.lastError = null;
    startHealthWatch();
    startExtraDiscovery();
    log('attached to', target.url, '| script', reg && reg.identifier, '| client', status.clientVersion, '| hijack', hijackActive ? 'on' : 'off');
    c.onClose(() => {
      if (stopped || client !== c) return;
      client = null;
      status.attached = false;
      status.attachState = 'detached';
      log('cdp closed, will retry attach');
      setTimeout(loop, 1500);
    });
    return true;
  }


  async function attachExtraTarget(target) {
    if (stopped || !status.attached) return;
    if (target.webSocketDebuggerUrl === mainWsUrl || extraClients.has(target.id)) return;
    let c = null;
    try { c = await connectCdp(target.webSocketDebuggerUrl); } catch (e) {
      log('extra target connect failed:', target.url, String((e && e.message) || e));
      return;
    }
    extraClients.set(target.id, c);
    attachPageLogging(c, 'subpage');
    try {
      await c.send('Page.enable').catch(() => {});
      await c.send('Runtime.enable').catch(() => {});
      await c.send('Inspector.enable').catch(() => {});
      const config = Object.assign({}, runtimeConfigProvider(), { extraTarget: true });
      const source = 'window.__EXTRANCM_CONFIG__ = ' + JSON.stringify(config) + ';\n' + runtimeSource;
      await c.send('Page.addScriptToEvaluateOnNewDocument', { source });
      await evalInPage(c, source).catch((e) => log('subpage immediate inject failed:', String((e && e.message) || e)));
      c.onEvent((m) => {
        if (m.method === 'Debugger.scriptParsed') scriptUrls.set(m.params.scriptId, m.params.url || '');
        if (m.method === 'Debugger.paused') handlePaused(c, m).catch((e) => log('subpage pause handler failed:', String((e && e.message) || e)));
        if (m.method === 'Inspector.targetCrashed') {
          status.crashed = true;
          log('subpage renderer crashed');
          if (opts.onCrash) { try { opts.onCrash(); } catch (e) {} }
        }
      });
      const hijackActive = await installHijack(c);
      if (hijackActive) {
        log('subpage hijack bootstrap: reloading once');
        await c.send('Page.reload', { ignoreCache: false }).catch(() => {});
        await sleep(2500);
      }
      c.onClose(() => { extraClients.delete(target.id); log('subpage closed:', target.url); });
      log('extra target attached:', target.url);
    } catch (e) {
      extraClients.delete(target.id);
      try { c.close(); } catch (err) {}
      log('extra target attach failed:', target.url, String((e && e.message) || e));
    }
  }

  function startExtraDiscovery() {
    if (extraTimer) return;
    extraTimer = setInterval(async function () {
      if (stopped || !status.attached) return;
      try {
        const list = await listPageTargets(port);
        for (const t of list) {
          if (!isExtraTarget(t)) continue;
          if (t.webSocketDebuggerUrl === mainWsUrl || extraClients.has(t.id)) continue;
          await attachExtraTarget(t);
        }
      } catch (e) {}
    }, 3000);
  }

  function dropClient() {
    if (client) { try { client.close(); } catch (e) {} }
    client = null;
    mainWsUrl = null;
    registeredScriptId = null;
    status.attached = false;
  }

  async function loop() {
    if (loopRunning || stopped) return;
    loopRunning = true;
    try {
      while (!stopped && !status.attached) {
        try {
          const ok = await attachOnce();
          if (ok) return;
          status.lastError = 'CDP 目标尚未就绪';
        } catch (e) {
          status.lastError = String((e && e.message) || e);
          log('attach failed:', status.lastError);
        } finally {
          if (!status.attached) {
            status.attachState = 'retrying';
            dropClient();
          }
        }
        await sleep(retryDelay);
        retryDelay = Math.min(Math.round(retryDelay * 1.6), 15000);
      }
    } finally {
      loopRunning = false;
    }
  }

  loop();

  async function replaceInjectedConfig(meta) {
    if (!client || !status.attached) return;
    try {
      if (registeredScriptId) {
        await client.send('Page.removeScriptToEvaluateOnNewDocument', { identifier: registeredScriptId }).catch(function () {});
        registeredScriptId = null;
      }
      const config = runtimeConfigProvider(meta || {});
      const source = 'window.__EXTRANCM_CONFIG__ = ' + JSON.stringify(config) + ';\n' + runtimeSource;
      const reg = await client.send('Page.addScriptToEvaluateOnNewDocument', { source });
      registeredScriptId = reg && reg.identifier;
    } catch (e) { log('刷新注入配置失败:', String((e && e.message) || e)); }
  }

  return {
    status,
    recover: recover,
    evalPage: async (expression) => {
      if (!client || !status.attached) return { ok: false, error: 'not attached' };
      try { return { ok: true, value: await evalInPage(client, String(expression)) }; }
      catch (e) { return { ok: false, error: String((e && e.message) || e) }; }
    },
    reloadPage: async (reloadText) => {
      if (!client || !status.attached) return { reloaded: false, reason: 'not attached' };
      await replaceInjectedConfig({ reloadText: reloadText || null });
      try { await refreshHijack(); } catch (e) { log('refresh hijack failed:', String((e && e.message) || e)); }
      // Also reset explicitly for reloads initiated outside the loader; frameNavigated normally
      // does it, but the response should not depend on that event arriving before the next tick.
      loadAt = Date.now();
      client.send('Page.reload', { ignoreCache: false }).catch(() => {});
      return { reloaded: true };
    },
    stop: () => {
      stopped = true;
      status.attachState = 'stopped';
      if (healthTimer) { clearInterval(healthTimer); healthTimer = null; }
      if (extraTimer) { clearInterval(extraTimer); extraTimer = null; }
      extraClients.forEach(function (c) { try { c.close(); } catch (e) {} });
      extraClients.clear();
      try { if (client) client.close(); } catch {}
    }
  };
}
