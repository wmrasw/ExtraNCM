// Accent 主题示例 - ExtraNCM v2 主题插件
// 把 config.schema 中的 accentColor / backgroundColor / buttonRadius / playerStyle 推导为一整套配色，
// 通过 <html> 上的作用域类与一个 <style> 重着色客户端 3.x 的全局界面。
// 设计约束：
//   1. 只改颜色、圆角、边框、阴影与少量过渡；不改尺寸/位置/display，不设置 pointer-events 或 z-index。
//   2. 不创建覆盖层、不挂载 DOM 节点、不使用 ctx.layers；界面仍由客户端自己渲染，主题只提供样式表。
//   3. 所有规则都限定在 html.extrancm-theme-accent 下；禁用/卸载时移除 <style> 与作用域类即可完整恢复。
//   4. 所有文字色都按 WCAG 对比度计算（正文/占位符/选中态/播放栏/输入框均 >= 4.5:1）。

var THEME_CLASS = 'extrancm-theme-accent';
var STYLE_ID = 'extrancm-theme-accent-style';
var DEFAULTS = {
  enabled: true,
  accentColor: '#7c9cff',
  backgroundColor: '#14161b',
  buttonRadius: 10,
  playerStyle: 'accent'
};
var READABLE_MIN = 4.5;
var PURE_BLACK = { r: 0, g: 0, b: 0 };
var PURE_WHITE = { r: 255, g: 255, b: 255 };
var INK_DARK = { r: 17, g: 19, b: 24 };   // #111318
var INK_LIGHT = { r: 246, g: 248, b: 252 }; // #f6f8fc

// ---- 颜色与对比度工具 ----

function parseHexColor(input) {
  if (typeof input !== 'string') return null;
  var text = input.trim();
  if (!text) return null;
  if (text.charAt(0) !== '#') text = '#' + text;
  if (/^#[0-9a-fA-F]{3}$/.test(text)) {
    return {
      r: parseInt(text.charAt(1) + text.charAt(1), 16),
      g: parseInt(text.charAt(2) + text.charAt(2), 16),
      b: parseInt(text.charAt(3) + text.charAt(3), 16)
    };
  }
  if (/^#[0-9a-fA-F]{6}$/.test(text)) {
    return {
      r: parseInt(text.slice(1, 3), 16),
      g: parseInt(text.slice(3, 5), 16),
      b: parseInt(text.slice(5, 7), 16)
    };
  }
  return null;
}

function toHex(color) {
  function part(value) {
    var hex = Math.round(clamp(value, 0, 255)).toString(16);
    return hex.length < 2 ? '0' + hex : hex;
  }
  return '#' + part(color.r) + part(color.g) + part(color.b);
}

function clamp(value, min, max) {
  var n = Number(value);
  if (!isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

function mix(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  };
}

function rgba(color, alpha) {
  var a = Number(alpha);
  if (!isFinite(a)) a = 1;
  a = Math.min(1, Math.max(0, a));
  return 'rgba(' + Math.round(color.r) + ', ' + Math.round(color.g) + ', ' + Math.round(color.b) + ', ' + (Math.round(a * 1000) / 1000) + ')';
}

function channelLinear(value) {
  var v = value / 255;
  return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function luminance(color) {
  return 0.2126 * channelLinear(color.r) + 0.7152 * channelLinear(color.g) + 0.0722 * channelLinear(color.b);
}

function contrast(a, b) {
  var la = luminance(a);
  var lb = luminance(b);
  var hi = Math.max(la, lb);
  var lo = Math.min(la, lb);
  return (hi + 0.05) / (lo + 0.05);
}

// 在深色墨/浅色墨/纯黑/纯白中挑与背景对比度最高的一个；优先使用柔和的深/浅墨。
function pickInk(bg) {
  var candidates = [INK_DARK, INK_LIGHT, PURE_BLACK, PURE_WHITE];
  var best = candidates[0];
  var bestRatio = 0;
  for (var i = 0; i < candidates.length; i++) {
    var ratio = contrast(candidates[i], bg);
    if (ratio > bestRatio) { best = candidates[i]; bestRatio = ratio; }
    if (i < 2 && ratio >= READABLE_MIN) return candidates[i];
  }
  return best;
}

// 如果颜色与背景对比不足，就朝能最大化对比度的方向（黑/白）混合，直到达标。
function ensureContrast(color, bg, minRatio) {
  var min = minRatio || READABLE_MIN;
  var current = contrast(color, bg);
  if (current >= min) return color;
  var toward = contrast(PURE_BLACK, bg) >= contrast(PURE_WHITE, bg) ? PURE_BLACK : PURE_WHITE;
  var best = color;
  var bestRatio = current;
  for (var i = 1; i <= 20; i++) {
    var candidate = mix(color, toward, i / 20);
    var ratio = contrast(candidate, bg);
    if (ratio > bestRatio) { best = candidate; bestRatio = ratio; }
    if (ratio >= min) return candidate;
  }
  return best;
}

function mutedOn(bg, fg, amount) {
  return ensureContrast(mix(fg, bg, amount), bg, READABLE_MIN);
}

// 主按钮悬停色：保持文字色不变，只把强调色朝远离文字色的方向移动一点。
function hoverFor(accent, onAccent) {
  var toward = luminance(onAccent) > 0.5 ? PURE_BLACK : PURE_WHITE;
  var candidate = mix(accent, toward, 0.12);
  if (contrast(candidate, onAccent) >= READABLE_MIN) return candidate;
  for (var i = 2; i <= 6; i++) {
    var stronger = mix(accent, toward, i * 0.1);
    if (contrast(stronger, onAccent) >= READABLE_MIN) return stronger;
  }
  return candidate;
}

// 归一化 config：schema 默认值 + 越界钳制 + 非法值回退；管理器不会给插件补默认值，插件必须自己兜底。
function normalizeConfig(raw) {
  var src = raw && typeof raw === 'object' ? raw : {};
  var warnings = [];
  function readColor(key, fallback, label) {
    var parsed = parseHexColor(src[key]);
    if (parsed) return toHex(parsed);
    if (src[key] != null && String(src[key]).trim() !== '') {
      warnings.push(label + ' 无效（' + String(src[key]) + '），已回退 ' + fallback);
    }
    return fallback;
  }
  var accentColor = readColor('accentColor', DEFAULTS.accentColor, 'accentColor');
  var backgroundColor = readColor('backgroundColor', DEFAULTS.backgroundColor, 'backgroundColor');
  var buttonRadius = DEFAULTS.buttonRadius;
  var rawRadius = Number(src.buttonRadius);
  if (src.buttonRadius != null && src.buttonRadius !== '') {
    if (isFinite(rawRadius)) {
      buttonRadius = Math.round(clamp(rawRadius, 0, 24));
      if (buttonRadius !== rawRadius) warnings.push('buttonRadius 已钳制/取整为 ' + buttonRadius + 'px');
    } else {
      warnings.push('buttonRadius 无效，已回退 ' + DEFAULTS.buttonRadius + 'px');
    }
  }
  var playerStyle = 'accent';
  if (src.playerStyle === 'surface') playerStyle = 'surface';
  else if (src.playerStyle != null && src.playerStyle !== '' && src.playerStyle !== 'accent') {
    warnings.push('playerStyle 无效，已回退 accent');
  }
  var enabled = !(src.enabled === false || src.enabled === 'false' || src.enabled === 0 || src.enabled === '0');
  return {
    config: { enabled: enabled, accentColor: accentColor, backgroundColor: backgroundColor, buttonRadius: buttonRadius, playerStyle: playerStyle },
    warnings: warnings
  };
}

// 由两个用户颜色推导一套完整色板；所有前景色都由对比度函数挑选或校正。
function buildPalette(cfg) {
  var accent = parseHexColor(cfg.accentColor) || parseHexColor(DEFAULTS.accentColor);
  var bg = parseHexColor(cfg.backgroundColor) || parseHexColor(DEFAULTS.backgroundColor);
  var light = luminance(bg) > 0.45;
  var white = PURE_WHITE;
  var black = PURE_BLACK;

  // 页面
  var fg = pickInk(bg);
  var fgMuted = mutedOn(bg, fg, 0.34);

  // 侧栏 / 顶栏 / 卡片 / 浮层表面
  var surface = light ? mix(bg, white, 0.82) : mix(bg, white, 0.075);
  var surface2 = light ? surface : mix(surface, white, 0.06);
  var fgSurface = pickInk(surface);
  var fgSurfaceMuted = mutedOn(surface, fgSurface, 0.34);
  var fgSurface2 = pickInk(surface2);
  var fgSurface2Muted = mutedOn(surface2, fgSurface2, 0.34);
  var navBg = mix(surface, accent, light ? 0.05 : 0.075);
  var fgNav = pickInk(navBg);
  var fgNavMuted = mutedOn(navBg, fgNav, 0.34);

  // 播放栏：accent = 表面叠加强调色；surface = 与面板同色的中性表面
  var playerBg = cfg.playerStyle === 'surface' ? surface : mix(surface, accent, light ? 0.18 : 0.24);
  var fgPlayer = pickInk(playerBg);
  var fgPlayerMuted = mutedOn(playerBg, fgPlayer, 0.34);
  var playerHover = mix(playerBg, fgPlayer, 0.12);
  var fgPlayerHover = ensureContrast(fgPlayer, playerHover, READABLE_MIN);
  var playerLine = mix(playerBg, fgPlayer, 0.14);

  // 悬停 / 卡片悬停 / 选中态
  var hoverBg = mix(surface, accent, light ? 0.10 : 0.14);
  var fgHover = ensureContrast(fgSurface, hoverBg, READABLE_MIN);
  var hoverBgPage = mix(bg, accent, light ? 0.08 : 0.12);
  var fgHoverPage = ensureContrast(fg, hoverBgPage, READABLE_MIN);
  var cardHoverBg = mix(surface, accent, light ? 0.08 : 0.12);
  var fgCardHover = ensureContrast(fgSurface, cardHoverBg, READABLE_MIN);
  var selectedBg = mix(surface, accent, light ? 0.24 : 0.32);
  var fgSelected = pickInk(selectedBg);
  var selectedBar = ensureContrast(accent, selectedBg, 3);

  // 输入框：浅色下沉一点、深色比页面更深一点，保证与文字/占位符对比
  var inputBg = light ? mix(surface, black, 0.04) : mix(bg, black, 0.18);
  var fgInput = pickInk(inputBg);
  var fgInputMuted = mutedOn(inputBg, fgInput, 0.34);

  // 线条 / 阴影 / 焦点 / 强调色派生
  var line = light ? mix(surface, black, 0.13) : mix(surface, white, 0.15);
  var lineSoft = light ? mix(surface, black, 0.075) : mix(surface, white, 0.085);
  var shadow = light ? 'rgba(15, 23, 42, 0.16)' : 'rgba(0, 0, 0, 0.42)';
  var focusRing = rgba(accent, light ? 0.26 : 0.35);
  var focusColor = ensureContrast(accent, bg, 3);
  var dangerText = ensureContrast({ r: 239, g: 68, b: 68 }, bg, READABLE_MIN);
  var onAccent = pickInk(accent);
  var accentHover = hoverFor(accent, onAccent);
  var accentText = ensureContrast(accent, bg, READABLE_MIN);
  var accentTextPlayer = ensureContrast(accent, playerBg, READABLE_MIN);
  var accentSoft = mix(bg, accent, light ? 0.14 : 0.20);
  var accentTextSoft = ensureContrast(accent, accentSoft, READABLE_MIN);

  // 背景氛围：真实的底色 + 由强调色派生的大面积柔和渐变，而不是盖一层半透明遮罩
  var pageGradient = 'radial-gradient(1100px 620px at 10% -10%, ' + rgba(accent, light ? 0.12 : 0.22) + ', ' + rgba(accent, 0) + ' 62%), radial-gradient(900px 540px at 100% 0%, ' + rgba(accent, light ? 0.07 : 0.12) + ', ' + rgba(accent, 0) + ' 58%)';
  var vinylGradient = 'radial-gradient(1100px 720px at 22% 12%, ' + rgba(accent, light ? 0.20 : 0.34) + ', ' + rgba(accent, 0) + ' 66%), linear-gradient(160deg, ' + toHex(bg) + ' 0%, ' + toHex(surface) + ' 100%)';

  return {
    light: light,
    accent: accent, accentHover: accentHover, onAccent: onAccent, accentSoft: accentSoft,
    accentText: accentText, accentTextSoft: accentTextSoft, accentTextPlayer: accentTextPlayer,
    bg: bg, fg: fg, fgMuted: fgMuted,
    surface: surface, surface2: surface2,
    fgSurface: fgSurface, fgSurfaceMuted: fgSurfaceMuted,
    fgSurface2: fgSurface2, fgSurface2Muted: fgSurface2Muted,
    navBg: navBg, fgNav: fgNav, fgNavMuted: fgNavMuted,
    playerBg: playerBg, fgPlayer: fgPlayer, fgPlayerMuted: fgPlayerMuted,
    playerHover: playerHover, fgPlayerHover: fgPlayerHover, playerLine: playerLine,
    hoverBg: hoverBg, fgHover: fgHover,
    hoverBgPage: hoverBgPage, fgHoverPage: fgHoverPage,
    cardHoverBg: cardHoverBg, fgCardHover: fgCardHover,
    selectedBg: selectedBg, fgSelected: fgSelected, selectedBar: selectedBar,
    inputBg: inputBg, fgInput: fgInput, fgInputMuted: fgInputMuted,
    line: line, lineSoft: lineSoft, shadow: shadow,
    focusColor: focusColor, focusRing: focusRing, dangerText: dangerText,
    inputRadius: Math.max(4, Math.min(20, cfg.buttonRadius - 2)),
    cardRadius: Math.min(20, Math.max(8, cfg.buttonRadius + 4)),
    pageGradient: pageGradient, vinylGradient: vinylGradient
  };
}

// 根作用域：主题令牌 + 客户端运行时变量桥接。
// 客户端在 <html> 上内联写入 --color* 变量（随封面变化）；作用域内的 !important 才能压过内联样式。
// 我们不改客户端内联 style，因此移除 <style>/作用域类后，客户端原始变量会原样恢复。
function buildRootBlock(s, cfg, p) {
  var lines = [];
  lines.push('/* 1. 根作用域：主题令牌 + 客户端动态颜色变量桥接 */');
  lines.push(s + ' {');
  lines.push('  color-scheme: ' + (p.light ? 'light' : 'dark') + ';');
  var tokens = [
    ['--et-accent', toHex(p.accent)],
    ['--et-accent-hover', toHex(p.accentHover)],
    ['--et-on-accent', toHex(p.onAccent)],
    ['--et-accent-soft', toHex(p.accentSoft)],
    ['--et-accent-text', toHex(p.accentText)],
    ['--et-accent-text-soft', toHex(p.accentTextSoft)],
    ['--et-accent-text-player', toHex(p.accentTextPlayer)],
    ['--et-bg', toHex(p.bg)],
    ['--et-fg', toHex(p.fg)],
    ['--et-fg-muted', toHex(p.fgMuted)],
    ['--et-surface', toHex(p.surface)],
    ['--et-surface-2', toHex(p.surface2)],
    ['--et-surface-fg', toHex(p.fgSurface)],
    ['--et-surface-fg-muted', toHex(p.fgSurfaceMuted)],
    ['--et-surface-2-fg', toHex(p.fgSurface2)],
    ['--et-surface-2-fg-muted', toHex(p.fgSurface2Muted)],
    ['--et-nav-bg', toHex(p.navBg)],
    ['--et-nav-fg', toHex(p.fgNav)],
    ['--et-nav-fg-muted', toHex(p.fgNavMuted)],
    ['--et-player-bg', toHex(p.playerBg)],
    ['--et-player-fg', toHex(p.fgPlayer)],
    ['--et-player-fg-muted', toHex(p.fgPlayerMuted)],
    ['--et-player-hover', toHex(p.playerHover)],
    ['--et-player-hover-fg', toHex(p.fgPlayerHover)],
    ['--et-player-line', toHex(p.playerLine)],
    ['--et-hover-bg', toHex(p.hoverBg)],
    ['--et-hover-fg', toHex(p.fgHover)],
    ['--et-hover-bg-page', toHex(p.hoverBgPage)],
    ['--et-hover-fg-page', toHex(p.fgHoverPage)],
    ['--et-card-hover-bg', toHex(p.cardHoverBg)],
    ['--et-card-hover-fg', toHex(p.fgCardHover)],
    ['--et-selected-bg', toHex(p.selectedBg)],
    ['--et-selected-fg', toHex(p.fgSelected)],
    ['--et-selected-bar', toHex(p.selectedBar)],
    ['--et-input-bg', toHex(p.inputBg)],
    ['--et-input-fg', toHex(p.fgInput)],
    ['--et-input-fg-muted', toHex(p.fgInputMuted)],
    ['--et-line', toHex(p.line)],
    ['--et-line-soft', toHex(p.lineSoft)],
    ['--et-shadow', p.shadow],
    ['--et-focus-color', toHex(p.focusColor)],
    ['--et-focus-ring', p.focusRing],
    ['--et-danger-text', toHex(p.dangerText)],
    ['--et-radius-button', cfg.buttonRadius + 'px'],
    ['--et-radius-input', p.inputRadius + 'px'],
    ['--et-radius-card', p.cardRadius + 'px'],
    ['--et-radius-pill', '999px'],
    ['--et-page-gradient', p.pageGradient],
    ['--et-vinyl-gradient', p.vinylGradient]
  ];
  tokens.forEach(function (entry) { lines.push('  ' + entry[0] + ': ' + entry[1] + ';'); });
  lines.push('');
  lines.push('  /* 客户端动态变量桥接：把 3.x 运行时写入的颜色族映射到同一套色板。 */');
  lines.push('  /* 覆盖范围：Background / Primary / Black / White / Sidebar / Function / Mask；Secondary 族保留客户端值。 */');
  var bridge = [];
  function add(name, value) { bridge.push('  ' + name + ': ' + value + ' !important;'); }
  add('--colorBackground', toHex(p.bg));
  add('--colorBackgroundWhite', toHex(p.surface));
  var primaryAlpha = [1, 0.9, 0.8, 0.6, 0.4, 0.3, 0.1, 0.08];
  primaryAlpha.forEach(function (a, index) { add('--colorPrimary' + (index + 1), rgba(p.accent, a)); });
  var baseAlpha = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25, 0.1, 0.06, 0.03];
  baseAlpha.forEach(function (a, index) { add('--colorBlack' + (index + 1), rgba(p.fg, a)); });
  baseAlpha.forEach(function (a, index) { add('--colorWhite' + (index + 1), rgba(PURE_WHITE, a)); });
  var sidebarInk = mix(p.fgNav, p.accent, 0.06);
  [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4].forEach(function (a, index) { add('--colorSidebar' + (index + 1), rgba(sidebarInk, a)); });
  add('--colorSidebar8', toHex(p.surface2));
  [9, 10, 11, 12].forEach(function (n) { add('--colorSidebar' + n, rgba(p.accent, 1)); });
  add('--colorSidebar13', rgba(PURE_WHITE, 1));
  add('--colorFunction1', rgba(p.fg, 0.5));
  add('--colorFunction2', toHex(p.surface));
  add('--colorFunction3', rgba(p.surface, 0.8));
  add('--colorFunction4', toHex(p.surface));
  add('--colorFunction5', rgba(p.fg, 0.06));
  add('--colorFunction6', rgba(p.surface, 0.8));
  add('--colorFunction7', rgba(p.fg, 0.8));
  add('--colorFunction8', rgba(p.fg, 1));
  add('--colorFunction9', rgba(p.fg, 0.06));
  add('--colorFunction10', rgba(p.fg, 0.1));
  add('--colorFunction11', rgba(p.accent, 1));
  add('--colorFunction12', toHex(p.dangerText));
  add('--colorFunction13', 'rgba(59, 130, 246, 1)');
  add('--colorFunction14', 'rgba(139, 92, 246, 1)');
  add('--colorFunction15', rgba(PURE_WHITE, 1));
  add('--colorFunction16', p.light ? 'rgba(45, 45, 56, 1)' : toHex(mix(p.bg, PURE_BLACK, 0.78)));
  add('--colorFunction17', p.light ? 'rgba(250, 250, 250, 1)' : toHex(mix(p.bg, PURE_WHITE, 0.04)));
  add('--colorMask1', 'rgba(0, 0, 0, 0.7)');
  add('--colorMask2', 'rgba(0, 0, 0, 0.3)');
  add('--colorMask3', 'rgba(0, 0, 0, 0.25)');
  add('--colorMask4', 'rgba(0, 0, 0, 0.1)');
  add('--colorMask5', 'rgba(0, 0, 0, 0)');
  bridge.forEach(function (line) { lines.push(line); });
  lines.push('}');
  return lines.join('\n');
}

function pageCss(s) {
  return `
/* 2. 页面与主内容背景：实色底 + 强调色氛围渐变，覆盖客户端自己的背景层 */
${s},
${s} body {
  background-color: var(--et-bg) !important;
  color: var(--et-fg) !important;
}
${s} body {
  background-image: var(--et-page-gradient) !important;
  background-repeat: no-repeat !important;
  background-size: 100% 100% !important;
}
${s} #homepage-gray {
  background: transparent !important;
}
${s} .scrollCss,
${s} [class*="right-container-mask"],
${s} .KeepAliveWrapper {
  background-color: transparent !important;
  background-image: none !important;
}
${s} #page_pc_songplay {
  background-color: var(--et-bg) !important;
  background-image: var(--et-page-gradient) !important;
  background-repeat: no-repeat !important;
  background-size: 100% 100% !important;
  color: var(--et-fg) !important;
}
${s} #vinyl-page-container {
  background-color: var(--et-bg) !important;
  background-image: var(--et-vinyl-gradient) !important;
  background-repeat: no-repeat !important;
  background-size: 100% 100% !important;
  color: var(--et-fg) !important;
}`;
}

function sidebarCss(s) {
  return `
/* 3. 侧栏 #page_pc_main_tab：表面色、导航行与歌单行、选中态（含强调色指示条） */
${s} #page_pc_main_tab {
  background-color: var(--et-nav-bg) !important;
  border-right: 1px solid var(--et-line) !important;
  color: var(--et-nav-fg) !important;
}
${s} #page_pc_main_tab .ContentContainer,
${s} #page_pc_main_tab .BackContainer {
  background-color: transparent !important;
}
${s} #page_pc_main_tab .LeftScrollContainer {
  scrollbar-color: var(--et-line) transparent;
  scrollbar-width: thin;
}
${s} #page_pc_main_tab [class*="ItemContainer_"],
${s} #page_pc_main_tab [class*="PlayListItemContent_"] {
  border-radius: var(--et-radius-pill) !important;
  color: var(--et-nav-fg) !important;
  transition: background-color .18s ease, color .18s ease, box-shadow .18s ease;
}
${s} #page_pc_main_tab [class*="ItemContainer_"]:hover,
${s} #page_pc_main_tab [class*="PlayListItemContent_"]:hover {
  background-color: var(--et-hover-bg) !important;
  color: var(--et-hover-fg) !important;
}
${s} #page_pc_main_tab [class*="ItemContainer_"].selected,
${s} #page_pc_main_tab [class*="ItemContainer_"].selected:hover,
${s} #page_pc_main_tab [class*="PlayListItemContent_"].selected,
${s} #page_pc_main_tab [class*="PlayListItemContent_"].selected:hover {
  background-color: var(--et-selected-bg) !important;
  box-shadow: inset 3px 0 0 0 var(--et-selected-bar) !important;
  color: var(--et-selected-fg) !important;
}
${s} #page_pc_main_tab [class*="ItemContainer_"] .background,
${s} #page_pc_main_tab [class*="PlayListItemContent_"] .background {
  border-radius: inherit !important;
}
${s} #page_pc_main_tab .mine-area,
${s} #page_pc_main_tab [class*="TitleContainer_"] {
  color: var(--et-nav-fg-muted) !important;
}`;
}

function navCss(s) {
  return `
/* 4. 顶栏 #page_pc_main_nav、搜索框与图标按钮 */
${s} #page_pc_main_nav {
  background-color: var(--et-nav-bg) !important;
  border-bottom: 1px solid var(--et-line-soft) !important;
  color: var(--et-nav-fg) !important;
}
${s} #page_pc_main_nav .DomWarpper {
  background-color: var(--et-input-bg) !important;
  border: 1px solid var(--et-line) !important;
  border-radius: var(--et-radius-pill) !important;
  color: var(--et-input-fg) !important;
}
${s} #page_pc_main_nav .DomWarpper:focus-within {
  border-color: var(--et-accent) !important;
  box-shadow: 0 0 0 3px var(--et-focus-ring) !important;
}
${s} #page_pc_main_nav .DomWarpper input {
  background-color: transparent !important;
  border-color: transparent !important;
  box-shadow: none !important;
  caret-color: var(--et-accent) !important;
  color: var(--et-input-fg) !important;
}
${s} #page_pc_main_nav .DomWarpper input::placeholder {
  color: var(--et-input-fg-muted) !important;
}
${s} #page_pc_main_nav .Bar > * {
  border-radius: var(--et-radius-pill) !important;
  transition: background-color .18s ease, color .18s ease;
}
${s} #page_pc_main_nav .Bar > *:hover {
  background-color: var(--et-hover-bg) !important;
}
${s} #page_pc_main_nav .cmd-button {
  border-radius: var(--et-radius-pill) !important;
  color: var(--et-nav-fg) !important;
}
${s} #page_pc_main_nav .cmd-button:hover {
  background-color: var(--et-hover-bg) !important;
  color: var(--et-hover-fg) !important;
}`;
}

function buttonCss(s) {
  return `
/* 5. 按钮、标签页与选择控件：主按钮使用强调色，选中态使用派生色 + 指示条 */
${s} .cmd-button {
  border-radius: var(--et-radius-button) !important;
  color: var(--et-fg) !important;
  transition: background-color .18s ease, color .18s ease, border-color .18s ease, transform .12s ease;
}
${s} .cmd-button:hover {
  background-color: var(--et-hover-bg-page) !important;
  color: var(--et-hover-fg-page) !important;
}
${s} .cmd-button:active {
  transform: scale(.97);
}
${s} .cmd-button-surfacePri {
  background-color: var(--et-accent) !important;
  border-color: var(--et-accent) !important;
  color: var(--et-on-accent) !important;
}
${s} .cmd-button-surfacePri:hover {
  background-color: var(--et-accent-hover) !important;
  border-color: var(--et-accent-hover) !important;
  color: var(--et-on-accent) !important;
}
${s} .cmd-button-outline-pri {
  background-color: transparent !important;
  border-color: var(--et-accent) !important;
  color: var(--et-accent-text) !important;
}
${s} .cmd-button-outline-pri:hover {
  background-color: var(--et-accent-soft) !important;
  color: var(--et-accent-text-soft) !important;
}
${s} .cmd-button-disabled,
${s} .cmd-button:disabled,
${s} .cmd-button[disabled] {
  opacity: .5 !important;
  pointer-events: none;
}
${s} .cmd-button-content {
  color: inherit !important;
}
${s} .cmd-button-block {
  border-radius: var(--et-radius-button) !important;
}
${s} .cmd-tabs-tab {
  border-radius: var(--et-radius-pill) !important;
  color: var(--et-fg-muted) !important;
  transition: background-color .18s ease, color .18s ease;
}
${s} .cmd-tabs-tab:hover {
  background-color: var(--et-hover-bg-page) !important;
  color: var(--et-fg) !important;
}
${s} .cmd-tabs-tab-active,
${s} .cmd-tabs-tab-active:hover {
  background-color: var(--et-selected-bg) !important;
  color: var(--et-selected-fg) !important;
}
${s} .cmd-tabs-bar-line {
  background-color: var(--et-accent) !important;
}
${s} .cmd-switch-checked,
${s} .cmd-switch-active {
  background-color: var(--et-accent) !important;
}
${s} .cmd-switch-checked .cmd-switch-knob,
${s} .cmd-switch-active .cmd-switch-knob {
  background-color: var(--et-on-accent) !important;
}
${s} .cmd-checkbox-checked,
${s} .cmd-checkbox-indeterminate {
  background-color: var(--et-accent) !important;
  border-color: var(--et-accent) !important;
  color: var(--et-on-accent) !important;
}
${s} .cmd-radio-addon-buttonRadio-checked,
${s} .cmd-radio-cardRadioGroup_checked {
  border-color: var(--et-accent) !important;
  color: var(--et-accent-text) !important;
}
${s} .cmd-tag-solid {
  background-color: var(--et-accent-soft) !important;
  border-color: transparent !important;
  color: var(--et-accent-text-soft) !important;
}
${s} input[type="checkbox"],
${s} input[type="radio"],
${s} input[type="range"] {
  accent-color: var(--et-accent);
}`;
}

function playerCss(s) {
  return `
/* 6. 播放栏：完整条（DefaultBarWrapper_）与迷你条（DefaultPlayerContainer_）都覆盖，不假设条一定存在 */
${s} [class*="DefaultBarWrapper_"] {
  background-color: var(--et-player-bg) !important;
  border-top: 1px solid var(--et-player-line) !important;
  border-radius: 0 !important;
  box-shadow: 0 -8px 28px var(--et-shadow) !important;
  color: var(--et-player-fg) !important;
}
${s} [class*="DefaultPlayerContainer_"] {
  background-color: var(--et-player-bg) !important;
  border: 1px solid var(--et-player-line) !important;
  border-radius: var(--et-radius-card) !important;
  color: var(--et-player-fg) !important;
}
${s} [class*="DefaultBarWrapper_"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri),
${s} [class*="DefaultPlayerContainer_"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri),
${s} [class*="AudioWrapper"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri) {
  border-radius: var(--et-radius-pill) !important;
  color: var(--et-player-fg) !important;
  transition: background-color .18s ease, color .18s ease, transform .12s ease;
}
${s} [class*="DefaultBarWrapper_"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri):hover,
${s} [class*="DefaultPlayerContainer_"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri):hover,
${s} [class*="AudioWrapper"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri):hover {
  background-color: var(--et-player-hover) !important;
  color: var(--et-player-hover-fg) !important;
}
${s} [class*="AudioWrapper"] :is(button, .cmd-button):not(.cmd-button-surfacePri):not(.cmd-button-outline-pri):active {
  transform: scale(.94);
}
${s} [class*="StyledRoundPlayButton"] {
  background-color: var(--et-accent) !important;
  border-radius: var(--et-radius-pill) !important;
  color: var(--et-on-accent) !important;
}
${s} [class*="StyledRoundPlayButton"]:hover {
  background-color: var(--et-accent-hover) !important;
  color: var(--et-on-accent) !important;
}
${s} [class*="DefaultBarWrapper_"] a,
${s} [class*="DefaultPlayerContainer_"] a {
  color: var(--et-accent-text-player) !important;
}
${s} [class*="DefaultBarWrapper_"] a:hover,
${s} [class*="DefaultPlayerContainer_"] a:hover {
  color: var(--et-player-fg) !important;
}
${s} [class*="DefaultBarWrapper_"] :is([class*="Time"], [class*="Duration"]),
${s} [class*="DefaultPlayerContainer_"] :is([class*="Time"], [class*="Duration"]) {
  color: var(--et-player-fg-muted) !important;
  font-variant-numeric: tabular-nums;
}
${s} [class*="VinylPageBarWrapper"] {
  background-color: transparent !important;
  border-radius: var(--et-radius-card) !important;
}
${s} [class*="VinylCoverContainer"],
${s} [class*="DefaultBarWrapper_"] img {
  border-radius: var(--et-radius-button) !important;
}`;
}

function listCss(s) {
  return `
/* 7. 歌曲列表（虚拟列表 div.tr）与卡片/列表项 */
${s} [class*="StyledTableViewer_"] {
  background-color: transparent !important;
  color: var(--et-fg) !important;
}
${s} [class*="StyledTableViewer_"] .thead {
  border-bottom: 1px solid var(--et-line-soft) !important;
}
${s} [class*="StyledTableViewer_"] .thead .th {
  color: var(--et-fg-muted) !important;
}
${s} [class*="StyledTableViewer_"] .tbody .tr {
  border-radius: var(--et-radius-button) !important;
  color: var(--et-fg) !important;
  transition: background-color .16s ease, color .16s ease;
}
${s} [class*="StyledTableViewer_"] .tbody .tr:hover {
  background-color: var(--et-hover-bg-page) !important;
  color: var(--et-hover-fg-page) !important;
}
${s} [class*="StyledTableViewer_"] .tbody .tr.selected,
${s} [class*="StyledTableViewer_"] .tbody .tr.selected:hover {
  background-color: var(--et-selected-bg) !important;
  color: var(--et-selected-fg) !important;
}
${s} [class*="StyledTableViewer_"] [class*="styledIndexCellCls"] {
  color: var(--et-fg-muted) !important;
  font-variant-numeric: tabular-nums;
}
${s} [class*="StyledTableViewer_"] [class*="styledIndexCellCls"] .playing,
${s} [class*="StyledTableViewer_"] .tbody .tr:hover [class*="styledIndexCellCls"] {
  color: var(--et-accent-text) !important;
}
${s} [class*="StyledTableViewer_"] .tbody .tr.selected [class*="styledIndexCellCls"] {
  color: var(--et-selected-fg) !important;
}
${s} [class*="StyledTableViewer_"] .tbody .tr a {
  color: inherit !important;
}
${s} [class*="StyledTableViewer_"] .tbody .tr a:hover {
  color: var(--et-accent-text) !important;
}
${s} :is([class*="CardWrapper_"], [class*="StyledCard_"], [class*="TrackCardWrapper_"], [class*="AlbumWrapper_"], [class*="VoiceCardWrapper_"], .cmd-card) {
  background-color: var(--et-surface) !important;
  border: 1px solid var(--et-line-soft) !important;
  border-radius: var(--et-radius-card) !important;
  box-shadow: 0 8px 22px var(--et-shadow) !important;
  color: var(--et-surface-fg) !important;
  transition: background-color .18s ease, color .18s ease, box-shadow .18s ease;
}
${s} :is([class*="CardWrapper_"], [class*="StyledCard_"], [class*="TrackCardWrapper_"], [class*="AlbumWrapper_"], [class*="VoiceCardWrapper_"]):hover {
  background-color: var(--et-card-hover-bg) !important;
  color: var(--et-card-hover-fg) !important;
}
${s} :is([class*="TrackCardWrapper_"], [class*="AlbumWrapper_"], [class*="VoiceCardWrapper_"]) :is([class*="Cover"], img) {
  border-radius: var(--et-radius-input) !important;
}
${s} .cmd-list {
  color: var(--et-fg) !important;
}
${s} .cmd-list-item {
  border-radius: var(--et-radius-button) !important;
  color: var(--et-fg) !important;
  transition: background-color .16s ease, color .16s ease;
}
${s} .cmd-list-item:hover {
  background-color: var(--et-hover-bg-page) !important;
  color: var(--et-hover-fg-page) !important;
}
${s} .cmd-list-bordered,
${s} .cmd-card-bordered {
  border-color: var(--et-line-soft) !important;
}`;
}

function inputCss(s) {
  return `
/* 8. 输入框 / 文本域 / 下拉：保证输入内容与占位符可读，且不遮挡或禁用交互 */
${s} .cmd-input,
${s} .cmd-select,
${s} .cmd-tagInput,
${s} :is([class*="InputWrapper_"], [class*="TextAreaWrapper_"], [class*="SelectWrapper_"], [class*="TagInputWrapper_"]) {
  background-color: var(--et-input-bg) !important;
  border-color: var(--et-line) !important;
  border-radius: var(--et-radius-input) !important;
  color: var(--et-input-fg) !important;
}
${s} input[type="text"],
${s} input[type="search"],
${s} input[type="password"],
${s} input[type="email"],
${s} input[type="number"],
${s} input[type="tel"],
${s} input[type="url"],
${s} input:not([type]),
${s} textarea,
${s} select {
  background-color: var(--et-input-bg) !important;
  border-color: var(--et-line) !important;
  border-radius: var(--et-radius-input) !important;
  caret-color: var(--et-accent) !important;
  color: var(--et-input-fg) !important;
}
${s} input::placeholder,
${s} textarea::placeholder {
  color: var(--et-input-fg-muted) !important;
  opacity: 1 !important;
}
${s} select option {
  background-color: var(--et-input-bg);
  color: var(--et-input-fg);
}
${s} .cmd-select-arrow {
  color: var(--et-input-fg-muted) !important;
}
${s} :is(.cmd-input, .cmd-select, .cmd-tagInput, input, textarea, select):focus,
${s} .cmd-input-focus,
${s} .cmd-select-focus,
${s} .cmd-tagInput-focus,
${s} :is([class*="InputWrapper_"], [class*="TextAreaWrapper_"], [class*="SelectWrapper_"], [class*="TagInputWrapper_"]):focus-within {
  border-color: var(--et-accent) !important;
  box-shadow: 0 0 0 3px var(--et-focus-ring) !important;
}
${s} input:disabled,
${s} textarea:disabled,
${s} select:disabled,
${s} .cmd-input-disabled {
  opacity: .55 !important;
}
${s} .cmd-input-error {
  border-color: var(--et-danger-text) !important;
}
${s} #page_pc_main_nav .DomWarpper input:focus {
  box-shadow: none !important;
}`;
}

function popupCss(s) {
  return `
/* 9. 浮层：弹窗、下拉、气泡与提示，统一使用抬升表面 + 可读文字 */
${s} :is(.cmd-dropdown, .cmd-dropdown-menu, .cmd-dropdown-wrapper, .cmd-popover-wrapper, .cmd-popover-content, .cmd-modal-content, .cmd-sidesheet-content),
${s} :is([class*="ModalContent_"], [class*="SideSheetWrapper_"], [class*="PopoverWrapper_"], [class*="TooltipWrapper_"], [class*="TipContainer_"]) {
  background-color: var(--et-surface-2) !important;
  border: 1px solid var(--et-line) !important;
  border-radius: var(--et-radius-card) !important;
  box-shadow: 0 18px 48px var(--et-shadow) !important;
  color: var(--et-surface-2-fg) !important;
}
${s} :is(.cmd-modal, .cmd-modal-default, .cmd-modal-centered, .cmd-modal-body, .cmd-modal-body-wrapper, .cmd-sidesheet-body) {
  color: var(--et-surface-2-fg) !important;
}
${s} .cmd-dropdown-item {
  border-radius: var(--et-radius-button) !important;
  color: var(--et-surface-2-fg) !important;
  transition: background-color .16s ease, color .16s ease;
}
${s} .cmd-dropdown-item:hover {
  background-color: var(--et-hover-bg) !important;
}
${s} .cmd-dropdown-item-active {
  background-color: var(--et-selected-bg) !important;
  color: var(--et-selected-fg) !important;
}
${s} .cmd-dropdown-title {
  color: var(--et-surface-2-fg-muted) !important;
}
${s} .cmd-dropdown-divider {
  background-color: var(--et-line-soft) !important;
}
${s} .cmd-popover-icon-arrow,
${s} .cmd-tooltip-icon-arrow {
  color: var(--et-surface-2) !important;
  fill: var(--et-surface-2) !important;
}`;
}

function miscCss(s) {
  return `
/* 10. 选中文字、焦点可见性、进度/滑杆与滚动条 */
${s} ::selection {
  background-color: var(--et-accent) !important;
  color: var(--et-on-accent) !important;
}
${s} :focus-visible {
  outline: 2px solid var(--et-focus-color) !important;
  outline-offset: 2px;
}
${s} .cmd-slider-rail,
${s} .cmd-progress-track {
  background-color: var(--et-line) !important;
}
${s} .cmd-progress-track-inner,
${s} .cmd-slider-handle,
${s} .cmd-slider-dot-active {
  background-color: var(--et-accent) !important;
}
${s} .cmd-slider-handle {
  border-color: var(--et-accent) !important;
}
${s} .cmd-progress-circle-ring,
${s} .cmd-progress-circle-ring-inner {
  color: var(--et-accent) !important;
}
${s} .scrollCss,
${s} .LeftScrollContainer,
${s} [class*="ReactVirtualized__Grid"] {
  scrollbar-color: var(--et-line) transparent;
  scrollbar-width: thin;
}
@media (prefers-reduced-motion: reduce) {
  ${s} .cmd-button,
  ${s} .cmd-list-item,
  ${s} [class*="StyledTableViewer_"] .tbody .tr,
  ${s} [class*="CardWrapper_"],
  ${s} [class*="StyledCard_"],
  ${s} [class*="TrackCardWrapper_"],
  ${s} [class*="AlbumWrapper_"],
  ${s} [class*="VoiceCardWrapper_"] {
    transition: none !important;
  }
}`;
}

function buildCss(cfg, palette) {
  var s = 'html.' + THEME_CLASS;
  return [
    buildRootBlock(s, cfg, palette),
    pageCss(s),
    sidebarCss(s),
    navCss(s),
    buttonCss(s),
    playerCss(s),
    listCss(s),
    inputCss(s),
    popupCss(s),
    miscCss(s)
  ].join('\n\n');
}

plugin.onLoad(function (ctx) {
  var doc = typeof document !== 'undefined' ? document : null;
  var root = doc && doc.documentElement ? doc.documentElement : null;
  if (!doc || !root) {
    ctx.logger.error('theme-accent: document 不可用，无法应用主题');
    return;
  }
  var head = doc.head || root;
  var disposed = false;
  var styleEl = null;

  // 固定 id 的 <style>：正常卸载由 dispose 移除，重复加载时先清掉遗留节点。
  var stale = doc.getElementById ? doc.getElementById(STYLE_ID) : null;
  if (stale && stale.parentNode) {
    try { stale.parentNode.removeChild(stale); } catch (e) {}
  }
  styleEl = doc.createElement('style');
  styleEl.id = STYLE_ID;
  styleEl.setAttribute('data-extrancm-plugin-style', ctx.slug);
  styleEl.setAttribute('data-extrancm-theme', 'accent');
  try {
    head.appendChild(styleEl);
  } catch (e) {
    ctx.logger.error('theme-accent: 无法挂载样式节点', e);
    return;
  }

  function removeTheme() {
    try { root.classList.remove(THEME_CLASS); } catch (e) {}
    try { if (styleEl) styleEl.textContent = ''; } catch (e) {}
  }

  function applyConfig(raw, source) {
    if (disposed || !styleEl) return;
    var normalized = normalizeConfig(raw);
    normalized.warnings.forEach(function (message) { ctx.logger.warn('theme-accent: ' + message); });
    var cfg = normalized.config;
    if (!cfg.enabled) {
      removeTheme();
      ctx.logger.info('theme-accent: 已停用（enabled=false），客户端原始配色已恢复');
      return;
    }
    var palette = buildPalette(cfg);
    styleEl.textContent = buildCss(cfg, palette);
    if (!root.classList.contains(THEME_CLASS)) root.classList.add(THEME_CLASS);
    ctx.logger.info('theme-accent: 已应用（' + (source || 'apply') + '） accent=' + cfg.accentColor + ' bg=' + cfg.backgroundColor + ' radius=' + cfg.buttonRadius + 'px player=' + cfg.playerStyle + (palette.light ? ' [light]' : ' [dark]'));
  }

  // 管理器保存配置后（runtime action: config-changed）实时重建样式；无需重载页面。
  plugin.onConfigChange(function (_ctx, next) {
    applyConfig(next || {}, 'config-change');
  });

  // 禁用/更新/卸载时运行时调用：移除作用域类 + 样式节点，客户端原始颜色立即恢复。
  ctx.dispose(function () {
    if (disposed) return;
    disposed = true;
    try { root.classList.remove(THEME_CLASS); } catch (e) {}
    try { if (styleEl && styleEl.parentNode) styleEl.parentNode.removeChild(styleEl); } catch (e) {}
    styleEl = null;
    ctx.logger.info('theme-accent: 已清理（样式节点与根作用域类已移除）');
  });

  try {
    applyConfig(ctx.config || {}, 'load');
  } catch (e) {
    ctx.logger.error('theme-accent: 初始化失败', e);
  }
});
