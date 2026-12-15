import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const root = join(import.meta.dirname, '..');
const dir = join(root, 'docs', 'plugin', 'examples', 'theme-accent');
const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
const source = readFileSync(join(dir, 'main.js'), 'utf8');

function luminance(hex) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  assert.ok(m, '需要 #rrggbb 颜色: ' + hex);
  const rgb = [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16) / 255);
  const lin = rgb.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
}
function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function bootTheme() {
  const classes = new Set(['minibar-shown']);
  const document = {
    documentElement: {
      classList: {
        add: (name) => classes.add(name),
        remove: (name) => classes.delete(name),
        contains: (name) => classes.has(name)
      }
    }
  };
  let loadFn = null;
  let configFn = null;
  let disposeFn = null;
  let ownerFn = null;
  let active = true;
  const handle = {
    css: '', visible: false, updates: 0, removed: 0,
    update(css) { this.css = css; this.visible = true; this.updates++; },
    remove() { this.visible = false; this.removed++; }
  };
  const ctx = {
    logger: { info() {}, warn() {}, error() {} },
    config: {},
    theme: {
      registerStyle(css) { handle.css = css; handle.visible = true; handle.updates++; return handle; },
      isActive() { return active; },
      onOwnerChange(fn) { ownerFn = fn; return () => { ownerFn = null; }; }
    },
    dispose(fn) { disposeFn = fn; }
  };
  const plugin = {
    onLoad(fn) { loadFn = fn; },
    onConfigChange(fn) { configFn = fn; }
  };
  vm.runInNewContext(source, { plugin, document, ctx });
  assert.equal(typeof loadFn, 'function');
  loadFn(ctx);
  return { classes, ctx, handle, loadFn, configFn, disposeFn: () => disposeFn(), owner: (next) => ownerFn && ownerFn(next), setActive: (v) => { active = v; } };
}

test('theme-accent: v2 manifest 与主题槽位校验通过', () => {
  assert.equal(manifest.manifest_version, 2);
  assert.equal(manifest.type, 'theme');
  assert.deepEqual(manifest.slots, ['theme']);
  assert.deepEqual(manifest.permissions, []);
  assert.equal(manifest.version, '2.0.0');
  const files = { 'main.js': source };
  assert.deepEqual(validateV2Manifest(manifest, files), []);
  assert.equal(manifest.config.schema.properties.accentColor.default, '#4263eb');
  assert.equal(manifest.config.schema.properties.backgroundColor.default, '#f3f5fa');
  assert.equal(manifest.config.schema.properties.playerStyle.default, 'surface');
});

test('theme-accent: 默认浅色主题桥接全部强调色族并规避旧版显示问题', () => {
  const app = bootTheme();
  const css = app.handle.css;
  assert.ok(app.classes.has('extrancm-theme-accent'));
  assert.ok(app.handle.visible);
  assert.ok(css.length > 12000 && css.length < 28000, 'CSS 体量应保持精简: ' + css.length);
  assert.match(css, /color-scheme: light/);
  assert.match(css, /--et-accent: #4263eb/);
  assert.match(css, /--et-bg: #f3f5fa/);
  // 原生红色强调色族必须被强调色覆盖，不能只染一半
  const accentVars = ['--colorPrimary1', '--colorPrimary8', '--colorSecondary1_1', '--colorSecondary1_2', '--colorSecondary2_1', '--colorSecondary3_1', '--colorSidebar9', '--colorSidebar10', '--colorSidebar11', '--colorSidebar12', '--colorFunction11', '--colorFunction12'];
  for (const name of accentVars) assert.match(css, new RegExp(name + ': '), name + ' 未桥接');
  assert.doesNotMatch(css, /#fc3d49|#fc3b5b|rgb\(252, 61, 73\)/i, '不应保留旧版原生红色');
  // 选中导航覆盖原生渐变；tab 条不再整条填充强调色；心形图标收编；播放页深色底
  assert.match(css, /#page_pc_main_tab \[class\*="ItemContainer_"\]\.selected/);
  assert.match(css, /background-image: linear-gradient\(135deg, var\(--et-accent-deep\), var\(--et-accent\)\) !important/);
  assert.match(css, /\.cmd-tabs-bar-line \{ background-color: transparent !important; \}/);
  assert.match(css, /\.cmd-icon-like svg path\[fill\^="url\("\]/);
  assert.match(css, /#vinyl-page-container \{ background-color: #0f1420 !important;/);
  // 旧版 bug：把 .cmd-button-surfacePri 全刷成强调色，导致行内图标/按钮出现异常色块
  assert.doesNotMatch(css, /\.cmd-button-surfacePri\s*\{/);
  // 回归：泛匹配 [class*="CardWrapper_"] 会误伤 MetaCardWrapper_，把搜索/收藏列表每行标题单元格变成白色卡片
  assert.doesNotMatch(css, /\[class\*="CardWrapper_"\]/);
  // 回归：右下角原生空弹层触发器（DefaultPlayerContainer_）自带白底，不能再用播放栏规则给它上白底/边框
  assert.doesNotMatch(css, /DefaultPlayerContainer_"\] \{ background-color: var\(--et-player-bg\)/);
  assert.match(css, /\[class\*="RightContainer_"\] > \[class\*="DefaultPlayerContainer_"\] \{ background-color: transparent !important;/);
  assert.doesNotMatch(css, /--et-input-bg: #4263eb/);
  // 回归：Sidebar 透明度阶梯必须按原生 [1,.7,.6,.4,.1,.06,.03]，否则搜索框 ::after 叠加层会变深并被误看成方框
  assert.match(css, /--colorSidebar5: rgba\(31, 39, 56, 0\.1\) !important;/);
  assert.match(css, /--colorSidebar7: rgba\(31, 39, 56, 0\.03\) !important;/);
  assert.doesNotMatch(css, /--colorSidebar5: rgba\(31, 39, 56, 0\.6\)/);
  // 回归：主页搜索框原生带粉紫渐变 background-image，必须同时清掉（只改 background-color 会残留）
  assert.match(css, /#page_pc_main_nav \.cmd-input-wrapper \{[^}]*background-image: none !important;/);
  // 回归：听歌识曲按钮原生彩色渐变也需清理
  assert.match(css, /#page_pc_main_nav \.listening, html\.extrancm-theme-accent #page_pc_main_nav \.listening\.colorful \{ background-color: var\(--et-accent-soft\) !important; background-image: none !important; \}/);
  // 搜索框 ::after 原生 8px 圆角需跟随胶囊，避免方套圆
  assert.match(css, /#page_pc_main_nav \.cmd-input-wrapper::after \{ border-radius: var\(--et-radius-pill\) !important; \}/);
  // 纯主题播放页：页脚透明，保留原生 wrapper 的模糊/3% 白底与封面背景融合；player-takeover 接管时由示例插件自行关闭
  assert.match(css, /#vinyl-page-container \.page-footer, html\.extrancm-theme-accent #vinyl-page-container #page_pc_mini_bar \{ background-color: transparent !important;/);
  assert.doesNotMatch(css, /\[class\*="VinylPageBarWrapper"\]/);
  // 播放页底栏进度条动态封面色统一为强调色
  assert.match(css, /\.slider-vinyl \.track \{ background-image: linear-gradient\(90deg, var\(--et-accent-glow\), var\(--et-accent\)\) !important; \}/);
  // 原生封面暖色背景层替换成强调色微光，避免粉橘色残留
  assert.match(css, /\[class\*="StyledBackground_"\] \{ background-color: var\(--et-bg\) !important; background-image: linear-gradient\(180deg, var\(--et-page-glow\) 0%, transparent 480px\) !important; \}/);
  // 按需求隐藏原生换肤入口（主题生效时），禁用/卸载后自动恢复
  const skinRule = /html\.extrancm-theme-accent #page_pc_main_nav \[data-testid="tid_header_skin_btn"\] \{ display: none !important; \}/;
  assert.match(css, skinRule);
  // 除隐藏换肤按钮外，主题只做外观，不改布局/交互
  assert.doesNotMatch(css.replace(skinRule, ''), /(?:^|[;{\s])(?:position|z-index|display|overflow|pointer-events|width|height|margin|padding):/);
  app.disposeFn();
  assert.ok(!app.classes.has('extrancm-theme-accent'));
  assert.ok(!app.handle.visible);
});

test('theme-accent: 配置热更新、禁用/启用、归属变更与清理', () => {
  const app = bootTheme();
  // 自定义强调色 + 圆角 + 深色背景
  app.configFn({}, { enabled: true, accentColor: '#0f766e', backgroundColor: '#151922', buttonRadius: 14, playerStyle: 'accent' });
  let css = app.handle.css;
  assert.match(css, /--et-accent: #0f766e/);
  assert.match(css, /--et-radius-button: 14px/);
  assert.match(css, /color-scheme: dark/);
  assert.match(css, /--colorBackground: #151922/);
  assert.match(css, /--et-bg: #151922/);
  assert.ok(app.classes.has('extrancm-theme-accent'));
  // 非法配置回退默认并保持可用
  app.configFn({}, { enabled: true, accentColor: 'not-a-color', backgroundColor: '#zzzzzz', buttonRadius: 99, playerStyle: 'weird' });
  css = app.handle.css;
  assert.match(css, /--et-accent: #4263eb/);
  assert.match(css, /--et-bg: #f3f5fa/);
  assert.match(css, /--et-radius-button: 24px/);
  assert.match(css, /color-scheme: light/);
  // 浅色强调色自动压暗，保证白色文字可读
  app.configFn({}, { enabled: true, accentColor: '#ffe066', backgroundColor: '#f3f5fa', buttonRadius: 10, playerStyle: 'surface' });
  const accent = /--et-accent: (#[0-9a-f]{6})/.exec(app.handle.css)[1];
  assert.ok(contrast(accent, '#ffffff') >= 4.5, '自动压暗后的强调色对白字对比不足: ' + accent);
  // 禁用 → 移除根类与样式；重新启用 → 恢复
  app.configFn({}, { enabled: false, accentColor: '#4263eb', backgroundColor: '#f3f5fa', buttonRadius: 10, playerStyle: 'surface' });
  assert.ok(!app.classes.has('extrancm-theme-accent'));
  assert.ok(!app.handle.visible);
  app.configFn({}, { enabled: true, accentColor: '#4263eb', backgroundColor: '#f3f5fa', buttonRadius: 10, playerStyle: 'surface' });
  assert.ok(app.classes.has('extrancm-theme-accent'));
  assert.ok(app.handle.visible);
  // owner 变更：失活移除，恢复后重新应用
  app.owner({ owner: 'other-theme', active: false });
  assert.ok(!app.classes.has('extrancm-theme-accent'));
  assert.ok(!app.handle.visible);
  app.owner({ owner: 'theme-accent', active: true });
  assert.ok(app.classes.has('extrancm-theme-accent'));
  assert.ok(app.handle.visible);
  // isActive() 为 false 时不再应用
  app.setActive(false);
  app.configFn({}, { enabled: true, accentColor: '#0f766e', backgroundColor: '#f3f5fa', buttonRadius: 10, playerStyle: 'surface' });
  assert.ok(!app.classes.has('extrancm-theme-accent'));
  app.setActive(true);
  app.disposeFn();
  assert.ok(!app.classes.has('extrancm-theme-accent'));
  assert.ok(!app.handle.visible);
});
