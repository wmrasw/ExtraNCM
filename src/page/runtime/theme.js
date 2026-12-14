// 页面运行时 - 主题样式注册（ctx.theme，v2 主题槽位专用）
// 由框架托管 <style> 节点：自动挂载、自动清理、替换旧节点；主题不再自己操作 head/id。
import { log } from './core.js';

const STYLE_ID_RE = /^[a-z0-9][a-z0-9._-]{0,31}$/;
const ATTR_SLUG = 'data-extrancm-theme-style';
const ATTR_ID = 'data-extrancm-theme-style-id';

let ownerSlug = null;
const ownerListeners = new Set();

function notifyOwner() {
  Array.from(ownerListeners).forEach(function (entry) {
    try { entry.fn({ owner: ownerSlug, active: ownerSlug === entry.__slug }); } catch (e) { log('theme: owner 事件处理失败', e); }
  });
}

function hasThemeSlot(ctx) {
  var slots = ctx && ctx.manifest && Array.isArray(ctx.manifest.slots) ? ctx.manifest.slots : [];
  return slots.indexOf('theme') >= 0;
}

function normalizeStyleId(options) {
  var id = options && options.id != null ? String(options.id) : 'main';
  if (!STYLE_ID_RE.test(id)) throw new Error('ctx.theme.registerStyle: id 只能使用小写字母、数字、点、下划线、横杠，长度 1–32');
  return id;
}

function findStyles(slug, id) {
  if (typeof document === 'undefined' || !document.querySelectorAll) return [];
  var list = document.querySelectorAll('style[' + ATTR_SLUG + ']');
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var el = list[i];
    if (el.getAttribute(ATTR_SLUG) === slug && el.getAttribute(ATTR_ID) === id) out.push(el);
  }
  return out;
}

export function installThemeApi(ctx, addCleanup) {
  if (!hasThemeSlot(ctx)) return null;
  var styles = new Map();
  var ownedListeners = new Set();

  function cleanupAll() {
    ownedListeners.forEach(function (entry) { ownerListeners.delete(entry.fn); });
    ownedListeners.clear();
    if (ownerSlug === ctx.slug) { ownerSlug = null; notifyOwner(); }
    Array.from(styles.keys()).forEach(function (id) {
      var entry = styles.get(id);
      if (!entry) return;
      entry.removed = true;
      try { if (entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el); } catch (e) {}
    });
    styles.clear();
  }

  function registerStyle(css, options) {
    if (typeof css !== 'string') throw new Error('ctx.theme.registerStyle 需要 CSS 字符串');
    var id = normalizeStyleId(options);
    var stale = findStyles(ctx.slug, id);
    for (var s = 0; s < stale.length; s++) {
      try { if (stale[s].parentNode) stale[s].parentNode.removeChild(stale[s]); } catch (e) {}
    }
    var old = styles.get(id);
    if (old) {
      old.removed = true;
      try { if (old.el && old.el.parentNode) old.el.parentNode.removeChild(old.el); } catch (e) {}
      styles.delete(id);
    }
    var head = (typeof document !== 'undefined' && (document.head || document.documentElement)) || null;
    if (!head) throw new Error('ctx.theme.registerStyle: document.head 不可用');
    var el = document.createElement('style');
    el.setAttribute(ATTR_SLUG, ctx.slug);
    el.setAttribute(ATTR_ID, id);
    el.textContent = css;
    head.appendChild(el);
    var entry = { el: el, removed: false, id: id };
    var handle = {
      id: id,
      update: function (nextCss) {
        if (typeof nextCss !== 'string') throw new Error('ctx.theme.registerStyle: update 需要 CSS 字符串');
        if (entry.removed) {
          var again = findStyles(ctx.slug, id);
          var target = again.length ? again[again.length - 1] : null;
          if (!target) {
            var fresh = document.createElement('style');
            fresh.setAttribute(ATTR_SLUG, ctx.slug);
            fresh.setAttribute(ATTR_ID, id);
            head.appendChild(fresh);
            target = fresh;
          }
          entry.el = target;
          entry.removed = false;
          styles.set(id, entry);
        }
        entry.el.textContent = nextCss;
        return handle;
      },
      remove: function () {
        if (entry.removed) return;
        entry.removed = true;
        try { if (entry.el && entry.el.parentNode) entry.el.parentNode.removeChild(entry.el); } catch (e) {}
        if (styles.get(id) === entry) styles.delete(id);
      }
    };
    styles.set(id, entry);
    return handle;
  }

  ctx.theme = {
    registerStyle: registerStyle,
    isActive: function () { return ownerSlug === ctx.slug && (typeof window === 'undefined' || !window.loadedPlugins || window.loadedPlugins[ctx.slug] === ctx); },
    owner: function () { return ownerSlug; },
    onOwnerChange: function (fn) {
      if (typeof fn !== 'function') throw new Error('ctx.theme.onOwnerChange 需要函数');
      var entry = { fn: fn, __slug: ctx.slug };
      ownerListeners.add(entry);
      ownedListeners.add(entry);
      var off = function () { ownerListeners.delete(entry); ownedListeners.delete(entry); };
      return off;
    }
  };
  if (typeof addCleanup === 'function') addCleanup(cleanupAll);
  ownerSlug = ctx.slug;
  notifyOwner();
  // 清理上一个页面周期/开发热重载遗留的同 slug 样式。
  try {
    // 旧版本没有 id 的节点可能只有 slug；统一按 slug 清理。
    if (typeof document !== 'undefined' && document.querySelectorAll) {
      var all = document.querySelectorAll('style[' + ATTR_SLUG + ']');
      for (var i = 0; i < all.length; i++) {
        var node = all[i];
        if (node.getAttribute(ATTR_SLUG) !== ctx.slug) continue;
        var nodeId = node.getAttribute(ATTR_ID);
        if (!nodeId || !styles.has(nodeId)) {
          try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {}
        }
      }
    }
  } catch (e) { log('theme: 清理遗留样式失败', e); }
  return ctx.theme;
}
