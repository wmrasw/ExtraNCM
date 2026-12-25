import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

test('manager About page: WebView2 runtime version is passed via wv2 and displayed', () => {
  assert.ok(host.includes('webview2Version = webView.CoreWebView2.Environment.BrowserVersionString'));
  assert.ok(host.includes('AppendWebView2Version(target.AbsoluteUri)'));
  assert.ok(host.includes('AppendWebView2Version(pendingUrl != null ? pendingUrl : url)'));
  assert.ok(host.includes('builder.Query = string.Join("&", parts.ToArray());'));
  assert.ok(host.includes('parts.Add("wv2=" + Uri.EscapeDataString(webview2Version));'));
  assert.ok(app.includes("new URLSearchParams(window.location.search).get('wv2')"));
  assert.ok(app.includes("['WebView2 版本', webview2Version || '-']"));
  assert.ok(app.includes("['Node.js 版本', (appInfo && appInfo.node) || '-']"));
  assert.ok(!app.includes("['WebView2', webview2Version || '-']"));
});
