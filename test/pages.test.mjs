import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { derivePageSnapshot, computeContentRegion } from '../src/page/runtime/pages-pure.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('pages: 播放页 opening/opened/closing/closed 映射', () => {
  const opened = derivePageSnapshot({ vinylPage: { pageState: 'opened', externalBarHidden: true, isVinylFullscreen: true, displayType: 'lyric' }, mainId: 'page_pc_home', route: { pathname: '/', search: '?a=1', hash: '#x' } });
  assert.equal(opened.kind, 'player');
  assert.equal(opened.player.open, true);
  assert.equal(opened.player.state, 'opened');
  assert.equal(opened.player.headerHidden, true);
  assert.equal(opened.player.fullscreen, true);
  assert.equal(opened.player.displayType, 'lyric');
  assert.equal(opened.main.id, 'page_pc_home');
  assert.equal(opened.route.search, '?a=1');
  const opening = derivePageSnapshot({ vinylPage: { pageState: 'opening' }, mainId: 'page_pc_home' });
  assert.equal(opening.kind, 'player');
  assert.equal(opening.player.open, true);
  const closing = derivePageSnapshot({ vinylPage: { pageState: 'closing' }, mainId: 'page_pc_home' });
  assert.equal(closing.kind, 'player');
  assert.equal(closing.player.open, true);
  assert.equal(closing.player.source, 'vinyl');
  assert.equal(closing.player.state, 'closing');
  const closed = derivePageSnapshot({ vinylPage: { pageState: 'closed' }, mainId: null });
  assert.equal(closed.kind, 'other');
  const fallback = derivePageSnapshot({ vinylPage: { pageState: 'closed' }, fallbackPageId: 'page_pc_voiceplay', mainId: 'page_pc_home', footerHidden: true });
  assert.equal(fallback.kind, 'player');
  assert.equal(fallback.player.open, true);
  assert.equal(fallback.player.source, 'page');
  assert.equal(fallback.player.pageId, 'page_pc_voiceplay');
  assert.equal(fallback.player.state, 'opened');
  assert.equal(fallback.player.footerHidden, true);
  const vinylFooter = derivePageSnapshot({ vinylPage: { pageState: 'opened' }, footerHidden: true });
  assert.equal(vinylFooter.player.source, 'vinyl');
  assert.equal(vinylFooter.player.footerHidden, true);
});

test('pages: 播放页安全内容区避让原生页头/页脚', () => {
  const rect = computeContentRegion({
    mode: 'player', viewport: { width: 1000, height: 700 },
    header: { top: 0, bottom: 72, width: 1000, height: 72 },
    footer: { top: 620, bottom: 700, width: 1000, height: 80 }
  });
  assert.deepEqual(rect, { left: 0, top: 72, width: 1000, height: 548, right: 1000, bottom: 620 });
  const hidden = computeContentRegion({ mode: 'player', viewport: { width: 1000, height: 700 }, header: null, footer: null });
  assert.deepEqual(hidden, { left: 0, top: 0, width: 1000, height: 700, right: 1000, bottom: 700 });
});

test('pages: 主页面安全内容区避让侧栏/顶栏/底栏', () => {
  const rect = computeContentRegion({
    mode: 'main', viewport: { width: 1058, height: 752 },
    sidebar: { left: 0, top: 0, right: 204, bottom: 752, width: 204, height: 752 },
    topbar: { left: 204, top: 0, right: 1058, bottom: 72, width: 854, height: 72 },
    bottomBar: { top: 659, bottom: 752, width: 1058, height: 93 }
  });
  assert.deepEqual(rect, { left: 204, top: 72, width: 854, height: 587, right: 1058, bottom: 659 });
  const overlap = computeContentRegion({ mode: 'main', viewport: { width: 300, height: 200 }, topbar: { top: 0, bottom: 180, width: 300, height: 180 }, bottomBar: { top: 100, bottom: 200, width: 300, height: 100 } });
  assert.equal(overlap.height, 0);
  assert.ok(overlap.bottom >= overlap.top);
});

test('pages: ctx.pages 已注入 v2 并接入启动/清理', () => {
  const plugins = readFileSync(join(root, 'src', 'page', 'runtime', 'plugins.js'), 'utf8');
  assert.match(plugins, /ctx\.pages = \{/);
  assert.match(plugins, /watchRegion: function/);
  assert.match(plugins, /pagesBack/);
  assert.match(plugins, /mount: function \(node, options\)/);
  const pagesSrc = readFileSync(join(root, 'src', 'page', 'runtime', 'pages.js'), 'utf8');
  assert.match(pagesSrc, /export function mountContent/);
  assert.match(pagesSrc, /attachRegion\('content', applyRect, true\)/);
  assert.match(pagesSrc, /repairStaleVinylClasses/);
  assert.match(pagesSrc, /syncTransitionTicker/);
  assert.match(pagesSrc, /transitionTimer/);
  assert.match(pagesSrc, /isolate: opts\.isolate === undefined \? true : opts\.isolate/);
  assert.match(pagesSrc, /export function mountPlayerContent/);
  assert.match(pagesSrc, /acquirePlayerContentIsolation/);
  assert.match(pagesSrc, /insertBefore\(node, footer\)/);
  assert.match(pagesSrc, /mountPlayerContent\(node\)/);
  // 框架不代管原生播放页 chrome：无界面选项、无原生样式写入、无底栏 wrapper/模糊适配。
  assert.doesNotMatch(pagesSrc, /VinylPageBarWrapper/);
  assert.doesNotMatch(pagesSrc, /backdrop-filter/);
  assert.doesNotMatch(pagesSrc, /--extrancm-player-inset/);
  assert.doesNotMatch(pagesSrc, /playerSlotMounts|updatePlayerSlots|syncChrome|chromeSaved|applyGeometry/);
  assert.doesNotMatch(pagesSrc, /footerEl\.style|headerEl\.style|el\.style\.setProperty/);
  assert.doesNotMatch(pagesSrc, /fullBleed|hideFooter/);
  // v2 词法守卫：v2 走 guarded 兼容桥，v1 保持原始全局与旧包装。
  assert.match(plugins, /import \{ createV2CompatGuard \} from '\.\/v2-compat-guard\.js'/);
  assert.match(plugins, /createV2CompatGuard\(\{/);
  assert.match(plugins, /v2Guard \? v2Guard\.betterncm : window\.betterncm/);
  assert.match(plugins, /new AsyncFunction\('plugin', 'require', 'betterncm', 'betterncm_native', 'betterncmFetch', src\.code\)/);
  assert.match(plugins, /new AsyncFunction\('plugin', 'require', 'betterncm', src\.code\)/);
  // 旧版配置页：v1 保留 onConfig，v2 忽略并仅给开发者提醒；配置页渲染器也拒绝 v2。
  assert.match(plugins, /旧版 onConfig 配置页已对 v2 禁用/);
  assert.match(plugins, /ctx\.apiVersion === 2\) \{\n        if \(!v2OnConfigWarned\)/);
  const configPageSrc = readFileSync(join(root, 'src', 'page', 'runtime', 'config-page.js'), 'utf8');
  assert.match(configPageSrc, /ctx\.apiVersion === 2/);
  assert.match(configPageSrc, /旧版应用内配置页（onConfig）已禁用/);
  // ctx.host.netFetch 与 ctx.http 重复，只保留托管封装 ctx.http.fetch。
  assert.doesNotMatch(plugins, /netFetch: function/);
  assert.match(plugins, /ctx\.http = \{ fetch: function \(url, opts\) \{ return ctxPost\('\/api\/net\/fetch'/);
  assert.match(plugins, /ctx\.http = \{ fetch: function/);
  assert.match(readFileSync(join(root, 'src', 'page', 'runtime', 'layers.js'), 'utf8'), /isolateMode === 'player'/);
  const layersSrc = readFileSync(join(root, 'src', 'page', 'runtime', 'layers.js'), 'utf8');
  assert.match(layersSrc, /PLAYER_CONTENT_IDS = \['page_pc_songplay', 'page_pc_voiceplay', 'page_pc_userfm_songplay'\]/);
  assert.match(layersSrc, /vinyl\.querySelector\('#' \+ PLAYER_CONTENT_IDS\[i\]\)/);
  assert.match(layersSrc, /restorePlayerContentElement\(el, saved\)/);
  assert.match(readFileSync(join(root, 'src', 'page', 'runtime', 'layers.js'), 'utf8'), /options\.isolate === false/);
  assert.match(pagesSrc, /PLAYER_OPEN_STATES = \{ opening: true, opened: true, closing: true \}/);
  assert.match(pagesSrc, /classList\.remove\('vinyl-mode'\)/);
  assert.match(pagesSrc, /classList\.remove\('vinyl-mainpage-hidden'\)/);
  const storeSrc = readFileSync(join(root, 'src', 'page', 'runtime', 'store.js'), 'utf8');
  assert.match(storeSrc, /function noteSeek/);
  assert.match(storeSrc, /bindNativeAudioEvents/);
  assert.match(storeSrc, /onLegacySeekEvent/);
  assert.match(storeSrc, /onLegacyProgressEvent/);
  assert.match(storeSrc, /appendRegisterCall\('Seek', 'audioplayer'/);
  assert.match(storeSrc, /appendRegisterCall\('PlayProgress', 'audioplayer'/);
  assert.match(storeSrc, /function findAudioPlayer/);
  assert.match(storeSrc, /AudioPlayer\.subscribePlayStatus/);
  assert.match(storeSrc, /type: 'playprogress'/);
  assert.match(storeSrc, /type: 'seek'/);
  assert.match(storeSrc, /type: 'playstate'/);
  assert.match(storeSrc, /function onNativePlayState/);
  assert.match(storeSrc, /function onNativeProgress/);
  assert.match(storeSrc, /eventPlayId/);
  assert.match(storeSrc, /lastRawProgress/);
  assert.match(storeSrc, /pendingSeek/);
  assert.match(storeSrc, /progressOffset = target - raw/);
  assert.match(storeSrc, /lastSeekNote/);
  assert.match(readFileSync(join(root, 'src', 'page', 'runtime', 'betterncm.js'), 'utf8'), /noteSeek\(sec\)/);
  const ui = readFileSync(join(root, 'src', 'page', 'runtime', 'ui.js'), 'utf8');
  assert.match(ui, /startPagesMonitor\(\)/);
  assert.match(ui, /api\/runtime\/actions\/stream/);
  const server = readFileSync(join(root, 'src', 'host', 'server.mjs'), 'utf8');
  assert.match(server, /api\/runtime\/actions\/stream/);
  const pages = readFileSync(join(root, 'src', 'page', 'runtime', 'pages.js'), 'utf8');
  assert.match(pages, /page:vinylPage/);
  assert.match(pages, /PLAYER_OPEN_STATES/);
});

test('layers/theme: underlay 真背景、takeover 层级与 ctx.theme 接入', () => {
  const layers = readFileSync(join(root, 'src', 'page', 'runtime', 'layers.js'), 'utf8');
  assert.match(layers, /underlay: -1/);
  assert.match(layers, /takeover: 1500/);
  assert.match(layers, /key === 'underlay' \? 'none' : 'auto'/);
  assert.match(layers, /takeoverCount/);
  assert.match(layers, /el\.style\.setProperty\('visibility', 'hidden', 'important'\)/);
  assert.match(layers, /aria-hidden/);
  assert.match(layers, /setAttribute\('inert'/);
  const theme = readFileSync(join(root, 'src', 'page', 'runtime', 'theme.js'), 'utf8');
  assert.match(theme, /data-extrancm-theme-style/);
  assert.match(theme, /registerStyle/);
  assert.match(theme, /cleanupAll/);
  assert.match(theme, /isActive/);
  assert.match(theme, /onOwnerChange/);
  const plugins = readFileSync(join(root, 'src', 'page', 'runtime', 'plugins.js'), 'utf8');
  assert.match(plugins, /installThemeApi\(ctx/);
  assert.match(plugins, /theme slot guard/);
  const types = readFileSync(join(root, 'types', 'extrancm-plugin.d.ts'), 'utf8');
  assert.match(types, /theme\?: ExtraNCMTheme/);
  assert.match(types, /'takeover'/);
  assert.doesNotMatch(types, /hideFooter\?: boolean|fullBleed\?: boolean/);
  // v2 可直接使用 v1 兼容全局（v2 是 v1 的扩展，不是包办一切的框架）。
  assert.match(types, /const betterncm: ExtraNCMBetterncmCompat/);
  assert.match(types, /const betterncm_native: ExtraNCMBetterncmNative/);
  assert.match(types, /const betterncmFetch:/);
  assert.match(types, /process: ExtraNCMProcess/);
  assert.match(types, /const require: \(name: string\) => unknown/);
  assert.match(types, /const APP_CONF: \{ appver: string; version: string; buildver: string \}/);
  assert.match(types, /const BETTERNCM_API_KEY: string/);
});
