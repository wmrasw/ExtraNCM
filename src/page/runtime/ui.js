// 页面运行时 - 管理面板 UI
import { state, log, pluginStatus, loadedPlugins, hooks, clientVersion, hostGet, apiGet, RUNTIME_VERSION } from './core.js';
import { installBetterncm, installNative, waitForReact } from './betterncm.js';
import { loadPlugins } from './plugins.js';
import { captureRequire, tryCaptureRequireAsync } from './webpack.js';
import { startStorePolling } from './store.js';
import { startPagesMonitor } from './pages.js';
import { ensureLayerRoots } from './layers.js';
import { openPluginConfigPage } from './config-page.js';
import { setupManagerEntry } from './manager-entry.js';

  var CSS = [
    ':host{all:initial}',
    '.ncm-btn{position:fixed;right:18px;bottom:88px;z-index:2147483646;display:flex;align-items:center;gap:6px;padding:8px 12px;border-radius:18px;background:#1db954;color:#07240f;border:none;cursor:pointer;font:600 12px/1.2 -apple-system,BlinkMacSystemFont,Segoe UI,Microsoft YaHei,sans-serif;box-shadow:0 6px 18px rgba(0,0,0,.35)}',
    '.ncm-btn:hover{filter:brightness(1.05)}',
    '.ncm-panel{position:fixed;right:18px;bottom:134px;width:340px;max-height:60vh;overflow:auto;z-index:2147483647;background:#17181b;color:#e8e8ea;border:1px solid #2c2d33;border-radius:12px;box-shadow:0 16px 48px rgba(0,0,0,.5);font:12px/1.6 -apple-system,BlinkMacSystemFont,Segoe UI,Microsoft YaHei,sans-serif}',
    '.ncm-head{display:flex;align-items:center;justify-content:space-between;padding:12px 14px;border-bottom:1px solid #2c2d33}',
    '.ncm-title{font-weight:700;font-size:13px}',
    '.ncm-x{background:none;border:none;color:#9aa0a6;cursor:pointer;font-size:14px;padding:2px 6px}',
    '.ncm-body{padding:12px 14px}',
    '.ncm-row{display:flex;justify-content:space-between;gap:10px;padding:3px 0}',
    '.ncm-k{color:#9aa0a6}',
    '.ncm-v{color:#e8e8ea;text-align:right;word-break:break-all}',
    '.ncm-ok{color:#1db954}',
    '.ncm-bad{color:#ff6b6b}',
    '.ncm-note{margin-top:10px;padding:8px 10px;border-radius:8px;background:#202127;color:#9aa0a6}',
    '.ncm-actions{display:flex;gap:8px;margin-top:12px}',
    '.ncm-act{flex:1;padding:7px 10px;border-radius:8px;border:1px solid #34363d;background:#232429;color:#e8e8ea;cursor:pointer}',
    '.ncm-act:hover{background:#2b2d33}',
    '.ncm-list{margin:6px 0 0;padding:0;list-style:none}',
    '.ncm-list li{padding:4px 0;border-bottom:1px dashed #26272c;color:#c9cdd4}',
    '.ncm-pname{color:#e8e8ea;font-weight:600}',
    '.ncm-pver{color:#9aa0a6;margin-left:6px}',
    '.ncm-pmeta{color:#9aa0a6;font-size:11px;margin:1px 0 6px}'
  ].join('');

  function el(tag, attrs, text) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function buildPanel(shadow) {
    var wrap = el('div');
    var style = el('style'); style.textContent = CSS;
    var btn = el('button', { class: 'ncm-btn', title: 'NCM Core 插件管理器（骨架）' });
    btn.textContent = '插件';
    var panel = el('div', { class: 'ncm-panel' });
    panel.style.display = 'none';
    var head = el('div', { class: 'ncm-head' });
    var title = el('div', { class: 'ncm-title' }, '插件管理器');
    var x = el('button', { class: 'ncm-x', title: '关闭' }, '×');
    head.appendChild(title); head.appendChild(x);
    var body = el('div', { class: 'ncm-body' });
    panel.appendChild(head); panel.appendChild(body);
    wrap.appendChild(style); wrap.appendChild(panel); wrap.appendChild(btn);
    shadow.appendChild(wrap);
    return { btn: btn, panel: panel, body: body, x: x };
  }

  function row(parent, k, v, cls) {
    var r = el('div', { class: 'ncm-row' });
    r.appendChild(el('span', { class: 'ncm-k' }, k));
    r.appendChild(el('span', { class: 'ncm-v' + (cls ? ' ' + cls : '') }, v));
    parent.appendChild(r);
  }

  function render(body, ctx) {
    body.textContent = '';
    row(body, '客户端版本', state.clientVersion || '未知');
    row(body, '注入状态', state.mounted ? '已注入' : '未注入', state.mounted ? 'ncm-ok' : 'ncm-bad');
    row(body, '运行时版本', RUNTIME_VERSION);
    row(body, '本地服务', state.hostUrl || '未连接');
    if (ctx) {
      row(body, '插件目录', ctx.pluginsDir || '-');
      row(body, '已发现插件', String(ctx.pluginCount || 0) + ' 个（有效 ' + String(ctx.pluginsOkCount || 0) + '）');
      row(body, '已加载插件', String(Object.keys(loadedPlugins).length) + ' 个');
      if (ctx.plugins && ctx.plugins.length) {
        var ul = el('ul', { class: 'ncm-list' });
        ctx.plugins.forEach(function (p) {
          var li = el('li');
          var line = el('div');
          line.appendChild(el('span', { class: 'ncm-pname' }, p.name || p.slug || '?'));
          line.appendChild(el('span', { class: 'ncm-pver' }, 'v' + (p.version || '?')));
          var st = pluginStatus[p.slug];
          var label = '  ● 已识别';
          var cls = 'ncm-ok';
          if (!p.ok) { label = '  ✕ 异常'; cls = 'ncm-bad'; }
          else if (st) { label = st.state === 'loaded' ? '  ● 已加载' : '  ✕ 加载失败'; cls = st.state === 'loaded' ? 'ncm-ok' : 'ncm-bad'; }
          line.appendChild(el('span', { class: cls }, label));
          li.appendChild(line);
          var meta = (p.author || 'unknown') + ' · ' + (p.source === 'dev' ? '开发目录' : '插件包');
          if (p.error) meta += ' · ' + p.error;
          var stInfo = pluginStatus[p.slug];
          if (stInfo && stInfo.error) meta += ' · ' + stInfo.error;
          li.appendChild(el('div', { class: 'ncm-pmeta' }, meta));
          ul.appendChild(li);
        });
        body.appendChild(ul);
      } else if (ctx.pluginsDir) {
        body.appendChild(el('div', { class: 'ncm-note' }, '插件目录为空，放入 .plugin 文件后点刷新。'));
      }
    }
    if (state.safeMode) body.appendChild(el('div', { class: 'ncm-note', style: 'color:#ff6b6b' }, '安全模式已开启：插件不会加载。可在管理器中关闭后重载页面。'));
    body.appendChild(el('div', { class: 'ncm-note' }, '这里用于快速查看注入状态和插件列表；插件启用/禁用、市场安装、配置页和诊断请在「管理器窗口」中操作。'));
    var actions = el('div', { class: 'ncm-actions' });
    var refresh = el('button', { class: 'ncm-act' }, '刷新');
    var openMgr = el('button', { class: 'ncm-act' }, '管理器窗口');
    var reload = el('button', { class: 'ncm-act' }, '重载页面');
    actions.appendChild(refresh); actions.appendChild(openMgr); actions.appendChild(reload);
    body.appendChild(actions);
    refresh.addEventListener('click', function () { refreshPanel(body); });
    openMgr.addEventListener('click', function () {
      fetch(state.hostUrl + '/api/manager/open', { method: 'POST', headers: { 'x-extrancm-token': state.token } })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (!j.ok) console.warn('[ncm-ui] open manager failed:', j.error); })
        .catch(function (e) { console.warn('[ncm-ui] open manager error:', e); });
    });
    reload.addEventListener('click', function () { location.reload(); });
  }

  function refreshPanel(body) {
    state.lastPanelBody = body;
    body.textContent = '';
    body.appendChild(el('div', { class: 'ncm-note' }, '读取中…'));
    apiGet('/api/context').then(function (ctx) {
      state.clientVersion = ctx.clientVersion || state.clientVersion;
      render(body, ctx);
    }).catch(function (err) {
      state.lastError = String((err && err.message) || err);
      body.textContent = '';
      row(body, '本地服务', '连接失败', 'ncm-bad');
      body.appendChild(el('div', { class: 'ncm-note' }, state.lastError));
    });
  }

  var actionStream = null;
  var actionFallbackTimer = null;

  function handleActions(actions) {
    (actions || []).forEach(function (a) {
      try {
        if (a.type === 'config-page' && a.slug) openPluginConfigPage(a.slug);
        if (a.type === 'plugin-uninstalled' && a.slug) {
          if (!a.keepData) { try { localStorage.removeItem('config.betterncm.' + a.slug); localStorage.removeItem('storage.betterncm.' + a.slug); } catch (e) {} }
        }
        if (a.type === 'config-changed' && a.slug) {
          try { localStorage.setItem('config.betterncm.' + a.slug, JSON.stringify(a.config || {})); } catch (e) {}
          var changedCtx = window.loadedPlugins[a.slug];
          if (changedCtx) {
            changedCtx.config = a.config || {};
            (changedCtx.__hooks && changedCtx.__hooks.configChanged ? changedCtx.__hooks.configChanged : []).forEach(function (cb) {
              try { cb.call(changedCtx, changedCtx, a.config || {}); } catch (e) { log('onConfigChange 失败', a.slug, e); }
            });
          }
        }
      } catch (e) { log('runtime action failed', a, e); }
    });
  }

  function startActionFallbackPoll() {
    if (actionFallbackTimer) return;
    actionFallbackTimer = setInterval(function () {
      hostGet('/api/runtime/actions').then(function (res) {
        handleActions((res && res.actions) || []);
      }).catch(function () {});
    }, 1500);
  }

  function startActionStream() {
    // 优先使用 SSE 推送（约 150ms 内送达）；不可用时退回 1.5s 轮询。
    try {
      if (typeof EventSource === 'function' && state && state.hostUrl && state.token) {
        actionStream = new EventSource(state.hostUrl + '/api/runtime/actions/stream?token=' + encodeURIComponent(state.token));
        actionStream.onmessage = function (ev) {
          try {
            var payload = JSON.parse(ev.data);
            handleActions((payload && payload.actions) || []);
          } catch (e) {}
        };
        actionStream.onerror = function () {};
        return;
      }
    } catch (e) {}
    startActionFallbackPoll();
  }
export function startActionPolling() { startActionStream(); }

  function mountUI() {
    if (state.mounted || !document.body) return;
    var showPanel = !!(window.__EXTRANCM_CONFIG__ && window.__EXTRANCM_CONFIG__.clientPanel);
    if (showPanel) {
      var host = document.getElementById('__ncm_core_host__');
      if (!host) {
        host = document.createElement('div');
        host.id = '__ncm_core_host__';
        host.style.position = 'fixed';
        host.style.left = '0'; host.style.top = '0';
        host.style.width = '0'; host.style.height = '0';
        host.style.zIndex = '2147483646';
        document.body.appendChild(host);
      }
      var shadow = host.shadowRoot || (host.attachShadow ? host.attachShadow({ mode: 'open' }) : host);
      shadow.textContent = '';
      var ui = buildPanel(shadow);
      ui.btn.addEventListener('click', function () {
        var show = ui.panel.style.display === 'none';
        ui.panel.style.display = show ? 'block' : 'none';
        if (show) refreshPanel(ui.body);
      });
      ui.x.addEventListener('click', function () { ui.panel.style.display = 'none'; });
    }
    state.clientVersion = clientVersion();
    state.mounted = true;
    state.mountedOnce = true;
    log('mounted, client', state.clientVersion, 'host', state.hostUrl);
    captureRequire();
    tryCaptureRequireAsync();
    startStorePolling();
    startPagesMonitor();
    try { ensureLayerRoots(); } catch (e) {}
    startActionPolling();
    installBetterncm();
    installNative();
    try { setupManagerEntry(); } catch (e) { log('管理器入口初始化失败', e); }
    waitForReact(4000).then(function () { loadPlugins(); });
  }


export function pollMount() {
    var tries = 0;
    var timer = setInterval(function () {
      tries += 1;
      var host = document.getElementById('__ncm_core_host__');
      if (state.mounted && host && !host.isConnected) state.mounted = false;
      if (document.body && window.innerWidth > 100) mountUI();
      if (state.mounted && tries > 8) clearInterval(timer);
      if (tries > 600) clearInterval(timer);
    }, 100);
    window.__EXTRANCM_TIMER__ = timer;
    if (document.body && window.innerWidth > 100) mountUI();
  }



hooks.onPluginsLoaded = function () {
  if (state.lastPanelBody) refreshPanel(state.lastPanelBody);
};
