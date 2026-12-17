import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('helper 主表单永不显示且不进 Alt+Tab；overlay 也用 TOOLWINDOW', () => {
  const src = readFileSync(join(root, 'helper', 'ExtraNCMHelper.cs'), 'utf8');
  const hiddenStart = src.indexOf('internal class HiddenForm : Form');
  const overlayStart = src.indexOf('internal class OverlayForm : Form');
  assert.ok(hiddenStart >= 0 && overlayStart > hiddenStart);
  const hidden = src.slice(hiddenStart, overlayStart);
  assert.match(hidden, /protected override void SetVisibleCore\(bool value\)/);
  assert.match(hidden, /if \(!IsHandleCreated\) CreateHandle\(\);/);
  assert.match(hidden, /base\.SetVisibleCore\(false\);/);
  assert.match(hidden, /cp\.ExStyle \|= 0x80/); // WS_EX_TOOLWINDOW
  const overlay = src.slice(overlayStart);
  assert.match(overlay, /protected override CreateParams CreateParams/);
  assert.match(overlay, /cp\.ExStyle \|= 0x80/);
});
