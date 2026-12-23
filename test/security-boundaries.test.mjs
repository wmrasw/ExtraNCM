import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const src = readFileSync(new URL('../manager-host/ManagerHost.cs', import.meta.url), 'utf8');

test('manager-host: WebView2 顶层导航限制当前 origin，新窗口取消并走安全 ShellExecute', () => {
  assert.match(src, /NavigationStarting \+=/);
  assert.match(src, /args\.Cancel = true/);
  assert.match(src, /NewWindowRequested \+=/);
  assert.match(src, /args\.Handled = true/);
  assert.match(src, /IsAllowedNavigation/);
  assert.match(src, /SameOrigin\(/);
  assert.match(src, /IsLoopbackHttpUri/);
  assert.match(src, /IsAllowedWebViewSource\(\)/);
  assert.match(src, /UseShellExecute = true/);
  // 旧 WebView2 事件绑定与初始加载必须保留。
  assert.match(src, /WebMessageReceived \+=/);
  assert.match(src, /NavigationCompleted \+=/);
  assert.match(src, /webView\.Source = new Uri\(AppendWebView2Version\(pendingUrl != null \? pendingUrl : url\)\)/);
  assert.match(src, /AppendWebView2Version\(target\.AbsoluteUri\)/);
  // snapshot 必须在 PostWebMessageAsString 之前做 origin 检查。
  const guard = src.indexOf('if (!IsAllowedWebViewSource()) return;');
  const post = src.indexOf('PostWebMessageAsString("snapshot:"');
  assert.ok(guard >= 0 && post > guard, 'snapshot origin guard must precede postMessage');
});
