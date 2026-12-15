// 播放页接管示例（player-takeover，v2 / slots: ["player"]）
// 基于 v2 与 v1 兼容能力接管网易云音乐播放页：
//   1. ctx.pages.current/onChange 检测播放页；opening/opened/closing 时显示，closed 时卸载；
//   2. 激活时 ctx.pages.mount(root, { slot:'player-content' })：框架只把节点插入原生播放页容器、
//      隔离原生内容，由原生展开/收起动画直接带动；自绘页的整页布局、原生 chrome 透明化与隐藏底栏
//      都由本插件用 DOM/CSS 自行处理（v2 仍可直接使用 DOM 与 betterncm.*，不必事事等框架加 API）；
//      旧式/FM/语音回退页退回 region 受控 takeover；
//   3. ctx.pages.region/watchRegion 提供安全内容区，插件据此计算内容 padding；
//   4. ctx.pages.back() 退出播放页，原生顶部栏仍可退出并由 onChange 驱动隐藏；
//   5. 数据来自 ctx.ncm.getPlayingSong/getPlayingProgress/getPlaybackState 与 ctx.events；
//   6. 控制走 ctx.ncm.seek/play/pause/togglePlay/next/prev，并兼容 Promise 与同步返回值。
// 不绕过客户端、不读写浏览器存储或内部 store、不申请额外权限；不依赖框架代管原生 chrome。
plugin.onLoad(function (ctx) {
  'use strict';

  var ROOT_ID = 'extrancm-player-takeover';
  var STYLE_ID = 'extrancm-player-takeover-style';
  // 插件自行管理的原生 chrome 状态类：只在黑胶页接管生效期间挂到 <html>，退出/禁用/卸载即移除。
  var CHROME_CLASS = 'extrancm-player-takeover-chrome';
  var HIDE_FOOTER_CLASS = 'extrancm-player-takeover-hide-footer';
  var DEFAULTS = { enabled: true, showProgress: true, showAlbum: true, hideFooter: true, accent: '#6ea8fe' };
  var REFRESH_DELAY_MS = 180;
  var STATE_LABELS = { playing: '播放中', paused: '已暂停', stopped: '已停止', ended: '已结束', unknown: '状态未知' };

  var disposed = false;
  var config = normalizeConfig(ctx.config || {});
  var active = false;
  var page = null;
  var region = null;
  var warnedInvalidRegion = false;
  var exiting = false;

  var currentSong = null;
  var currentProgress = null;
  var playbackState = { state: 'unknown', playingState: null };
  var lastToggleVisual = null;
  var hintIsError = false;

  var root = null;
  var styleEl = null;
  var pageMount = null;
  var slotActive = false;
  var mounting = false;
  var exitShieldOff = null;
  var exitShieldTimer = null;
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

  var listeners = [];
  var eventOffs = [];
  var pageOff = null;
  var regionOff = null;
  var refreshTimer = null;
  var lastSeekTarget = null;

  // ---------- 工具 ----------

  function normalizeConfig(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    return {
      enabled: raw.enabled !== false,
      showProgress: raw.showProgress !== false,
      showAlbum: raw.showAlbum !== false,
      hideFooter: raw.hideFooter !== false,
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
    '#' + ROOT_ID + '{position:absolute;inset:0;z-index:0;display:none;box-sizing:border-box;overflow:hidden;margin:0;padding:0;color:#f4f6fb;',
    '  font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei","PingFang SC",sans-serif;',
    '  background:#0c0e16;background-image:linear-gradient(160deg,#0d1020 0%,#0b0d16 55%,#080a12 100%);',
    '  box-shadow:inset 0 0 0 1px rgba(255,255,255,.06);pointer-events:auto;isolation:isolate;}',
    '#' + ROOT_ID + ' *{box-sizing:border-box;}',
    '#' + ROOT_ID + ' .pt-glow{position:absolute;top:0;right:0;bottom:0;left:0;pointer-events:none;z-index:0;opacity:.26;',
    '  background:radial-gradient(120% 100% at 12% 0%,var(--pt-accent,#6ea8fe) 0%,transparent 56%),radial-gradient(90% 90% at 100% 100%,var(--pt-accent,#6ea8fe) 0%,transparent 58%);}',
    '#' + ROOT_ID + ' .pt-shell{--pt-pad:clamp(18px,3.2vw,44px);position:relative;z-index:1;display:flex;flex-direction:column;width:100%;height:100%;',
    '  padding:calc(var(--pt-inset-top,0px) + var(--pt-pad)) var(--pt-pad) calc(var(--pt-inset-bottom,0px) + var(--pt-pad));gap:clamp(12px,2vh,24px);overflow:hidden;}',
    // 原生 chrome 由插件按需透明化/关闭 blur/隐藏底栏；只在接管激活时生效，退出后恢复原生毛玻璃与页脚。
    'html.' + CHROME_CLASS + ' #vinyl-page-container .page-header,',
    'html.' + CHROME_CLASS + ' #vinyl-page-container .page-footer,',
    'html.' + CHROME_CLASS + ' #vinyl-page-container #page_pc_mini_bar,',
    'html.' + CHROME_CLASS + ' #vinyl-page-container [class*="VinylPageBarWrapper"]{background-color:transparent !important;background-image:none !important;backdrop-filter:none !important;-webkit-backdrop-filter:none !important;}',
    'html.' + HIDE_FOOTER_CLASS + ' #vinyl-page-container .page-footer{display:none !important;}',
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
    '#' + ROOT_ID + ' .pt-exit:not(:disabled):hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.28);}',
    '#' + ROOT_ID + ' .pt-exit:active{transform:scale(.97);}',
    '#' + ROOT_ID + ' .pt-exit:disabled{opacity:.5;cursor:default;transform:none;}',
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
    '#' + ROOT_ID + '.is-compact .pt-shell{--pt-pad:clamp(12px,2.4vw,24px);gap:10px;}',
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
    return true;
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
      lastSeekTarget = seconds;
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

  // 原生进度条/其它入口改变了位置时，清掉上一次自绘 seek 留下的“已跳转到 …”提示。
  function clearSeekHintIfMoved(position) {
    if (lastSeekTarget == null || !hintEl || hintIsError) return;
    var pos = Number(position);
    if (!isFinite(pos)) return;
    if (Math.abs(pos - lastSeekTarget) > 1.5) {
      lastSeekTarget = null;
      setHint('', false);
    }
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
    clearSeekHintIfMoved(currentProgress.current);
  }

  function handleProgressEvent(payload) {
    if (!payload || typeof payload !== 'object') return;
    var normalized = normalizeProgress(payload);
    if (!normalized) return;
    if (isStaleProgress(normalized)) return;
    currentProgress = normalized;
    renderProgress(currentProgress);
    clearSeekHintIfMoved(currentProgress.current);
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
      lastSeekTarget = null;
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

  // ---------- ctx.pages：播放页状态与安全内容区 ----------

  function normalizePage(raw) {
    raw = raw && typeof raw === 'object' ? raw : {};
    var player = raw.player && typeof raw.player === 'object' ? raw.player : {};
    return {
      kind: raw.kind || 'other',
      player: {
        open: !!player.open,
        state: player.state == null ? 'closed' : String(player.state),
        source: player.source == null ? null : String(player.source),
        pageId: player.pageId == null ? null : String(player.pageId),
        fullscreen: !!player.fullscreen,
        footerHidden: !!player.footerHidden,
        headerHidden: !!player.headerHidden,
        displayType: player.displayType == null ? null : String(player.displayType)
      }
    };
  }

  function normalizeRegion(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var left = Number(raw.left);
    var top = Number(raw.top);
    var width = Number(raw.width);
    var height = Number(raw.height);
    if (!isFinite(left) || !isFinite(top) || !isFinite(width) || !isFinite(height)) return null;
    return { left: left, top: top, width: Math.max(0, width), height: Math.max(0, height) };
  }

  function isUsableRegion(rect) {
    return !!(rect && rect.width >= 200 && rect.height >= 120);
  }

  function readRegion() {
    try {
      return normalizeRegion(ctx.pages.region('content'));
    } catch (e) {
      ctx.logger.warn('playback takeover: ctx.pages.region 调用失败', e);
      return null;
    }
  }

  function isPlayerOpened() {
    // opening/opened/closing 都由原生容器动画带动；closed 后卸载。
    return !!(page && page.player && (page.player.state === 'opening' || page.player.state === 'opened' || page.player.state === 'closing'));
  }

  function syncActive() {
    if (disposed || !root) return;
    if (!config.enabled || !isPlayerOpened()) {
      if (active) deactivate(!config.enabled ? 'config-disabled' : 'not-opened');
      else hideRoot();
      return;
    }
    var useSlot = !!(page && page.player && page.player.source === 'vinyl');
    var rect = region || readRegion() || { left: 0, top: 0, width: 0, height: 0 };
    // 原生内容插槽由原生容器带动动画，不依赖 region 是否已展开；回退页沿用 takeover 区域检查。
    if (!useSlot && !isUsableRegion(region)) {
      if (active) deactivate('invalid-region');
      else hideRoot();
      if (!warnedInvalidRegion) {
        warnedInvalidRegion = true;
        ctx.logger.warn('playback takeover: 内容区过小或不可用（region=' + (region ? region.width + 'x' + region.height : 'null') + '），暂不显示');
      }
      return;
    }
    warnedInvalidRegion = false;
    if (active) updateActive(rect);
    else activate(rect);
  }

  function handlePageChange(next) {
    page = normalizePage(next);
    if (!isPlayerOpened()) {
      if (active) deactivate('player-' + page.player.state);
      else hideRoot();
      return;
    }
    var fresh = readRegion();
    if (fresh) region = fresh;
    syncActive();
  }

  function handleRegionChange(next) {
    var normalized = normalizeRegion(next);
    if (normalized) region = normalized;
    if (active) applyInsets();
    syncActive();
  }

  function bindPages() {
    page = normalizePage(ctx.pages.current());
    region = readRegion();
    try {
      pageOff = ctx.pages.onChange(handlePageChange);
    } catch (e) {
      ctx.logger.warn('playback takeover: 订阅 ctx.pages.onChange 失败', e);
    }
    try {
      regionOff = ctx.pages.watchRegion('content', handleRegionChange);
    } catch (e) {
      ctx.logger.warn('playback takeover: 订阅 ctx.pages.watchRegion 失败', e);
    }
    syncActive();
  }

  // ---------- 原生 chrome（插件自行处理） ----------

  function visibleEl(el) {
    if (!el || !el.isConnected) return false;
    try {
      var cs = getComputedStyle(el);
      if (!cs || cs.display === 'none' || cs.visibility === 'hidden') return false;
      var r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    } catch (e) { return false; }
  }

  // 根据当前激活状态与配置，切换原生 chrome 透明化/隐藏底栏的 <html> 类；不改原生节点内联样式。
  function syncChromeClasses() {
    var html = document.documentElement;
    if (!html) return;
    var wanted = !!(active && slotActive && config.enabled);
    try {
      html.classList.toggle(CHROME_CLASS, wanted);
      html.classList.toggle(HIDE_FOOTER_CLASS, wanted && config.hideFooter);
    } catch (e) {}
  }

  function clearChromeClasses() {
    var html = document.documentElement;
    if (!html) return;
    try {
      html.classList.remove(CHROME_CLASS);
      html.classList.remove(HIDE_FOOTER_CLASS);
    } catch (e) {}
  }

  // 安全区：插件直接读取原生页头/页脚当前几何，换算成自绘内容 padding；
  // 全屏（页头/页脚隐藏）或隐藏底栏时对应 inset 归零，不依赖框架代算。
  function applyInsets() {
    if (!root) return;
    var top = 0;
    var bottom = 0;
    if (slotActive) {
      var container = document.getElementById('vinyl-page-container');
      var rr = root.getBoundingClientRect();
      if (container && rr.height > 0) {
        var head = container.querySelector('.page-header');
        var foot = container.querySelector('.page-footer');
        if (visibleEl(head)) top = Math.max(0, Math.round(head.getBoundingClientRect().bottom - rr.top));
        if (visibleEl(foot)) bottom = Math.max(0, Math.round(rr.bottom - foot.getBoundingClientRect().top));
      }
    }
    try {
      root.style.setProperty('--pt-inset-top', top + 'px');
      root.style.setProperty('--pt-inset-bottom', bottom + 'px');
    } catch (e) {}
  }

  // ---------- 显示 / 布局 / 退出 ----------

  function showRoot() {
    if (!root || pageMount || mounting) return;
    mounting = true;
    try {
      // 首选原生播放页内容插槽：框架只负责插入原生容器、隔离原生内容、由原生动画带动；
      // 旧式/FM/语音回退页没有黑胶容器，退回受控 takeover 层。
      var useSlot = !!(page && page.player && page.player.source === 'vinyl');
      if (useSlot) {
        try {
          pageMount = ctx.pages.mount(root, { slot: 'player-content' });
          slotActive = true;
        } catch (slotErr) {
          ctx.logger.warn('playback takeover: player-content 插槽不可用，回退 takeover 层', slotErr);
          pageMount = ctx.pages.mount(root, { area: 'content', layer: 'takeover', isolate: true });
          slotActive = false;
        }
      } else {
        pageMount = ctx.pages.mount(root, { area: 'content', layer: 'takeover', isolate: true });
        slotActive = false;
      }
    } catch (e) {
      ctx.logger.warn('playback takeover: ctx.pages.mount 失败', e);
      pageMount = null;
      slotActive = false;
    } finally {
      mounting = false;
    }
    if (!pageMount) return;
    root.style.display = 'flex';
    root.classList.add('is-active');
    syncChromeClasses();
    applyInsets();
  }

  function hideRoot() {
    if (!root) return;
    root.style.display = 'none';
    root.classList.remove('is-active');
    if (pageMount) {
      try { pageMount(); } catch (e) {}
      pageMount = null;
    }
    slotActive = false;
    clearChromeClasses();
  }

  function applyRegion(rect) {
    if (!root) return;
    applyInsets();
    if (!rect) return;
    var vinyl = !!(page && page.player && page.player.source === 'vinyl');
    // 响应式类只在完全展开后计算：opening 期间 region 会被视口 clamp 成小矩形，
    // 若此时套用 is-compact，内容会先“小一圈”再在 opened 时跳回；closing 保持 opened 的布局即可。
    if (vinyl && page.player.state !== 'opened') {
      root.classList.remove('is-compact');
      root.classList.remove('is-narrow');
      return;
    }
    var box = rect;
    if (vinyl) {
      // 用自绘页实际占满的容器尺寸判断，避免 region 排除页头/页脚或动画中滞后带来误判。
      try {
        var rr = root.getBoundingClientRect();
        if (rr && rr.width > 0 && rr.height > 0) box = { width: rr.width, height: rr.height };
      } catch (e) {}
    }
    root.classList.toggle('is-compact', box.width < 680 || box.height < 440);
    root.classList.toggle('is-narrow', box.width < 560);
  }

  function updateUiForState() {
    if (!root) return;
    var player = page && page.player ? page.player : {};
    root.setAttribute('data-takeover-mode', 'player');
    root.setAttribute('data-player-state', player.state || 'closed');
    root.setAttribute('data-player-fullscreen', player.fullscreen ? '1' : '0');
    root.setAttribute('data-player-header-hidden', player.headerHidden ? '1' : '0');
    root.setAttribute('data-player-display-type', player.displayType || '');
    updateControlsAvailability();
    updateHint();
  }

  function activate(rect) {
    active = true;
    hintIsError = false;
    applyRegion(rect);
    updateUiForState();
    showRoot();
    var p = page.player;
    ctx.logger.info('playback takeover active: region=' + rect.left + ',' + rect.top + ' ' + rect.width + 'x' + rect.height
      + ' fullscreen=' + p.fullscreen + ' headerHidden=' + p.headerHidden + ' displayType=' + (p.displayType || 'null'));
    refreshAllData();
  }

  function updateActive(rect) {
    applyRegion(rect);
    updateUiForState();
    showRoot();
  }

  function deactivate(reason) {
    if (!active) { hideRoot(); return; }
    active = false;
    hideRoot();
    ctx.logger.info('playback takeover released: ' + (reason || 'inactive'));
  }

  // 退出播放页后短暂拦截点击，避免关闭动画结束瞬间的第二次点击穿透到底层页面。
  function armExitShield(ms) {
    if (disposed) return;
    if (exitShieldTimer) { clearTimeout(exitShieldTimer); exitShieldTimer = null; }
    if (exitShieldOff) { try { exitShieldOff(); } catch (e) {} exitShieldOff = null; }
    try {
      var shield = document.createElement('div');
      shield.id = 'extrancm-player-takeover-exit-shield';
      shield.setAttribute('data-testid', 'pt-exit-shield');
      shield.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:20000;background:transparent;cursor:default;';
      var swallow = function (ev) { ev.preventDefault(); ev.stopPropagation(); };
      shield.addEventListener('mousedown', swallow, true);
      shield.addEventListener('mouseup', swallow, true);
      shield.addEventListener('click', swallow, true);
      exitShieldOff = ctx.layers.mount('overlay', shield);
    } catch (e) {
      exitShieldOff = null;
    }
    exitShieldTimer = setTimeout(function () {
      exitShieldTimer = null;
      if (exitShieldOff) { try { exitShieldOff(); } catch (e) {} exitShieldOff = null; }
    }, Math.max(0, Number(ms) || 0));
  }

  async function exitPlaybackPage() {
    if (disposed || exiting) return;
    if (typeof ctx.pages.back !== 'function') {
      setHint('退出播放页失败：ctx.pages.back 不可用。', true);
      ctx.logger.warn('playback takeover: ctx.pages.back 不可用');
      return;
    }
    exiting = true;
    if (exitBtn) exitBtn.disabled = true;
    armExitShield(600);
    setHint('正在退出播放页…', false);
    try {
      var result = await ctx.pages.back();
      if (disposed) return;
      if (result && result.ok) {
        setHint('已退出播放页' + (result.method ? '（' + result.method + '）' : '') + '。', false);
        ctx.logger.info('playback takeover: ctx.pages.back ok, method=' + (result.method || 'unknown'));
        return;
      }
      var msg = result && result.error ? String(result.error) : '未知错误';
      setHint('退出播放页失败：' + msg + '。可尝试原生顶部栏返回。', true);
      ctx.logger.warn('playback takeover: ctx.pages.back 失败', msg);
    } catch (err) {
      if (disposed) return;
      var errMsg = String((err && err.message) || err || '未知错误');
      setHint('退出播放页失败：' + errMsg + '。', true);
      ctx.logger.warn('playback takeover: ctx.pages.back 调用异常', err);
    } finally {
      if (!disposed) {
        exiting = false;
        if (exitBtn) exitBtn.disabled = false;
        armExitShield(400);
      }
    }
  }

  function defaultHintText() {
    if (!hasAnyControl()) return 'ctx.ncm 播放控制 API 不可用，控件已禁用。';
    var seekTip = hasNcmMethod('seek') ? '点击进度条或按 ←/→ 可跳转' : '进度为只读展示（当前无 seek API）';
    if (page && page.player && page.player.headerHidden) {
      return seekTip + '；原生顶部栏已自动隐藏，可点击“退出播放页”恢复原生页面。';
    }
    return seekTip + '；可用原生顶部栏返回，或点击“退出播放页”恢复原生页面。';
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

  // ---------- 事件 / 配置 / 清理 ----------

  function bindEvents() {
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
    if (active) {
      // 隐藏底栏/显示底栏只是插件自己的 CSS 类切换，无需重挂载插槽；inset 立即重算。
      syncChromeClasses();
      applyInsets();
    } else {
      clearChromeClasses();
    }
    syncActive();
  }

  function cleanup() {
    if (disposed) return;
    disposed = true;
    active = false;
    exiting = false;
    slotActive = false;
    clearChromeClasses();
    if (refreshTimer) { clearTimeout(refreshTimer); refreshTimer = null; }
    if (pageOff) { try { pageOff(); } catch (e) {} pageOff = null; }
    if (regionOff) { try { regionOff(); } catch (e) {} regionOff = null; }
    for (var i = 0; i < listeners.length; i++) {
      var item = listeners[i];
      try { item[0].removeEventListener(item[1], item[2], item[3]); } catch (e) {}
    }
    listeners.length = 0;
    for (var j = 0; j < eventOffs.length; j++) {
      try { if (typeof eventOffs[j] === 'function') eventOffs[j](); } catch (e) {}
    }
    eventOffs.length = 0;
    if (exitShieldTimer) { clearTimeout(exitShieldTimer); exitShieldTimer = null; }
    if (exitShieldOff) { try { exitShieldOff(); } catch (e) {} exitShieldOff = null; }
    hideRoot();
    if (pageMount) { try { pageMount(); } catch (e) {} pageMount = null; }
    if (root && root.parentNode) { try { root.parentNode.removeChild(root); } catch (e) {} }
    root = null;
    if (styleEl && styleEl.parentNode) { try { styleEl.parentNode.removeChild(styleEl); } catch (e) {} }
    styleEl = null;
    page = null;
    region = null;
    ctx.logger.info('playback takeover disposed');
  }

  // ---------- 启动 ----------

  ctx.dispose(cleanup);
  if (typeof ctx.onConfigChange === 'function') {
    ctx.onConfigChange(function (_ctx, next) { applyConfig(next || {}); });
  }

  if (!ctx.pages || typeof ctx.pages.current !== 'function' || typeof ctx.pages.onChange !== 'function'
    || typeof ctx.pages.region !== 'function' || typeof ctx.pages.watchRegion !== 'function' || typeof ctx.pages.mount !== 'function') {
    ctx.logger.warn('playback takeover: ctx.pages 不可用（需要 ExtraNCM 0.13+），插件未启用');
    return;
  }

  if (!buildUi()) {
    cleanup();
    return;
  }

  bindEvents();
  renderSong(null);
  renderProgress(null);
  renderPlaybackState();
  updateHint();
  applyConfig(ctx.config || {});
  bindPages();
  if (!active) refreshAllData();
});
