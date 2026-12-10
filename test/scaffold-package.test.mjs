import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync, strFromU8 } from 'fflate';
import { createPlugin } from '../packages/create-extrancm-plugin/index.mjs';
import { packPlugin } from '../packages/create-extrancm-plugin/pack.mjs';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

test('create-extrancm-plugin: 独立包可生成并打包模板', () => {
  const work = mkdtempSync(join(tmpdir(), 'extrancm-create-pkg-'));
  try {
    for (const template of ['extension', 'theme', 'player', 'combo', 'library']) {
      const slug = 'pkg-' + template;
      const dir = join(work, slug);
      const created = createPlugin({ slug, name: 'Pkg ' + template, template, dir });
      assert.equal(created.slug, slug);
      const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
      assert.deepEqual(validateV2Manifest(manifest, (rel) => existsSync(join(dir, rel))), []);
      const main = readFileSync(join(dir, 'main.js'), 'utf8');
      if (template === 'theme') { assert.deepEqual(manifest.slots, ['theme']); assert.match(main, /extrancm-template-theme-tint/); assert.ok(manifest.config.schema.properties.accent); assert.ok(manifest.config.schema.properties.intensity); }
      if (template === 'player') { assert.deepEqual(manifest.slots, ['player']); assert.match(main, /extrancm-template-player-page/); assert.match(main, /dismissed/); assert.ok(manifest.config.schema.properties.showAlbum); assert.ok(manifest.config.schema.properties.accent); }
      if (template === 'combo') { assert.deepEqual(manifest.slots, ['theme', 'player']); assert.match(main, /extrancm-template-theme-tint/); assert.match(main, /extrancm-template-player-page/); }
      if (template === 'library') assert.equal(manifest.type, 'library');
      if (template === 'theme' || template === 'player' || template === 'combo') assert.ok(manifest.config && manifest.config.schema);
      const out = join(work, slug + '.plugin');
      const packed = packPlugin(dir, { out });
      assert.ok(packed.bytes > 0);
      const entries = unzipSync(new Uint8Array(readFileSync(out)));
      assert.ok(entries['manifest.json']);
      assert.equal(JSON.parse(strFromU8(entries['manifest.json'])).slug, slug);
    }
  } finally { rmSync(work, { recursive: true, force: true }); }
});
