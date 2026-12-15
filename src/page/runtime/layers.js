// 页面运行时 - 受控 UI 层级容器
// 每个层级都是一个独立 stacking context，插件内部的 z-index 不会越过本层。
const LAYERS = {
  underlay: -1,
  content: 1000,
  takeover: 1500,
  floating: 10000,
  overlay: 20000,
  modal: 30000,
  toast: 40000
};
const roots = {};
const TAKEOVER_ATTR = 'data-extrancm-takeover-hidden';
const TAKEOVER_CHROME_IDS = { page_pc_main_tab: true, page_pc_main_nav: true, page_pc_mini_bar: true };
let takeoverCount = 0;
let takeoverObserver = null;
let applyingIsolation = false;
const isolatedNodes = new Map();

// isolate:'player'：只隐藏原生播放页内容（#vinyl-page-container #page_pc_songplay），
// 保留原生页头/页脚与主页面，让接管层跟随原生展开/收起动画且不露出原生内容。
let playerContentCount = 0;
let playerContentObserver = null;
let playerContentEl = null;
let playerContentSaved = null;

function restorePlayerContentIsolation() {
  if (!playerContentEl || !playerContentSaved) { playerContentEl = null; playerContentSaved = null; return; }
  try {
    const el = playerContentEl;
    const saved = playerContentSaved;
    if (saved.visibility) el.style.setProperty('visibility', saved.visibility, saved.visibilityPriority || '');
    else el.style.removeProperty('visibility');
    if (saved.ariaHidden === null) el.removeAttribute('aria-hidden');
    else el.setAttribute('aria-hidden', saved.ariaHidden);
    if (saved.inert === null) el.removeAttribute('inert');
    else el.setAttribute('inert', saved.inert);
  } catch (e) {}
  playerContentEl = null;
  playerContentSaved = null;
}

function applyPlayerContentIsolation() {
  try {
    if (typeof document === 'undefined') return;
    const el = document.querySelector('#vinyl-page-container #page_pc_songplay');
    if (!el) return;
    if (el !== playerContentEl) {
      restorePlayerContentIsolation();
      playerContentEl = el;
      playerContentSaved = {
        visibility: el.style.getPropertyValue('visibility'),
        visibilityPriority: el.style.getPropertyPriority('visibility'),
        ariaHidden: el.getAttribute('aria-hidden'),
        inert: el.hasAttribute('inert') ? (el.getAttribute('inert') || '') : null
      };
    }
    el.style.setProperty('visibility', 'hidden', 'important');
    el.setAttribute('aria-hidden', 'true');
    el.setAttribute('inert', '');
  } catch (e) {}
}

function startPlayerContentIsolation() {
  applyPlayerContentIsolation();
  if (playerContentObserver || typeof MutationObserver === 'undefined') return;
  try {
    playerContentObserver = new MutationObserver(function () { applyPlayerContentIsolation(); });
    if (document.body) playerContentObserver.observe(document.body, { childList: true, subtree: true });
  } catch (e) {}
}

function stopPlayerContentIsolation() {
  if (playerContentObserver) { try { playerContentObserver.disconnect(); } catch (e) {} playerContentObserver = null; }
  restorePlayerContentIsolation();
}

export function acquirePlayerContentIsolation() {
  playerContentCount += 1;
  if (playerContentCount === 1) startPlayerContentIsolation();
}

export function releasePlayerContentIsolation() {
  playerContentCount = Math.max(0, playerContentCount - 1);
  if (playerContentCount === 0) stopPlayerContentIsolation();
}

function collectTakeoverNodes() {
  if (typeof document === 'undefined') return [];
  const nodes = [];
  const seen = new Set();
  function add(el) {
    if (!el || el.nodeType !== 1 || seen.has(el)) return;
    seen.add(el);
    nodes.push(el);
  }
  const vinyl = document.getElementById('vinyl-page-container');
  if (vinyl) {
    Array.prototype.slice.call(vinyl.children || []).forEach(function (child) {
      if (!child || child.nodeType !== 1) return;
      try {
        if (child.matches && child.matches('.page-header, .page-footer')) return;
      } catch (e) {}
      if (/^(STYLE|SCRIPT|LINK)$/.test(child.tagName)) return;
      add(child);
    });
    Array.prototype.slice.call(vinyl.querySelectorAll('[id^="page_pc_"]') || []).forEach(add);
  }
  Array.prototype.slice.call(document.querySelectorAll('[id^="page_pc_"]') || []).forEach(function (el) {
    if (!el || !el.id || TAKEOVER_CHROME_IDS[el.id]) return;
    add(el);
  });
  return nodes;
}

function applyTakeoverIsolation() {
  if (applyingIsolation || typeof document === 'undefined') return;
  applyingIsolation = true;
  try {
    collectTakeoverNodes().forEach(function (el) {
      if (isolatedNodes.has(el)) return;
      const saved = {
        visibility: el.style.getPropertyValue('visibility'),
        visibilityPriority: el.style.getPropertyPriority('visibility'),
        ariaHidden: el.getAttribute('aria-hidden'),
        inert: el.getAttribute('inert')
      };
      isolatedNodes.set(el, saved);
      try {
        el.style.setProperty('visibility', 'hidden', 'important');
        el.setAttribute('aria-hidden', 'true');
        el.setAttribute('inert', '');
        el.setAttribute(TAKEOVER_ATTR, '1');
      } catch (e) {}
    });
  } finally {
    applyingIsolation = false;
  }
}

function restoreTakeoverIsolation() {
  isolatedNodes.forEach(function (saved, el) {
    try {
      if (saved.visibility) el.style.setProperty('visibility', saved.visibility, saved.visibilityPriority || '');
      else el.style.removeProperty('visibility');
      if (saved.ariaHidden === null) el.removeAttribute('aria-hidden');
      else el.setAttribute('aria-hidden', saved.ariaHidden);
      if (saved.inert === null) el.removeAttribute('inert');
      else el.setAttribute('inert', saved.inert);
      el.removeAttribute(TAKEOVER_ATTR);
    } catch (e) {}
  });
  isolatedNodes.clear();
}

function startTakeoverIsolation() {
  applyTakeoverIsolation();
  if (takeoverObserver || typeof MutationObserver === 'undefined') return;
  try {
    takeoverObserver = new MutationObserver(function () {
      applyTakeoverIsolation();
    });
    if (document.body) takeoverObserver.observe(document.body, { childList: true, subtree: true });
  } catch (e) {
    takeoverObserver = null;
  }
}

function stopTakeoverIsolation() {
  if (takeoverObserver) {
    try { takeoverObserver.disconnect(); } catch (e) {}
    takeoverObserver = null;
  }
  restoreTakeoverIsolation();
}

export function isLayer(name) {
  return Object.prototype.hasOwnProperty.call(LAYERS, String(name || ''));
}

export function layerZ(name) {
  var key = String(name || '');
  if (!isLayer(key)) throw new Error('未知 UI 层级: ' + key);
  return LAYERS[key];
}

export function ensureLayerRoots() {
  if (typeof document === 'undefined') return roots;
  var parent = document.body || document.documentElement;
  if (!parent) return roots;
  Object.keys(LAYERS).forEach(function (name) {
    if (roots[name] && roots[name].isConnected) return;
    var el = document.getElementById('extrancm-layer-' + name);
    if (!el) {
      el = document.createElement('div');
      el.id = 'extrancm-layer-' + name;
      el.setAttribute('data-extrancm-layer', name);
      el.style.cssText = 'position:fixed;inset:0;pointer-events:none;isolation:isolate;z-index:' + LAYERS[name] + ';';
      parent.appendChild(el);
    }
    roots[name] = el;
  });
  return roots;
}

export function mountLayer(name, node, options) {
  var key = String(name || '');
  var isolate = !options || options.isolate !== false;
  var isolateMode = key === 'takeover' ? (options && options.isolate === 'player' ? 'player' : (options && options.isolate === false ? 'none' : 'full')) : 'none';
  var root = ensureLayerRoots()[key];
  if (!root) throw new Error('未知 UI 层级: ' + key);
  if (!node || node.nodeType !== 1) throw new Error('layer.mount 需要 DOM 元素');
  if (node.parentNode) node.parentNode.removeChild(node);
  node.style.pointerEvents = key === 'underlay' ? 'none' : 'auto';
  root.appendChild(node);
  var isolated = key === 'takeover' && isolate;
  if (isolateMode === 'full') {
    takeoverCount += 1;
    if (takeoverCount === 1) startTakeoverIsolation();
  } else if (isolateMode === 'player') {
    acquirePlayerContentIsolation();
  }
  var removed = false;
  return function () {
    if (removed) return;
    removed = true;
    try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {}
    if (isolateMode === 'full') {
      takeoverCount = Math.max(0, takeoverCount - 1);
      if (takeoverCount === 0) stopTakeoverIsolation();
    } else if (isolateMode === 'player') {
      releasePlayerContentIsolation();
    }
  };
}
