// 页面运行时 - 页面状态、安全内容区与返回适配（ctx.pages）
// 数据源：
//   - 播放页：dva store 的 page:vinylPage（opening/opened/closing/closed、externalBarHidden、isVinylFullscreen）
//   - 主页面：可见的 #page_pc_* 容器（store 的 page:* 是缓存，router 路径在 SPA 下不变）
//   - 几何：实时读取原生导航/顶栏/底栏，由框架维护，插件不再硬编码选择器
import { log } from './core.js';
import { getStore } from './store.js';
import { derivePageSnapshot, computeContentRegion } from './pages-pure.js';
import { mountLayer, acquirePlayerContentIsolation, releasePlayerContentIsolation } from './layers.js';

const PLAYER_OPEN_STATES = { opening: true, opened: true, closing: true };
const FALLBACK_PLAYER_IDS = ['page_pc_songplay', 'page_pc_voiceplay', 'page_pc_userfm_songplay'];
const CHROME_IDS = {
  page_pc_main_tab: true,
  page_pc_main_nav: true,
  page_pc_mini_bar: true,
  page_pc_songplay: true,
  page_pc_voiceplay: true,
  page_pc_userfm_songplay: true
};
const CLOSE_SELECTORS = [
  '#vinyl-page-container .page-header [data-testid="tid_vinyl_unfold_btn"]',
  '#vinyl-page-container [data-testid="tid_vinyl_unfold_btn"]',
  '.page-header [data-testid="tid_vinyl_unfold_btn"]',
  '.page-header .close-btn',
  '.page-header .close button',
  '.close-btn',
  'button[title="收起播放页"]',
  'button[title="关闭正在播放页"]',
  '[title="收起播放页"]',
  '[title="关闭正在播放页"]'
];
const POLL_MS = 100;
const BACK_WAIT_MS = 800;

let snapshot = null;
let snapshotSignature = '';
let listeners = new Set();
let regionListeners = new Set();
let lastRegionSignature = '';
let timer = null;
let started = false;
let backRun = null;

function safeString(value, fallback) {
  return value == null ? fallback : String(value);
}

function visibleElement(selector, scope) {
  const root = scope || (typeof document !== 'undefined' ? document : null);
  if (!root || typeof root.querySelector !== 'function') return null;
  const list = root.querySelectorAll(selector);
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (!el || !el.isConnected) continue;
    try {
      const cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    } catch (e) {}
  }
  return null;
}

function rectOf(el) {
  if (!el || !el.isConnected) return null;
  try {
    const r = el.getBoundingClientRect();
    return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
  } catch (e) { return null; }
}

function findMainPageId() {
  if (typeof document === 'undefined' || !document.querySelectorAll) return null;
  const vinyl = document.getElementById('vinyl-page-container');
  const list = document.querySelectorAll('[id^="page_pc_"]');
  let bestId = null;
  let bestArea = 0;
  for (let i = 0; i < list.length; i++) {
    const el = list[i];
    if (!el || !el.id || CHROME_IDS[el.id]) continue;
    if (vinyl && vinyl.contains(el)) continue;
    try {
      const cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 20) continue;
      const area = r.width * r.height;
      if (area > bestArea) { bestId = el.id; bestArea = area; }
    } catch (e) {}
  }
  return bestId;
}

function findFallbackPlayerPageId() {
  if (typeof document === 'undefined') return null;
  const vinyl = document.getElementById('vinyl-page-container');
  for (let i = 0; i < FALLBACK_PLAYER_IDS.length; i++) {
    const id = FALLBACK_PLAYER_IDS[i];
    const el = document.getElementById(id);
    if (!el || !el.isConnected) continue;
    if (vinyl && vinyl.contains(el)) continue;
    try {
      const cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none') continue;
      // takeover 激活时会隐藏被覆盖的回退页；此时仍应视为打开，避免检测与隔离互相打架。
      const takeoverHidden = el.getAttribute('data-extrancm-takeover-hidden') === '1';
      if (!takeoverHidden && cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width >= 20 && r.height >= 20) return id;
    } catch (e) {}
  }
  return null;
}

function findBottomBarRect(viewportHeight) {
  if (typeof document === 'undefined') return null;
  const candidates = [];
  ['footer', '#page_pc_mini_bar'].forEach(function (selector) {
    const list = document.querySelectorAll(selector);
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (!el || !el.isConnected) continue;
      try {
        const cs = window.getComputedStyle(el);
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top > viewportHeight * 0.4) candidates.push({ top: r.top, height: r.height, width: r.width });
      } catch (e) {}
    }
  });
  if (!candidates.length) return null;
  candidates.sort(function (a, b) { return a.top - b.top; });
  return candidates[0];
}

// 原生客户端在 vinyl 页面关闭后偶尔会残留 body.vinyl-mode / vinyl-mainpage-hidden（隐藏主内容）；
// 播放页已 closed 且 vinyl 容器不可见时清理，避免主界面空白。
function repairStaleVinylClasses(playerState) {
  try {
    if (playerState === 'opening' || playerState === 'opened' || playerState === 'closing') return;
    if (typeof document === 'undefined' || !document.body) return;
    const body = document.body;
    const hasMode = body.classList.contains('vinyl-mode');
    const hasHidden = body.classList.contains('vinyl-mainpage-hidden');
    if (!hasMode && !hasHidden) return;
    const vinylEl = document.getElementById('vinyl-page-container');
    if (vinylEl) {
      const cs = getComputedStyle(vinylEl);
      const r = vinylEl.getBoundingClientRect();
      if (cs.display !== 'none' && cs.visibility !== 'hidden' && r.width > 0 && r.height > 0) return;
    }
    if (hasMode) body.classList.remove('vinyl-mode');
    if (hasHidden) body.classList.remove('vinyl-mainpage-hidden');
    log('已清理残留的 vinyl-mode/vinyl-mainpage-hidden（播放页已关闭）');
  } catch (e) {}
}

function readRawSnapshot() {
  let state = {};
  try {
    const store = getStore();
    if (store && typeof store.getState === 'function') state = store.getState() || {};
  } catch (e) {}
  const vinyl = state['page:vinylPage'] || {};
  const playerState = safeString(vinyl.pageState, 'closed');
  repairStaleVinylClasses(playerState);
  const vinylOpen = !!PLAYER_OPEN_STATES[playerState];
  const fallbackId = playerState === 'closed' ? findFallbackPlayerPageId() : null;
  const mainId = findMainPageId();
  const routerLocation = state.router && state.router.location ? state.router.location : null;
  let loc = routerLocation || {};
  if (!routerLocation && typeof location !== 'undefined') {
    loc = { pathname: location.pathname, search: location.search, hash: location.hash };
  }
  let footerHidden = false;
  if (vinylOpen) {
    const vinylEl = typeof document !== 'undefined' ? document.getElementById('vinyl-page-container') : null;
    footerHidden = !visibleElement('.page-footer', vinylEl || document);
  } else if (fallbackId) {
    const vh = (typeof window !== 'undefined' && window.innerHeight) || 0;
    footerHidden = !findBottomBarRect(vh);
  }
  return derivePageSnapshot({ vinylPage: vinyl, fallbackPageId: fallbackId, mainId: mainId, route: loc, footerHidden: footerHidden });
}

function signatureOf(value) {
  try { return JSON.stringify(value); } catch (e) { return ''; }
}

function copySnapshot(value) {
  return {
    kind: value.kind,
    player: Object.assign({}, value.player),
    main: Object.assign({}, value.main),
    route: Object.assign({}, value.route)
  };
}

let transitionTimer = null;
const playerSlotMounts = new Set();

function updatePlayerSlots() {
  playerSlotMounts.forEach(function (fn) { try { fn(); } catch (e) {} });
}

function playerTransitioning() {
  return !!(snapshot && snapshot.player && (snapshot.player.state === 'opening' || snapshot.player.state === 'closing'));
}

function syncTransitionTicker() {
  const active = playerTransitioning();
  if (active && !transitionTimer) {
    transitionTimer = setInterval(function () {
      try { refreshSnapshot(); } catch (e) {}
      try { if (regionListeners.size) refreshRegion(); } catch (e) {}
      try { updatePlayerSlots(); } catch (e) {}
    }, 16);
  } else if (!active && transitionTimer) {
    clearInterval(transitionTimer);
    transitionTimer = null;
  }
}

function emitPageChange(next) {
  Array.from(listeners).forEach(function (fn) {
    try { fn(copySnapshot(next)); } catch (e) { log('页面变化回调失败:', e); }
  });
}

function refreshSnapshot() {
  const next = readRawSnapshot();
  const signature = signatureOf(next);
  if (signature !== snapshotSignature) {
    snapshot = next;
    snapshotSignature = signature;
    emitPageChange(next);
    if (regionListeners.size) refreshRegion();
    syncTransitionTicker();
    return true;
  }
  if (!snapshot) snapshot = next;
  syncTransitionTicker();
  return false;
}

function measureRegion() {
  const viewport = {
    width: (typeof window !== 'undefined' && window.innerWidth) || 0,
    height: (typeof window !== 'undefined' && window.innerHeight) || 0
  };
  if (!snapshot) {
    try { snapshot = readRawSnapshot(); snapshotSignature = signatureOf(snapshot); } catch (e) {}
  }
  const snap = snapshot;
  const playerMode = !!(snap && snap.player && snap.player.open && snap.player.source === 'vinyl');
  const vinyl = typeof document !== 'undefined' ? document.getElementById('vinyl-page-container') : null;
  if (playerMode) {
    // 展开/收起动画期间跟随原生页头/页脚的真实位置；配合 transition ticker 逐帧更新，
    // 接管层可贴合原生内容区一起滑入/滑出。
    const header = visibleElement('.page-header', vinyl || document);
    const footer = visibleElement('.page-footer', vinyl || document);
    return computeContentRegion({
      mode: 'player',
      viewport: viewport,
      header: rectOf(header),
      footer: rectOf(footer)
    });
  }
  const sidebar = visibleElement('#page_pc_main_tab');
  const topbar = visibleElement('#page_pc_main_nav');
  const bottomBar = findBottomBarRect(viewport.height);
  return computeContentRegion({
    mode: 'main',
    viewport: viewport,
    sidebar: rectOf(sidebar),
    topbar: rectOf(topbar),
    bottomBar: bottomBar
  });
}

function refreshRegion() {
  if (!regionListeners.size) return;
  const region = measureRegion();
  const signature = signatureOf(region);
  if (signature === lastRegionSignature) return;
  lastRegionSignature = signature;
  Array.from(regionListeners).forEach(function (fn) {
    try { fn(Object.assign({}, region)); } catch (e) { log('内容区回调失败:', e); }
  });
}

function playerStateNow() {
  try {
    const store = getStore();
    if (store && typeof store.getState === 'function') {
      const state = store.getState() || {};
      const vinyl = state['page:vinylPage'] || {};
      if (vinyl.pageState) return String(vinyl.pageState);
    }
  } catch (e) {}
  return snapshot && snapshot.player ? snapshot.player.state : 'closed';
}

function sleep(ms) {
  return new Promise(function (resolve) { setTimeout(resolve, ms); });
}

function playerOpenNow() {
  if (PLAYER_OPEN_STATES[playerStateNow()]) return true;
  return playerStateNow() === 'closed' && !!findFallbackPlayerPageId();
}

async function waitForClosed(timeoutMs, allowFallback) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (allowFallback) { if (!playerOpenNow()) return true; }
    else if (playerStateNow() === 'closed') return true;
    await sleep(40);
  }
  return allowFallback ? !playerOpenNow() : playerStateNow() === 'closed';
}

function findCloseControl() {
  let vinyl = null;
  try { vinyl = document.getElementById('vinyl-page-container'); } catch (e) {}
  const scopes = [];
  if (vinyl) scopes.push(vinyl);
  scopes.push(document);
  for (let s = 0; s < scopes.length; s++) {
    for (let i = 0; i < CLOSE_SELECTORS.length; i++) {
      const el = visibleElement(CLOSE_SELECTORS[i], scopes[s]);
      if (el) return el;
    }
  }
  return null;
}

function simulatePointerWake() {
  try {
    const ev = new MouseEvent('mousemove', {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: Math.round((window.innerWidth || 0) / 2),
      clientY: Math.round((window.innerHeight || 0) / 2)
    });
    document.dispatchEvent(ev);
    window.dispatchEvent(ev);
  } catch (e) {}
}

function triggerEscape() {
  try {
    const ev = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
    document.dispatchEvent(ev);
    window.dispatchEvent(ev);
  } catch (e) {}
}

export async function back() {
  refreshSnapshot();
  if (!snapshot || !snapshot.player || !snapshot.player.open) {
    return { ok: false, error: '播放页未打开', method: 'none' };
  }
  if (backRun) return backRun;
  const pageSource = snapshot.player.source;
  backRun = (async function () {
    try {
      if (pageSource === 'page') {
        // 旧式/FM/语音播放页没有统一关闭命令，只能尝试 Esc 并观察页面是否消失。
        triggerEscape();
        if (await waitForClosed(800, true)) return { ok: true, method: 'escape' };
        return { ok: false, error: '当前播放页不支持由框架返回，请使用原生返回/导航', method: 'unsupported' };
      }
      let control = findCloseControl();
      if (control) {
        try { control.click(); } catch (e) {}
        if (await waitForClosed(BACK_WAIT_MS)) return { ok: true, method: 'native-button' };
      }
      simulatePointerWake();
      await sleep(220);
      control = findCloseControl();
      if (control) {
        try { control.click(); } catch (e) {}
        if (await waitForClosed(BACK_WAIT_MS)) return { ok: true, method: 'native-button-after-wake' };
      }
      triggerEscape();
      if (await waitForClosed(600)) return { ok: true, method: 'escape' };
      return { ok: false, error: '未能关闭播放页', method: 'failed' };
    } catch (e) {
      return { ok: false, error: safeString(e && e.message, String(e)), method: 'error' };
    }
  })().finally(function () { backRun = null; });
  return backRun;
}

// 原生播放页内容插槽：把节点挂进 #vinyl-page-container（位于原生页头/页脚之间），
// 隐藏原生播放页内容，由原生容器的展开/收起动画直接带动节点移动；插件无需选择器、无需追踪 region。
export function mountPlayerContent(node, options) {
  if (!node || node.nodeType !== 1) throw new Error('ctx.pages.mount 需要 DOM 元素');
  if (typeof document === 'undefined') throw new Error('无法访问 document');
  const container = document.getElementById('vinyl-page-container');
  if (!container) throw new Error('当前没有原生播放页容器（slot: player-content 仅支持黑胶播放页）');
  const footer = container.querySelector('.page-footer');
  const fullBleed = !!(options && options.fullBleed === true);
  const hideFooter = !!(options && options.hideFooter === true);
  const prev = {};
  ['position', 'left', 'top', 'width', 'height', 'boxSizing', 'zIndex', 'pointerEvents'].forEach(function (key) { prev[key] = node.style[key]; });
  acquirePlayerContentIsolation();
  node.style.position = 'absolute';
  node.style.boxSizing = 'border-box';
  node.style.pointerEvents = 'auto';
  node.style.zIndex = fullBleed ? '0' : '1';
  node.style.left = '0px';
  node.style.top = '0px';
  node.style.width = '0px';
  node.style.height = '0px';
  if (footer && footer.parentNode === container) container.insertBefore(node, footer);
  else container.appendChild(node);
  // fullBleed：节点铺满整个原生播放页容器（z-index 0，位于原生页头/页脚下方），
  // 原生页头/页脚仍可交互，但临时透明化其背景，让节点背景从页头到页脚连续；卸载时恢复。
  const chromeSaved = new Map();
  const CHROME_PROPS = ['background-color', 'background-image', 'backdrop-filter', '-webkit-backdrop-filter', 'display'];
  function saveChrome(el) {
    return CHROME_PROPS.map(function (prop) {
      return { prop: prop, value: el.style.getPropertyValue(prop), priority: el.style.getPropertyPriority(prop) };
    });
  }
  function restoreChrome(el, saved) {
    saved.forEach(function (entry) {
      if (entry.value) el.style.setProperty(entry.prop, entry.value, entry.priority);
      else el.style.removeProperty(entry.prop);
    });
  }
  function syncChrome(headerEl, footerEl) {
    const wanted = [];
    if (fullBleed) {
      if (headerEl) wanted.push(headerEl);
      if (footerEl) {
        wanted.push(footerEl);
        const miniBar = footerEl.querySelector('#page_pc_mini_bar');
        if (miniBar) wanted.push(miniBar);
        // 原生底栏 wrapper 带 backdrop-filter: blur(120px) 和 3% 白底；
        // 整页背景下透明化后，它会在悬停/重绘时对背后的渐变/光晕做不确定采样（底部左侧偶发变亮），一并关闭。
        const barWrapper = footerEl.querySelector('[class*="VinylPageBarWrapper"]');
        if (barWrapper) wanted.push(barWrapper);
      }
    }
    Array.from(chromeSaved.keys()).forEach(function (el) {
      if (wanted.indexOf(el) === -1 || !el.isConnected) {
        restoreChrome(el, chromeSaved.get(el));
        chromeSaved.delete(el);
      }
    });
    wanted.forEach(function (el) {
      if (!chromeSaved.has(el)) chromeSaved.set(el, saveChrome(el));
      el.style.setProperty('background-color', 'transparent', 'important');
      el.style.setProperty('background-image', 'none', 'important');
      el.style.setProperty('backdrop-filter', 'none', 'important');
      el.style.setProperty('-webkit-backdrop-filter', 'none', 'important');
    });
    // hideFooter：隐藏原生底栏（进度条 + 迷你播放条）；隐藏后 geometry 的 footer 视为不可见，inset-bottom 归零。
    if (hideFooter && footerEl && chromeSaved.has(footerEl)) {
      footerEl.style.setProperty('display', 'none', 'important');
    }
  }
  function isShown(el) {
    if (!el || !el.isConnected) return false;
    try {
      const cs = getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (e) { return false; }
  }
  function applyGeometry() {
    if (!container.isConnected) return;
    const cr = container.getBoundingClientRect();
    // 全屏切换时原生页头/页脚会卸载或重建，每次重新查询，避免几何停留在旧状态。
    const headerEl = container.querySelector('.page-header');
    const footerEl = container.querySelector('.page-footer');
    syncChrome(headerEl, footerEl);
    const hr = isShown(headerEl) ? headerEl.getBoundingClientRect() : null;
    const fr = isShown(footerEl) ? footerEl.getBoundingClientRect() : null;
    if (fullBleed) {
      const insetTop = hr ? Math.max(0, Math.round(hr.bottom - cr.top)) : 0;
      const insetBottom = fr ? Math.max(0, Math.round(cr.bottom - fr.top)) : 0;
      node.style.left = '0px';
      node.style.top = '0px';
      node.style.width = Math.max(0, Math.round(cr.width)) + 'px';
      node.style.height = Math.max(0, Math.round(cr.height)) + 'px';
      node.style.setProperty('--extrancm-player-inset-top', insetTop + 'px');
      node.style.setProperty('--extrancm-player-inset-bottom', insetBottom + 'px');
      return;
    }
    const top = hr ? Math.max(0, Math.round(hr.bottom - cr.top)) : 0;
    const bottom = fr ? Math.max(0, Math.round(fr.top - cr.top)) : Math.max(0, Math.round(cr.height));
    node.style.left = '0px';
    node.style.top = top + 'px';
    node.style.width = Math.max(0, Math.round(cr.width)) + 'px';
    node.style.height = Math.max(0, bottom - top) + 'px';
  }
  playerSlotMounts.add(applyGeometry);
  applyGeometry();
  let stopped = false;
  return function unmount() {
    if (stopped) return;
    stopped = true;
    playerSlotMounts.delete(applyGeometry);
    Array.from(chromeSaved.entries()).forEach(function (entry) {
      if (entry[0].isConnected) restoreChrome(entry[0], entry[1]);
    });
    chromeSaved.clear();
    try {
      node.style.removeProperty('--extrancm-player-inset-top');
      node.style.removeProperty('--extrancm-player-inset-bottom');
    } catch (e) {}
    try { if (node.parentNode) node.parentNode.removeChild(node); } catch (e) {}
    Object.keys(prev).forEach(function (key) { node.style[key] = prev[key]; });
    releasePlayerContentIsolation();
  };
}

export function mountContent(node, options) {
  if (!node || node.nodeType !== 1) throw new Error('ctx.pages.mount 需要 DOM 元素');
  const opts = options || {};
  if (opts.slot !== undefined) {
    if (String(opts.slot) !== 'player-content') throw new Error("ctx.pages.mount slot 只支持 'player-content'");
    return mountPlayerContent(node, opts);
  }
  if (String(opts.area || 'content') !== 'content') throw new Error('ctx.pages.mount 目前只支持 area: content');
  const layerName = String(opts.layer || 'content');
  if (layerName !== 'content' && layerName !== 'takeover') throw new Error("ctx.pages.mount layer 只能是 'content' 或 'takeover'");
  const prev = {};
  ['position', 'left', 'top', 'width', 'height', 'boxSizing'].forEach(function (key) { prev[key] = node.style[key]; });
  node.style.position = 'fixed';
  node.style.boxSizing = 'border-box';
  const offLayer = mountLayer(layerName, node, { isolate: opts.isolate === undefined ? true : opts.isolate });
  let stopped = false;
  function applyRect(rect) {
    if (stopped || !rect) return;
    node.style.left = rect.left + 'px';
    node.style.top = rect.top + 'px';
    node.style.width = rect.width + 'px';
    node.style.height = rect.height + 'px';
  }
  let offRegion = null;
  try {
    offRegion = attachRegion('content', applyRect, true);
  } catch (e) {
    try { offLayer(); } catch (e2) {}
    throw e;
  }
  return function unmount() {
    if (stopped) return;
    stopped = true;
    try { if (offRegion) offRegion(); } catch (e) {}
    try { offLayer(); } catch (e) {}
    Object.keys(prev).forEach(function (key) { node.style[key] = prev[key]; });
  };
}

export function current() {
  refreshSnapshot();
  return snapshot ? copySnapshot(snapshot) : derivePageSnapshot({});
}

export function onChange(fn) {
  if (typeof fn !== 'function') throw new Error('ctx.pages.onChange 需要函数');
  listeners.add(fn);
  return function () { listeners.delete(fn); };
}

export function region(kind) {
  if (String(kind || 'content') !== 'content') throw new Error('ctx.pages.region 只支持 content');
  refreshSnapshot();
  return measureRegion();
}

function attachRegion(kind, fn, skipRefresh) {
  if (String(kind || 'content') !== 'content') throw new Error('ctx.pages.watchRegion 只支持 content');
  if (typeof fn !== 'function') throw new Error('ctx.pages.watchRegion 需要函数');
  if (!skipRefresh) refreshSnapshot();
  const initial = measureRegion();
  lastRegionSignature = signatureOf(initial);
  regionListeners.add(fn);
  try { fn(Object.assign({}, initial)); } catch (e) { log('内容区回调失败:', e); }
  return function () { regionListeners.delete(fn); };
}

export function watchRegion(kind, fn) {
  return attachRegion(kind, fn, false);
}

export function startPagesMonitor() {
  if (started) return;
  started = true;
  refreshSnapshot();
  timer = setInterval(function () {
    try { refreshSnapshot(); } catch (e) {}
    try { if (regionListeners.size) refreshRegion(); } catch (e) {}
    try { updatePlayerSlots(); } catch (e) {}
  }, POLL_MS);
}

export function stopPagesMonitor() {
  if (timer) { clearInterval(timer); timer = null; }
  if (transitionTimer) { clearInterval(transitionTimer); transitionTimer = null; }
  started = false;
}
