import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { unzipSync, strFromU8 } from 'fflate';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const ROOT = new URL('..', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');

test('scaffold: 七种模板可生成、可打包、manifest 合法', () => {
  const work = mkdtempSync(join(tmpdir(), 'extrancm-scaffold-'));
  try {
    for (const template of ['extension', 'theme', 'player', 'combo', 'page', 'pickfile', 'library']) {
      const slug = 'scaffold-' + template;
      const dir = join(work, slug);
      const create = spawnSync(process.execPath, [join(ROOT, 'scripts/create-plugin.mjs'), '--slug', slug, '--name', 'Scaffold ' + template, '--template', template, '--dir', dir], { encoding: 'utf8' });
      assert.equal(create.status, 0, create.stderr || create.stdout);
      assert.ok(existsSync(join(dir, 'manifest.json')));
      assert.ok(existsSync(join(dir, 'main.js')));
      const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
      assert.equal(manifest.engines.extrancm, '>=1.0.0', template + ' 应声明 1.0 基线');
      const errors = validateV2Manifest(manifest, (rel) => existsSync(join(dir, rel)));
      assert.deepEqual(errors, [], template + ': ' + errors.join(', '));
      const out = join(work, slug + '.plugin');
      const pack = spawnSync(process.execPath, [join(ROOT, 'scripts/pack-plugin.mjs'), dir, '--out', out], { encoding: 'utf8' });
      assert.equal(pack.status, 0, pack.stderr || pack.stdout);
      const entries = unzipSync(new Uint8Array(readFileSync(out)));
      assert.ok(entries['manifest.json']);
      assert.ok(entries['main.js']);
      if (template === 'page') { assert.ok(entries['settings.html']); assert.equal(manifest.config.page, 'settings.html'); }
      if (template === 'pickfile') { assert.ok(manifest.permissions.includes('files')); assert.match(readFileSync(join(dir, 'main.js'), 'utf8'), /pickFile/); }
      const packed = JSON.parse(strFromU8(entries['manifest.json']));
      assert.equal(packed.slug, slug);
    }
  } finally { rmSync(work, { recursive: true, force: true }); }
});
