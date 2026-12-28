// 原生右键菜单 payload 的纯数据辅助（v2 ctx.menu）。
// 不渲染 HTML 菜单：只规范化、修改、再序列化 winhelper.popupMenu 的 content。

export const MENU_APP_MODES = Object.freeze({ main: 0, mini: 1, taskBar: 2, desktopLyrics: 3 });

function _hex2(n) { return (n & 255).toString(16).padStart(2, '0'); }

function _parseCssColor(value) {
  if (typeof value !== 'string') return null;
  var s = value.trim();
  if (!s) return null;
  var hm = /^#([0-9a-f]{3,8})$/i.exec(s);
  if (hm) {
    var h = hm[1];
    if (h.length === 3 || h.length === 4) {
      var r3 = parseInt(h[0] + h[0], 16), g3 = parseInt(h[1] + h[1], 16), b3 = parseInt(h[2] + h[2], 16);
      var a3 = h.length === 4 ? parseInt(h[3] + h[3], 16) / 255 : 1;
      return { r: r3, g: g3, b: b3, a: a3 };
    }
    if (h.length === 6 || h.length === 8) {
      return {
        r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16),
        a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1
      };
    }
    return null;
  }
  var rm = /^rgba?\(([^)]+)\)$/i.exec(s);
  if (!rm) return null;
  var parts = rm[1].split(/[\s,\/]+/).filter(Boolean);
  if (parts.length < 3) return null;
  function chan(v) {
    if (v.slice(-1) === '%') return Math.max(0, Math.min(255, Math.round(parseFloat(v) * 2.55)));
    return Math.max(0, Math.min(255, Math.round(parseFloat(v))));
  }
  var r = chan(parts[0]), g = chan(parts[1]), b = chan(parts[2]);
  if (!isFinite(r) || !isFinite(g) || !isFinite(b)) return null;
  var a = 1;
  if (parts.length > 3) {
    if (parts[3].slice(-1) === '%') a = parseFloat(parts[3]) / 100;
    else a = parseFloat(parts[3]);
    if (!isFinite(a)) a = 1;
    a = Math.max(0, Math.min(1, a));
  }
  return { r: r, g: g, b: b, a: a };
}

// 客户端 image_color 是 #AABBGGRR（不是 CSS #RRGGBBAA）。
export function decodeMenuColor(raw) {
  if (raw == null || raw === '') return null;
  var s = String(raw).trim();
  var m = /^#([0-9a-f]{8})$/i.exec(s);
  if (!m) return s;
  var h = m[1], a = parseInt(h.slice(0, 2), 16), b = parseInt(h.slice(2, 4), 16), g = parseInt(h.slice(4, 6), 16), r = parseInt(h.slice(6, 8), 16);
  if (a === 255) return '#' + _hex2(r) + _hex2(g) + _hex2(b);
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + (Math.round(a / 255 * 1000) / 1000) + ')';
}

export function encodeMenuColor(value, fallbackRaw) {
  var c = _parseCssColor(value);
  if (!c) return fallbackRaw != null ? String(fallbackRaw) : null;
  var a = Math.max(0, Math.min(255, Math.round(c.a * 255)));
  return '#' + _hex2(a) + _hex2(c.b) + _hex2(c.g) + _hex2(c.r);
}

function _isPlainItem(o) { return !!o && typeof o === 'object' && !Array.isArray(o); }

export function parseMenuContent(raw) {
  var list = raw;
  if (typeof raw === 'string') {
    try { list = JSON.parse(raw); } catch (e) { return null; }
  }
  if (!Array.isArray(list)) return null;
  var out = [];
  for (var i = 0; i < list.length; i++) {
    if (_isPlainItem(list[i])) out.push(list[i]);
  }
  return out;
}

function _attachRaw(item, raw) {
  try { Object.defineProperty(item, '__raw', { value: raw, writable: true, configurable: true, enumerable: false }); } catch (e) { item.__raw = raw; }
  return item;
}

export function normalizeMenuTree(rawItems) {
  var out = [];
  if (!Array.isArray(rawItems)) return out;
  for (var i = 0; i < rawItems.length; i++) {
    var raw = rawItems[i];
    if (!_isPlainItem(raw)) continue;
    if (raw.menu === false) continue;
    if (raw.separator) {
      out.push(_attachRaw({
        id: raw.menu_id != null ? String(raw.menu_id) : null,
        text: raw.text != null ? String(raw.text) : '',
        enabled: raw.enable !== false,
        separator: true,
        icon: raw.image_path ? String(raw.image_path) : null,
        iconColor: decodeMenuColor(raw.image_color),
        hotkey: raw.hotkey ? String(raw.hotkey) : null,
        children: [],
        hidden: false
      }, raw));
      continue;
    }
    var children = normalizeMenuTree(Array.isArray(raw.children) ? raw.children : []);
    out.push(_attachRaw({
      id: raw.menu_id != null && raw.menu_id !== '' ? String(raw.menu_id) : null,
      text: raw.text != null ? String(raw.text) : '',
      enabled: raw.enable !== false,
      separator: false,
      icon: raw.image_path ? String(raw.image_path) : null,
      iconColor: decodeMenuColor(raw.image_color),
      hotkey: raw.hotkey ? String(raw.hotkey) : null,
      children: children,
      hidden: false
    }, raw));
  }
  return out;
}

export function detectMenuKind(items) {
  var ids = {};
  (function walk(list) {
    for (var i = 0; i < list.length; i++) {
      var it = list[i];
      if (it.id && it.id.length < 96 && it.id.charAt(0) !== '{') ids[it.id] = true;
      if (it.children && it.children.length) walk(it.children);
    }
  })(items || []);
  if (ids.exitApp) return 'tray';
  if (ids.favorite || ids.download) return 'song';
  if (ids.playAll || ids.link) return 'playlist';
  if (ids.setting || ids.desktopLyric) return 'tray';
  return 'other';
}

function _findEntry(list, id) {
  for (var i = 0; i < list.length; i++) {
    var it = list[i];
    if (it.id != null && String(it.id) === String(id)) return { item: it, list: list, index: i };
    if (it.children && it.children.length) {
      var sub = _findEntry(it.children, id);
      if (sub) return sub;
    }
  }
  return null;
}

function _makeAddedItem(spec, slug, seq, state) {
  if (!_isPlainItem(spec)) throw new Error('ctx.menu: 菜单项必须是对象');
  var id = spec.id != null ? String(spec.id) : ('item' + (++state.seq));
  var item = {
    id: id,
    text: spec.text != null ? String(spec.text) : '',
    enabled: spec.enabled !== false,
    separator: spec.separator === true,
    icon: spec.icon != null ? String(spec.icon) : null,
    iconColor: spec.iconColor != null ? String(spec.iconColor) : (spec.icon_color != null ? String(spec.icon_color) : null),
    hotkey: spec.hotkey != null ? String(spec.hotkey) : null,
    children: [],
    hidden: false
  };
  if (spec.hidden === true) item.hidden = true;
  if (typeof spec.onClick === 'function') { try { Object.defineProperty(item, '__onClick', { value: spec.onClick, enumerable: false, configurable: true }); } catch (e) { item.__onClick = spec.onClick; } }
  var rawId = (spec.menuId != null) ? String(spec.menuId) : null;
  if (rawId != null) { try { Object.defineProperty(item, '__menuId', { value: rawId, enumerable: false, configurable: true }); } catch (e) { item.__menuId = rawId; } }
  else if (item.__onClick && slug) { try { Object.defineProperty(item, '__menuId', { value: 'extrancm.' + slug + '.' + id, enumerable: false, configurable: true }); } catch (e) { item.__menuId = 'extrancm.' + slug + '.' + id; } }
  if (item.__onClick && slug) { try { Object.defineProperty(item, '__slug', { value: slug, enumerable: false, configurable: true }); } catch (e) { item.__slug = slug; } }
  if (Array.isArray(spec.children)) {
    for (var i = 0; i < spec.children.length; i++) item.children.push(_makeAddedItem(spec.children[i], slug, seq, state));
  }
  return item;
}

export function createMenuView(items, options) {
  var appMode = options && options.appMode != null ? options.appMode : null;
  var slug = options && options.slug ? String(options.slug) : '';
  var state = { seq: 0 };
  var menu = {
    appMode: appMode,
    appModeName: appMode === 0 ? 'main' : appMode === 1 ? 'mini' : appMode === 2 ? 'taskBar' : appMode === 3 ? 'desktopLyrics' : 'unknown',
    kind: detectMenuKind(items),
    items: items
  };
  menu.find = function (id) { var f = _findEntry(menu.items, id); return f ? f.item : null; };
  menu.has = function (id) { return !!menu.find(id); };
  menu.hide = function (id) { var f = _findEntry(menu.items, id); if (!f) return false; f.item.hidden = true; return true; };
  menu.update = function (id, patch) {
    var f = _findEntry(menu.items, id); if (!f || !_isPlainItem(patch)) return false;
    var it = f.item;
    if (patch.text !== undefined) it.text = String(patch.text);
    if (patch.enabled !== undefined) it.enabled = patch.enabled !== false;
    if (patch.icon !== undefined) it.icon = patch.icon == null ? null : String(patch.icon);
    if (patch.iconColor !== undefined) { it.iconColor = patch.iconColor == null ? null : String(patch.iconColor); it.__iconColorTouched = true; }
    if (patch.hotkey !== undefined) it.hotkey = patch.hotkey == null ? null : String(patch.hotkey);
    if (patch.hidden !== undefined) it.hidden = patch.hidden === true;
    return true;
  };
  menu.addAfter = function (anchorId, spec) { var f = _findEntry(menu.items, anchorId); if (!f) return null; var it = _makeAddedItem(spec, slug, 0, state); f.list.splice(f.index + 1, 0, it); return it; };
  menu.addBefore = function (anchorId, spec) { var f = _findEntry(menu.items, anchorId); if (!f) return null; var it = _makeAddedItem(spec, slug, 0, state); f.list.splice(f.index, 0, it); return it; };
  menu.append = function (spec) { var it = _makeAddedItem(spec, slug, 0, state); menu.items.push(it); return it; };
  menu.prepend = function (spec) { var it = _makeAddedItem(spec, slug, 0, state); menu.items.unshift(it); return it; };
  menu.setIconColor = function (color) { var count = 0; (function walk(list) { for (var i = 0; i < list.length; i++) { var it = list[i]; if (!it.separator) { it.iconColor = color == null ? null : String(color); it.__iconColorTouched = true; if (it.iconColor != null) count++; } if (it.children && it.children.length) walk(it.children); } })(menu.items); return count; };
  return menu;
}

function _serializeItem(item) {
  var raw = item.__raw && typeof item.__raw === 'object' ? item.__raw : {};
  var base = Object.assign({}, raw);
  base.text = item.text != null ? String(item.text) : '';
  base.menu = true;
  base.enable = item.enabled !== false;
  base.separator = item.separator === true;
  if (item.separator) {
    base.children = null;
    base.menu_id = item.id != null ? String(item.id) : null;
    return base;
  }
  var children = serializeMenuTree(item.children || []);
  base.children = children.length ? children : null;
  var serializedId = (item.__menuId !== undefined) ? item.__menuId : item.id;
  base.menu_id = serializedId != null ? String(serializedId) : null;
  if (item.icon != null) base.image_path = String(item.icon); else delete base.image_path;
  if (item.iconColor != null) base.image_color = encodeMenuColor(item.iconColor, raw.image_color); else if (item.__iconColorTouched) delete base.image_color; else if (raw.image_color !== undefined) base.image_color = raw.image_color;
  if (item.hotkey != null) base.hotkey = String(item.hotkey); else delete base.hotkey;
  return base;
}

export function serializeMenuTree(items) {
  var out = [];
  if (!Array.isArray(items)) return out;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it || it.hidden) continue;
    if (it.separator) {
      if (out.length === 0 || out[out.length - 1].separator) continue;
      out.push(_serializeItem(it));
      continue;
    }
    out.push(_serializeItem(it));
  }
  while (out.length && out[out.length - 1].separator) out.pop();
  return out;
}

export function collectMenuActions(items, sink) {
  if (!Array.isArray(items)) return;
  for (var i = 0; i < items.length; i++) {
    var it = items[i];
    if (!it) continue;
    if (typeof it.__onClick === 'function') {
      var mid = it.__menuId !== undefined ? String(it.__menuId) : (it.id != null ? String(it.id) : '');
      if (mid) sink(mid, it.__onClick, it);
    }
    if (it.children && it.children.length) collectMenuActions(it.children, sink);
  }
}
