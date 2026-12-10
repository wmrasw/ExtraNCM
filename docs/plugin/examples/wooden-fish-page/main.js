// 电子木鱼 - ExtraNCM v2 示例插件
// 功能：右下角木鱼、点击动画、音效、功德计数、schema 配置、onConfigChange。
plugin.onLoad(function (ctx) {
  var DEFAULTS = { enabled: true, showCount: true, size: 'medium', label: '功德', sound: true };
  var SIZES = { small: 'ncm-fish-small', medium: 'ncm-fish-medium', large: 'ncm-fish-large' };
  var cfg = normalize(ctx.config);
  var MERIT_KEY = 'extrancm.wooden-fish-page.merit';
  var count = (function () { try { return Number(localStorage.getItem(MERIT_KEY) || 0) || 0; } catch (e) { return 0; } })();
  var audioCtx = null;

  var host = document.createElement('div');
  host.id = 'ncm-wooden-fish-page';
  host.style.cssText = 'position:fixed;right:22px;bottom:148px;z-index:2147483000;pointer-events:none;';
  var shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = [
    '<style>',
    ':host{all:initial}',
    '.wrap{display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;font:12px/1.4 -apple-system,BlinkMacSystemFont,Segoe UI,Microsoft YaHei,sans-serif;color:#e8e8ea}',
    '.count{pointer-events:none;padding:2px 9px;border-radius:10px;background:rgba(20,20,24,.72);border:1px solid rgba(255,255,255,.12);font-size:11px;letter-spacing:.5px;color:#f0d8b0;text-shadow:0 1px 2px #000}',
    'button{pointer-events:auto;position:relative;border:0;cursor:pointer;padding:0;background:transparent;outline:none}',
    '.fish{position:relative;display:block;border-radius:48% 52% 45% 55% / 58% 55% 45% 42%;background:radial-gradient(circle at 35% 26%,#e0ae6f 0%,#b9773e 42%,#8a4f25 68%,#643315 100%);box-shadow:inset -6px -8px 13px rgba(0,0,0,.38),inset 5px 5px 10px rgba(255,225,180,.25),0 10px 20px rgba(0,0,0,.4);transition:transform .08s ease}',
    '.fish::before{content:"";position:absolute;left:17%;right:17%;top:46%;height:7px;border-radius:50%;background:#3d1f0e;box-shadow:inset 0 2px 3px #000,0 1px 0 rgba(255,220,170,.18);transform:rotate(-5deg)}',
    '.fish::after{content:"";position:absolute;right:-12px;top:14%;width:42%;height:6px;border-radius:4px;background:linear-gradient(180deg,#d7a064,#7c4a25);box-shadow:0 2px 3px rgba(0,0,0,.35);transform:rotate(-38deg);transform-origin:left center}',
    '.ncm-fish-small{width:54px;height:46px}.ncm-fish-medium{width:76px;height:64px}.ncm-fish-large{width:96px;height:82px}',
    '.fish:hover{filter:brightness(1.08)}',
    '.fish.hit{animation:knock .18s ease}',
    '@keyframes knock{0%{transform:scale(1)}35%{transform:scale(.88) rotate(-4deg)}100%{transform:scale(1)}}',
    '.label{pointer-events:none;color:#d6b58d;font-size:11px;letter-spacing:2px;text-shadow:0 1px 2px #000}',
    '.pop{pointer-events:none;position:absolute;right:70%;top:-6px;color:#ffd89b;font-weight:700;font-size:14px;opacity:0;text-shadow:0 1px 3px #000;white-space:nowrap}',
    '.pop.show{animation:merit-pop .7s ease-out}',
    '@keyframes merit-pop{0%{opacity:0;transform:translate(0,6px) scale(.8)}25%{opacity:1;transform:translate(-4px,-4px) scale(1)}100%{opacity:0;transform:translate(-18px,-26px) scale(1.05)}}',
    '</style>',
    '<div class="wrap">',
    '  <div class="count" aria-live="polite">功德 0</div>',
    '  <button class="fish ncm-fish-medium" aria-label="敲木鱼，积攒功德"><span class="pop">+1</span></button>',
    '  <div class="label">功德</div>',
    '</div>'
  ].join('');
  document.body.appendChild(host);
  var root = shadow.querySelector('.wrap');
  var fish = shadow.querySelector('.fish');
  var countEl = shadow.querySelector('.count');
  var labelEl = shadow.querySelector('.label');
  var popEl = shadow.querySelector('.pop');

  function normalize(raw) {
    var next = Object.assign({}, DEFAULTS, raw || {});
    if (['small', 'medium', 'large'].indexOf(next.size) < 0) next.size = 'medium';
    if (typeof next.label !== 'string' || !next.label.trim()) next.label = '功德';
    return next;
  }

  function renderCount() { countEl.textContent = '功德 ' + count; }
  function applyConfig(raw) {
    cfg = normalize(raw);
    root.style.display = cfg.enabled ? 'flex' : 'none';
    countEl.style.display = cfg.showCount ? '' : 'none';
    fish.className = 'fish ' + (SIZES[cfg.size] || SIZES.medium);
    labelEl.textContent = cfg.label;
  }

  function playKnock() {
    if (!cfg.sound) return;
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = audioCtx || new AC();
      var t = audioCtx.currentTime;
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(520, t);
      osc.frequency.exponentialRampToValueAtTime(150, t + 0.09);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.28, t + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + 0.2);
    } catch (e) {}
  }

  function knock() {
    count += 1;
    renderCount();
    try { localStorage.setItem(MERIT_KEY, String(count)); } catch (e) {}
    fish.classList.remove('hit');
    void fish.offsetWidth;
    fish.classList.add('hit');
    popEl.classList.remove('show');
    void popEl.offsetWidth;
    popEl.classList.add('show');
    playKnock();
  }

  fish.addEventListener('click', knock);
  plugin.onConfigChange(function (_ctx, next) { applyConfig(next); });
  plugin.onUninstall(function () {
    try { localStorage.removeItem(MERIT_KEY); } catch (e) {}
  });
  ctx.dispose(function () {
    try { fish.removeEventListener('click', knock); } catch (e) {}
    try { if (audioCtx) audioCtx.close(); } catch (e) {}
    try { host.remove(); } catch (e) {}
    ctx.logger.info('wooden-fish disposed');
  });

  renderCount();
  applyConfig(cfg);
  ctx.logger.info('wooden-fish ready');
});
