import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const examples = join(root, 'docs', 'plugin', 'examples');

test('examples: 示例 manifest 均通过校验并声明互斥', () => {
  for (const name of ['hello-v2', 'permission-demo', 'wooden-fish', 'wooden-fish-page', 'background-picker', 'theme-accent', 'player-takeover', 'schema-showcase', 'overlay-board', 'menu-custom']) {
    const dir = join(examples, name);
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    const errors = validateV2Manifest(manifest, (rel) => existsSync(join(dir, rel)));
    assert.deepEqual(errors, [], name + ': ' + errors.join('; '));
    // 旧示例以 1.0 为基线；schema-showcase 1.2.0 使用 1.1.18 的 visibleWhen / 可折叠分组与 1.1.16 的 format:font。
    const baseline = name === 'schema-showcase' ? '>=1.1.18' : (name === 'overlay-board' ? '>=1.1.25' : (name === 'menu-custom' ? '>=1.1.33' : '>=1.0.0'));
    assert.equal(manifest.engines && manifest.engines.extrancm, baseline, name + ': engines.extrancm 基线');
    assert.equal(manifest.engines && manifest.engines.ncm, '>=3.1.41', name + ': engines.ncm 应为 >=3.1.41');
    assert.equal(manifest.engines && manifest.engines.api, '>=2.0', name + ': engines.api 应为 >=2.0');
  }
  const fish = JSON.parse(readFileSync(join(examples, 'wooden-fish', 'manifest.json'), 'utf8'));
  const page = JSON.parse(readFileSync(join(examples, 'wooden-fish-page', 'manifest.json'), 'utf8'));
  assert.deepEqual(fish.incompatibleWith, ['wooden-fish-page']);
  assert.deepEqual(page.incompatibleWith, ['wooden-fish']);
  const bg = JSON.parse(readFileSync(join(examples, 'background-picker', 'manifest.json'), 'utf8'));
  assert.deepEqual(bg.permissions, ['files']);
  assert.ok(bg.engines && bg.engines.extrancm);
});

test('examples: config.page 协议校验来源并消费主题', () => {
  const html = readFileSync(join(examples, 'wooden-fish-page', 'settings.html'), 'utf8');
  assert.match(html, /e\.source !== window\.parent/);
  assert.match(html, /extrancm:ready/);
  assert.match(html, /payload\.theme/);
});

test('examples: background-picker 使用 layers/onUninstall/取消处理', () => {
  const src = readFileSync(join(examples, 'background-picker', 'main.js'), 'utf8');
  assert.match(src, /ctx\.layers\.mount\('floating'/);
  assert.match(src, /ctx\.onUninstall/);
  assert.match(src, /已取消/);
  assert.match(src, /decodeImage/);
});

test('v2 hijacks 必须声明 client.hijack 权限', () => {
  const baseManifest = { manifest_version: 2, api_version: '2.0', slug: 'hijack-demo', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] }, hijacks: { '>=3.1.41': { 'module:x': { type: 'replace', rule: 'builtin:x' } } } };
  const files = () => true;
  const denied = validateV2Manifest(baseManifest, files);
  assert.ok(denied.some((e) => e.includes('client.hijack')), denied.join('; '));
  const allowed = validateV2Manifest(Object.assign({}, baseManifest, { permissions: ['client.hijack'] }), files);
  assert.deepEqual(allowed, []);
});

test('examples: theme-accent 与 player-takeover 符合 v2 清理与权限约束', () => {
  const themeManifest = JSON.parse(readFileSync(join(examples, 'theme-accent', 'manifest.json'), 'utf8'));
  assert.deepEqual(themeManifest.slots, ['theme']);
  assert.deepEqual(themeManifest.permissions, []);
  assert.equal(themeManifest.version, '2.0.0');
  const theme = readFileSync(join(examples, 'theme-accent', 'main.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.match(theme, /onConfigChange/);
  assert.match(theme, /ctx\.dispose/);
  assert.match(theme, /ctx\.theme\.registerStyle/);
  assert.match(theme, /ctx\.theme\.isActive/);
  assert.match(theme, /onOwnerChange/);
  assert.match(theme, /--colorSecondary1_1/);
  assert.match(theme, /--colorSidebar/);
  assert.match(theme, /#vinyl-page-container/);
  assert.doesNotMatch(theme, /\.cmd-button-surfacePri\s*\{/);
  assert.doesNotMatch(theme, /\.cmd-tabs-bar-line[^}]*background-color:\s*var\(--et-accent\)/);
  assert.doesNotMatch(theme, /createElement\('style'\)|document\.head/);
  assert.doesNotMatch(theme, /localStorage|hijack|\.hijacks/);
  const playerManifest = JSON.parse(readFileSync(join(examples, 'player-takeover', 'manifest.json'), 'utf8'));
  assert.deepEqual(playerManifest.slots, ['player']);
  assert.equal(playerManifest.version, '2.0.0');
  assert.equal(playerManifest.engines.extrancm, '>=1.0.0');
  const playerReadme = readFileSync(join(examples, 'player-takeover', 'README.md'), 'utf8');
  assert.match(playerReadme, /ExtraNCM 1\.0\+/);
  assert.doesNotMatch(playerReadme, /当前 master \/ 下一发布版|发版时随版本同步/);
  assert.equal(playerManifest.permissions, undefined);
  assert.equal(playerManifest.config.schema.properties.hideFooter.default, true);
  const player = readFileSync(join(examples, 'player-takeover', 'main.js'), 'utf8').replace(/^\s*\/\/.*$/gm, '');
  assert.match(player, /ctx\.pages\.mount\(root, \{ slot: 'player-content' \}\)/);
  assert.doesNotMatch(player, /fullBleed|hideFooter: config\.hideFooter|remountForChrome/);
  assert.match(player, /hideFooter: raw\.hideFooter !== false/);
  assert.match(player, /--pt-inset-top/);
  assert.match(player, /--pt-inset-bottom/);
  // 原生 chrome 透明化/隐藏底栏/安全区由示例自己用 DOM/CSS 处理，框架不再代管。
  assert.match(player, /extrancm-player-takeover-chrome/);
  assert.match(player, /extrancm-player-takeover-hide-footer/);
  assert.match(player, /VinylPageBarWrapper/);
  assert.match(player, /page-footer\{display:none !important;\}/);
  assert.match(player, /backdrop-filter:none !important/);
  assert.match(player, /function applyInsets/);
  // opening 期间不能用被视口 clamp 的 region 套 is-compact，否则未完全展开时内容会先小一圈。
  assert.match(player, /if \(vinyl && page\.player\.state !== 'opened'\)/);
  assert.match(player, /root\.classList\.remove\('is-compact'\)/);
  assert.match(player, /var rr = root\.getBoundingClientRect\(\)/);
  assert.match(player, /function syncChromeClasses/);
  assert.doesNotMatch(player, /extrancm-player-inset|is-slot/);
  assert.match(player, /clearSeekHintIfMoved/);
  assert.doesNotMatch(player, /ctx\.layers\.mount\('takeover'/);
  assert.match(player, /ctx\.layers\.mount\('overlay', shield\)/);
  assert.match(player, /ctx\.pages\.current/);
  assert.match(player, /ctx\.pages\.watchRegion/);
  assert.match(player, /ctx\.pages\.back/);
  assert.match(player, /ctx\.events\.on/);
  assert.match(player, /ctx\.dispose/);
  assert.match(player, /getPlaybackState/);
  assert.match(player, /seekToRatio/);
  assert.match(player, /state === 'opening'/);
  assert.match(player, /state === 'closing'/);
  assert.doesNotMatch(player, /extrancm-pt-slide|is-opening/);
  assert.match(player, /armExitShield/);
  assert.match(player, /pt-exit-shield/);
  assert.match(player, /ctx\.ncm\.seek/);
  assert.doesNotMatch(player, /MutationObserver|ResizeObserver|tid_vinyl|localStorage|hijack/);
  assert.doesNotMatch(player, /localStorage|hijack/);
  assert.doesNotMatch(theme + player, /betterncm\.app\.exec|betterncm\.fs|betterncm\.host|betterncmFetch|betterncm_native|window\.betterncm|__EXTRANCM_CONFIG__/);
  const ncm = readFileSync(join(root, 'src', 'page', 'runtime', 'betterncm.js'), 'utf8');
  assert.match(ncm, /getPlaybackState: function/);
  assert.match(ncm, /seek: function/);
  assert.match(ncm, /position: p\.current/);
  // 回归：重载后 playId 为空时，playing/resume 必须带 triggerScene，否则原生 saga 走 nativePlay 回退时抛错、首次播放无效
  assert.match(ncm, /function resumePlaying\(\)/);
  assert.match(ncm, /dispatchPlaying\('playing\/resume', \{ triggerScene: 'unknown' \}\)/);
  assert.doesNotMatch(ncm, /dispatchPlaying\('playing\/resume'\)/);
  assert.doesNotMatch(ncm, /triggerScene: 'user'/);
});

test('examples: schema-showcase 覆盖新 schema 控件、权限与清理', () => {
  const dir = join(examples, 'schema-showcase');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.slug, 'schema-showcase');
  assert.equal(manifest.version, '1.2.0');
  assert.deepEqual(manifest.permissions, ['files', 'secrets']);
  assert.deepEqual(manifest.engines, { ncm: '>=3.1.41', extrancm: '>=1.1.18', api: '>=2.0' });
  const props = manifest.config.schema.properties;
  assert.equal(props.hint.format, 'notice');
  assert.equal(props.label.required, true);
  assert.equal(props.opacity.format, 'slider');
  assert.equal(props.startDate.format, 'date');
  assert.equal(props.banner.format, 'file');
  assert.deepEqual(props.banner.accept, ['image/*']);
  assert.equal(props.notes.format, 'textarea');
  assert.equal(props.fontFamily.format, 'font');
  assert.equal(props.fontFamily.type, 'string');
  assert.equal(props.fontFamily.default, '微软雅黑');
  assert.equal(props.apiToken.secret, true);
  assert.equal(props.showExtraDetail.type, 'boolean');
  assert.equal(props.showExtraDetail.default, false);
  assert.deepEqual(props.extraDetail.visibleWhen, { field: 'showExtraDetail', equals: true });
  assert.equal(props.notes.group, '高级设置');
  assert.equal(props.apiToken.group, '高级设置');
  assert.equal(props.advanced.group, '高级设置');
  assert.equal(manifest.config.schema.groups['高级设置'].collapsible, true);
  assert.equal(manifest.config.schema.groups['高级设置'].defaultOpen, false);
  const src = readFileSync(join(dir, 'main.js'), 'utf8');
  assert.match(src, /ctx\.config/);
  assert.match(src, /ctx\.onConfigChange/);
  assert.match(src, /ctx\.secrets\.get\('apiToken'\)/);
  assert.match(src, /el\.style\.fontFamily = cfg\.fontFamily/);
  assert.match(src, /cfg\.showExtraDetail/);
  assert.match(src, /cfg\.extraDetail/);
  assert.match(src, /ctx\.dispose/);
  assert.doesNotMatch(src, /localStorage|hijack|betterncm\./);
});

test('examples: overlay-board 示例演示多窗口、消息、生命周期与清理', () => {
  const dir = join(examples, 'overlay-board');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  assert.deepEqual(manifest.permissions, ['helper.overlay']);
  assert.equal(manifest.engines.extrancm, '>=1.1.25');
  const main = readFileSync(join(dir, 'main.js'), 'utf8');
  const lyric = readFileSync(join(dir, 'lyric.html'), 'utf8');
  const controls = readFileSync(join(dir, 'controls.html'), 'utf8');
  assert.ok((main.match(/\.showPage\(/g) || []).length >= 2);
  for (const token of ['onMessage', 'onReady', 'onClosed', 'onError', 'ctx.dispose', 'setClickThrough', 'ctx.events.on', 'lyric.id', 'controls.id', 'dragStart', 'dragEnd', 'setBounds', 'rememberPosition']) assert.ok(main.includes(token), 'overlay-board main missing ' + token);
  assert.ok(lyric.includes('pointerdown')); assert.ok(controls.includes('pointerdown')); assert.ok(controls.includes('dragStart'));
  assert.ok(!lyric.includes('box-shadow: 0 10px 36px')); assert.ok(!controls.includes('box-shadow: 0 8px 30px')); // no clipped outer box-shadow square
  assert.ok(lyric.includes('box-shadow: inset')); assert.ok(controls.includes('box-shadow: inset'));
  assert.ok(lyric.includes('window.extrancmOverlay.onData'));
  assert.ok(lyric.includes('window.extrancmOverlay.ready'));
  assert.ok(lyric.includes('window.extrancmOverlay.postMessage'));
  assert.ok(controls.includes('api.onData'));
  assert.ok(controls.includes('api.postMessage'));
  assert.ok(controls.includes('api.close()'));
  assert.ok(!main.includes('localStorage'));
});


test('examples: menu-custom 演示 ctx.menu payload-only 改写与清理', () => {
  const dir = join(examples, 'menu-custom');
  const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
  assert.equal(manifest.engines.extrancm, '>=1.1.33');
  assert.deepEqual(manifest.permissions, []);
  const main = readFileSync(join(dir, 'main.js'), 'utf8');
  for (const token of ['ctx.menu.onOpen', "menu.kind === 'song'", "menu.kind === 'playlist'", 'menu.hide(', 'menu.update(', 'menu.addAfter(', 'menu.setIconColor(', 'onClick', 'ctx.dispose']) assert.ok(main.includes(token), 'menu-custom main missing ' + token);
  const code = main.replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(code, /innerHTML|localStorage|winhelper\.popupMenu|channel\.call/);
});
