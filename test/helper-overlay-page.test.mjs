import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const runtime = readFileSync('src/page/runtime/plugins.js', 'utf8');
const main = readFileSync('src/main.mjs', 'utf8');
const buildHelper = readFileSync('scripts/build-helper.mjs', 'utf8');
const helper = readFileSync('helper/ExtraNCMHelper.cs', 'utf8');
const webOverlay = readFileSync('helper/WebOverlayForm.cs', 'utf8');

test('helper overlay page: v2 runtime exposes showPage and handle methods via helper.overlay RPC', () => {
  assert.match(runtime, /showPage: function \(options\) \{ return v2OverlayCall\('overlay\.showPage', options \|\| \{\}\)\.then\(makeOverlayPageHandle\); \}/);
  for (const m of ['overlay.updatePage', 'overlay.setBounds', 'overlay.setOpacity', 'overlay.setClickThrough', 'overlay.hide', 'overlay.show', 'overlay.close']) {
    assert.ok(runtime.includes(m), 'runtime handle must call ' + m);
  }
  assert.match(runtime, /function makeOverlayPageHandle\(initial\)/);
  assert.match(main, /if \(method === 'overlay\.showPage'\)/);
  assert.match(main, /resolveOverlayPage\(slug, p\.page, \{ dataDir: DATA_DIR, hostPort: host\.port, ensurePluginFiles: ensurePluginFiles \}\)/);
  assert.match(main, /timeoutMs = 60000;/);
});

test('helper overlay page: build packs WebView2 and helper exposes page-mode RPC with DWM transparent topmost window', () => {
  for (const f of ['Microsoft.Web.WebView2.Core.dll', 'Microsoft.Web.WebView2.WinForms.dll', 'WebView2Loader.dll']) assert.ok(buildHelper.includes(f), 'build-helper must pack ' + f);
  assert.ok(helper.includes('overlay.showPage'));
  assert.ok(helper.includes('overlay.updatePage'));
  assert.ok(helper.includes('overlay.setBounds'));
  assert.ok(helper.includes('overlay.setOpacity'));
  assert.match(helper, /"overlayPage", true/);
  assert.ok(webOverlay.includes('DwmExtendFrameIntoClientArea'));
  assert.ok(webOverlay.includes('WS_EX_TRANSPARENT'));
  assert.ok(webOverlay.includes('WS_EX_NOACTIVATE'));
  assert.ok(webOverlay.includes('window.extrancmOverlay'));
  assert.ok(webOverlay.includes('window.chrome.webview.addEventListener'));
  assert.ok(webOverlay.includes('GetDpiForSystem'));
  assert.ok(webOverlay.includes('PostWebMessageAsJson'));
});

test('helper overlay page: UDF has AppData default plus app-runtime/temp fallback and reuses the successful env', () => {
  assert.ok(helper.includes('EXTRANCM_HELPER_WEBVIEW_DIR'));
  assert.ok(helper.includes('helper-webview2'));
  assert.ok(helper.includes('WebView2DataDirs'));
  assert.ok(helper.includes('CreateOverlayWindowAsync'));
  assert.ok(helper.includes('if (webEnv != null)'));
});

test('helper overlay page: both hosts wire page→host postMessage and handle.onMessage', () => {
  assert.match(runtime, /window\.__extrancmV2OverlayDispatch\[rec\.slug\] = function \(data\)/);
  assert.match(runtime, /onMessage: function \(fn\)/);
  assert.match(main, /function handleHelperEvent\(msg\)/);
  assert.match(main, /overlayMessageDispatchExpression\(slug, data\)/);
  assert.match(readFileSync('src/host/helper.mjs', 'utf8'), /msg\.event/);
  assert.ok(webOverlay.includes('extrancm-overlay-message'));
  assert.ok(webOverlay.includes('PageMessage'));
});
