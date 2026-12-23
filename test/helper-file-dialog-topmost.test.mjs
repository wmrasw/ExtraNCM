import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('helper file dialog: temporary topmost is cleared so context menus can display above it', () => {
  const src = readFileSync(join(root, 'helper', 'ExtraNCMHelper.cs'), 'utf8');
  const start = src.indexOf('public static object OpenFileDialog(');
  const end = src.indexOf('public static object CaptureScreen(', start);
  assert.ok(start >= 0 && end > start);
  const dialog = src.slice(start, end);
  assert.ok(dialog.includes('HWND_NOTOPMOST'));
  assert.ok(dialog.includes('SetWindowPos(popup, HWND_NOTOPMOST'));
  assert.ok(dialog.includes('owner.TopMost = false;'));
  assert.ok(dialog.includes('GetForegroundWindow() == popup'));
  assert.ok(dialog.includes('++releaseTicks >= 10'));
});
