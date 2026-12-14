// 页面运行时 - 页面状态、安全内容区与返回适配（ctx.pages）
// 数据源：
//   - 播放页：dva store 的 page:vinylPage（opening/opened/closing/closed、externalBarHidden、isVinylFullscreen）
//   - 主页面：可见的 #page_pc_* 容器（store 的 page:* 是缓存，router 路径在 SPA 下不变）
//   - 几何：实时读取原生导航/顶栏/底栏，由框架维护，插件不再硬编码选择器
import { log } from './core.js';
import { getStore } from './store.js';
import { derivePageSnapshot, computeContentRegion } from './pages-pure.js';

const PLAYER_OPEN_STATES = { opening: true, opened: true };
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

function readRawSnapshot() {
  let state = {};
  try {
    const store = getStore();
    if (store && typeof store.getState === 'function') state = store.getState() || {};
  } catch (e) {}
  const vinyl = state['page:vinylPage'] || {};
  const playerState = safeString(vinyl.pageState, 'closed');
  const open = !!PLAYER_OPEN_STATES[playerState];
  const mainId = findMainPageId();
  const routerLocation = state.router && state.router.location ? state.router.location : null;
  let loc = routerLocation || {};
  if (!routerLocation && typeof location !== 'undefined') {
    loc = { pathname: location.pathname, search: location.search, hash: location.hash };
  }
  return derivePageSnapshot({ vinylPage: vinyl, mainId: mainId, route: loc });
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
    return true;
  }
  if (!snapshot) snapshot = next;
  return false;
}

function measureRegion() {
  const viewport = {
    width: (typeof window !== 'undefined' && window.innerWidth) || 0,
    height: (typeof window !== 'undefined' && window.innerHeight) || 0
  };
  const snap = snapshot || (refreshSnapshot(), snapshot);
  const playerMode = !!(snap && snap.player && snap.player.open);
  const vinyl = typeof document !== 'undefined' ? document.getElementById('vinyl-page-container') : null;
  if (playerMode) {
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
  let bottomBar = null;
  const candidates = [];
  ['footer', '#page_pc_mini_bar'].forEach(function (selector) {
    if (typeof document === 'undefined') return;
    const list = document.querySelectorAll(selector);
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (!el || !el.isConnected) continue;
      try {
        const cs = window.getComputedStyle(el);
        if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0 && r.top > viewport.height * 0.4) candidates.push({ top: r.top, height: r.height });
      } catch (e) {}
    }
  });
  if (candidates.length) {
    candidates.sort(function (a, b) { return a.top - b.top; });
    bottomBar = { top: candidates[0].top, height: candidates[0].height, width: 1, bottom: candidates[0].top + candidates[0].height };
  }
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

async function waitForClosed(timeoutMs) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (playerStateNow() === 'closed') return true;
    await sleep(40);
  }
  return playerStateNow() === 'closed';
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
  if (playerStateNow() === 'closed' && !(snapshot && snapshot.player && snapshot.player.open)) {
    return { ok: false, error: '播放页未打开', method: 'none' };
  }
  if (backRun) return backRun;
  backRun = (async function () {
    try {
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

export function watchRegion(kind, fn) {
  if (String(kind || 'content') !== 'content') throw new Error('ctx.pages.watchRegion 只支持 content');
  if (typeof fn !== 'function') throw new Error('ctx.pages.watchRegion 需要函数');
  refreshSnapshot();
  const initial = measureRegion();
  lastRegionSignature = signatureOf(initial);
  regionListeners.add(fn);
  try { fn(Object.assign({}, initial)); } catch (e) { log('内容区回调失败:', e); }
  return function () { regionListeners.delete(fn); };
}

export function startPagesMonitor() {
  if (started) return;
  started = true;
  refreshSnapshot();
  timer = setInterval(function () {
    try { refreshSnapshot(); } catch (e) {}
    try { if (regionListeners.size) refreshRegion(); } catch (e) {}
  }, POLL_MS);
}

export function stopPagesMonitor() {
  if (timer) { clearInterval(timer); timer = null; }
  started = false;
}
