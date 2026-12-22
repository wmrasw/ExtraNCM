import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');

test('manager-host: context menu keeps only WebView2 text-edit shortcuts; blank page menus are suppressed', () => {
  assert.match(host, /AreDefaultContextMenusEnabled = true;/);
  assert.match(host, /ContextMenuRequested \+= delegate\(object sender, CoreWebView2ContextMenuRequestedEventArgs args\)/);
  assert.match(host, /ContextMenuTextShortcuts = \{ "CTRL\+Z", "CTRL\+Y", "CTRL\+X", "CTRL\+C", "CTRL\+V", "CTRL\+SHIFT\+V", "CTRL\+SHIFT\+Z", "CTRL\+A" \};/);
  assert.match(host, /NormalizeContextMenuShortcut\(items\[i\]\.ShortcutKeyDescription\)/);
  assert.match(host, /Array\.IndexOf\(allowed, shortcut\) < 0\) items\.RemoveAt\(i\)/);
  assert.match(host, /if \(items\.Count == 0\) args\.Handled = true;/);
  assert.ok(!host.includes('extrancm-context-debug'));
  assert.ok(!host.includes('ContextMenuSelectionShortcuts'));
});
