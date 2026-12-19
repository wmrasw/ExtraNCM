import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');
const managerWindow = readFileSync(join(root, 'scripts', 'manager-window.ps1'), 'utf8');
const focusClient = readFileSync(join(root, 'scripts', 'focus-client.ps1'), 'utf8');
const appUi = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

test('manager focus helpers never synthesize Alt (hidden WinForms menu loop)', () => {
  for (const [name, src] of [['ManagerHost.cs', host], ['manager-window.ps1', managerWindow], ['focus-client.ps1', focusClient]]) {
    assert.doesNotMatch(src, /keybd_event\s*\(/, name + ' 不得再调用 keybd_event');
    assert.doesNotMatch(src, /0x12\s*,\s*0/, name + ' 不得注入 VK_MENU/Alt');
  }
});

test('manager host swallows SC_KEYMENU and drops focus calls from repaint/focus timers', () => {
  assert.match(host, /WM_SYSCOMMAND\s*=\s*0x0112/);
  assert.match(host, /SC_KEYMENU\s*=\s*0xF100/);
  assert.match(host, /m\.Msg\s*==\s*WM_SYSCOMMAND/);
  assert.match(host, /m\.WParam\.ToInt64\(\)\s*&\s*0xFFF0\)\s*==\s*SC_KEYMENU/);
  assert.doesNotMatch(host, /repaintTimer\.Tick[^\n]*ForceForeground/);
  assert.doesNotMatch(host, /focusTimer\.Tick[^\n]*ForceForeground/);
});

test('focus helpers short-circuit when already foreground and only restore minimized windows', () => {
  for (const [name, src] of [['ManagerHost.cs', host], ['manager-window.ps1', managerWindow], ['focus-client.ps1', focusClient]]) {
    assert.match(src, /GetForegroundWindow\(\)\s*==\s*h/, name + ' 应在目标已前台时短路');
  }
  assert.match(host, /if \(IsIconic\(h\)\) ShowWindow\(h, 9\);/);
  assert.match(managerWindow, /if \(IsIconic\(h\)\) ShowWindow\(h, 9\);/);
  assert.match(focusClient, /if \(IsIconic\(h\) \|\| !IsWindowVisible\(h\)\) ShowWindow\(h, 9\);/);
});

test('manager focus supports the OpenOrpheus window after OO config open', () => {
  assert.match(host, /Chrome_WidgetWin_1/);
  assert.match(host, /wantedProcess = openOrpheus \? "open-orpheus" : "cloudmusic"/);
  assert.match(host, /text\.IndexOf\("open-orpheus"/);
  assert.match(focusClient, /param\(\[string\]\$ProcessName = 'cloudmusic'\)/);
  assert.match(focusClient, /\$wantedClass = if \(\$ProcessName -eq 'open-orpheus'\) \{ 'Chrome_WidgetWin_1' \}/);
  assert.match(appUi, /const message = isOpenOrpheusMode \? 'focus-client:open-orpheus' : 'focus-client';/);
  assert.match(appUi, /const postClientFocusMessage = \(\) => \{/);
});
