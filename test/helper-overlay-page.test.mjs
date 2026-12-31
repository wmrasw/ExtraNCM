import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const runtime = readFileSync('src/page/runtime/plugins.js', 'utf8');
const main = readFileSync('src/main.mjs', 'utf8');
const buildHelper = readFileSync('scripts/build-helper.mjs', 'utf8');
const helper = readFileSync('helper/ExtraNCMHelper.cs', 'utf8');
const webOverlay = readFileSync('helper/WebOverlayForm.cs', 'utf8');

test('helper overlay page: v2 runtime exposes showPage and handle methods via helper.overlay RPC', () => {
  assert.ok(runtime.includes('showPage: function (options) {'), 'main runtime must define showPage');
  assert.ok(runtime.includes('rememberedOverlayOptions(ctx.storage, options)'), 'main runtime must wrap showPage with opt-in remembered position');
  assert.ok(runtime.includes('rememberOverlayPosition(ctx.storage, opts, state)'), 'main runtime must persist x/y after setBounds');
  assert.match(runtime, /return hostPost\('\/api\/runtime\/plugin-status', \{ loaded: \[\], statuses: \{\} \}\)\.catch\(function \(\) \{\}\)\.then\(function \(\) \{/, 'page boot must await stale helper owner cleanup before loading plugins');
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
  assert.match(runtime, /window\.__extrancmV2OverlayDispatch\[rec\.slug\] = function \(windowId, data, kind\)/);
  assert.match(runtime, /onMessage: function \(fn\)/);
  assert.match(main, /function handleHelperEvent\(msg\)/);
  assert.match(main, /overlayMessageDispatchExpression\(slug, windowId, data, kind\)/);
  assert.match(readFileSync('src/host/helper.mjs', 'utf8'), /msg\.event/);
  assert.ok(webOverlay.includes('extrancm-overlay-message'));
  assert.ok(webOverlay.includes('PageMessage'));
});

test('helper overlay page: lifecycle callbacks and helper events are wired in both hosts', () => {
  for (const m of ['onReady', 'onClosed', 'onError']) assert.ok(runtime.includes(m + ': function'), 'runtime handle missing ' + m);
  assert.match(runtime, /window\.__extrancmV2OverlayDispatch\[rec\.slug\] = function \(windowId, data, kind\)/);
  assert.match(main, /ev !== 'overlay\.ready' && ev !== 'overlay\.closed' && ev !== 'overlay\.error'/);
  assert.match(main, /helperOwnership\.onPageClosed\(windowId, slug\)/);
  assert.ok(webOverlay.includes('PageReadyEvent'));
  assert.ok(webOverlay.includes('PageCloseRequest'));
  assert.ok(webOverlay.includes('PageErrorEvent'));
  assert.ok(webOverlay.includes('type: \'close\''));
  assert.ok(helper.includes('overlay.ready'));
  assert.ok(helper.includes('overlay.closed'));
  assert.ok(helper.includes('overlay.error'));
  assert.match(helper, /ov\.PageReady &&[^\n]+process-failed:/, 'post-ready ProcessFailed must be classified as a crash');
  assert.ok(helper.includes('ClosePageWindow(windowId, "crashed")'), 'crash must close window with reason crashed');
});

test('helper overlay page: multi-window ids, max 4 and owner retention are wired in both hosts', () => {
  assert.match(runtime, /id: winId/);
  assert.match(runtime, /function withId\(obj\)/);
  assert.match(runtime, /overlayWindowStates/);
  assert.match(main, /const windowId = String\(d\.windowId/);
  assert.match(main, /helperOwnership\.commitOverlay\(ticket, result\)/);
  assert.match(main, /helperOwnership\.releaseUnloaded\(loaded\)/);
  assert.ok(helper.includes('webOverlays'));
  assert.ok(helper.includes('ResolveSinglePageWindow'));
  assert.ok(helper.includes('每个插件最多同时打开 4 个 page overlay 窗口'));
  assert.ok(helper.includes('remaining'));
  assert.match(helper, /ClosePageWindow\(/);
});
test('helper overlay: 无文本时 hide/setClickThrough 不创建不占槽，main 清理迟到/失败调用', () => {
  assert.match(helper, /if \(hasOwner && !textExists\)\s*\{[\s\S]{0,500}method == "overlay\.hide"[\s\S]{0,500}method == "overlay\.setClickThrough"/);
  assert.match(helper, /legacy 文本 overlay 尚不存在则不创建、不占用唯一文本槽/);
  assert.match(main, /const applied = helperOwnership\.commitOverlay\(ticket, result\)/);
  assert.match(main, /helper\.overlay late result ignored/);
  assert.match(main, /helperOwnership\.abortOverlay\(ticket\)/);
  assert.match(main, /!overlayOwnerHasResources\(slug\) && !helperOwnership\.hasActiveOverlay\(slug\)/, '失败清理不应误关同 owner 其它在途 overlay 请求');
  assert.match(main, /reason: 'host'/);
});

test('helper exit: host 清理 owner 前记录 page 列表并交由 helper-exit 通知 handle', () => {
  assert.ok(main.includes('const before = helperOwnership.overlayState();'), 'helper exit must snapshot overlay pages before clearing state');
  assert.ok(main.includes('notifyOverlayClosedOnHelperExit(loader, pages, log)'), 'helper exit must dispatch closed(host) to page handles');
  assert.ok(main.includes('helperOwnership.releaseAll()'));
});
