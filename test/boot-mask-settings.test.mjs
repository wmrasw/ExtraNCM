import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOT_MASK_DEFAULTS, normalizeBootMaskSettings, bootMaskImageCss, isLocalBootMaskImagePath } from '../src/shared/boot-mask-settings.mjs';
import { normalizeBootMaskSettings as normalizeUi } from '../ui/src/boot-mask-settings.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const main = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
const bootMask = readFileSync(join(root, 'src', 'page', 'runtime', 'boot-mask.js'), 'utf8');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

test('boot mask settings normalize colors, enabled, images, font, progress, and position safely', () => {
  assert.deepEqual(normalizeBootMaskSettings(null), { ...BOOT_MASK_DEFAULTS });
  assert.deepEqual(normalizeUi(null), { ...BOOT_MASK_DEFAULTS });
  const good = { enabled: false, backgroundColor: '#112233', textColor: '#aabbcc', spinnerColor: '#ff8800', backgroundImage: 'https://example.com/bg.png', spinnerImage: 'https://example.com/loading.gif', fontFamily: '"Microsoft YaHei", sans-serif', showSpinner: false, position: 'bottom-right' };
  assert.deepEqual(normalizeBootMaskSettings(good), good);
  assert.deepEqual(normalizeBootMaskSettings({ backgroundColor: 'red', textColor: '#123', spinnerColor: '#zzzzzz', backgroundImage: 'javascript:alert(1)', fontFamily: 'x;color:red' }), { ...BOOT_MASK_DEFAULTS });
  assert.ok(normalizeBootMaskSettings({ backgroundImage: 'data:image/png;base64,AAAA' }).backgroundImage.startsWith('data:image/png'));
  const local = { ...good, backgroundImage: 'C:/Images/bg.png', spinnerImage: 'file:///C:/Images/loading.gif' };
  assert.deepEqual(normalizeBootMaskSettings(local), local);
  assert.equal(isLocalBootMaskImagePath('C:/Images/bg.png'), true);
  assert.equal(isLocalBootMaskImagePath('https://example.com/bg.png'), false);
  assert.equal(normalizeBootMaskSettings({ backgroundImage: 'C:/Images/bg.exe' }).backgroundImage, '');
  assert.equal(normalizeBootMaskSettings({ position: 'left' }).position, 'center');
  assert.equal(normalizeBootMaskSettings({ showSpinner: false }).showSpinner, false);
  assert.equal(bootMaskImageCss('https://example.com/bg.png'), 'url("https://example.com/bg.png")');
  assert.equal(bootMaskImageCss(''), '');
});

test('boot-mask settings are wired through runtimeConfig, host preview endpoint, boot-mask runtime, and the settings subpage', () => {
  assert.ok(main.includes('bootMask: resolveBootMaskImages(normalizeBootMaskSettings(fsApi.configRead(\'app.bootMask\', null)))'));
  assert.ok(main.includes('readBootMaskImage:'));
  assert.ok(bootMask.includes('bootMaskSettings().enabled === false'));
  assert.ok(bootMask.includes('opts.backgroundColor'));
  assert.ok(bootMask.includes('opts.textColor'));
  assert.ok(bootMask.includes('opts.spinnerColor'));
  assert.ok(bootMask.includes('opts.backgroundImage'));
  assert.ok(bootMask.includes('opts.spinnerImage'));
  assert.ok(bootMask.includes('opts.fontFamily'));
  assert.ok(bootMask.includes('opts.position === \'bottom-right\''));
  assert.ok(bootMask.includes('opts.showSpinner !== false'));
  assert.ok(!bootMask.includes('showProgress'));
  assert.ok(!app.includes('showProgress'));
  assert.ok(app.includes('app.bootMask'));
  assert.ok(app.includes('自定义启动遮罩…'));
  assert.ok(app.includes('遮罩预览'));
  assert.ok(app.includes('backgroundColor'));
  assert.ok(app.includes('backgroundImage'));
  assert.ok(app.includes('spinnerImage'));
  assert.ok(app.includes('showSpinner'));
  assert.ok(app.includes('bottom-right'));
  assert.ok(app.includes('/api/app/bootmask-image'));
  assert.ok(app.includes('fontFamily'));
  assert.ok(app.includes('ncm-boot-mask-spin'));
});
