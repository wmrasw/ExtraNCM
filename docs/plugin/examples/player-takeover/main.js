// 播放页接管示例（player-takeover，v2 / slots: ["player"]）
// 真实接管网易云音乐播放页：
//   1. 通过真实容器（#vinyl-page-container / #page_pc_songplay 等）检测播放页进入与离开；
//   2. 隐藏原生播放页内容，保留原生顶部栏（.page-header）与底部播放栏（.page-footer）；
//   3. 在内容区挂载自绘播放页（ctx.layers.mount('content', ...)），不覆盖导航/顶栏/底栏；
//   4. 离开播放页、禁用或卸载时恢复原生页面；
//   5. 数据来自 ctx.ncm.getPlayingSong/getPlayingProgress 与 ctx.events，不轮询、不读内部 store；
//   6. 控制走 ctx.ncm.play/pause/togglePlay/next/prev，并兼容 Promise 与同步返回值。
// 不使用 hijack / localStorage / 内部 store / 额外权限。
plugin.onLoad(function (ctx) {
  'use strict';

  var ROOT_ID = 'extrancm-player-takeover';
  var STYLE_ID = 'extrancm-player-takeover-style';
  var HIDE_ATTR = 'data-extrancm-pt-hidden';
  var HOST_ATTR = 'data-extrancm-pt-host';
  var VINYL_ID = 'vinyl-page-container';
  var VINYL_CLASS_SELECTOR = '[class*="VinylPageContainer_"]';
  var PAGE_SELECTORS = ['#page_pc_songplay', '#page_pc_voiceplay', '#page_pc_userfm_songplay'];
  var HEADER_SELECTOR = '.page-header';
  var FOOTER_SELECTOR = '.page-footer';
  var DEFAULTS = { enabled: true, showProgress: true, showAlbum: true, accent: '#6ea8fe' };
  var CHECK_DELAY_MS = 60;
  var REFRESH_DELAY_MS = 180;
  var STATE_LABELS = { playing: '播放中', paused: '已暂停', stopped: '已停止', ended: '已结束', unknown: '状态未知' };

  var disposed = false;
  var config = normalizeConfig(ctx.config || {});
  var active = false;
  var currentState = null;
  var hiddenNodes = [];
  var hostNode = null;
  var warnedInvalidGeometry = false;

  var currentSong = null;
  var currentProgress = null;
  var playbackState = { state: 'unknown', playingState: null };
  var lastToggleVisual = null;
  var hintIsError = false;

  var root = null;
  var styleEl = null;
  var unmountLayer = null;
  var glowEl = null;
  var headEl = null;
  var kickerEl = null;
  var statusEl = null;
  var statusDotEl = null;
  var statusTextEl = null;
  var exitBtn = null;
  var mainEl = null;
  var coverWrapEl = null;
  var coverEl = null;
  var coverFallbackEl = null;
  var infoEl = null;
  var titleEl = null;
  var artistEl = null;
  var albumEl = null;
  var progressBlockEl = null;
  var progressEl = null;
  var progressFillEl = null;
  var timesLabelEl = null;
  var timeCurrentEl = null;
  var timeDurationEl = null;
  var controlsEl = null;
  var prevBtn = null;
  var playBtn = null;
  var nextBtn = null;
  var hintEl = null;

  var lastCoverUrl = '';
  var coverLoaded = false;

  var structureObserver = null;
  var shellAttrObserver = null;
  var attrObserver = null;
  var resizeObserver = null;
  var attrObserved = new Set();
  var resizeObserved = new Set();
  var listeners = [];
  var eventOffs = [];
  var checkTimer = null;
  var refreshTimer = null;
  var deferTimer = null;

  // ---------- 工具 ----------

  function normalizeConfig(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: raw.enabled !== false,
      showProgress: raw.showProgress !== false,
      showAlbum: raw.showAlbum !== false,
      accent: normalizeAccent(raw.accent)
    };
  }

  function normalizeAccent(value) {
    var s = String(value == null ? '' : value).trim();
    if (/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(s)) return s;
    if (/^rgba?\(\s*[\d.%\s,]+\s*\)$/.test(s)) return s;
    if (/^hsla?\(\s*[\d.%\s,deg]+\s*\)$/.test(s)) return s;
    if (/^[a-zA-Z]{3,20}$/.test(s)) return s;
    return DEFAULTS.accent;
  }

  function pickOnAccent(color) {
    var m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(String(color || ''));
    if (!m) return '#ffffff';
    var hex = m[1];
    if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    var r = parseInt(hex.slice(0, 2), 16);
    var g = parseInt(hex.slice(2, 4), 16);
    var b = parseInt(hex.slice(4, 6), 16);
    function lin(c) { c = c / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }
    var lum = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    return lum > 0.42 ? '#0a0d16' : '#ffffff';
  }

  function on(target, type, handler, options) {
    if (!target || typeof target.addEventListener !== 'function') return;
    target.addEventListener(type, handler, options);
    listeners.push([target, type, handler, options]);
  }

  function hasNcmMethod(name) {
    return !!(ctx.ncm && typeof ctx.ncm[name] === 'function');
  }

  function hasAnyControl() {
    return hasNcmMethod('prev') || hasNcmMethod('next') || hasNcmMethod('togglePlay') || hasNcmMethod('play') || hasNcmMethod('pause');
  }

  function rectOf(el) {
    if (!el || !el.isConnected) return null;
    try {
      var r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height };
    } catch (e) { return null; }
  }

  function ownUiContains(node) {
    if (!node) return false;
    var el = node.nodeType === 1 ? node : node.parentNode;
    if (!el || !el.closest) return false;
    try {
      if (el.closest('#' + ROOT_ID)) return true;
      if (el.id === STYLE_ID) return true;
    } catch (e) {}
    return false;
  }

  function makeIcon(kind) {
    var paths = {
      prev: 'M6 5h2v14H6zm3 7 9-7v14z',
      next: 'M16 5h2v14h-2zM6 5l9 7-9 7z',
      play: 'M8 5v14l11-7z',
      pause: 'M7 5h4v14H7zm6 0h4v14h-4z',
      back: 'M15.5 5.4 14.1 4 6 12l8.1 8 1.4-1.4L9 12z'
    };
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    svg.setAttribute('class', 'pt-icon');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', paths[kind] || paths.play);
    svg.appendChild(path);
    return svg;
  }

  function setButtonIcon(button, kind) {
    if (!button) return;
    var old = button.querySelectorAll('.pt-icon');
    for (var i = 0; i < old.length; i++) {
      if (old[i].parentNode) old[i].parentNode.removeChild(old[i]);
    }
    button.appendChild(makeIcon(kind));
  }

  function formatTime(sec) {
    var n = Number(sec);
    if (!isFinite(n) || n < 0) n = 0;
    n = Math.floor(n);
    var h = Math.floor(n / 3600);
    var m = Math.floor((n % 3600) / 60);
    var s = n % 60;
    var ss = (s < 10 ? '0' : '') + s;
    if (h > 0) return h + ':' + (m < 10 ? '0' : '') + m + ':' + ss;
    return m + ':' + ss;
  }

  function stateNameFromNumber(n) {
    if (n === 2) return 'playing';
    if (n === 1) return 'paused';
    if (n === 0) return 'stopped';
    if (n === -1) return 'ended';
    return 'unknown';
  }

  // ---------- 样式 ----------

  var CSS_TEXT = [
    '[' + HIDE_ATTR + '="1"]{visibility:hidden !important;pointer-events:none !important;}',
    '[' + HOST_ATTR + '="1"]{background:#0c0e16 !important;}',
    '#' + ROOT_ID + '{position:fixed;display:none;box-sizing:border-box;overflow:hidden;margin:0;padding:0;color:#f4f6fb;',
    '  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;',
    '  background:#0c0e16;background-image:linear-gradient(160deg,#0d1020 0%,#0b0d16 55%,#080a12 100%);',
    '  box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);pointer-events:auto;isolation:isolate;}',
    '#' + ROOT_ID + ' *{box-sizing:border-box;}',
    '#' + ROOT_ID + ' .pt-glow{position:absolute;top:0;right:0;bottom:0;left:0;pointer-events:none;z-index:0;opacity:.26;',
    '  background:radial-gradient(120% 100% at 12% 0%,var(--pt-accent,#6ea8fe) 0%,transparent 56%),radial-gradient(90% 90% at 100% 100%,var(--pt-accent,#6ea8fe) 0%,transparent 58%);}',
    '#' + ROOT_ID + ' .pt-shell{position:relative;z-index:1;display:flex;flex-direction:column;width:100%;height:100%;',
    '  padding:clamp(18px,3.2vw,44px);gap:clamp(12px,2vh,24px);overflow:hidden;}',
    '#' + ROOT_ID + ' .pt-head{flex:0 0 auto;display:flex;align-items:center;justify-content:space-between;gap:12px;min-width:0;}',
    '#' + ROOT_ID + ' .pt-head-left{display:flex;align-items:center;gap:10px;min-width:0;flex-wrap:wrap;}',
    '#' + ROOT_ID + ' .pt-kicker{font-size:11px;line-height:1;letter-spacing:.12em;text-transform:uppercase;color:rgba(244,246,251,.46);white-space:nowrap;}',
    '#' + ROOT_ID + ' .pt-status{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;',
    '  background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);font-size:12px;line-height:1.2;color:rgba(244,246,251,.86);white-space:nowrap;}',
    '#' + ROOT_ID + ' .pt-dot{width:7px;height:7px;border-radius:50%;background:#8b93a7;flex:0 0 auto;}',
    '#' + ROOT_ID + '[data-playback-state="playing"] .pt-dot{background:var(--pt-accent,#6ea8fe);box-shadow:0 0 10px var(--pt-accent,#6ea8fe);}',
    '#' + ROOT_ID + '[data-playback-state="paused"] .pt-dot{background:#f0b35b;}',
    '#' + ROOT_ID + ' .pt-exit{display:inline-flex;align-items:center;gap:6px;flex:0 0 auto;padding:7px 12px;border-radius:999px;',
    '  border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.06);color:#f4f6fb;font:inherit;font-size:12px;line-height:1.2;cursor:pointer;',
    '  transition:background-color .15s ease,border-color .15s ease,transform .15s ease;}',
    '#' + ROOT_ID + ' .pt-exit:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.28);}',
    '#' + ROOT_ID + ' .pt-exit:active{transform:scale(.97);}',
    '#' + ROOT_ID + ' .pt-exit .pt-icon{width:15px;height:15px;}',
    '#' + ROOT_ID + ' .pt-main{flex:1 1 auto;min-height:0;min-width:0;display:flex;align-items:center;gap:clamp(20px,4vw,56px);overflow:auto;padding-right:2px;}',
    '#' + ROOT_ID + ' .pt-cover-wrap{position:relative;flex:0 0 auto;width:clamp(150px,30vw,320px);max-width:38%;aspect-ratio:1/1;',
    '  border-radius:20px;overflow:hidden;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);',
    '  box-shadow:0 24px 70px rgba(0,0,0,.48);}',
    '#' + ROOT_ID + ' .pt-cover{display:block;width:100%;height:100%;object-fit:cover;}',
    '#' + ROOT_ID + ' .pt-cover.is-hidden{display:none;}',
    '#' + ROOT_ID + ' .pt-cover-fallback{position:absolute;top:0;right:0;bottom:0;left:0;display:flex;align-items:center;justify-content:center;',
    '  font-size:clamp(40px,8vw,84px);line-height:1;color:rgba(255,255,255,.32);',
    '  background:radial-gradient(circle at 30% 25%,rgba(255,255,255,.14),rgba(255,255,255,.02) 70%);}',
    '#' + ROOT_ID + ' .pt-cover-fallback.is-hidden{display:none;}',
    '#' + ROOT_ID + ' .pt-info{flex:1 1 auto;min-width:0;display:flex;flex-direction:column;gap:clamp(7px,1.3vh,14px);}',
    '#' + ROOT_ID + ' .pt-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;',
    '  margin:0;font-size:clamp(24px,3.4vw,44px);font-weight:700;line-height:1.22;letter-spacing:-.01em;color:#f7f8fc;overflow-wrap:anywhere;}',
    '#' + ROOT_ID + ' .pt-artist{font-size:clamp(14px,1.5vw,18px);line-height:1.4;color:rgba(244,246,251,.8);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '#' + ROOT_ID + ' .pt-album{font-size:12px;line-height:1.4;color:rgba(244,246,251,.48);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}',
    '#' + ROOT_ID + ' .pt-album.is-hidden{display:none;}',
    '#' + ROOT_ID + ' .pt-progress-block{margin-top:clamp(4px,1.2vh,12px);min-width:0;}',
    '#' + ROOT_ID + ' .pt-progress-block.is-hidden{display:none;}',
    '#' + ROOT_ID + ' .pt-progress{height:6px;border-radius:999px;background:rgba(255,255,255,.12);overflow:hidden;}',
    '#' + ROOT_ID + ' .pt-progress.is-seekable{cursor:pointer;}',
    '#' + ROOT_ID + ' .pt-progress.is-seekable:focus-visible{outline:2px solid var(--pt-accent,#6ea8fe);outline-offset:4px;}',
    '#' + ROOT_ID + ' .pt-progress-fill{height:100%;width:0%;border-radius:inherit;background:var(--pt-accent,#6ea8fe);transition:width .25s linear;}',
    '#' + ROOT_ID + ' .pt-times{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-top:7px;',
    '  font-size:12px;line-height:1.2;color:rgba(244,246,251,.54);font-variant-numeric:tabular-nums;}',
    '#' + ROOT_ID + ' .pt-times-label{color:rgba(244,246,251,.36);font-size:11px;letter-spacing:.04em;}',
    '#' + ROOT_ID + ' .pt-controls{display:flex;align-items:center;gap:12px;margin-top:clamp(6px,1.2vh,14px);flex-wrap:wrap;}',
    '#' + ROOT_ID + ' button.pt-btn{appearance:none;-webkit-appearance:none;display:inline-flex;align-items:center;justify-content:center;',
    '  width:46px;height:46px;padding:0;margin:0;border-radius:999px;border:1px solid rgba(255,255,255,.16);background:rgba(255,255,255,.08);',
    '  color:#f7f8fc;font:inherit;line-height:1;cursor:pointer;flex:0 0 auto;',
    '  transition:background-color .15s ease,border-color .15s ease,transform .15s ease,filter .15s ease;}',
    '#' + ROOT_ID + ' button.pt-btn:hover{background:rgba(255,255,255,.16);border-color:rgba(255,255,255,.28);}',
    '#' + ROOT_ID + ' button.pt-btn:active{transform:scale(.94);}',
    '#' + ROOT_ID + ' button.pt-btn:focus-visible{outline:2px solid var(--pt-accent,#6ea8fe);outline-offset:2px;}',
    '#' + ROOT_ID + ' button.pt-btn:disabled{opacity:.4;cursor:not-allowed;transform:none;}',
    '#' + ROOT_ID + ' button.pt-primary{width:58px;height:58px;background:var(--pt-accent,#6ea8fe);border-color:transparent;color:var(--pt-on-accent,#0a0d16);',
    '  box-shadow:0 10px 26px rgba(0,0,0,.32);}',
    '#' + ROOT_ID + ' button.pt-primary:hover{background:var(--pt-accent,#6ea8fe);filter:brightness(1.06);}',
    '#' + ROOT_ID + ' .pt-btn .pt-icon{width:20px;height:20px;display:block;}',
    '#' + ROOT_ID + ' .pt-primary .pt-icon{width:26px;height:26px;}',
    '#' + ROOT_ID + ' .pt-hint{flex:0 0 auto;margin-top:2px;min-height:16px;font-size:12px;line-height:1.6;color:rgba(244,246,251,.46);overflow-wrap:anywhere;}',
    '#' + ROOT_ID + ' .pt-hint.is-error{color:#ffb4a8;}',
    '#' + ROOT_ID + '.is-compact .pt-shell{padding:clamp(12px,2.4vw,24px);gap:10px;}',
    '#' + ROOT_ID + '.is-compact .pt-main{gap:16px;}',
    '#' + ROOT_ID + '.is-compact .pt-cover-wrap{width:clamp(96px,24vw,180px);max-width:34%;border-radius:14px;}',
    '#' + ROOT_ID + '.is-compact .pt-title{font-size:clamp(18px,2.6vw,28px);}',
    '#' + ROOT_ID + '.is-compact .pt-artist{font-size:14px;}',
    '#' + ROOT_ID + '.is-compact button.pt-btn{width:40px;height:40px;}',
    '#' + ROOT_ID + '.is-compact button.pt-primary{width:50px;height:50px;}',
    '#' + ROOT_ID + '.is-compact .pt-btn .pt-icon{width:18px;height:18px;}',
    '#' + ROOT_ID + '.is-compact .pt-primary .pt-icon{width:22px;height:22px;}',
    '#' + ROOT_ID + '.is-narrow .pt-main{flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:14px;}',
    '#' + ROOT_ID + '.is-narrow .pt-cover-wrap{width:clamp(92px,26vw,150px);max-width:44%;}',
    '#' + ROOT_ID + '.is-narrow .pt-info{width:100%;align-items:center;}',
    '#' + ROOT_ID + '.is-narrow .pt-progress-block{width:100%;}',
    '#' + ROOT_ID + '.is-narrow .pt-controls{justify-content:center;}',
    '#' + ROOT_ID + '.is-narrow .pt-artist,#' + ROOT_ID + '.is-narrow .pt-album{max-width:100%;}',
    '@media (prefers-reduced-motion: reduce){#' + ROOT_ID + ' *{transition:none !important;animation:none !important;}}'
  ].join('\n');

  // ---------- 构建自绘播放页 ----------

  function buildUi() {
    root = document.createElement('div');
    root.id = ROOT_ID;
    root.className = 'pt-root';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', '插件播放页（player-takeover）');
    root.setAttribute('data-testid', 'pt-root');
    root.style.display = 'none';

    glowEl = document.createElement('div');
    glowEl.className = 'pt-glow';
    glowEl.setAttribute('aria-hidden', 'true');

    var shellEl = document.createElement('div');
    shellEl.className = 'pt-shell';

    headEl = document.createElement('div');
    headEl.className = 'pt-head';
    var headLeft = document.createElement('div');
    headLeft.className = 'pt-head-left';
    kickerEl = document.createElement('span');
    kickerEl.className = 'pt-kicker';
    kickerEl.textContent = '播放页接管 · PLAYER TAKEOVER';
    statusEl = document.createElement('span');
    statusEl.className = 'pt-status';
    statusEl.setAttribute('data-testid', 'pt-status');
    statusEl.setAttribute('role', 'status');
    statusEl.setAttribute('aria-live', 'polite');
    statusDotEl = document.createElement('span');
    statusDotEl.className = 'pt-dot';
    statusDotEl.setAttribute('aria-hidden', 'true');
    statusTextEl = document.createElement('span');
    statusTextEl.className = 'pt-status-text';
    statusTextEl.textContent = '状态未知';
    statusEl.appendChild(statusDotEl);
    statusEl.appendChild(statusTextEl);
    headLeft.appendChild(kickerEl);
    headLeft.appendChild(statusEl);

    exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'pt-exit';
    exitBtn.setAttribute('data-testid', 'pt-exit');
    exitBtn.setAttribute('aria-label', '退出播放页并恢复原生页面');
    exitBtn.title = '退出播放页并恢复原生页面';
    exitBtn.appendChild(makeIcon('back'));
    var exitLabel = document.createElement('span');
    exitLabel.textContent = '退出播放页';
    exitBtn.appendChild(exitLabel);
    headEl.appendChild(headLeft);
    headEl.appendChild(exitBtn);

    mainEl = document.createElement('div');
    mainEl.className = 'pt-main';

    coverWrapEl = document.createElement('div');
    coverWrapEl.className = 'pt-cover-wrap';
    coverEl = document.createElement('img');
    coverEl.className = 'pt-cover is-hidden';
    coverEl.setAttribute('data-testid', 'pt-cover');
    coverEl.alt = '';
    coverEl.setAttribute('draggable', 'false');
    coverEl.setAttribute('referrerpolicy', 'no-referrer');
    coverFallbackEl = document.createElement('div');
    coverFallbackEl.className = 'pt-cover-fallback';
    coverFallbackEl.setAttribute('aria-hidden', 'true');
    coverFallbackEl.textContent = '♪';
    coverWrapEl.appendChild(coverEl);
    coverWrapEl.appendChild(coverFallbackEl);

    infoEl = document.createElement('div');
    infoEl.className = 'pt-info';
    titleEl = document.createElement('div');
    titleEl.className = 'pt-title';
    titleEl.setAttribute('role', 'heading');
    titleEl.setAttribute('aria-level', '2');
    titleEl.setAttribute('aria-live', 'polite');
    titleEl.setAttribute('data-testid', 'pt-song-title');
    titleEl.textContent = '未在播放';
    artistEl = document.createElement('div');
    artistEl.className = 'pt-artist';
    artistEl.setAttribute('data-testid', 'pt-song-artist');
    artistEl.textContent = '播放歌曲后，这里会显示封面、歌名与歌手。';
    albumEl = document.createElement('div');
    albumEl.className = 'pt-album is-hidden';
    albumEl.setAttribute('data-testid', 'pt-album');
    albumEl.textContent = '';

    progressBlockEl = document.createElement('div');
    progressBlockEl.className = 'pt-progress-block';
    progressBlockEl.setAttribute('data-testid', 'pt-progress-block');
    progressEl = document.createElement('div');
    progressEl.className = 'pt-progress';
    progressEl.setAttribute('data-testid', 'pt-progress');
    progressEl.setAttribute('role', 'slider');
    progressEl.setAttribute('tabindex', '0');
    progressEl.setAttribute('aria-label', '播放进度');
    progressEl.setAttribute('aria-disabled', 'true');
    progressEl.setAttribute('aria-valuemin', '0');
    progressEl.setAttribute('aria-valuemax', '0');
    progressEl.setAttribute('aria-valuenow', '0');
    progressEl.setAttribute('aria-valuetext', '0:00 / 0:00');
    progressFillEl = document.createElement('div');
    progressFillEl.className = 'pt-progress-fill';
    progressEl.appendChild(progressFillEl);
    var timesEl = document.createElement('div');
    timesEl.className = 'pt-times';
    timeCurrentEl = document.createElement('span');
    timeCurrentEl.className = 'pt-time-current';
    timeCurrentEl.setAttribute('data-testid', 'pt-time-current');
    timeCurrentEl.textContent = '0:00';
    timesLabelEl = document.createElement('span');
    timesLabelEl.className = 'pt-times-label';
    timesLabelEl.textContent = '只读进度';
    timeDurationEl = document.createElement('span');
    timeDurationEl.className = 'pt-time-duration';
    timeDurationEl.setAttribute('data-testid', 'pt-time-duration');
    timeDurationEl.textContent = '0:00';
    timesEl.appendChild(timeCurrentEl);
    timesEl.appendChild(timesLabelEl);
    timesEl.appendChild(timeDurationEl);
    progressBlockEl.appendChild(progressEl);
    progressBlockEl.appendChild(timesEl);

    controlsEl = document.createElement('div');
    controlsEl.className = 'pt-controls';
    controlsEl.setAttribute('data-testid', 'pt-controls');
    prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'pt-btn pt-prev';
    prevBtn.setAttribute('data-testid', 'pt-prev');
    prevBtn.setAttribute('aria-label', '上一首');
    prevBtn.title = '上一首';
    prevBtn.appendChild(makeIcon('prev'));
    playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'pt-btn pt-primary';
    playBtn.setAttribute('data-testid', 'pt-play-toggle');
    playBtn.setAttribute('aria-label', '播放');
    playBtn.title = '播放';
    playBtn.appendChild(makeIcon('play'));
    nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'pt-btn pt-next';
    nextBtn.setAttribute('data-testid', 'pt-next');
    nextBtn.setAttribute('aria-label', '下一首');
    nextBtn.title = '下一首';
    nextBtn.appendChild(makeIcon('next'));
    controlsEl.appendChild(prevBtn);
    controlsEl.appendChild(playBtn);
    controlsEl.appendChild(nextBtn);

    hintEl = document.createElement('div');
    hintEl.className = 'pt-hint';
    hintEl.setAttribute('data-testid', 'pt-hint');
    hintEl.textContent = '';

    infoEl.appendChild(titleEl);
    infoEl.appendChild(artistEl);
    infoEl.appendChild(albumEl);
    infoEl.appendChild(progressBlockEl);
    infoEl.appendChild(controlsEl);
    infoEl.appendChild(hintEl);

    mainEl.appendChild(coverWrapEl);
    mainEl.appendChild(infoEl);
    shellEl.appendChild(headEl);
    shellEl.appendChild(mainEl);
    root.appendChild(glowEl);
    root.appendChild(shellEl);

    styleEl = document.createElement('style');
    styleEl.id = STYLE_ID;
    styleEl.setAttribute('data-extrancm-plugin', 'player-takeover');
    styleEl.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(styleEl);

    if (ctx.layers && typeof ctx.layers.mount === 'function') {
      unmountLayer = ctx.layers.mount('content', root);
    } else {
      (document.body || document.documentElement).appendChild(root);
      unmountLayer = function () { if (root && root.parentNode) root.parentNode.removeChild(root); };
      ctx.logger.warn('ctx.layers 不可用，已回退为直接挂载到 body');
    }

    on(prevBtn, 'click', function () { runControl('prev'); });
    on(playBtn, 'click', function () { runControl('toggle'); });
    on(nextBtn, 'click', function () { runControl('next'); });
    on(progressEl, 'click', seekFromPointer);
    on(progressEl, 'keydown', function (ev) {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      ev.preventDefault();
      var base = currentProgress && typeof currentProgress.current === 'number' ? currentProgress.current : 0;
      var dur = currentDuration();
      if (!(dur > 0)) return;
      seekToRatio((base + (ev.key === 'ArrowRight' ? 5 : -5)) / dur);
    });
    on(exitBtn, 'click', exitPlaybackPage);
    on(coverEl, 'load', handleCoverLoad);
    on(coverEl, 'error', handleCoverError);
  }

  // ---------- 渲染：歌曲 / 进度 / 状态 ----------

  function normalizeSong(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var data = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    if (!data || (data.id == null && !data.name && !data.title)) return null;
    return {
      data: data,
      artists: raw.artists || data.artists || null,
      playId: raw.playId || data.playId || null,
      state: typeof raw.state === 'number' ? raw.state : (typeof data.state === 'number' ? data.state : null)
    };
  }

  function artistsText(song) {
    var data = song && song.data ? song.data : {};
    var list = data.artists || (song && song.artists);
    if (Array.isArray(list)) {
      var names = [];
      for (var i = 0; i < list.length; i++) {
        var item = list[i];
        var name = typeof item === 'string' ? item : (item && (item.name || item.nickname));
        if (name) names.push(String(name));
      }
      return names.join(' / ');
    }
    if (typeof data.artist === 'string') return data.artist;
    if (song && typeof song.artist === 'string') return song.artist;
    return '';
  }

  function albumText(song) {
    var data = song && song.data ? song.data : {};
    var album = data.album;
    if (album && typeof album === 'object') return String(album.name || album.albumName || '');
    if (typeof data.albumName === 'string') return data.albumName;
    if (typeof album === 'string') return album;
    return '';
  }

  function coverUrl(song) {
    var data = song && song.data ? song.data : {};
    var album = data.album && typeof data.album === 'object' ? data.album : {};
    var url = data.picUrl || album.picUrl || album.cover || album.coverUrl || data.coverUrl || data.cover || (song && song.cover) || '';
    url = String(url || '').trim();
    if (url.indexOf('//') === 0) url = 'https:' + url;
    return url;
  }

  function renderCover(url) {
    if (!coverEl) return;
    if (!url) {
      lastCoverUrl = '';
      coverLoaded = false;
      coverEl.classList.add('is-hidden');
      coverEl.removeAttribute('src');
      coverFallbackEl.classList.remove('is-hidden');
      return;
    }
    if (url === lastCoverUrl && coverLoaded) return;
    if (url !== lastCoverUrl) {
      lastCoverUrl = url;
      coverLoaded = false;
      coverEl.classList.add('is-hidden');
      coverFallbackEl.classList.remove('is-hidden');
      coverEl.src = url;
    }
  }

  function handleCoverLoad() {
    if (!coverEl) return;
    if (!lastCoverUrl) return;
    coverLoaded = true;
    coverEl.classList.remove('is-hidden');
    coverFallbackEl.classList.add('is-hidden');
  }

  function handleCoverError() {
    if (!coverEl) return;
    coverLoaded = false;
    coverEl.classList.add('is-hidden');
    coverFallbackEl.classList.remove('is-hidden');
    ctx.logger.warn('playback takeover: 封面加载失败，已降级为占位图');
  }

  function renderSong(song) {
    if (!titleEl) return;
    var data = song && song.data ? song.data : null;
    if (!data) {
      titleEl.textContent = '未在播放';
      titleEl.title = '';
      artistEl.textContent = '播放歌曲后，这里会显示封面、歌名与歌手。';
      albumEl.textContent = '';
      albumEl.classList.add('is-hidden');
      coverEl.alt = '';
      renderCover('');
      return;
    }
    var title = String(data.name || data.title || '未知歌曲');
    var artists = artistsText(song);
    var album = albumText(song);
    titleEl.textContent = title;
    titleEl.title = title;
    artistEl.textContent = artists || '未知歌手';
    albumEl.textContent = album;
    albumEl.classList.toggle('is-hidden', !album || !config.showAlbum);
    coverEl.alt = album ? '专辑封面：' + title + '（' + album + '）' : '专辑封面：' + title;
    renderCover(coverUrl(song));
  }

  function normalizeProgress(p) {
    if (!p || typeof p !== 'object') return null;
    var current = typeof p.current === 'number' ? p.current : (typeof p.position === 'number' ? p.position : null);
    var duration = typeof p.duration === 'number' ? p.duration : null;
    var ratio = typeof p.ratio === 'number' ? p.ratio : null;
    if (current == null && ratio == null) return null;
    return {
      current: current == null ? 0 : current,
      duration: duration == null ? 0 : duration,
      ratio: ratio,
      playId: p.playId || null
    };
  }

  function isStaleProgress(p) {
    if (!p || !currentSong) return false;
    if (!currentSong.playId || !p.playId) return false;
    return String(p.playId) !== String(currentSong.playId);
  }

  function currentDuration() {
    if (currentProgress && typeof currentProgress.duration === 'number' && isFinite(currentProgress.duration) && currentProgress.duration > 0) return currentProgress.duration;
    if (currentSong && currentSong.data && Number(currentSong.data.duration) > 0) return Number(currentSong.data.duration) / 1000;
    return 0;
  }

  function canSeekProgress() {
    return hasNcmMethod('seek') && currentDuration() > 0;
  }

  function seekToRatio(ratio) {
    if (!canSeekProgress()) return;
    var dur = currentDuration();
    var r = Math.max(0, Math.min(1, Number(ratio) || 0));
    var seconds = Math.max(0, Math.min(dur, r * dur));
    try {
      var ret = ctx.ncm.seek(seconds);
      if (ret && typeof ret.then === 'function') ret.then(function () { scheduleDataRefresh(); }, function (err) { failControl('seek', err); });
      else scheduleDataRefresh();
      setHint('已跳转到 ' + formatTime(seconds), false);
      ctx.logger.info('playback takeover: seek ' + Math.round(seconds) + 's');
    } catch (e) { failControl('seek', e); }
  }

  function seekFromPointer(ev) {
    if (!canSeekProgress() || !progressEl) return;
    var rect = progressEl.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    seekToRatio((ev.clientX - rect.left) / rect.width);
  }

  function renderProgress(p) {
    if (!progressEl) return;
    var durationFromSong = 0;
    if (currentSong && currentSong.data && Number(currentSong.data.duration) > 0) {
      durationFromSong = Number(currentSong.data.duration) / 1000;
    }
    var cur = 0;
    var dur = durationFromSong;
    var ratio = 0;
    if (p) {
      if (typeof p.current === 'number' && isFinite(p.current)) cur = p.current;
      if (typeof p.duration === 'number' && isFinite(p.duration) && p.duration > 0) dur = p.duration;
      if (typeof p.ratio === 'number' && isFinite(p.ratio)) ratio = p.ratio;
      else if (dur > 0) ratio = cur / dur;
    }
    cur = Math.max(0, cur);
    dur = Math.max(0, dur);
    if (dur > 0) cur = Math.min(cur, dur);
    ratio = Math.max(0, Math.min(1, isFinite(ratio) ? ratio : (dur > 0 ? cur / dur : 0)));
    progressFillEl.style.width = (ratio * 100).toFixed(2) + '%';
    timeCurrentEl.textContent = formatTime(cur);
    timeDurationEl.textContent = formatTime(dur);
    progressEl.setAttribute('aria-valuemin', '0');
    progressEl.setAttribute('aria-valuemax', String(Math.max(0, Math.round(dur))));
    progressEl.setAttribute('aria-valuenow', String(Math.max(0, Math.round(cur))));
    progressEl.setAttribute('aria-valuetext', formatTime(cur) + ' / ' + formatTime(dur));
    var seekable = hasNcmMethod('seek') && dur > 0;
    progressEl.classList.toggle('is-seekable', !!seekable);
    progressEl.setAttribute('aria-disabled', seekable ? 'false' : 'true');
    if (timesLabelEl) timesLabelEl.textContent = seekable ? '点击跳转' : '只读进度';
  }

  function handleProgressSnapshot(p) {
    var normalized = normalizeProgress(p);
    if (normalized && isStaleProgress(normalized)) normalized = null;
    if (!normalized) {
      currentProgress = null;
      renderProgress(null);
      return;
    }
    currentProgress = normalized;
    renderProgress(currentProgress);
  }

  function handleProgressEvent(payload) {
    if (!payload || typeof payload !== 'object') return;
    var normalized = normalizeProgress(payload);
    if (!normalized) return;
    if (isStaleProgress(normalized)) return;
    currentProgress = normalized;
    renderProgress(currentProgress);
  }

  function renderPlaybackState() {
    if (!statusTextEl || !root) return;
    var state = playbackState.state;
    if (!STATE_LABELS[state]) state = 'unknown';
    statusTextEl.textContent = STATE_LABELS[state];
    statusEl.setAttribute('data-state', state);
    root.setAttribute('data-playback-state', state);
    var playing = state === 'playing';
    if (lastToggleVisual !== playing) {
      lastToggleVisual = playing;
      setButtonIcon(playBtn, playing ? 'pause' : 'play');
      playBtn.setAttribute('aria-label', playing ? '暂停' : '播放');
      playBtn.title = playing ? '暂停' : '播放';
    }
    updateControlsAvailability();
  }

  function setPlaybackState(name, playingState) {
    playbackState = { state: name || 'unknown', playingState: typeof playingState === 'number' ? playingState : null };
    renderPlaybackState();
  }

  function applySong(song) {
    var next = normalizeSong(song);
    var prevKey = currentSong && currentSong.data ? String(currentSong.data.id != null ? currentSong.data.id : (currentSong.data.name || '')) : '';
    var nextKey = next && next.data ? String(next.data.id != null ? next.data.id : (next.data.name || '')) : '';
    currentSong = next;
    renderSong(currentSong);
    if (next && typeof next.state === 'number') {
      playbackState = { state: stateNameFromNumber(next.state), playingState: next.state };
      renderPlaybackState();
    }
    if (nextKey !== prevKey) {
      currentProgress = null;
      renderProgress(null);
    }
  }

  function handleSongEvent(song) {
    applySong(song);
  }

  function handlePlaybackStateEvent(payload) {
    if (!payload || typeof payload !== 'object') return;
    var name = typeof payload.state === 'string' && STATE_LABELS[payload.state] ? payload.state : null;
    var num = typeof payload.playingState === 'number' ? payload.playingState : (typeof payload.state === 'number' ? payload.state : null);
    if (!name) name = stateNameFromNumber(num);
    setPlaybackState(name, num);
  }

  // ---------- ctx.ncm：读与控制（兼容 Promise / 同步） ----------

  function readNcm(method, handler) {
    var fn = ctx.ncm && ctx.ncm[method];
    if (typeof fn !== 'function') return false;
    try {
      var value = fn.call(ctx.ncm);
      if (value && typeof value.then === 'function') {
        value.then(function (resolved) {
          if (disposed) return;
          try { handler(resolved); } catch (e) { ctx.logger.error('playback takeover: 处理 ' + method + ' 结果失败', e); }
        }, function (err) {
          if (!disposed) ctx.logger.warn('playback takeover: ctx.ncm.' + method + ' 失败', err);
        });
      } else {
        try { handler(value); } catch (e2) { ctx.logger.error('playback takeover: 处理 ' + method + ' 结果失败', e2); }
      }
      return true;
    } catch (e) {
      ctx.logger.warn('playback takeover: ctx.ncm.' + method + ' 调用异常', e);
      return false;
    }
  }

  function readProgress() {
    readNcm('getPlayingProgress', handleProgressSnapshot);
  }

  function readPlaybackState() {
    readNcm('getPlaybackState', function (st) {
      if (!st || typeof st !== 'object') return;
      if (typeof st.state === 'string') setPlaybackState(st.state, typeof st.playingState === 'number' ? st.playingState : null);
    });
  }

  function refreshAllData() {
    if (disposed) return;
    var readSong = readNcm('getPlayingSong', function (song) {
      applySong(song);
      readProgress();
      readPlaybackState();
    });
    if (!readSong) { readProgress(); readPlaybackState(); }
  }

  function scheduleDataRefresh() {
    if (disposed) return;
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
    refreshTimer = setTimeout(function () {
      refreshTimer = null;
      if (!disposed) refreshAllData();
    }, REFRESH_DELAY_MS);
  }

  function updateControlsAvailability() {
    if (!prevBtn) return;
    var canPrev = hasNcmMethod('prev');
    var canNext = hasNcmMethod('next');
    var canToggle = hasNcmMethod('togglePlay') || hasNcmMethod('play') || hasNcmMethod('pause');
    prevBtn.disabled = !canPrev;
    prevBtn.title = canPrev ? '上一首' : 'ctx.ncm.prev 不可用';
    nextBtn.disabled = !canNext;
    nextBtn.title = canNext ? '下一首' : 'ctx.ncm.next 不可用';
    playBtn.disabled = !canToggle;
    if (!canToggle) playBtn.title = 'ctx.ncm 播放控制不可用';
  }

  function failControl(method, err) {
    var msg = String((err && err.message) || err || '未知错误');
    ctx.logger.warn('playback takeover: 播放控制失败', method, msg);
    setHint('播放控制失败：' + msg, true);
  }

  function runControl(kind) {
    if (disposed) return;
    var method = null;
    if (kind === 'prev') {
      method = hasNcmMethod('prev') ? 'prev' : null;
    } else if (kind === 'next') {
      method = hasNcmMethod('next') ? 'next' : null;
    } else {
      if (hasNcmMethod('togglePlay')) method = 'togglePlay';
      else if (hasNcmMethod('play') || hasNcmMethod('pause')) {
        var playing = playbackState.playingState === 2;
        if (playing && hasNcmMethod('pause')) method = 'pause';
        else if (!playing && hasNcmMethod('play')) method = 'play';
        else if (hasNcmMethod('pause')) method = 'pause';
        else method = 'play';
      }
    }
    if (!method) {
      setHint('当前 ctx.ncm 不提供该控制方法（' + kind + '）。', true);
      ctx.logger.warn('playback takeover: 缺少控制方法', kind);
      return;
    }
    setHint('', false);
    var result;
    try {
      result = ctx.ncm[method].call(ctx.ncm);
    } catch (e) {
      failControl(method, e);
      return;
    }
    if (result && typeof result.then === 'function') {
      result.then(function (value) {
        if (disposed) return;
        if (value === false) setHint('播放控制未生效：客户端播放状态可能尚未就绪。', true);
        scheduleDataRefresh();
      }, function (err) {
        if (!disposed) failControl(method, err);
      });
    } else {
      if (result === false) setHint('播放控制未生效：客户端播放状态可能尚未就绪。', true);
      scheduleDataRefresh();
    }
  }

  // ---------- 播放页检测与内容区几何 ----------

  function isElementInViewport(el) {
    if (!el || !el.isConnected) return false;
    try {
      var cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
      var r = el.getBoundingClientRect();
      var vw = window.innerWidth || 0;
      var vh = window.innerHeight || 0;
      return r.width > 60 && r.height > 60 && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    } catch (e) { return false; }
  }

  function getOpenVinylContainer() {
    var list = [];
    var exact = document.getElementById(VINYL_ID);
    if (exact) list.push(exact);
    var extra = document.querySelectorAll(VINYL_CLASS_SELECTOR);
    for (var i = 0; i < extra.length; i++) {
      if (list.indexOf(extra[i]) < 0) list.push(extra[i]);
    }
    var vw = window.innerWidth || 0;
    var vh = window.innerHeight || 0;
    for (var j = 0; j < list.length; j++) {
      var el = list[j];
      if (!el || !el.isConnected) continue;
      var cs;
      try { cs = window.getComputedStyle(el); } catch (e) { continue; }
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') continue;
      var r = rectOf(el);
      if (!r || r.width < 200 || r.height < 200) continue;
      // 黑胶播放页是 fixed inset:0 容器：关闭/收起动画时 transform: translateY(100%)（移到视口下方）。
      // 原生进入动画结束前（r.top > 96）不接管，避免在滑动过程中闪切；开始退场（r.top 上升）即恢复原生内容。
      if (r.top >= vh - 40) continue;
      if (r.height >= vh - 40 && r.top > 96) continue;
      if (r.bottom <= 80 || r.right <= 0 || r.left >= vw) continue;
      return el;
    }
    return null;
  }

  function getVisiblePageNodes() {
    var nodes = [];
    for (var i = 0; i < PAGE_SELECTORS.length; i++) {
      var list = [];
      try { list = document.querySelectorAll(PAGE_SELECTORS[i]); } catch (e) { list = []; }
      for (var j = 0; j < list.length; j++) {
        var el = list[j];
        if (!el || !el.isConnected) continue;
        if (el.closest && el.closest('#' + VINYL_ID + ', ' + VINYL_CLASS_SELECTOR)) continue;
        if (!isElementInViewport(el)) continue;
        if (nodes.indexOf(el) < 0) nodes.push(el);
      }
    }
    return nodes;
  }

  function findVisibleDescendant(container, selector) {
    if (!container) return null;
    var el = null;
    try { el = container.querySelector(selector); } catch (e) { return null; }
    if (!el) return null;
    try {
      var cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return null;
      var r = el.getBoundingClientRect();
      if (r.width < 8 || r.height < 8) return null;
    } catch (e) { return null; }
    return el;
  }

  function detectPlaybackPage() {
    var vinyl = getOpenVinylContainer();
    if (vinyl) {
      return {
        open: true,
        mode: 'vinyl',
        vinyl: vinyl,
        header: findVisibleDescendant(vinyl, HEADER_SELECTOR),
        footer: findVisibleDescendant(vinyl, FOOTER_SELECTOR),
        pages: []
      };
    }
    var pages = getVisiblePageNodes();
    if (pages.length) {
      return { open: true, mode: 'page', vinyl: null, header: null, footer: null, pages: pages };
    }
    return { open: false, mode: null, vinyl: null, header: null, footer: null, pages: [] };
  }

  function isInsidePlaybackContainer(el) {
    if (!el || !el.closest) return false;
    if (el.closest('#' + VINYL_ID + ', ' + VINYL_CLASS_SELECTOR)) return true;
    for (var i = 0; i < PAGE_SELECTORS.length; i++) {
      if (el.closest(PAGE_SELECTORS[i])) return true;
    }
    return false;
  }

  function isRectCoveredBy(r, cover) {
    return r.left >= cover.left - 4 && r.top >= cover.top - 4 && r.right <= cover.right + 4 && r.bottom <= cover.bottom + 4;
  }

  function getChromeRects(coverRect, vw, vh) {
    var found = [];
    function add(el, kind) {
      if (!el || !el.isConnected) return;
      if (ownUiContains(el)) return;
      if (isInsidePlaybackContainer(el)) return;
      var cs;
      try { cs = window.getComputedStyle(el); } catch (e) { return; }
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden' || cs.contentVisibility === 'hidden' || Number(cs.opacity) === 0) return;
      var r = rectOf(el);
      if (!r || r.width < 8 || r.height < 8) return;
      if (r.right <= 0 || r.bottom <= 0 || r.left >= vw || r.top >= vh) return;
      for (var i = 0; i < found.length; i++) { if (found[i].el === el) return; }
      found.push({ el: el, kind: kind, rect: r });
    }
    add(document.getElementById('page_pc_main_tab'), 'left');
    add(document.getElementById('page_pc_main_nav'), 'top');
    var headers = [];
    try { headers = document.querySelectorAll('#root header, header'); } catch (e) { headers = []; }
    for (var i = 0; i < headers.length; i++) add(headers[i], 'top');
    var footers = [];
    try { footers = document.querySelectorAll('footer'); } catch (e) { footers = []; }
    for (var j = 0; j < footers.length; j++) add(footers[j], 'bottom');
    add(document.getElementById('page_pc_mini_bar'), 'bottom');
    var bars = [];
    try { bars = document.querySelectorAll('[class*="DefaultBarWrapper"], [class*="VinylPageBarWrapper"]'); } catch (e) { bars = []; }
    for (var k = 0; k < bars.length; k++) add(bars[k], 'bottom');

    var result = [];
    for (var m = 0; m < found.length; m++) {
      var item = found[m];
      var r2 = item.rect;
      var kind = item.kind;
      if (kind === 'left') {
        if (!(r2.left <= 24 && r2.width <= vw * 0.45 && r2.height >= vh * 0.45)) continue;
      } else if (kind === 'top') {
        if (!(r2.top <= 48 && r2.width >= vw * 0.35 && r2.height <= 240 && r2.left < vw * 0.5)) continue;
      } else if (kind === 'bottom') {
        if (r2.bottom >= vh - 48 && r2.width >= vw * 0.35 && r2.height <= 240) {
          // 正常底栏
        } else if (r2.bottom >= vh - 48 && r2.width < 160 && r2.height <= 240) {
          kind = (r2.left + r2.width / 2) < vw / 2 ? 'side-left' : 'side-right';
        } else {
          continue;
        }
      }
      // 已被播放页容器本身完整覆盖的原生栏（如全屏黑胶页覆盖整个窗口时）不收缩内容区；
      // 仅在原生栏确实露在播放页容器之外时避让，避免遮挡左侧导航 / 顶部栏 / 底部播放栏。
      if (coverRect && isRectCoveredBy(r2, coverRect)) continue;
      result.push({ el: item.el, kind: kind, rect: r2 });
    }
    return result;
  }

  function clampRectToChrome(base, chrome) {
    var out = { left: base.left, top: base.top, right: base.right, bottom: base.bottom };
    for (var i = 0; i < chrome.length; i++) {
      var c = chrome[i];
      var r = c.rect;
      if (r.right <= out.left || r.left >= out.right || r.bottom <= out.top || r.top >= out.bottom) continue;
      if (c.kind === 'left' || c.kind === 'side-left') out.left = Math.max(out.left, r.right);
      else if (c.kind === 'side-right') out.right = Math.min(out.right, r.left);
      else if (c.kind === 'top') out.top = Math.max(out.top, r.bottom);
      else if (c.kind === 'bottom') out.bottom = Math.min(out.bottom, r.top);
    }
    return out;
  }

  function computeContentRect(state) {
    var vw = Math.max(0, window.innerWidth || document.documentElement.clientWidth || 0);
    var vh = Math.max(0, window.innerHeight || document.documentElement.clientHeight || 0);
    if (vw < 200 || vh < 160) return null;
    var raw = null;
    var headerRect = null;
    var footerRect = null;
    if (state.mode === 'vinyl') {
      var vr = rectOf(state.vinyl);
      if (!vr) return null;
      raw = { left: Math.max(0, vr.left), top: Math.max(0, vr.top), right: Math.min(vw, vr.right), bottom: Math.min(vh, vr.bottom) };
      if (state.header) {
        var hr = rectOf(state.header);
        if (hr && hr.width > 8 && hr.height > 8) headerRect = hr;
      }
      if (state.footer) {
        var fr = rectOf(state.footer);
        if (fr && fr.width > 8 && fr.height > 8) footerRect = fr;
      }
    } else if (state.mode === 'page') {
      var pages = state.pages || [];
      var minL = Infinity;
      var minT = Infinity;
      var maxR = -Infinity;
      var maxB = -Infinity;
      for (var i = 0; i < pages.length; i++) {
        var pr = rectOf(pages[i]);
        if (!pr || pr.width < 40 || pr.height < 40) continue;
        minL = Math.min(minL, pr.left);
        minT = Math.min(minT, pr.top);
        maxR = Math.max(maxR, pr.right);
        maxB = Math.max(maxB, pr.bottom);
      }
      if (!isFinite(minL)) return null;
      raw = { left: Math.max(0, minL), top: Math.max(0, minT), right: Math.min(vw, maxR), bottom: Math.min(vh, maxB) };
    } else {
      return null;
    }
    if (raw.right - raw.left < 100 || raw.bottom - raw.top < 80) return null;

    var base = { left: raw.left, top: raw.top, right: raw.right, bottom: raw.bottom };
    // 保留原生播放页自己的顶部栏与底部播放栏（黑胶页 .page-header / .page-footer）
    if (headerRect) base.top = Math.max(base.top, Math.min(headerRect.bottom, base.bottom));
    if (footerRect) base.bottom = Math.min(base.bottom, Math.max(footerRect.top, base.top));

    var chrome = getChromeRects(raw, vw, vh);
    base = clampRectToChrome(base, chrome);

    if (base.right - base.left < 200 || base.bottom - base.top < 120) return null;
    return base;
  }

  // ---------- 隐藏 / 恢复原生页面 ----------

  function directChildContaining(container, node) {
    var cur = node;
    while (cur && cur.parentNode && cur.parentNode !== container) cur = cur.parentNode;
    return cur && cur.parentNode === container ? cur : null;
  }

  function collectHideTargets(state) {
    var targets = [];
    if (!state || !state.open) return targets;
    if (state.mode === 'vinyl') {
      var container = state.vinyl;
      if (!state.header && !state.footer) {
        // 找不到可保留的原生顶栏/底栏时，整体隐藏播放页容器，由自绘页提供退出按钮
        targets.push(container);
        return targets;
      }
      var keepHeader = state.header ? directChildContaining(container, state.header) : null;
      var keepFooter = state.footer ? directChildContaining(container, state.footer) : null;
      var children = container.children;
      for (var i = 0; i < children.length; i++) {
        var ch = children[i];
        if (ch === keepHeader || ch === keepFooter) continue;
        if (ch === styleEl) continue;
        if (ch.tagName === 'SCRIPT' || ch.tagName === 'STYLE' || ch.tagName === 'LINK') continue;
        targets.push(ch);
      }
    } else if (state.mode === 'page') {
      for (var j = 0; j < state.pages.length; j++) targets.push(state.pages[j]);
    }
    return targets;
  }

  function applyNativeHide(state) {
    var targets = collectHideTargets(state);
    var i;
    for (i = 0; i < hiddenNodes.length; i++) {
      if (targets.indexOf(hiddenNodes[i]) < 0) {
        try { hiddenNodes[i].removeAttribute(HIDE_ATTR); } catch (e) {}
      }
    }
    var nextHidden = [];
    for (i = 0; i < targets.length; i++) {
      try {
        if (targets[i].getAttribute(HIDE_ATTR) !== '1') targets[i].setAttribute(HIDE_ATTR, '1');
      } catch (e) {}
      nextHidden.push(targets[i]);
    }
    hiddenNodes = nextHidden;

    var host = (state && state.mode === 'vinyl' && (state.header || state.footer)) ? state.vinyl : null;
    if (hostNode && hostNode !== host) {
      try { hostNode.removeAttribute(HOST_ATTR); } catch (e) {}
    }
    hostNode = host;
    if (hostNode) {
      try { hostNode.setAttribute(HOST_ATTR, '1'); } catch (e) {}
    }
  }

  function restoreNative() {
    var i;
    for (i = 0; i < hiddenNodes.length; i++) {
      try { hiddenNodes[i].removeAttribute(HIDE_ATTR); } catch (e) {}
    }
    hiddenNodes = [];
    if (hostNode) {
      try { hostNode.removeAttribute(HOST_ATTR); } catch (e) {}
      hostNode = null;
    }
    // 双保险：节点被 React 替换后，仍清理本插件专属标记
    try {
      var stale = document.querySelectorAll('[' + HIDE_ATTR + '], [' + HOST_ATTR + ']');
      for (i = 0; i < stale.length; i++) {
        try { stale[i].removeAttribute(HIDE_ATTR); stale[i].removeAttribute(HOST_ATTR); } catch (e) {}
      }
    } catch (e) {}
  }

  // ---------- 激活 / 更新 / 退出 ----------

  function showRoot() {
    if (!root) return;
    root.style.display = 'flex';
    root.classList.add('is-active');
  }

  function hideRoot() {
    if (!root) return;
    root.style.display = 'none';
    root.classList.remove('is-active');
  }

  function updateRootGeometry(rect) {
    if (!root || !rect) return;
    var left = Math.round(rect.left);
    var top = Math.round(rect.top);
    var width = Math.max(0, Math.round(rect.right - rect.left));
    var height = Math.max(0, Math.round(rect.bottom - rect.top));
    root.style.left = left + 'px';
    root.style.top = top + 'px';
    root.style.width = width + 'px';
    root.style.height = height + 'px';
    root.classList.toggle('is-compact', width < 680 || height < 440);
    root.classList.toggle('is-narrow', width < 560);
  }

  function defaultHintText() {
    if (!hasAnyControl()) return 'ctx.ncm 播放控制 API 不可用，控件已禁用。';
    var seekTip = hasNcmMethod('seek') ? '点击进度条或按 ←/→ 可跳转' : '进度为只读展示（当前无 seek API）';
    if (currentState && currentState.mode === 'vinyl' && currentState.footer) {
      return seekTip + '；切歌/拖动也可使用底部原生播放栏。退出播放页后恢复原生页面。';
    }
    if (currentState && currentState.mode === 'vinyl' && currentState.header) {
      return seekTip + '；原生顶部栏保留，可继续使用原生返回。';
    }
    return seekTip + '；退出播放页后恢复原生页面。';
  }

  function updateHint() {
    if (!hintEl || hintIsError) return;
    hintEl.textContent = defaultHintText();
    hintEl.classList.remove('is-error');
  }

  function setHint(text, isError) {
    if (!hintEl) return;
    hintIsError = !!isError;
    hintEl.textContent = text || defaultHintText();
    hintEl.classList.toggle('is-error', hintIsError);
  }

  function updateUiForState(state) {
    if (!root) return;
    root.setAttribute('data-takeover-mode', state && state.mode ? state.mode : 'none');
    var nativeHeader = !!(state && state.mode === 'vinyl' && state.header);
    var nativeFooter = !!(state && state.mode === 'vinyl' && state.footer);
    root.setAttribute('data-native-header', nativeHeader ? '1' : '0');
    root.setAttribute('data-native-footer', nativeFooter ? '1' : '0');
    updateControlsAvailability();
    updateHint();
    if (exitBtn) {
      exitBtn.title = nativeHeader ? '退出播放页（触发原生返回/关闭控件）' : '退出播放页（尝试触发原生关闭并恢复页面）';
    }
  }

  function activate(state, rect) {
    var entered = !active;
    active = true;
    currentState = state;
    applyNativeHide(state);
    updateRootGeometry(rect);
    updateUiForState(state);
    showRoot();
    if (entered) {
      var w = Math.round(rect.right - rect.left);
      var h = Math.round(rect.bottom - rect.top);
      ctx.logger.info('playback takeover active: mode=' + state.mode + ' rect=' + Math.round(rect.left) + ',' + Math.round(rect.top) + ' ' + w + 'x' + h);
      refreshAllData();
    }
  }

  function updateActive(state, rect) {
    currentState = state;
    applyNativeHide(state);
    updateRootGeometry(rect);
    updateUiForState(state);
    showRoot();
  }

  function deactivate(reason) {
    if (!active) { hideRoot(); return; }
    active = false;
    currentState = null;
    restoreNative();
    hideRoot();
    ctx.logger.info('playback takeover released: ' + (reason || 'inactive'));
  }

  function visibleForClick(el) {
    if (!el || !el.isConnected) return false;
    if (ownUiContains(el)) return false;
    try {
      var cs = window.getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return false;
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (e) { return false; }
  }

  function findNativeCloseControl() {
    var selectors = [
      '.page-header [data-testid="tid_vinyl_unfold_btn"]',
      '#' + VINYL_ID + ' [data-testid="tid_vinyl_unfold_btn"]',
      '[data-testid="tid_vinyl_unfold_btn"]',
      '.page-header .close-btn',
      '.page-header .close button',
      '.close-btn',
      'button[title="收起播放页"]',
      'button[title="关闭正在播放页"]',
      '[title="收起播放页"]',
      '[title="关闭正在播放页"]'
    ];
    var scopes = [];
    if (currentState && currentState.vinyl) scopes.push(currentState.vinyl);
    scopes.push(document);
    for (var s = 0; s < scopes.length; s++) {
      for (var i = 0; i < selectors.length; i++) {
        var list = [];
        try { list = scopes[s].querySelectorAll(selectors[i]); } catch (e) { list = []; }
        for (var j = 0; j < list.length; j++) {
          if (visibleForClick(list[j])) return list[j];
        }
      }
    }
    // 原生页头被鼠标空闲隐藏时，仍可尝试程序化点击（若节点还在）
    if (currentState && currentState.vinyl) {
      var fallback = currentState.vinyl.querySelector('[data-testid="tid_vinyl_unfold_btn"], .page-header .close button, .page-header .close-btn');
      if (fallback && fallback.isConnected && !ownUiContains(fallback)) return fallback;
    }
    return null;
  }

  function triggerEscape() {
    try {
      var ev = new KeyboardEvent('keydown', { key: 'Escape', code: 'Escape', bubbles: true, cancelable: true });
      document.dispatchEvent(ev);
      window.dispatchEvent(ev);
    } catch (e) {}
  }

  function exitPlaybackPage() {
    if (disposed) return;
    var control = findNativeCloseControl();
    if (control) {
      try {
        control.click();
        setHint('已触发原生退出播放页，等待页面收起…', false);
        ctx.logger.info('playback takeover: clicked native close control');
        return;
      } catch (e) {
        ctx.logger.warn('playback takeover: 原生关闭控件点击失败', e);
      }
    }
    // 鼠标空闲时原生会隐藏 .page-header：先模拟一次 mousemove 唤出页头，稍后重试点击
    try {
      var move = new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        view: window,
        clientX: Math.round((window.innerWidth || 0) / 2),
        clientY: Math.round((window.innerHeight || 0) / 2)
      });
      document.dispatchEvent(move);
      window.dispatchEvent(move);
    } catch (e) {}
    if (deferTimer) { clearTimeout(deferTimer); deferTimer = null; }
    deferTimer = setTimeout(function () {
      deferTimer = null;
      if (disposed) return;
      var retry = findNativeCloseControl();
      if (retry) {
        try {
          retry.click();
          ctx.logger.info('playback takeover: clicked native close control after mousemove');
          return;
        } catch (e) {}
      }
      triggerEscape();
      setHint('未找到原生退出控件，已尝试 Esc；请使用原生返回按钮，或禁用插件恢复页面。', true);
      ctx.logger.warn('playback takeover: native close control unavailable; tried Escape');
    }, 180);
  }

  // ---------- 检查与观察器 ----------

  function scheduleCheck(delay) {
    if (disposed) return;
    if (checkTimer) clearTimeout(checkTimer);
    checkTimer = setTimeout(function () {
      checkTimer = null;
      runCheck();
    }, typeof delay === 'number' ? delay : CHECK_DELAY_MS);
  }

  function runCheck() {
    if (disposed) return;
    try {
      var state = detectPlaybackPage();
      if (!state.open) {
        if (active) deactivate('left-playback-page');
        else hideRoot();
        syncObservers(null);
        return;
      }
      syncObservers(state);
      if (!config.enabled) {
        if (active) deactivate('config-disabled');
        else hideRoot();
        return;
      }
      var rect = computeContentRect(state);
      if (!rect) {
        if (active) deactivate('invalid-geometry');
        else hideRoot();
        if (!warnedInvalidGeometry) {
          warnedInvalidGeometry = true;
          ctx.logger.warn('playback takeover: 未找到可用内容区（几何过小或被原生栏完全占用），暂不接管');
        }
        return;
      }
      warnedInvalidGeometry = false;
      if (!active) activate(state, rect);
      else updateActive(state, rect);
    } catch (e) {
      ctx.logger.error('playback takeover: check failed', e);
    }
  }

  function syncObservers(state) {
    if (disposed || !attrObserver) return;
    var candidates = [];
    function addCandidate(el) {
      if (!el || !el.isConnected || candidates.indexOf(el) >= 0) return;
      candidates.push(el);
    }
    var exactVinyl = document.getElementById(VINYL_ID);
    if (exactVinyl) addCandidate(exactVinyl);
    var vinylByClass = null;
    try { vinylByClass = document.querySelector(VINYL_CLASS_SELECTOR); } catch (e) {}
    if (vinylByClass) addCandidate(vinylByClass);
    for (var i = 0; i < PAGE_SELECTORS.length; i++) {
      var list = [];
      try { list = document.querySelectorAll(PAGE_SELECTORS[i]); } catch (e) { list = []; }
      for (var j = 0; j < list.length; j++) addCandidate(list[j]);
    }
    if (state && state.open) {
      if (state.vinyl) addCandidate(state.vinyl);
      for (var k = 0; k < (state.pages || []).length; k++) addCandidate(state.pages[k]);
    }
    for (var a = 0; a < candidates.length; a++) {
      if (attrObserved.has(candidates[a])) continue;
      try {
        attrObserver.observe(candidates[a], { attributes: true, attributeFilter: ['class', 'style', 'hidden', 'aria-hidden'] });
        attrObserved.add(candidates[a]);
      } catch (e) {}
    }
    attrObserved.forEach(function (el) {
      if (!el.isConnected) {
        try { attrObserver.unobserve(el); } catch (e) {}
        attrObserved.delete(el);
      }
    });

    if (resizeObserver) {
      var resizeTargets = [document.body];
      var selList = ['#page_pc_main_tab', '#page_pc_main_nav', 'footer', '#page_pc_mini_bar', '#root'];
      for (var s = 0; s < selList.length; s++) {
        var found = null;
        try { found = document.querySelector(selList[s]); } catch (e) {}
        if (found) resizeTargets.push(found);
      }
      if (state && state.open) {
        if (state.vinyl) resizeTargets.push(state.vinyl);
        if (state.header) resizeTargets.push(state.header);
        if (state.footer) resizeTargets.push(state.footer);
        for (var p = 0; p < (state.pages || []).length; p++) resizeTargets.push(state.pages[p]);
      }
      for (var r = 0; r < resizeTargets.length; r++) {
        var target = resizeTargets[r];
        if (!target || resizeObserved.has(target)) continue;
        try { resizeObserver.observe(target); resizeObserved.add(target); } catch (e) {}
      }
      resizeObserved.forEach(function (el) {
        if (!el.isConnected) {
          try { resizeObserver.unobserve(el); } catch (e) {}
          resizeObserved.delete(el);
        }
      });
    }
  }

  function handleStructureMutations(records) {
    if (disposed) return;
    for (var i = 0; i < records.length; i++) {
      if (ownUiContains(records[i].target)) continue;
      scheduleCheck(CHECK_DELAY_MS);
      return;
    }
  }

  function handleAttrMutations(records) {
    if (disposed) return;
    for (var i = 0; i < records.length; i++) {
      if (ownUiContains(records[i].target)) continue;
      scheduleCheck(CHECK_DELAY_MS);
      return;
    }
  }

  function initObservers() {
    try {
      structureObserver = new MutationObserver(handleStructureMutations);
      var body = document.body || document.documentElement;
      if (body) structureObserver.observe(body, { childList: true, subtree: true });
    } catch (e) {
      ctx.logger.warn('playback takeover: structure observer 初始化失败', e);
    }
    try {
      shellAttrObserver = new MutationObserver(function () { scheduleCheck(CHECK_DELAY_MS); });
      shellAttrObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class', 'style'] });
      if (document.body) shellAttrObserver.observe(document.body, { attributes: true, attributeFilter: ['class', 'style'] });
    } catch (e) {
      ctx.logger.warn('playback takeover: shell attr observer 初始化失败', e);
    }
    try {
      attrObserver = new MutationObserver(handleAttrMutations);
    } catch (e) {
      ctx.logger.warn('playback takeover: candidate attr observer 初始化失败', e);
    }
    try {
      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(function () { scheduleCheck(40); });
      }
    } catch (e) {
      resizeObserver = null;
    }
  }

  function bindEvents() {
    on(window, 'resize', function () { scheduleCheck(40); });
    on(window, 'hashchange', function () { scheduleCheck(CHECK_DELAY_MS); });
    on(window, 'popstate', function () { scheduleCheck(CHECK_DELAY_MS); });
    if (ctx.events && typeof ctx.events.on === 'function') {
      try {
        eventOffs.push(ctx.events.on('song-changed', handleSongEvent));
        eventOffs.push(ctx.events.on('playback-state', handlePlaybackStateEvent));
        eventOffs.push(ctx.events.on('progress', handleProgressEvent));
      } catch (e) {
        ctx.logger.warn('playback takeover: 订阅 ctx.events 失败', e);
      }
    } else {
      ctx.logger.warn('playback takeover: ctx.events 不可用，仅使用初始快照与操作后单次刷新');
    }
  }

  function applyConfig(raw) {
    config = normalizeConfig(raw);
    if (root) {
      root.style.setProperty('--pt-accent', config.accent);
      root.style.setProperty('--pt-on-accent', pickOnAccent(config.accent));
      if (progressBlockEl) progressBlockEl.classList.toggle('is-hidden', !config.showProgress);
      renderSong(currentSong);
    }
    if (!config.enabled) {
      if (active) deactivate('config-disabled');
      else hideRoot();
      return;
    }
    scheduleCheck(0);
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    active = false;
    if (checkTimer) { clearTimeout(checkTimer); checkTimer = null; }
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
    if (deferTimer) { clearTimeout(deferTimer); deferTimer = null; }
    if (structureObserver) { try { structureObserver.disconnect(); } catch (e) {} structureObserver = null; }
    if (shellAttrObserver) { try { shellAttrObserver.disconnect(); } catch (e) {} shellAttrObserver = null; }
    if (attrObserver) { try { attrObserver.disconnect(); } catch (e) {} attrObserver = null; }
    if (resizeObserver) { try { resizeObserver.disconnect(); } catch (e) {} resizeObserver = null; }
    attrObserved.clear();
    resizeObserved.clear();
    for (var i = 0; i < listeners.length; i++) {
      var item = listeners[i];
      try { item[0].removeEventListener(item[1], item[2], item[3]); } catch (e) {}
    }
    listeners.length = 0;
    for (var j = 0; j < eventOffs.length; j++) {
      try { if (typeof eventOffs[j] === 'function') eventOffs[j](); } catch (e) {}
    }
    eventOffs.length = 0;
    restoreNative();
    currentState = null;
    hideRoot();
    if (unmountLayer) { try { unmountLayer(); } catch (e) {} unmountLayer = null; }
    if (root && root.parentNode) { try { root.parentNode.removeChild(root); } catch (e) {} }
    if (styleEl && styleEl.parentNode) { try { styleEl.parentNode.removeChild(styleEl); } catch (e) {} }
    styleEl = null;
    ctx.logger.info('playback takeover disposed');
  }

  // ---------- 启动 ----------

  ctx.dispose(cleanup);
  if (typeof ctx.onConfigChange === 'function') {
    ctx.onConfigChange(function (_ctx, next) { applyConfig(next || {}); });
  }

  buildUi();
  renderSong(null);
  renderProgress(null);
  renderPlaybackState();
  updateControlsAvailability();
  updateHint();
  initObservers();
  bindEvents();
  applyConfig(ctx.config || {});
  refreshAllData();
  runCheck();
});
