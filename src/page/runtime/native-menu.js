// 页面运行时 - v2 ctx.menu 原生右键菜单 payload 改写（不渲染 HTML 菜单）
// 默认不改任何菜单；只有 onOpen 处理器存在时包装 window.channel.call 的 winhelper.popupMenu。
import { log } from './core.js';
import { parseMenuContent, normalizeMenuTree, createMenuView, serializeMenuTree, collectMenuActions } from '../../shared/native-menu.mjs';

var handlers = [];
var actionCallbacks = new Map();
var hookState = null;

function findMenuCall(args) {
  for (var i = 1; i < args.length; i++) {
    var p = args[i];
    if (!Array.isArray(p)) continue;
    if (p.length && p[0] && typeof p[0] === 'object' && p[0].content != null) {
      return { index: i, params: p, payload: p[0], appMode: p[1] };
    }
  }
  return null;
}

function isPushMenu(items) {
  for (var i = 0; i < items.length; i++) {
    var id = items[i] && items[i].menu_id;
    if (typeof id === 'string' && id.indexOf('push_') === 0) return true;
  }
  return false;
}

function ensureHooked() {
  if (typeof window === 'undefined' || !window.channel || typeof window.channel.call !== 'function') return false;
  if (hookState && hookState.installed) {
    // 同 channel 对象下 call 可能已被 v1 theme 正常包了一层（我们必须在它内层）→ 不重包。
    // 只有整个 channel 对象被换掉（我们彻底丢了 hook）时才重装。
    if (hookState.channel === window.channel) return true;
    menuClickBridgeInstalled = false;
  }
  var channel = window.channel;
  var original = channel.call;
  var wrapper = function (name) {
    if (name !== 'winhelper.popupMenu' || handlers.length === 0) return original.apply(this, arguments);
    var args = Array.prototype.slice.call(arguments);
    var call = findMenuCall(args);
    if (!call) return original.apply(this, arguments);
    var outArgs = args;
    try {
      var rawContent = parseMenuContent(call.payload.content);
      if (rawContent && !isPushMenu(rawContent)) {
        var normalized = normalizeMenuTree(rawContent);
        var list = handlers.slice();
        for (var i = 0; i < list.length; i++) {
          var entry = list[i];
          try {
            var view = createMenuView(normalized, { appMode: call.appMode, slug: entry.slug });
            entry.fn(view);
          } catch (err) { log('menu: onOpen 处理器执行失败', err); }
        }
        collectMenuActions(normalized, function (menuId, onClick, item) {
          actionCallbacks.set(String(menuId), { slug: item && item.__slug ? item.__slug : '', fn: onClick });
        });
        if (actionCallbacks.size) ensureMenuClickBridge();
        var serialized = serializeMenuTree(normalized);
        var nextParams = call.params.slice();
        nextParams[0] = Object.assign({}, call.payload, { content: JSON.stringify(serialized) });
        var nextArgs = args.slice();
        nextArgs[call.index] = nextParams;
        outArgs = nextArgs;
      }
    } catch (err) {
      log('menu: 原生菜单改写失败，回退原菜单', err);
      outArgs = args;
    }
    // 放在 try/catch 外：原调用一旦抛错必须原样抛出，绝不能 catch 后再次调用（避免重复副作用）。
    return original.apply(this, outArgs);
  };
  try { wrapper.__extrancmNativeMenuHook = true; } catch (e) {}
  channel.call = wrapper;
  hookState = { installed: true, original: original, wrapper: wrapper, channel: channel };
  return true;
}

var menuClickBridgeInstalled = false;

// CloudMusicWebApiAdapter 使用 LegacyHacker 的 websdk namespace 订阅 menuclick；
// 用它之外的 pc-new namespace 追加监听，避免覆盖页面既有菜单动作。
function ensureMenuClickBridge() {
  if (menuClickBridgeInstalled) return true;
  if (typeof window === 'undefined' || !window.channel || typeof window.channel.registerCall !== 'function') return false;
  var listener = function (menuId, appMode) {
    if (menuId == null) return;
    var rec = actionCallbacks.get(String(menuId));
    if (!rec) return;
    try { rec.fn({ menuId: String(menuId), actionId: String(menuId), appMode: appMode }); }
    catch (err) { log('menu: onClick 回调执行失败', err); }
  };
  try { Object.defineProperty(listener, '_from', { value: 'pc-new', configurable: true }); }
  catch (e) { try { listener._from = 'pc-new'; } catch (e2) {} }
  try {
    window.channel.registerCall('winhelper.onmenuclick', listener);
    menuClickBridgeInstalled = true;
    return true;
  } catch (err) {
    log('menu: 无法监听 winhelper.onmenuclick', err);
    return false;
  }
}

export function installNativeMenuApi(ctx, addCleanup) {
  if (!ctx) return null;
  var slug = String(ctx.slug || '');
  var api = {
    onOpen: function (fn) {
      if (typeof fn !== 'function') throw new TypeError('ctx.menu.onOpen 需要一个函数');
      var entry = { slug: slug, fn: fn, active: true };
      handlers.push(entry);
      ensureHooked();
      var off = function () {
        if (!entry.active) return;
        entry.active = false;
        var i = handlers.indexOf(entry);
        if (i >= 0) handlers.splice(i, 1);
      };
      if (typeof addCleanup === 'function') addCleanup(off);
      return off;
    },
    setIconColor: function (color) {
      if (color != null && typeof color !== 'string') throw new TypeError('ctx.menu.setIconColor 需要颜色字符串');
      return api.onOpen(function (menu) { menu.setIconColor(color); });
    }
  };
  ctx.menu = api;
  if (typeof addCleanup === 'function') addCleanup(function () {
    handlers = handlers.filter(function (entry) { return entry.slug !== slug; });
    actionCallbacks.forEach(function (rec, key) { if (rec.slug === slug) actionCallbacks.delete(key); });
  });
  return api;
}

// 早期安装：在 v1 菜单主题（material-you-theme / md3e-glass）包装 channel.call 之前先占位，
// 这样 v1 wrapper 在外、我们改写在内 -> theme 的颜色调整后，我们仍能应用 ctx.menu 的修改。
// 若此时 channel 尚未准备好，onOpen 会再 try 一次（旧行为）。
try { ensureHooked(); } catch (e) {}
