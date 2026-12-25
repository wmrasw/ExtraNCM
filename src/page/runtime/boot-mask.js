// 启动遮罩：首帧前盖住窗口；reload 后自动重建；淡出前保持深色背景，避免拆除瞬间白闪
import { log, state } from './core.js';
import { BOOT_POLL_GAP_MS, isWallClockGap } from '../../shared/sleep-recovery.mjs';

var mask = null;
var bgStyle = null;
var hideTimer = null;
var pollTimer = null;
var fadeTimer = null;
var hideScheduled = false;
var holdReasons = new Set();
var holdTimer = null;
var loadedWatchTimer = null;
var startedAt = Date.now();
var lastPollAt = Date.now();
var RECOVER_KEY = '__ncm_core_boot_recover_at__';

function bootMaskSettings() {
  try {
    var c = window.__EXTRANCM_CONFIG__ && window.__EXTRANCM_CONFIG__.bootMask;
    return c && typeof c === 'object' ? c : {};
  } catch (e) { return {}; }
}

function ensureDarkBackground() {
  if (bgStyle) return;
  try {
    bgStyle = document.createElement('style');
    bgStyle.id = '__ncm_core_boot_bg__';
    var bg = bootMaskSettings().backgroundColor || '#17181b';
  bgStyle.textContent = 'html,body{background:' + bg + ' !important}';
    (document.head || document.documentElement).appendChild(bgStyle);
  } catch (e) { bgStyle = null; }
}

function removeDarkBackground() {
  try { if (bgStyle && bgStyle.parentNode) bgStyle.parentNode.removeChild(bgStyle); } catch (e) {}
  bgStyle = null;
}

function rootReady() {
  try {
    var root = document.getElementById('root');
    if (!root || !root.children || root.children.length === 0) return false;
    if (document.readyState !== 'complete') return false;
    if (!document.body || document.body.innerText.length < 20) return false;
    return true;
  } catch (e) { return false; }
}

function maybeRecover() {
  if (Date.now() - startedAt < 15000) return;
  try {
    var last = Number(sessionStorage.getItem(RECOVER_KEY) || 0);
    if (last && Date.now() - last < 60000) {
      if (mask && mask.__label) mask.__label.textContent = '页面加载失败，请重启客户端';
      return;
    }
    sessionStorage.setItem(RECOVER_KEY, String(Date.now()));
    log('页面长时间未渲染，请求宿主禁用 hijack 并重载');
    try {
      fetch(state.hostUrl + '/api/runtime/recover', { method: 'POST', headers: { 'x-extrancm-token': state.token } })
        .then(function () {})
        .catch(function () { try { location.reload(); } catch (e) {} });
    } catch (e) { try { location.reload(); } catch (e2) {} }
  } catch (e) {}
}

function createMask() {
  if (mask) return;
  try {
    var host = document.documentElement;
    if (!host) return;
    ensureDarkBackground();
    var opts = bootMaskSettings();
    var background = String(opts.backgroundColor || '#17181b');
    var textColor = String(opts.textColor || '#cfd2d6');
    var spinnerColor = String(opts.spinnerColor || '#1db954');
    mask = document.createElement('div');
    mask.id = '__extrancm_boot_mask__';
    mask.style.cssText = 'position:fixed;inset:0;overflow:hidden;z-index:2147483647;background:' + background + ';display:flex;align-items:center;justify-content:center;flex-direction:column;gap:14px;color:' + textColor + ';font:13px/1.6 -apple-system,BlinkMacSystemFont,Segoe UI,Microsoft YaHei,sans-serif;pointer-events:auto;opacity:1;transition:opacity .22s ease;';
    if (opts.backgroundImage) { try { var bgLayer = document.createElement('div'); bgLayer.id = '__extrancm_boot_mask_bg__'; bgLayer.style.cssText = 'position:absolute;inset:0;background-image:url("' + String(opts.backgroundImage).replace(/["\\\r\n]/g, '') + '");background-size:cover;background-position:center;pointer-events:none;z-index:0;'; if (opts.backgroundBlur) { bgLayer.style.filter = 'blur(14px)'; bgLayer.style.transform = 'scale(1.08)'; } mask.appendChild(bgLayer); } catch (e) {} }
    if (opts.backgroundImage && opts.backgroundDim) { try { var dimLayer = document.createElement('div'); dimLayer.id = '__extrancm_boot_mask_dim__'; dimLayer.style.cssText = 'position:absolute;inset:0;background:rgba(0,0,0,0.35);pointer-events:none;z-index:0;'; mask.appendChild(dimLayer); } catch (e) {} }
    if (opts.fontFamily) { try { mask.style.fontFamily = String(opts.fontFamily); } catch (e) {} }
    var scaleRaw = Number(opts.scalePercent);
    var scale = isFinite(scaleRaw) && scaleRaw > 0 ? Math.min(2, Math.max(0.5, scaleRaw / 100)) : 1;
    if (opts.position === 'bottom-right') { try { mask.style.justifyContent = 'flex-end'; mask.style.alignItems = 'flex-end'; mask.style.padding = '0 28px 26px'; mask.style.boxSizing = 'border-box'; mask.style.textAlign = 'right'; } catch (e) {} }
    try { mask.style.fontSize = (13 * scale) + 'px'; } catch (e) {}
    var spinner = null;
    if (opts.showSpinner !== false) {
      if (opts.spinnerImage) {
        spinner = document.createElement('img'); spinner.alt = ''; spinner.src = String(opts.spinnerImage); spinner.style.cssText = 'width:' + Math.round(42 * scale) + 'px;height:' + Math.round(42 * scale) + 'px;object-fit:contain;display:block;';
      } else {
        spinner = document.createElement('div');
        spinner.style.cssText = 'width:' + Math.round(28 * scale) + 'px;height:' + Math.round(28 * scale) + 'px;border:3px solid #2c2d33;border-top-color:' + spinnerColor + ';border-radius:50%;animation:__ncm_boot_spin .9s linear infinite';
      }
    }
    var style = document.createElement('style');
    style.textContent = '@keyframes __ncm_boot_spin{to{transform:rotate(360deg)}}';
    var label = document.createElement('div');
    label.textContent = '正在加载网易云…';
    mask.__label = label;
    try {
      var content = document.createElement('div'); content.id = '__extrancm_boot_mask_content__';
      content.style.cssText = 'display:flex;align-items:center;position:relative;z-index:1;gap:' + ((opts.position === 'bottom-right' ? 10 : 14) * scale) + 'px;flex-direction:' + (opts.position === 'bottom-right' ? 'row-reverse' : 'column') + ';';
      if (spinner) content.appendChild(spinner);
      content.appendChild(label);
      mask.appendChild(style);
      mask.appendChild(content);
    } catch (e) {}
    host.appendChild(mask);
    log('boot mask shown');
    // 兜底：插件已加载但 boot mask 因异常/竞态未释放时，强制隐藏。
    if (!loadedWatchTimer) {
      loadedWatchTimer = setInterval(function () {
        try {
          var s = window.__EXTRANCM__;
          if (s && s.pluginsLoaded) {
            clearInterval(loadedWatchTimer); loadedWatchTimer = null;
            holdReasons.clear();
            hideBootMask();
          }
        } catch (e) {}
      }, 1000);
    }
    startedAt = Date.now();
    lastPollAt = Date.now();
    hideTimer = setTimeout(function () { if (rootReady()) scheduleHide(); }, 12000);
    pollTimer = setInterval(function () {
      try {
        var now = Date.now();
        if (isWallClockGap(lastPollAt, now, BOOT_POLL_GAP_MS)) {
          // 定时器被系统睡眠挂起后，Date.now() 会跨过整个睡眠时长；
          // 把它当成一次新的页面加载宽限期，而不是“页面 15 秒未渲染”。
          lastPollAt = now;
          startedAt = now;
          try { sessionStorage.removeItem(RECOVER_KEY); } catch (e) {}
          return;
        }
        lastPollAt = now;
        if (rootReady()) { try { sessionStorage.removeItem(RECOVER_KEY); } catch (e) {} scheduleHide(); return; }
        maybeRecover();
      } catch (e) {}
    }, 150);
  } catch (e) {}
}

export function setBootMaskLabel(text) {
  try { if (mask && mask.__label && text) mask.__label.textContent = String(text); } catch (e) {}
}

export function showBootMask() {
  try {
    if (bootMaskSettings().enabled === false) return;
    if (window.__EXTRANCM_CONFIG__ && window.__EXTRANCM_CONFIG__.extraTarget) return;
    if (location.protocol === 'orpheus:' && String(location.href).indexOf('/pub/app.html') < 0) return;
    hideScheduled = false;
    if (document.documentElement) { createMask(); return; }
    var obs = new MutationObserver(function () {
      if (document.documentElement) { obs.disconnect(); createMask(); }
    });
    obs.observe(document, { childList: true, subtree: true });
  } catch (e) {}
}

function finishHide() {
  try { if (mask && mask.parentNode) mask.parentNode.removeChild(mask); } catch (e) {}
  mask = null;
  removeDarkBackground();
  log('boot mask hidden');
}

function clearHideTimers() {
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = null; }
}
function scheduleHide() {
  if (hideScheduled || !mask || holdReasons.size > 0) return;
  if (!rootReady()) return;
  hideScheduled = true;
  clearHideTimers();
  // 页面被遮挡时 requestAnimationFrame 可能暂停；启动遮罩不能依赖 rAF。
  fadeTimer = setTimeout(function () {
    try { if (mask) mask.style.opacity = '0'; } catch (e) {}
    fadeTimer = setTimeout(finishHide, 260);
  }, 120);
}

export function holdBootMask(reason) {
  try {
    holdReasons.add(String(reason || 'runtime'));
    if (holdTimer) clearTimeout(holdTimer);
    holdTimer = setTimeout(function () { releaseBootMask(reason || 'runtime'); }, 30000);
    if (mask) {
      hideScheduled = false;
      clearHideTimers();
      mask.style.opacity = '1';
      try { if (mask.__label) mask.__label.textContent = '正在加载插件…'; } catch (e) {}
    }
  } catch (e) {}
}

export function releaseBootMask(reason) {
  try {
    holdReasons.delete(String(reason || 'runtime'));
    if (!holdReasons.size && holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
    if (mask && !holdReasons.size) scheduleHide();
  } catch (e) {}
}

export function hideBootMask() {
  if (mask) { try { if (mask.parentNode) mask.parentNode.removeChild(mask); } catch (e) {} mask = null; }
  removeDarkBackground();
  if (hideTimer) { clearTimeout(hideTimer); hideTimer = null; }
  if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  if (fadeTimer) { clearTimeout(fadeTimer); fadeTimer = null; }
  hideScheduled = false;
  holdReasons.clear();
  if (loadedWatchTimer) { clearInterval(loadedWatchTimer); loadedWatchTimer = null; }
  if (holdTimer) { clearTimeout(holdTimer); holdTimer = null; }
}
