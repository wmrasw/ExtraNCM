import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import vm from 'node:vm';
import { createPlugin } from '../packages/create-extrancm-plugin/index.mjs';
import { packPlugin, fallbackValidate } from '../packages/create-extrancm-plugin/pack.mjs';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

test('create-extrancm-plugin: 独立包可生成并打包模板', () => {
  const work = mkdtempSync(join(tmpdir(), 'extrancm-create-pkg-'));
  try {
    for (const template of ['extension', 'theme', 'player', 'combo', 'page', 'pickfile', 'library']) {
      const slug = 'pkg-' + template;
      const dir = join(work, slug);
      const created = createPlugin({ slug, name: 'Pkg ' + template, template, dir });
      assert.equal(created.slug, slug);
      const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
      assert.equal(manifest.engines.extrancm, '>=1.0.0');
      assert.deepEqual(validateV2Manifest(manifest, (rel) => existsSync(join(dir, rel))), []);
      const main = readFileSync(join(dir, 'main.js'), 'utf8');
      assert.doesNotThrow(() => new vm.Script(main), template + ' 模板 main.js 语法有效');
      const readme = readFileSync(join(dir, 'README.md'), 'utf8');
      assert.match(readme, /最小骨架/);
      assert.match(readFileSync(join(dir, 'types', 'extrancm-plugin.d.ts'), 'utf8'), /pickFile/);
      if (template === 'library') assert.match(readme, /ctx\.library\.export/);
      if (template === 'theme') {
        assert.deepEqual(manifest.slots, ['theme']);
        assert.match(main, /ctx\.theme\.registerStyle/);
        assert.match(main, /ctx\.theme\.onOwnerChange/);
        assert.match(main, /handle\.update\(css\)/);
        assert.doesNotMatch(main, /extrancm-template-theme-tint|214748364/);
        assert.match(readme, /ctx\.theme\.registerStyle/);
        assert.ok(manifest.config.schema.properties.accent);
        assert.ok(manifest.config.schema.properties.intensity);
      }
      if (template === 'player') {
        assert.deepEqual(manifest.slots, ['player']);
        assert.match(main, /extrancm-template-player-page/);
        assert.match(main, /ctx\.pages\.mount\(root, \{ area: 'content', layer: 'takeover' \}\)/);
        assert.match(main, /ctx\.pages\.back\(\)/);
        assert.match(main, /ctx\.events\.on/);
        assert.match(main, /ctx\.onConfigChange/);
        assert.doesNotMatch(main, /vinyl-page-container|close-btn|214748364|dismissed|position:fixed;left:0;top:0/);
        assert.match(readme, /ctx\.pages\.mount/);
        assert.ok(manifest.config.schema.properties.showAlbum);
        assert.ok(manifest.config.schema.properties.accent);
      }
      if (template === 'combo') {
        assert.deepEqual(manifest.slots, ['theme', 'player']);
        assert.match(main, /ctx\.theme\.registerStyle/);
        assert.match(main, /ctx\.pages\.mount/);
        assert.match(main, /ctx\.pages\.back\(\)/);
        assert.doesNotMatch(main, /extrancm-template-theme-tint|vinyl-page-container|214748364/);
      }
      if (template === 'library') assert.equal(manifest.type, 'library');
      if (template === 'page') {
        assert.equal(manifest.config.page, 'settings.html');
        assert.match(readFileSync(join(dir, 'settings.html'), 'utf8'), /extrancm:save/);
        assert.match(main, /onConfigChange\(function \(_ctx, next\)/);
        assert.match(readme, /extrancm:init/);
      }
      if (template === 'pickfile') {
        assert.deepEqual(manifest.permissions, ['files']);
        assert.match(main, /ctx\.fs\.pickFile/);
        assert.match(main, /ctx\.storage/);
        assert.ok(manifest.config.schema.properties.maxMb);
        assert.match(readme, /files 权限/);
      }
      if (template === 'theme' || template === 'player' || template === 'combo') assert.ok(manifest.config && manifest.config.schema);
      if (template === 'extension') { assert.match(main, /onConfigChange\(function \(_ctx, next\)/); assert.doesNotMatch(main, /onConfigChange\(function \(next\)/); assert.match(main, /apply\(ctx\.config/); }
      const out = join(work, slug + '.plugin');
      const packed = packPlugin(dir, { out });
      assert.ok(packed.bytes > 0);
      const entries = unzipSync(new Uint8Array(readFileSync(out)));
      assert.ok(entries['manifest.json']);
      assert.equal(JSON.parse(strFromU8(entries['manifest.json'])).slug, slug);
    }
  } finally { rmSync(work, { recursive: true, force: true }); }
});

test('create-extrancm-plugin: 仓库内打包器（完整校验器）拒绝非法 manifest', () => {
  const work = mkdtempSync(join(tmpdir(), 'extrancm-pack-invalid-'));
  try {
    const dir = join(work, 'bad');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'manifest.json'), JSON.stringify({ manifest_version: 2, slug: 'x', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] }, permissions: ['not-a-permission'] }));
    writeFileSync(join(dir, 'main.js'), '');
    assert.throws(() => packPlugin(dir, { out: join(work, 'bad.plugin') }), /manifest 校验失败/);
    // v1 manifest 不能被当作 v2 打包
    const v1 = join(work, 'v1');
    mkdirSync(v1, { recursive: true });
    writeFileSync(join(v1, 'manifest.json'), JSON.stringify({ manifest_version: 1, slug: 'legacy', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] } }));
    writeFileSync(join(v1, 'main.js'), '');
    assert.throws(() => packPlugin(v1, { out: join(work, 'v1.plugin') }), /manifest_version 必须为 2/);
  } finally { rmSync(work, { recursive: true, force: true }); }
});

test('create-extrancm-plugin: 发布态 fallback 校验支持 /pub/app.html 且范围为基础校验', () => {
  const files = (rel) => rel === 'main.js';
  const base = { manifest_version: 2, slug: 'pub-entry', version: '1.0.0' };
  assert.deepEqual(fallbackValidate(Object.assign({}, base, { injects: { '/pub/app.html': [{ file: 'main.js' }] } }), files), []);
  assert.deepEqual(fallbackValidate(Object.assign({}, base, { injects: { '/pub/app.html': ['main.js'] } }), files), []);
  assert.deepEqual(fallbackValidate(Object.assign({}, base, { injects: { Main: [{ file: 'main.js' }] } }), files), []);
  assert.deepEqual(fallbackValidate(Object.assign({}, base, { entry: { main: 'main.js' } }), files), []);
  assert.ok(fallbackValidate(Object.assign({}, base, { injects: {} }), files).some((e) => e.includes('必须声明 entry.main')));
  assert.ok(fallbackValidate(Object.assign({}, base, { injects: { Main: [{ file: 'missing.js' }] } }), files).some((e) => e.includes('入口文件不存在')));
  assert.ok(fallbackValidate(Object.assign({}, base, { manifest_version: 1, injects: { Main: [{ file: 'main.js' }] } }), files).some((e) => e.includes('manifest_version')));
  // 发布态 fallback 只做基础校验：权限白名单/config.page 等由 host 安装/加载校验负责
  const outsideFallbackScope = { manifest_version: 2, slug: 'basic-only', version: '1.0.0', injects: { Main: [{ file: 'main.js' }] }, permissions: ['not-a-permission'], config: { page: 'missing.html' } };
  assert.deepEqual(fallbackValidate(outsideFallbackScope, files), []);
});

test('types: 脚手架类型副本与根 types 同步', () => {
  const rootTypes = readFileSync(new URL('../types/extrancm-plugin.d.ts', import.meta.url), 'utf8');
  const pkgTypes = readFileSync(new URL('../packages/create-extrancm-plugin/types/extrancm-plugin.d.ts', import.meta.url), 'utf8');
  assert.equal(pkgTypes, rootTypes, 'packages/create-extrancm-plugin/types/extrancm-plugin.d.ts 与根 types 不一致，请同步复制');
});
