import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { zipSync } from 'fflate';
import { stagePortableUpdate, commitPortableUpdate } from '../src/host/update-apply.mjs';

test('portable update stages app/<version> and switches current.txt', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-apply-'));
  try {
    mkdirSync(join(root, 'app', '0.7.4'), { recursive: true });
    writeFileSync(join(root, 'current.txt'), '0.7.4\r\n');
    writeFileSync(join(root, 'README-便携版.txt'), 'legacy readme');
    const zip = zipSync({
      'ExtraNCM-9.9.9-win-x64/app/9.9.9/node.exe': Buffer.from('node'),
      'ExtraNCM-9.9.9-win-x64/app/9.9.9/src/main.mjs': Buffer.from('// main'),
      'ExtraNCM-9.9.9-win-x64/ExtraNCM.exe': Buffer.from('launcher'),
      'ExtraNCM-9.9.9-win-x64/README-便携版.txt': Buffer.from('new portable readme')
    });
    const zipFile = join(root, 'update.zip');
    writeFileSync(zipFile, Buffer.from(zip));
    const staged = stagePortableUpdate(zipFile, root, '9.9.9');
    assert.equal(staged.files, 2);
    assert.equal(staged.readme, 'new portable readme');
    const committed = commitPortableUpdate(staged, root);
    assert.equal(committed.previousVersion, '0.7.4');
    assert.equal(readFileSync(join(root, 'current.txt'), 'utf8').trim(), '9.9.9');
    assert.equal(existsSync(join(root, 'app', '9.9.9', 'node.exe')), true);
    assert.equal(readFileSync(join(root, 'README-便携版.txt'), 'utf8'), 'new portable readme', '便携更新应刷新根目录说明');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('portable update rejects incomplete package', () => {
  const root = mkdtempSync(join(tmpdir(), 'extrancm-apply-'));
  try {
    const zip = zipSync({ 'ExtraNCM-9.9.9-win-x64/app/9.9.9/readme.txt': Buffer.from('x') });
    const zipFile = join(root, 'update.zip');
    writeFileSync(zipFile, Buffer.from(zip));
    assert.throws(() => stagePortableUpdate(zipFile, root, '9.9.9'), /不完整/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
