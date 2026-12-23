import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');

test('manager-host: user zoom controls and pinch zoom are disabled and zoom is reset to 1.0', () => {
  assert.match(host, /Settings\.IsZoomControlEnabled = false/);
  assert.match(host, /Settings\.IsPinchZoomEnabled = false/);
  assert.match(host, /webView\.ZoomFactor = 1\.0/);
  assert.ok(host.indexOf('EnsureCoreWebView2Async') < host.indexOf('IsZoomControlEnabled = false'));
});
