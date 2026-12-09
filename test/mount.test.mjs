import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMountResolver } from '../src/host/mount.mjs';

const b64 = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

test('mount: 允许根目录内文件，拒绝外部路径与目录穿越', () => {
  const root = mkdtempSync(join(tmpdir(), 'ncm-mount-'));
  const sub = join(root, 'sub');
  mkdirSync(sub);
  writeFileSync(join(root, 'a.txt'), 'hello');
  writeFileSync(join(sub, 'b.css'), 'body{}');
  const resolveMount = createMountResolver([root]);
  assert.equal(resolveMount('f', b64(join(root, 'a.txt')), '').ok, true);
  assert.equal(resolveMount('d', b64(sub), 'b.css').ok, true);
  assert.equal(resolveMount('f', b64(join(tmpdir(), 'outside.txt')), '').ok, false);
  assert.equal(resolveMount('d', b64(sub), '../../a.txt').ok, false);
  rmSync(root, { recursive: true, force: true });
});

