// Accent 主题示例 - ExtraNCM v2 主题插件（ctx.theme 托管样式）
// 目标：作为一个示例，保持客户端配色统一、控件不异常；默认浅色，也可通过 backgroundColor 使用深色。
// 实现要点：
//   1. 把客户端 <html> 上的 --color* 动态变量完整桥接到一套色板（含 Primary/Secondary/Sidebar/Function），
//      让原生按钮、选中导航、tab 下划线、播放键、搜索图标等一起跟随强调色，而不是只改一半。
//   2. CSS 只做表面/输入/列表/播放栏/弹层/心形图标等必要收敛，不改布局与交互；默认浅色与原生右键菜单一致。
//   3. 全部样式经 ctx.theme.registerStyle 托管；用 isActive/onOwnerChange 管理根作用域类；禁用/卸载/热更新完整清理。
//   4. 原生右键菜单（winhelper.popupMenu）是客户端原生窗口，页面 CSS 无法覆盖：浅色默认与它协调，深色背景的限制见 README。

var THEME_CLASS = 'extrancm-theme-accent';
var DEFAULTS = {
  enabled: true,
  accentColor: '#4263eb',
  backgroundColor: '#f3f5fa',
  buttonRadius: 10,
  playerStyle: 'surface'
};
var READABLE_MIN = 4.5;
var PURE_BLACK = { r: 0, g: 0, b: 0 };
var PURE_WHITE = { r: 255, g: 255, b: 255 };
var INK_DARK = { r: 17, g: 19, b: 24 };
var INK_LIGHT = { r: 246, g: 248, b: 252 };

function parseHexColor(input) {
  if (typeof input !== 'string') return null;
  var text = input.trim();
  if (!text) return null;
  if (text.charAt(0) !== '#') text = '#' + text;
  if (/^#[0-9a-fA-F]{3}$/.test(text)) {
    text = '#' + text.charAt(1) + text.charAt(1) + text.charAt(2) + text.charAt(2) + text.charAt(3) + text.charAt(3);
  }
  if (!/^#[0-9a-fA-F]{6}$/.test(text)) return null;
  return { r: parseInt(text.slice(1, 3), 16), g: parseInt(text.slice(3, 5), 16), b: parseInt(text.slice(5, 7), 16) };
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
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t };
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
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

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

function normalizeConfig(raw) {
  var src = raw && typeof raw === 'object' ? raw : {};
  var warnings = [];
  function readColor(key, fallback, label) {
    if (src[key] == null || src[key] === '') return fallback;
    var parsed = parseHexColor(src[key]);
    if (!parsed) { warnings.push(label + ' 不是合法十六进制颜色，已回退默认值 ' + fallback); return fallback; }
    return toHex(parsed);
  }
  var accent = readColor('accentColor', DEFAULTS.accentColor, 'accentColor');
  var background = readColor('backgroundColor', DEFAULTS.backgroundColor, 'backgroundColor');
  var radiusRaw = src.buttonRadius;
  var radius = DEFAULTS.buttonRadius;
  if (radiusRaw != null && radiusRaw !== '') {
    var parsedRadius = Number(radiusRaw);
    if (!isFinite(parsedRadius)) { warnings.push('buttonRadius 不是数字，已回退默认值 ' + DEFAULTS.buttonRadius); }
    else radius = Math.round(clamp(parsedRadius, 0, 24));
  }
  var playerStyle = src.playerStyle == null || src.playerStyle === '' ? DEFAULTS.playerStyle : String(src.playerStyle);
  if (playerStyle !== 'accent' && playerStyle !== 'surface') {
    warnings.push('playerStyle 只能是 accent 或 surface，已回退 ' + DEFAULTS.playerStyle);
    playerStyle = DEFAULTS.playerStyle;
  }
  var enabled = true;
  if (src.enabled === false || src.enabled === 'false' || src.enabled === 0 || src.enabled === '0') enabled = false;
  return { config: { enabled: enabled, accentColor: accent, backgroundColor: background, buttonRadius: radius, playerStyle: playerStyle }, warnings: warnings };
}

function buildPalette(cfg) {
  var requestedAccent = parseHexColor(cfg.accentColor) || parseHexColor(DEFAULTS.accentColor);
  var bg = parseHexColor(cfg.backgroundColor) || parseHexColor(DEFAULTS.backgroundColor);
  var light = luminance(bg) > 0.42;
  var white = PURE_WHITE;
  var black = PURE_BLACK;

  // 实色强调色保证白色文字可读；界面上的强调色文字/图标再按页面背景做一次对比度保护。
  var accent = ensureContrast(requestedAccent, white, READABLE_MIN);
  var accentDeep = mix(accent, black, 0.16);
  var accentInk = ensureContrast(accent, bg, READABLE_MIN);
  var accentSoft = light ? mix(white, accent, 0.10) : mix(bg, accent, 0.22);
  var accentGlow = rgba(accent, light ? 0.20 : 0.30);
  var pageGlow = rgba(accent, light ? 0.10 : 0.18);
  var onAccent = white;
  var accentAdjusted = toHex(accent) !== toHex(requestedAccent);

  var preferredInk = light ? { r: 31, g: 39, b: 56 } : { r: 238, g: 241, b: 248 };
  var fg = contrast(preferredInk, bg) >= 7 ? preferredInk : pickInk(bg);
  var fgMuted = mutedOn(bg, fg, 0.38);

  var surface = light ? white : mix(bg, white, 0.06);
  var surface2 = light ? white : mix(bg, white, 0.11);
  var sidebarBg = light ? mix(bg, white, 0.62) : mix(bg, white, 0.03);
  var topbarBg = light ? 'transparent' : toHex(mix(bg, white, 0.02));
  var inputBg = light ? white : mix(bg, black, 0.16);
  var line = light ? mix(surface, fg, 0.14) : mix(surface, white, 0.16);
  var lineSoft = light ? mix(surface, fg, 0.08) : mix(surface, white, 0.09);
  var navHover = light ? mix(sidebarBg, fg, 0.06) : mix(sidebarBg, white, 0.07);
  var rowHover = light ? white : mix(surface, white, 0.06);
  var selectedBg = light ? mix(white, accent, 0.10) : mix(surface, accent, 0.22);
  var selectedFg = ensureContrast(fg, selectedBg, READABLE_MIN);
  var inputFg = ensureContrast(fg, inputBg, 7);
  var inputMuted = mutedOn(inputBg, inputFg, 0.38);

  var playerBg = cfg.playerStyle === 'accent'
    ? (light ? mix(white, accent, 0.08) : mix(surface, accent, 0.16))
    : surface;
  var playerFg = ensureContrast(fg, playerBg, 7);
  var playerMuted = mutedOn(playerBg, playerFg, 0.38);
  var playerLine = light ? mix(playerBg, fg, 0.12) : mix(playerBg, white, 0.14);

  var danger = ensureContrast({ r: 229, g: 72, b: 77 }, bg, READABLE_MIN);
  var ring = rgba(accentInk, light ? 0.20 : 0.28);
  var shadow = light ? 'rgba(20, 28, 48, 0.10)' : 'rgba(0, 0, 0, 0.38)';
  var shadowSoft = light ? 'rgba(20, 28, 48, 0.06)' : 'rgba(0, 0, 0, 0.24)';

  return {
    light: light, bg: bg, fg: fg, fgMuted: fgMuted,
    accent: accent, accentDeep: accentDeep, accentInk: accentInk, accentSoft: accentSoft, accentGlow: accentGlow, pageGlow: pageGlow,
    onAccent: onAccent, accentAdjusted: accentAdjusted,
    surface: surface, surface2: surface2, sidebarBg: sidebarBg, topbarBg: topbarBg, inputBg: inputBg,
    inputFg: inputFg, inputMuted: inputMuted,
    line: line, lineSoft: lineSoft, navHover: navHover, rowHover: rowHover,
    selectedBg: selectedBg, selectedFg: selectedFg,
    playerBg: playerBg, playerFg: playerFg, playerMuted: playerMuted, playerLine: playerLine,
    danger: danger, ring: ring, shadow: shadow, shadowSoft: shadowSoft,
    buttonRadius: cfg.buttonRadius,
    inputRadius: Math.max(4, Math.min(20, cfg.buttonRadius - 2)),
    cardRadius: Math.min(20, Math.max(8, cfg.buttonRadius + 4))
  };
}

function buildRootBlock(s, cfg, p) {
  var lines = [];
  lines.push('/* 根作用域：主题令牌 + 客户端 --color* 动态变量桥接 */');
  lines.push(s + ' {');
  lines.push('  color-scheme: ' + (p.light ? 'light' : 'dark') + ';');
  var tokens = [
    ['--et-bg', toHex(p.bg)], ['--et-fg', toHex(p.fg)], ['--et-fg-muted', toHex(p.fgMuted)],
    ['--et-accent', toHex(p.accent)], ['--et-accent-deep', toHex(p.accentDeep)], ['--et-accent-ink', toHex(p.accentInk)],
    ['--et-on-accent', toHex(p.onAccent)], ['--et-accent-soft', toHex(p.accentSoft)], ['--et-accent-glow', p.accentGlow], ['--et-page-glow', p.pageGlow],
    ['--et-surface', toHex(p.surface)], ['--et-surface-2', toHex(p.surface2)], ['--et-sidebar-bg', toHex(p.sidebarBg)],
    ['--et-topbar-bg', p.topbarBg], ['--et-input-bg', toHex(p.inputBg)], ['--et-input-fg', toHex(p.inputFg)], ['--et-input-muted', toHex(p.inputMuted)],
    ['--et-line', toHex(p.line)], ['--et-line-soft', toHex(p.lineSoft)], ['--et-nav-hover', toHex(p.navHover)], ['--et-row-hover', toHex(p.rowHover)],
    ['--et-selected-bg', toHex(p.selectedBg)], ['--et-selected-fg', toHex(p.selectedFg)],
    ['--et-player-bg', toHex(p.playerBg)], ['--et-player-fg', toHex(p.playerFg)], ['--et-player-muted', toHex(p.playerMuted)], ['--et-player-line', toHex(p.playerLine)],
    ['--et-danger', toHex(p.danger)], ['--et-ring', p.ring], ['--et-shadow', p.shadow], ['--et-shadow-soft', p.shadowSoft],
    ['--et-radius-button', p.buttonRadius + 'px'], ['--et-radius-input', p.inputRadius + 'px'], ['--et-radius-card', p.cardRadius + 'px'], ['--et-radius-pill', '999px']
  ];
  tokens.forEach(function (entry) { lines.push('  ' + entry[0] + ': ' + entry[1] + ';'); });
  lines.push('');
  lines.push('  /* 强调色族：Primary（图标/文字/下划线）、Secondary1/2（主按钮/播放键渐变）、Sidebar9-12（选中导航）、Function11/12 */');
  function add(name, value) { lines.push('  ' + name + ': ' + value + ' !important;'); }
  add('--colorBackground', toHex(p.bg));
  add('--colorBackgroundWhite', toHex(p.surface));
  var primaryAlpha = [1, 0.9, 0.8, 0.6, 0.4, 0.3, 0.1, 0.08];
  primaryAlpha.forEach(function (a, i) { add('--colorPrimary' + (i + 1), rgba(p.accentInk, a)); });
  add('--colorSecondary1_1', toHex(p.accent));
  add('--colorSecondary1_2', toHex(p.accentDeep));
  add('--colorSecondary2_1', toHex(p.accent));
  add('--colorSecondary2_2', 'rgba(59, 130, 246, 1)');
  add('--colorSecondary2_3', 'rgba(16, 185, 129, 1)');
  add('--colorSecondary2_4', 'rgba(99, 102, 241, 1)');
  add('--colorSecondary3_1', toHex(p.accentInk));
  add('--colorSecondary3_2', toHex(p.accentSoft));
  add('--colorSecondary3_3', 'rgba(56, 163, 245, 1)');
  add('--colorSecondary3_4', p.light ? 'rgba(234, 244, 253, 1)' : toHex(mix(p.bg, { r: 56, g: 163, b: 245 }, 0.18)));
  add('--colorSecondary4', 'rgba(211, 160, 59, 1)');
  var baseAlpha = [1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25, 0.1, 0.06, 0.03];
  baseAlpha.forEach(function (a, i) { add('--colorBlack' + (i + 1), rgba(p.fg, a)); });
  baseAlpha.forEach(function (a, i) { add('--colorWhite' + (i + 1), rgba(PURE_WHITE, a)); });
  var sidebarInk = p.light ? p.fg : mix(p.fg, p.bg, 0.08);
  // 原生 Sidebar 透明度阶梯是 [1,.7,.6,.4,.1,.06,.03]；旧版错用 Black 阶梯，会让搜索框 ::after 的 10% 叠加变成 60%。
  [1, 0.7, 0.6, 0.4, 0.1, 0.06, 0.03].forEach(function (a, i) { add('--colorSidebar' + (i + 1), rgba(sidebarInk, a)); });
  add('--colorSidebar8', toHex(p.surface));
  [toHex(p.accentDeep), toHex(p.accent), toHex(p.accent), toHex(p.accentDeep)].forEach(function (v, i) { add('--colorSidebar' + (9 + i), v); });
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
  add('--colorFunction11', toHex(p.accentInk));
  add('--colorFunction12', toHex(p.accent));
  add('--colorFunction13', 'rgba(59, 130, 246, 1)');
  add('--colorFunction14', 'rgba(139, 92, 246, 1)');
  add('--colorFunction15', rgba(PURE_WHITE, 1));
  add('--colorFunction16', p.light ? 'rgba(45, 45, 56, 1)' : toHex(mix(p.bg, PURE_BLACK, 0.78)));
  add('--colorFunction17', p.light ? 'rgba(250, 250, 250, 1)' : toHex(mix(p.bg, PURE_WHITE, 0.04)));
  lines.push('}');
  return lines.join('\n');
}

function pageCss(s) {
  return [
    '/* 页面与主要表面 */',
    s + ', ' + s + ' body { background-color: var(--et-bg) !important; color: var(--et-fg) !important; }',
    s + ' #homepage-gray, ' + s + ' .KeepAliveWrapper, ' + s + ' [class*="right-container-mask"], ' + s + ' .scrollCss { background-color: transparent !important; background-image: none !important; }',
    '/* 原生页面背景层会根据歌单封面叠一层暖色渐变（如橙/粉），在主题里统一换成强调色顶部微光，避免页签/头部残留粉橘色 */',
    s + ' [class*="StyledBackground_"] { background-color: var(--et-bg) !important; background-image: linear-gradient(180deg, var(--et-page-glow) 0%, transparent 480px) !important; }',
    s + ' #page_pc_main_tab { background-color: var(--et-sidebar-bg) !important; border-right: 1px solid var(--et-line-soft) !important; color: var(--et-fg) !important; }',
    s + ' #page_pc_main_nav { background-color: var(--et-topbar-bg) !important; color: var(--et-fg) !important; }'
  ].join('\n');
}

function sidebarCss(s) {
  return [
    '/* 侧栏导航：选中行统一用强调色渐变，去掉原生红色渐变残留 */',
    s + ' #page_pc_main_tab [class*="ItemContainer_"].selected, ' + s + ' #page_pc_main_tab [class*="ItemContainer_"].selected:hover, ' + s + ' #page_pc_main_tab [class*="PlayListItemContent_"].selected, ' + s + ' #page_pc_main_tab [class*="PlayListItemContent_"].selected:hover { border-radius: var(--et-radius-pill) !important; background-color: var(--et-accent) !important; background-image: linear-gradient(135deg, var(--et-accent-deep), var(--et-accent)) !important; box-shadow: 0 6px 16px var(--et-accent-glow) !important; color: #fff !important; }',
    s + ' #page_pc_main_tab [class*="ItemContainer_"].selected *, ' + s + ' #page_pc_main_tab [class*="PlayListItemContent_"].selected * { color: #fff !important; }',
    s + ' #page_pc_main_tab .mine-area, ' + s + ' #page_pc_main_tab [class*="TitleContainer_"] { color: var(--et-fg-muted) !important; }'
  ].join('\n');
}

function navCss(s) {
  return [
    '/* 顶栏搜索：中性输入表面 + 强调色焦点环，不再整块填充强调色 */',
    '/* 主页搜索框原生带粉紫渐变 background-image，必须一起清掉，不能只改 background-color */',
    s + ' #page_pc_main_nav .cmd-input-wrapper { background-color: var(--et-input-bg) !important; background-image: none !important; border: 1px solid var(--et-line) !important; border-radius: var(--et-radius-pill) !important; color: var(--et-input-fg) !important; }',
    '/* 搜索框原生 ::after 是 8px 圆角的内部叠加层，会从胶囊四角露出来形成“方套圆”；圆角同步成胶囊 */',
    s + ' #page_pc_main_nav .cmd-input-wrapper::after { border-radius: var(--et-radius-pill) !important; }',
    s + ' #page_pc_main_nav .cmd-input-wrapper:focus-within { border-color: var(--et-accent-ink) !important; box-shadow: 0 0 0 3px var(--et-ring) !important; }',
    s + ' #page_pc_main_nav input { background-color: transparent !important; border-color: transparent !important; border-radius: 0 !important; box-shadow: none !important; color: var(--et-input-fg) !important; caret-color: var(--et-accent-ink) !important; }',
    s + ' #page_pc_main_nav input::placeholder { color: var(--et-input-muted) !important; opacity: 1 !important; }',
    s + ' #page_pc_main_nav .cmd-input-prefix, ' + s + ' #page_pc_main_nav .cmd-icon { color: var(--et-fg) !important; }',
    '/* 听歌识曲按钮原生也是粉紫彩色渐变，统一成强调色柔和底 */',
    s + ' #page_pc_main_nav .listening, ' + s + ' #page_pc_main_nav .listening.colorful { background-color: var(--et-accent-soft) !important; background-image: none !important; }',
    '/* 原生“换肤”入口会打开客户端皮肤面板，与主题冲突；主题生效时隐藏，禁用/卸载后自动恢复 */',
    s + ' #page_pc_main_nav [data-testid="tid_header_skin_btn"] { display: none !important; }'
  ].join('\n');
}

function tabCss(s) {
  return [
    '/* 标签页：透明底 + 激活文字/下划线用强调色，避免整条色块 */',
    s + ' .cmd-tabs-bar-line { background-color: transparent !important; }',
    s + ' .cmd-tabs-tab { background-color: transparent !important; color: var(--et-fg-muted) !important; }',
    s + ' .cmd-tabs-tab:hover { background-color: transparent !important; color: var(--et-fg) !important; }',
    s + ' .cmd-tabs-tab-active, ' + s + ' .cmd-tabs-tab-active:hover { background-color: transparent !important; color: var(--et-accent-ink) !important; }',
    s + ' .cmd-tabs-tab-active span, ' + s + ' .cmd-tabs-tab-active sup { color: var(--et-accent-ink) !important; }',
    s + ' .cmd-tabs-tab-active > span::after { background-color: var(--et-accent-ink) !important; }'
  ].join('\n');
}

function buttonCss(s) {
  return [
    '/* 按钮：不覆盖原生填充/悬停逻辑（主按钮渐变已通过变量跟随强调色），只统一圆角 */',
    s + ' .cmd-button-shape-square:not(.cmd-button-with-icon-only), ' + s + ' .cmd-button-surface-pri:not(.cmd-button-with-icon-only), ' + s + ' .cmd-button-outline-pri:not(.cmd-button-with-icon-only), ' + s + ' .cmd-button-text-normal:not(.cmd-button-with-icon-only) { border-radius: var(--et-radius-button) !important; }',
    s + ' .cmd-button-outline-pri { border-color: var(--et-accent-ink) !important; color: var(--et-accent-ink) !important; }',
    s + ' .cmd-button-outline-pri:hover { background-color: var(--et-accent-soft) !important; color: var(--et-accent-ink) !important; }'
  ].join('\n');
}

function likeCss(s) {
  return [
    '/* 喜欢/心形：原生渐变与红色是硬编码，统一收编到强调色 */',
    s + ' .cmd-icon-like svg path[fill^="url("], ' + s + ' .cmd-icon-likenumber_red svg path { fill: var(--et-accent-ink) !important; }',
    s + ' .cmd-icon-likenumber_red, ' + s + ' .likenumber-red { color: var(--et-accent-ink) !important; }'
  ].join('\n');
}

function listCss(s) {
  return [
    '/* 列表与卡片：保留原生行布局与 hover 圆角，只统一颜色/选中态 */',
    s + ' [class*="StyledTableViewer_"] { background-color: transparent !important; color: var(--et-fg) !important; }',
    s + ' [class*="StyledTableViewer_"] .thead { border-bottom: 1px solid var(--et-line-soft) !important; }',
    s + ' [class*="StyledTableViewer_"] .thead .th { color: var(--et-fg-muted) !important; }',
    s + ' [class*="StyledTableViewer_"] .tbody .tr { color: var(--et-fg) !important; }',
    s + ' [class*="StyledTableViewer_"] .tbody .tr:hover { background-color: var(--et-row-hover) !important; color: var(--et-fg) !important; }',
    s + ' [class*="StyledTableViewer_"] .tbody .tr.selected, ' + s + ' [class*="StyledTableViewer_"] .tbody .tr.selected:hover { background-color: var(--et-selected-bg) !important; color: var(--et-selected-fg) !important; }',
    s + ' [class*="StyledTableViewer_"] [class*="styledIndexCellCls"] { color: var(--et-fg-muted) !important; font-variant-numeric: tabular-nums; }',
    s + ' [class*="StyledTableViewer_"] [class*="styledIndexCellCls"] .playing, ' + s + ' [class*="StyledTableViewer_"] .tbody .tr:hover [class*="styledIndexCellCls"] { color: var(--et-accent-ink) !important; }',
    s + ' [class*="StyledTableViewer_"] .tbody .tr a { color: inherit !important; }',
    s + ' [class*="StyledTableViewer_"] .tbody .tr a:hover { color: var(--et-accent-ink) !important; }',
    // 不对 [class*="CardWrapper_"] 做泛匹配：会误伤 MetaCardWrapper_（歌曲行标题单元格），把每首歌变成大白卡片；原生卡片由表面变量处理。
  ].join('\n');
}

function vinylCss(s) {
  return [
    '/* 播放页：原生 chrome 是白色图标/文字，固定使用深色氛围底，浅色主题下也保持可读，并与 player-takeover 的深色内容协调 */',
    s + ' #vinyl-page-container { background-color: #0f1420 !important; background-image: radial-gradient(900px 520px at 18% 8%, var(--et-accent-glow), transparent 64%), linear-gradient(160deg, #0f1421 0%, #151b2a 55%, #0d111b 100%) !important; color: #f6f8fc !important; }',
    s + ' #vinyl-page-container .page-header { color: #f6f8fc !important; }',
    s + ' #vinyl-page-container .page-footer, ' + s + ' #vinyl-page-container #page_pc_mini_bar { background-color: #121724 !important; color: #f6f8fc !important; border-top-color: rgba(255, 255, 255, 0.08) !important; }'
  ].join('\n');
}

function playerCss(s) {
  return [
    '/* 播放栏：完整条与迷你条使用同一表面；主播放键/进度等强调色由变量统一提供 */',
    s + ' [class*="DefaultBarWrapper_"] { background-color: var(--et-player-bg) !important; border-top: 1px solid var(--et-player-line) !important; color: var(--et-player-fg) !important; box-shadow: 0 -6px 20px var(--et-shadow-soft) !important; }',
    '/* 原生右下角的空弹层触发器（DefaultPlayerContainer_ 只有 40x90 热区，自带白底；原生页面近白时看不出来，浅色主题下会露成白块），保持透明 */',
    s + ' [class*="RightContainer_"] > [class*="DefaultPlayerContainer_"] { background-color: transparent !important; border: 0 !important; box-shadow: none !important; }',
    '/* 原生底栏 wrapper 带 backdrop-filter: blur(120px) + 3% 白底，会在悬停/重绘时对整页背景产生不确定采样；主题下关闭 */',
    s + ' [class*="VinylPageBarWrapper"] { background-color: transparent !important; background-image: none !important; backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }',
    '/* 播放页底栏进度条原生按封面动态取色（红/橙等），统一到主题强调色 */',
    s + ' .slider-vinyl .track { background-image: linear-gradient(90deg, var(--et-accent-glow), var(--et-accent)) !important; }'
  ].join('\n');
}

function inputCss(s) {
  return [
    '/* 输入框/文本域/下拉：中性表面、可读文字与占位符、强调色焦点环 */',
    s + ' .cmd-input-wrapper, ' + s + ' .cmd-select, ' + s + ' .cmd-tagInput, ' + s + ' [class*="InputWrapper_"], ' + s + ' [class*="TextAreaWrapper_"], ' + s + ' [class*="SelectWrapper_"] { background-color: var(--et-input-bg) !important; background-image: none !important; border: 1px solid var(--et-line) !important; border-radius: var(--et-radius-input) !important; color: var(--et-input-fg) !important; }',
    s + ' input[type="text"], ' + s + ' input[type="search"], ' + s + ' input[type="password"], ' + s + ' input[type="email"], ' + s + ' input[type="number"], ' + s + ' input[type="tel"], ' + s + ' input[type="url"], ' + s + ' input:not([type]), ' + s + ' textarea, ' + s + ' select { background-color: var(--et-input-bg) !important; border-color: var(--et-line) !important; border-radius: var(--et-radius-input) !important; color: var(--et-input-fg) !important; caret-color: var(--et-accent-ink) !important; }',
    s + ' .cmd-input-wrapper input, ' + s + ' .cmd-input-wrapper textarea, ' + s + ' .cmd-input-wrapper select, ' + s + ' .cmd-input-textarea-wrapper .cmd-input-textarea { background-color: transparent !important; border-color: transparent !important; border-radius: 0 !important; box-shadow: none !important; }',
    s + ' .cmd-input-wrapper input:focus, ' + s + ' .cmd-input-wrapper textarea:focus { border-color: transparent !important; box-shadow: none !important; }',
    s + ' input::placeholder, ' + s + ' textarea::placeholder { color: var(--et-input-muted) !important; opacity: 1 !important; }',
    s + ' select option { background-color: var(--et-input-bg); color: var(--et-input-fg); }',
    s + ' :is(.cmd-input-wrapper, .cmd-input, .cmd-select, .cmd-tagInput, input, textarea, select):focus-within, ' + s + ' :is(.cmd-input-wrapper, .cmd-input, .cmd-select, .cmd-tagInput, input, textarea, select):focus { border-color: var(--et-accent-ink) !important; box-shadow: 0 0 0 3px var(--et-ring) !important; outline: none !important; }',
    s + ' input:disabled, ' + s + ' textarea:disabled, ' + s + ' select:disabled, ' + s + ' .cmd-input-disabled { opacity: .55 !important; }'
  ].join('\n');
}

function popupCss(s) {
  return [
    '/* 页面内浮层：弹窗、下拉、气泡与菜单统一使用表面色 */',
    s + ' :is(.cmd-modal-content, .cmd-dropdown, .cmd-dropdown-menu, .cmd-popover-wrapper, .cmd-popover-content, .cmd-sidesheet-content, [class*="PopoverWrapper_"], [class*="DropdownWrapper_"], [class*="MenuContainer_"], [class*="StyledMenu_"], [class*="TipContainer_"]) { background-color: var(--et-surface-2) !important; border: 1px solid var(--et-line) !important; border-radius: var(--et-radius-card) !important; box-shadow: 0 16px 40px var(--et-shadow) !important; color: var(--et-fg) !important; }',
    s + ' .cmd-modal-content [class*="ModalContent_"], ' + s + ' .cmd-sidesheet-content [class*="ModalContent_"] { background-color: transparent !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; }',
    s + ' :is(.cmd-modal, .cmd-modal-default, .cmd-modal-centered, .cmd-modal-body, .cmd-modal-body-wrapper, .cmd-sidesheet-body) { color: var(--et-fg) !important; }',
    s + ' .cmd-dropdown-item { border-radius: var(--et-radius-button) !important; color: var(--et-fg) !important; }',
    s + ' .cmd-dropdown-item:hover { background-color: var(--et-row-hover) !important; }',
    s + ' .cmd-dropdown-item-active { background-color: var(--et-selected-bg) !important; color: var(--et-selected-fg) !important; }',
    s + ' .cmd-dropdown-title { color: var(--et-fg-muted) !important; }',
    s + ' .cmd-dropdown-divider { background-color: var(--et-line-soft) !important; }',
    s + ' .cmd-popover-icon-arrow, ' + s + ' .cmd-tooltip-icon-arrow { color: var(--et-surface-2) !important; fill: var(--et-surface-2) !important; }'
  ].join('\n');
}

function miscCss(s) {
  return [
    '/* 选中文字、焦点、滑块/进度与滚动条 */',
    s + ' ::selection { background-color: var(--et-accent) !important; color: var(--et-on-accent) !important; }',
    s + ' :focus-visible { outline: 2px solid var(--et-accent-ink) !important; outline-offset: 2px; }',
    s + ' .cmd-progress-track, ' + s + ' .cmd-slider-rail { background-color: var(--et-line) !important; }',
    s + ' .cmd-progress-track-inner, ' + s + ' .cmd-slider-handle, ' + s + ' .cmd-slider-dot-active { background-color: var(--et-accent) !important; }',
    s + ' .cmd-slider-handle { border-color: var(--et-accent) !important; }',
    s + ' .scrollCss, ' + s + ' .LeftScrollContainer { scrollbar-color: var(--et-line) transparent; scrollbar-width: thin; }',
    '@media (prefers-reduced-motion: reduce) { ' + s + ' .cmd-button, ' + s + ' [class*="StyledTableViewer_"] .tbody .tr, ' + s + ' [class*="ItemContainer_"] { transition: none !important; } }'
  ].join('\n');
}

function buildCss(cfg, p) {
  var s = 'html.' + THEME_CLASS;
  return [
    buildRootBlock(s, cfg, p),
    pageCss(s), sidebarCss(s), navCss(s), tabCss(s), buttonCss(s), likeCss(s), listCss(s), vinylCss(s), playerCss(s), inputCss(s), popupCss(s), miscCss(s)
  ].join('\n\n');
}

plugin.onLoad(function (ctx) {
  var root = typeof document !== 'undefined' && document.documentElement ? document.documentElement : null;
  if (!root) { ctx.logger.error('theme-accent: document 不可用，无法应用主题'); return; }
  if (!ctx.theme || typeof ctx.theme.registerStyle !== 'function') {
    ctx.logger.error('theme-accent: 当前运行时未提供 ctx.theme.registerStyle（需要 0.13+）');
    return;
  }
  var disposed = false;
  var styleHandle = null;
  var currentCfg = normalizeConfig(ctx.config || {}).config;
  var ownerOff = null;

  function themeActive() {
    if (typeof ctx.theme.isActive === 'function') {
      try { return ctx.theme.isActive(); } catch (e) {}
    }
    return true;
  }

  function removeTheme() {
    if (root) root.classList.remove(THEME_CLASS);
    if (styleHandle) { try { styleHandle.remove(); } catch (e) {} }
  }

  function applyConfig(raw, source) {
    if (disposed) return;
    var normalized = normalizeConfig(raw);
    normalized.warnings.forEach(function (message) { ctx.logger.warn('theme-accent: ' + message); });
    currentCfg = normalized.config;
    if (!currentCfg.enabled || !themeActive()) {
      removeTheme();
      if (source !== 'owner-change') ctx.logger.info('theme-accent: 已停用（enabled=false），客户端原始配色已恢复');
      return;
    }
    var palette = buildPalette(currentCfg);
    var css = buildCss(currentCfg, palette);
    if (styleHandle) styleHandle.update(css);
    else styleHandle = ctx.theme.registerStyle(css, { id: 'main' });
    root.classList.add(THEME_CLASS);
    if (palette.accentAdjusted) ctx.logger.warn('theme-accent: 强调色与白色文字对比不足，已自动压暗以保证按钮/选中态可读');
    ctx.logger.info('theme-accent: 已应用（' + (source || 'apply') + '） accent=' + currentCfg.accentColor + ' bg=' + currentCfg.backgroundColor + ' radius=' + currentCfg.buttonRadius + 'px player=' + currentCfg.playerStyle + (palette.light ? ' [light]' : ' [dark]'));
  }

  plugin.onConfigChange(function (_ctx, next) { applyConfig(next || {}, 'config-change'); });

  if (typeof ctx.theme.onOwnerChange === 'function') {
    try {
      ownerOff = ctx.theme.onOwnerChange(function (info) {
        if (disposed) return;
        if (info && info.active) applyConfig(currentCfg, 'owner-change');
        else removeTheme();
      });
    } catch (e) { ctx.logger.warn('theme-accent: 订阅主题归属失败', e); }
  }

  ctx.dispose(function () {
    if (disposed) return;
    disposed = true;
    if (ownerOff) { try { ownerOff(); } catch (e) {} ownerOff = null; }
    removeTheme();
    ctx.logger.info('theme-accent: 已清理（根作用域类与托管样式已移除）');
  });

  try { applyConfig(ctx.config || {}, 'load'); }
  catch (e) { ctx.logger.error('theme-accent: 初始化失败', e); }
});
