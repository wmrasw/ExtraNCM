# Open Orpheus BetterNCM v1 compatibility PoC

Date: 2026-12-17 · Open Orpheus 0.22.3 (Electron 45.7.0) · Windows x64

## What was tried

An external Open Orpheus main-realm plugin (`com.wmrasw.bnm-compat-poc`) that:

1. reads a real BetterNCM v1 `.plugin` zip from `fixture/` (hand-written ZIP reader, no extra dependency);
2. after `orpheus://orpheus/pub/app.html` has loaded, runs a bootstrap in the page main world via `webContents.executeJavaScript`;
3. defines `window.betterncm` (minimal `ncm.call` / `ncm.callRaw` → `window.channel.call`), `window.loadedPlugins`, `plugin` hooks (`onLoad`, `onConfig`, `getConfig`, `setConfig`, storage), and evaluates the plugin source with `AsyncFunction('plugin', 'require', 'betterncm', source)`;
4. runs `onLoad`, calls the returned `onConfig` DOM and reports results through `poc-results.json` / `poc.log`.

No Open Orpheus core file was modified. Only its user plugin directory and plugin-enabled settings row were changed temporarily.

## Result (success)

### Minimal BetterNCM v1 fixture

- `channelPresent=true`, `betterncmInstalled=true`, `sourceEvaluated=true`.
- `plugin.onLoad` called with `this === plugin` and arg === `plugin`; `require('betterncm') === betterncm`.
- `plugin.onConfig` returned a `DIV` with the expected button; programmatic click invoked `ncm.call`.
- `betterncm.ncm.call('os.querySystemFonts')` returned `["success", [253 fonts]]` (same shape as `callRaw`); config get/set round-tripped.
- Full evidence: `results-baseline.json`, `log-baseline.txt`.

### Real BetterNCM v1 plugin: MaterialYouTheme 1.0.4

A local copy of the real plugin (`MaterialYouTheme-v1.0.4.plugin`) also evaluated without window errors and its config hook returned its settings DOM. After ~2s:

- `document.body.className` = `material-you-theme md-dynamic-theme md-dynamic-theme-auto md-light`;
- `#md-token-override` exists, 22 `<style>` elements, `window.mdThemeType === "light"`;
- its wrapping of `channel.call` was observed (`winhelper.updateMenu`), and 40 distinct channel commands were seen in the first 200-record cap;
- no `window.error` / unhandledrejection captured.

Evidence: `results-material-you.json`, `log-material-you.txt`, `screenshot-material-you.png` (Electron `webContents.capturePage`).

## What this proves / what it does not

Proved: a main-realm Open Orpheus plugin can inject a BetterNCM v1-style runtime into the official-resource page, invoke hooks, map `ncm.call` to Open Orpheus's `window.channel.call`, and a real DOM/CSS theme plugin can take effect (Material You 1.0.4).

Not done (still required for a usable compat layer):

- hijack engine (no URL script replacement yet; RNP-style plugins will need it);
- `legacyNativeCmder`, `betterncm_native`, most `betterncm.app`/`fs`/`ncm` APIs and `plugin` event/utility methods;
- visible BetterNCM onConfig host (we verified the returned DOM and button, not a full config UI);
- plugin manager (scan/install/enable/uninstall/update), plugin dependencies, multi-target injection, hot reload;
- ExtraNCM v2 / `ctx.*` (out of scope for this PoC);
- no crash isolation between BetterNCM plugins.

## Files

- `oo-plugin/` — Open Orpheus plugin package (`metadata.json`, `main.mjs`, `bootstrap.js`, fixture zip);
- `fixture-src/` — minimal BetterNCM v1 fixture source;
- `install.cjs` — copies the plugin to `%APPDATA%/open-orpheus/plugins/bnm-compat-poc` and enables it in the settings SQLite DB (backs up DB first);
- `results-*.json`, `log-*.txt`, `screenshot-material-you.png` — evidence;
- `backup/` — pre-test DB / plugin-state backup.

__Current state: PoC artifacts only in ignored `runtime/review/`; the installed Open Orpheus profile should be restored after the experiment.__

## No-hijack breadth follow-up (2026-12-17)

The user pointed out most BetterNCM plugins do not use hijack. Re-tested several real v1 plugins, one at a time, with the same bootstrap (no Open Orpheus core edits):

| Plugin | Result | Evidence |
|---|---|---|
| MaterialYouTheme 1.0.4 | evaluated; onConfig OK; body theme classes + md tokens + 22 styles; no runtime errors | `results-material-you.json` |
| AdvancedPlayBar 1.3.0 | evaluated; onLoad + onConfig; `window.__advancedPlayBar` present; `#apb-style` inserted; style count 10→11; no errors | `results-advanced-playbar.json` |
| NCMCommentFilter 0.2.5 | evaluated; onLoad + onConfig; `NCMCommentFilter` / `NCMCommentFilterApi` globals; `#ncmcf-comment-filter-style`; no errors | `results-ncm-comment-filter.json` |
| TinyNCM 1.0.3 | after adding global `dom` + React `h`/`f` + APP_CONF fallback, evaluates and onConfig renders; style count 12. One unhandled rejection from the known `skin.ls.css` color regex (same plugin-side issue recorded in ExtraNCM COMPATIBILITY) | `results-tinyncm.json` |

Real-world loader issues found and fixed in the PoC: manifests without `slug` need a fallback; inject paths can start with `./`; v1 plugins expect the global `dom()` helper and page `React` / `ReactDOM` globals (both present in the Open Orpheus page); `ncm.getNCMVersion()` is needed and returns 3.1.44.205670; `ncm.openUrl` is used by NCMCommentFilter.

No hijack route was implemented after this correction. Remaining next gaps: broader `ncm`/`app`/`fs` APIs (e.g. `app.getDataPath`, `fs.exists/mkdir/writeFileText` for daily-recommend-history-30; `legacyNativeCmder` for AppleNowPlaying), visible config host, and multi-plugin lifecycle. The current PoC still loads exactly one plugin per run and has no plugin manager.

The Open Orpheus profile was restored after this round: process closed, PoC plugin removed from `plugins`, `plugins.enabled` row deleted, plugin directory empty.

## app/fs bridge + daily-recommend-history-30 (2026-12-17)

Added a preload realm to the Open Orpheus PoC plugin. It exposes `window.__bnmCompatBridge.request(op, args)` via `runtime.mainWorld.expose`; the main realm registers an `ipcMain.handle('bnm-compat:bridge')` handler. Bootstrap `betterncm.fs` now maps to it and `betterncm.app.getDataPath()` returns a Promise with Open Orpheus's userData path (`%APPDATA%/open-orpheus/userdata`). Implemented fs ops: exists, mkdir, writeFileText, readFileText, readDir, remove, rename.

Result with `daily-recommend-history-30 2.2.1`:
- `bridgePresent=true`; fs self-test: exists false → mkdir → write → exists true → read "hello-from-bridge" → remove → exists false.
- plugin source evaluated; `onLoad` and `onConfig` invoked; runtime errors none.
- clicked the plugin's "导出本地记录备份" button from onConfig: it wrote `userdata/daily-history-exports/daily-history-<uid>-2026-12-17.json`; `exportFileExists=true`; JSON parsed with schema=1 and days.
- main log recorded the bridge calls and no bridge errors.

Evidence: `results-daily-history.json`, `log-through-daily-history.txt`, `screenshot-daily-history.png`. Test export directory and PoC install/state were removed afterwards.

## BGEnhanced 0.3.8 + mountFile / openFileDialog / native fs (2026-12-17)

Added:
- extract each .plugin to `fixture/unpacked/<slug>` and set `plugin.pluginPath` to that directory (BGEnhanced reads `${plugin.pluginPath}/index.css`);
- preload `requestSync` using `ipcRenderer.sendSync` → main `ipcMain.on('bnm-compat:bridge-sync')`; bootstrap `window.betterncm_native.fs` (readFileText/exists/readDir/writeFileText/mkdir/remove/rename) calls it synchronously;
- `betterncm.fs.mountFile` → main reads file and returns a `data:<mime>;base64,...` URL;
- `betterncm.app.openFileDialog` → main `dialog.showOpenDialog` (filter extensions parsed; canceled returns empty string);
- source normalization for BGEnhanced: its bundle includes React 18's createElement/createContext paths; using those with page React 16 produced `Minified React error #31` (object with React element keys). Replacing `(0, import_react3.createElement)`, `import_react2.default.createElement` and `import_react.default.createContext` calls with page `window.React.*` made it render.

Result:
- source evaluated; onLoad and onConfig invoked; no window/unhandled errors;
- `document.body.classList.contains('BGEnhanced')` true, `.BGEnhanced-BackgoundDom` exists, style count 11→12;
- native fs sync read of `...\unpacked\active/index.css` returned 7115 chars;
- mountFile self-test returned a data URL (string length 9525);
- onConfig DOM contains BGEnhanced settings skeleton (video/CSS/image etc).
- `app.openFileDialog` is wired but not auto-invoked (native dialog needs a user choice); adding a background not exercised end-to-end.

Evidence: `results-bgenhanced.json`, `log-through-bgenhanced.txt`, `screenshot-bgenhanced.png`. PoC plugin/state restored and app closed after the trial.

## ncm playback + store + seek (2026-12-17)

Added to the bootstrap:
- `findDvaStore()` via React root fiber (`props.store` / `app._store` etc.) and store-backed `ncm.getPlayingSong()`, `ncm.getPlaying()`, `ncm.getPlaybackState()`.
- `ncm.getPlayingProgress()` reads cached `audioplayer.getPlayedTime` via `window.channel.call` (1s polling); `ncm.seek` / play / pause / togglePlay / next / prev / dispatch use the page's dva actions.
- `window.legacyNativeCmder` already exists in the Open Orpheus page (it is not missing as earlier assumed) and its `call('audioplayer.getPlayedTime', {playId}, cb)` returned `{playedAudioTime, playedTime, result:true}`; `_envAdapter.callAdapter` / `appendRegisterCall` exist. No shim was added this round.

Playback fixture result (`playback-poc.plugin`):
- initial: song null, state unknown, progress null.
- `ncm.next()` returned true; after 1.5s: `Futurism` (id 22831843, duration 115.92s), state paused (playingState=1), progress 0.
- `ncm.play()` returned true; state playing, playId present, progress current 66.15s.
- `ncm.seek(30)` returned true; progress ~30.30s after 0.6s, ~31.70s after 1.8s (playing); `ncm.pause()` then state paused and progress frozen.
- no runtime errors.

Evidence: `results-playback.json`, `log-through-playback.txt`, `screenshot-playback.png`. Environment restored afterward.

## AppleNowPlaying 0.6.0 trial (2026-12-18)

No new compatibility API was needed beyond the existing shims (playback/store/legacyNativeCmder were already present).
- source evaluated; onLoad and onConfig invoked; runtimeErrors only the browser's "ResizeObserver loop completed with undelivered notifications."; consoleErrors none.
- The plugin added its launcher button (`#apple-now-playing-launch`); programmatic click opened `#apple-now-playing-page` with class `is-active` and `body.apple-now-playing-replace-native`.
- Screenshot shows the Apple Music-style playing page with album art, Futurism title, progress/slider and controls. The lyric panel displayed "歌词获取失败 / 重试" in this run; not investigated (could be lyric source/network or missing state field).
- Settings DOM from onConfig also rendered.

Evidence: `results-apple-now-playing.json`, `log-through-apple-now-playing.txt`, `screenshot-apple-now-playing.png`. Plugin/state restored afterward.

## Lyric failure diagnosis (2026-12-18)

Same track `Futurism` (22831843):
- `fetch` to `music.163.com/api/song/detail` and `/api/song/lyric/v1` → `TypeError: Failed to fetch`; AMLL gbclstudio/GitHub returned 404; stevexmh mirror Failed to fetch. `securitypolicyviolation` count = 0.
- Same lyric URL with `{mode:'no-cors'}` → opaque success; `music.163.com` has no `Access-Control-Allow-Origin` (including with Origin `orpheus://orpheus`); AMLL 404 hosts do send ACAO. → **CORS**, not CSP.
- Same URL via `window.channel.call('network.fetch', {url, method:'GET', ...})` → HTTP 200, 148-byte JSON: `pureMusic:true`, `lrc.lyric:"[00:05.00]纯音乐，请欣赏\n"`.
- Root cause: AppleNowPlaying 0.6.0 fetches third-party lyric sources directly and is CORS-blocked for NetEase; AMLL has no TTML for this song; the song itself is instrumental (pure music), so even a CORS fix yields "纯音乐" not line lyrics. Not a CSP or store/playback-field problem.
- Possible fix (not implemented): add a fetch fallback over `channel.call('network.fetch')` returning a minimal Response, or wire `betterncm.host.net.fetch`. Then retest with a song that has real lyrics.

Evidence: `results-apple-lyric-diag.json`, `log-through-apple-lyric-diag.txt`.

## Fetch CORS fallback + lyric retest (2026-12-18)

- Added window.fetch CORS fallback via channel network.fetch (returns minimal Response; abort aware) and v1-shaped betterncm.host.net.fetch.
- Fixed URL-object input normalization in the fallback (AppleNowPlaying passes URL objects).
- Futurism now resolves to 纯音乐 (200 via network.fetch) instead of 歌词获取失败.
- Advanced via ncm.next to `Bye Bye Love (Nu Jazz Mix)` (id 22831812): AppleNowPlaying page shows synchronized lyrics + translations; screenshot captured.
- Observed .apple-now-playing-status textContent can stay at "正在加载歌词…" while page innerText and screenshot show actual lyric lines; use innerText/screenshot rather than that node's textContent as the success signal.
- Test ended with ncm.pause(); Open Orpheus closed and profile/plugin state restored.
Evidence: results-apple-lyrics-fixed.json, screenshot-apple-lyrics-fixed.png, log-through-apple-lyrics-fixed.txt.

## Multi-plugin loader and lifecycle (2026-12-18)

- `oo-plugin/main.mjs` scans `fixture/plugins/*.plugin` (filename order) and injects a `plugins[]` array into `oo-plugin/bootstrap-multi.js`; empty dir falls back to `active.plugin`. Duplicate slugs/invalid zips go to `preloadErrors`.
- Per plugin: independent EventTarget `plugin`, logger, config/storage keyed by slug, hooks and `window.loadedPlugins[slug]`. Order: source eval → loadedPlugins → onLoad → onAllPluginsLoaded → await onLoad Promise (≤3s) → onConfig → load event.
- Fixed MaterialYouTheme's pre-existing getter-only `window.loadedPlugins.MaterialYouTheme` alias via `Object.defineProperty`.
- Smoke (3 real + lifecycle probe): loadedPlugins = [MaterialYouTheme, advanced-playbar, ncm-comment-filter, bnm-lifecycle-probe]; styleCount 24; styleIds = [md-token-override, ncmcf-comment-filter-style, apb-style]; body has material-you-theme and apb-active; advancedPlayBar/NCMCommentFilter globals true; all 3 real plugin config DOM returned; runtimeErrors [].
- Lifecycle probe: onUnload + dispose called (cleanups=1), DOM removed, loadedPlugins 4→3. `disablePlugin('ncm-comment-filter')` leaves theme + playbar loaded and persists disabled list to localStorage. Reload is detected by main's `did-finish-load` watcher and re-injected: run2 starts with disabledAtStart=['ncm-comment-filter'], loaded=[MaterialYouTheme, advanced-playbar, bnm-lifecycle-probe]; filter style/global absent; theme/playbar intact. Test clears disabled list; next restart loads all 4 again.
- Limits: filename order only (no requirements/loadAfter); no automatic cleanup tracker; ncm-comment-filter has no onUnload hooks so its DOM/style remains after disable until page reload; no config host UI yet.

Evidence: results-multi-smoke.json, results-multi-lifecycle-run1.json, results-multi-lifecycle-run2.json, screenshot-multi-smoke.png, log-through-multi-lifecycle.txt.
To reproduce lifecycle test, add fixture/lifecycle-test.json: {"unload":["bnm-lifecycle-probe"],"disable":["ncm-comment-filter"],"reload":true}; remove after.

## Config host + enable/disable panel (2026-12-18)

- No Arco Design in the page (window.arco undefined, no arco-* nodes) -> lightweight ARCO-like CSS in config-host.css: #165dff primary, pale sidebar, 4px radius, modal.
- Floating #bnm-compat-open-config opens #bnm-compat-config-modal with the 4-plugin sidebar (name/version/state/toggle), the selected plugin's real onConfig DOM (not a clone), status and reload button; close via X/mask/Esc, reopen via launcher.
- Verified: all three real configs mount (MaterialYou button, .apb-panel, .ncmcf-settings); UI disable NCMCommentFilter removes it from loadedPlugins and persists disabled; UI enable triggers reload (main did-finish-load re-injects), all 4 plugins load again with disabled=[].
- Note: the first UI disable run had one MaterialYouTheme getImageData SecurityError from cross-origin cover tinting (not called by host code); the reload run had 0.
- Limits: reload-based enable; no onConfigChange autosave; no dependency ordering/cleanup tracker.
Evidence: results-config-host.json, screenshot-config-host.png, results-config-host-enable-reload.json, log-through-config-host-enable-reload.txt. ui-test.json is removed after testing.

## onConfig lazy loading + theme alignment (2026-12-18)

- Removed load-time onConfig calls: bootstrap only records onConfigDeclared. The host's async hostSelect calls onConfig when a plugin is selected/opened (before any open all invoked=false, count=0).
- Handles sync/Promise, DOM nodes/Fragments, strings, null, reject; token prevents stale async results. Reopen/re-select re-invokes (MaterialYou count 2 after initial select + click; ncm count 2 after reopen; probe count 0).
- Added Windows config-page clientTheme/colorLuma heuristic: this run light (bg rgb(234,234,238), fg rgba(59,58,59,.8)); overlay data-theme=light and temporary body.ncm-light-theme (removed on close); dark override CSS added but not exercised.
- Re-verified configs (htmlLen 75 / 14247 / 1023) and UI disable/enable→reload→4 loaded. runtimeErrorDetails confirms the repeated MaterialYouTheme getImageData error is wr→Sr→music-corona.min.js (cross-origin cover), not host code; post-reload run has 0.
Evidence: results-config-host-lazy.json, screenshot-config-host-lazy.png, log-through-config-host-lazy.txt, results-config-host-lazy-enable-reload.json.

## Cleanup tracker (2026-12-18)

- Added createCleanupTracker(slug) modeled on Windows cleanup.js: setTimeout/setInterval/requestAnimationFrame, EventTarget.addEventListener, legacyNativeCmder.appendRegisterCall, document.head added nodes via MutationObserver.
- begin/end around source eval, onLoad, onAllPluginsLoaded and lazy onConfig; after onUnload/dispose on unload it runs the tracker and records summary.cleanupBeforeUnload/cleanup.
- Fixed pending-MutationObserver issue: call takeRecords() before disconnect (before: nodes=0/style remained; after: nodes=1/style removed).
- UI disable of NCMCommentFilter without reload: cleanup {timers:38,intervals:1,listeners:13,nodes:1}; styleIds lost ncmcf-comment-filter-style; commentFilterStyle true→false; mdTokenOverride/advancedPlayBar stayed true; log had a single inject run (no reload). JS globals NCMCommentFilter/NCMCommentFilterApi remain (tracker does not remove globals). UI enable→reload restored all 4 and disabled=[].
Evidence: results-cleanup-tracker.json, screenshot-cleanup-tracker.png, log-through-cleanup-tracker.txt.

## Dependency ordering (2026-12-18)

- main sortPluginInputs: requirements + loadAfter = prereq; loadBefore reverses edge; stable topological like Windows plugin-order.js; missing ignored/recorded, cycle remainder kept in original order; loadOrderInfo includes scanned/sorted/cyclic/missing/warnings.
- 11-plugin test (4 base + 7 order fixtures): before→prereq→dependent→after→missing→cycle-a→cycle-b; cyclic and missing warnings present; loadedPlugins and orderProbe eval+load match; runtimeErrors=[].
- 7 order fixtures unstaged from fixture/plugins after test; kept in order-fixtures/ with pack-order-fixtures.cjs.
Evidence: results-dependency-order.json, screenshot-dependency-order.png, log-through-dependency-order.txt.

## 8-plugin regression (2026-12-18)

- Temporarily added BGEnhanced 0.3.8, TinyNCM 1.0.3, daily-recommend-history-30 2.2.1, AppleNowPlaying 0.6.0 to the 3 baseline real plugins + lifecycle probe = 8 loaded.
- Plain run: 8 loaded, all eval true, 6 onLoad (MaterialYouTheme/TinyNCM have none), runtimeErrors=[]; styleCount 30; body has material-you-theme/BGEnhanced/apb-active/apple-now-playing-replace-native; markers all true.
- UI pass: 8 host items; 7 onConfig DOM mount (75/14247/1023/2083/2138/1219/6280); Apple launcher opens #apple-now-playing-page.is-active (screenshot); runtimeErrors are the two known non-blockers (TinyNCM config unhandledrejection, MaterialYou getImageData).
- 8-plugin cleanup: disable ncm-comment-filter -> 7 loaded, styleIds drop ncmcf-comment-filter-style, other markers true; cleanup {timers:52,intervals:1,listeners:13,nodes:1}, no reload. Enable again reloads -> 8 loaded disabled=[].
- Limits: structural/config/page-level checks only; not every feature retested. Extras were unstaged after tests; default fixture back to 4.
Evidence: results-multi-regression-8{,-ui,-cleanup}.json, screenshot-multi-regression-8{,-ui}.png.

## Cleanup boundary probe + known error triage (2026-12-18)

- Temporary cleanup-probe: onLoad adds sync style/listener/timers/rAF/native appendRegisterCall; returns a Promise that after 60ms adds async style + timeout. Unloaded via lifecycle test.
- cleanupBefore=cleanup {timers:2,intervals:1,rafs:1,listeners:1,nativeSubs:1,nodes:1}; sync style removed; async style remained; listener count unchanged after dispatch; interval tick frozen over 300ms; wrapped removeRegisterCall called once (nativeRemove true). Async additions/await-after resources are outside tracker (Windows sync-only semantics).
- TinyNCM error: fetchLog shows orpheus://orpheus/style/res/less/default/css/skin.ls.css -> 404; .match(...).map throws. Not a missing compat field. MaterialYou getImageData: stack wr→Sr→music-corona.min.js (cross-origin cover). Both still unfixed, diagnosed only.
Evidence: results-cleanup-probe-boundary.json, log-through-cleanup-probe-boundary.txt.

## Real-function spot check + PoC wrap (2026-12-18)

8 plugins loaded. BGEnhanced: via config host + CSS background SweetAlert created linear-gradient(45deg,#ff3b30,#34c759); card select -> current=true; DOM gradient computed verified; localStorage backgroundlist restored to null. daily-recommend-history-30: export button -> path daily-history-4940968469-2026-12-18.json, exists=true, file removed. AppleNowPlaying: launcher -> is-active page, 300 chars of actual lyrics, no loading/error text. runtimeErrors only two MaterialYou cover getImageData SecurityErrors.
PoC is wrapped here: viable main-realm BetterNCM v1 compat layer demonstrated; hijack deferred, no installer/manager entry, sync-only cleanup, native Open Orpheus configuration route not used, TinyNCM 404 skin.ls.css and MaterialYou cross-origin error remain documented.
Evidence: results-spotcheck-8.json, screenshot-spotcheck-8.png, log-through-spotcheck-8.txt.

## Hijack Debugger probe (2026-12-18)

- Opt-in probe via fixture/hijack-test.json: attach debugger, Debugger.enable, setBreakpointByUrl app.chunk line0, reload, paused, getScriptSource (5,402,033 chars), append marker, setScriptSource, resume, detach.
- Breakpoint/pause/source worked (scriptId via scriptParsed after reload). Debugger.setScriptSource fails: "setScriptSource functionality no longer available" (V8 live edit disabled). Marker not applied; hijackProbe null; normal injection then loaded 4 plugins with runtimeErrors=[] after resume/detach.
- Conclusion: route E cannot be ported to this build. Remaining untried routes: startup pre-script / webpackJsonp hook / protocol response rewrite.
Evidence: results-hijack-probe.json, log-through-hijack-probe.txt, results-hijack-probe-postinject.json.

## Startup pre-script + webpackJsonp hook probe (2026-12-18)

Page.addScriptToEvaluateOnNewDocument succeeds: startupProbe=1 at readyState=loading; 4 plugins after reload, runtimeErrors=[]. (Releasing the gate at did-finish-load matters: a fixed 2.5s delay caused a repeatable MaterialYou getImageData source-eval failure with only 3 loaded.)
webpackJsonp.push hook saw 32 pushes / 2160 modules, page normal. Wrapping all module factories: hijackModuleWrapped=2043; after load wrappedRemaining=2160=modulesRemaining; page/4 plugins fine; but hijackModuleProbe stayed null (also after wrapping module 0). So insertion/observation works but a behavior-affecting hijack is not yet demonstrated.
Evidence: results-startup-probe.json, results-startup-webpack-hook.json, results-startup-module-wrap.json + state/log files.

## Accessor-based webpackJsonp factory hook (2026-12-18)

Cause of prior null: runtime~app.bundle replaces t.push with d, and d copies moreModules to its module map before calling old push (our wrapper). Fixed by Object.defineProperty(t,'push',{get,set}) intercepting t.push=d, then patching chunk modules BEFORE calling d. captured=true, preRuntimeCount=0, pushCount=12, wrapped=2002, hijackModuleProbe=1701->1856 (last module 583), wrappedRemaining=2160=modulesRemaining, loaded 4, runtimeErrors=[].
The factory-wrap primitive now works. Still missing: v1 hijacks rule format/version/url/actions, real behavior change, dry-run/diagnostics, RNP builtins.
Evidence: results-startup-accessor-hook.json, results-startup-accessor-hook-state.json, log-through-startup-accessor-hook.txt, screenshot-startup-accessor-hook.png.

## Real RNP hijack rule applied + 5-plugin RNP load (2026-12-18)

From RNP 3.0.2 manifest: >=3.1.11 -> orpheus://orpheus/pub/hybrid/vendors replace: sagaEffects.put -> sagaEffects.put, window?.rnpDispatchHook?.(n). Applied one module (1976), delta +29, no error; 1687->1848 module probe; rnpDispatchHook stub called 5 times. Other >=2.10.4 pub/core rule has no match in current payload.
Then loaded RefinedNowPlayingNext 3.0.2 as 5th plugin: loaded 5, bodyClass includes refined-now-playing rnp-system-light, styleCount 38, runtimeErrors/pluginErrors empty.
Still not a rules engine: one manual rule, no version/url filter, no now-playing/lyrics functional check.
Evidence: results-hijack-rule-rnp.json, results-hijack-rule-rnp-5plugin.json + state/log/screenshot.

## Minimal manifest hijacks aggregation (2026-12-18)

collectManifestHijackRules(clientVersion) reads fixture manifests, version-gates them (3.1.44.205670 selects 2 RNP rules), injects JSON into startup; template matches document.currentScript.src URL prefix before from/replace, with per-rule stats. Result: core rule urlSeen=false applied=0; redux-dispatch-hook urlSeen=true fromMatched=1 applied=1 (module 1976, delta 29); 5 plugins loaded incl RNP, styleCount 38, runtimeErrors=[]; probe 1708->1856, wrapped 2009.
Still missing: builtin expansion, wrap-export, negative version test, multi-plugin cases, real now-playing/lyrics check, dry-run/rollback, production manager integration.
Evidence: results-hijack-manifest-rules.json, results-hijack-manifest-rules-state.json, log-through-hijack-manifest-rules.txt, screenshot-hijack-manifest-rules.png.

## builtin: rule expansion test (2026-12-18)

Loaded data/hijack-builtins.json into fixture. Aggregator now expands rule:"builtin:..." to from/to. Synthetic plugin hijack-builtin-probe delegates redux-dispatch-hook (vendors) and lyrics-hook (app.chunk). Result: selected 2, both urlSeen=true/fromMatched=1/applied=1, hijackRuleApplied=2; last builtin-lyrics module 370 delta 235; rnpDispatchHook calls 5; onProcessLyricsCalls 0 (pipeline not triggered); loaded 5 incl synthetic, runtimeErrors=[], styleCount 24.
Evidence: results-hijack-builtins.json, results-hijack-builtins-state.json, log-through-hijack-builtins.txt, screenshot-hijack-builtins.png.

## Four v1 hijack actions (2026-12-18)

Aggregator accepts replace/regex (from/to) and prepend/append (code). regex matches via new RegExp(from,'g') and replace; rules apply sequentially to module factory source. prepend runs at URL-matched chunk push before callback; append via setTimeout(0) after push (approximation of chunk-end).
Synthetic hijack-actions-probe with 4 rules: all urlSeen=true; prepend/append applied=1; regex/replace fromMatched=1 applied=1; hijackRuleApplied=4; hijackActionFlagsEnd all 1; loaded 5; runtimeErrors=[].
Still missing: wrap-export (not v1), negative version test, real RNP UI checks, dry-run/rollback.
Evidence: results-hijack-actions.json, results-hijack-actions-state.json, log-through-hijack-actions.txt, screenshot-hijack-actions.png.

## RNP now-playing functional test + getSucceededHijacks (2026-12-18)

Trigger: click .miniVinylWrapper (RNP capture-phase click), not store dispatch (native vinyl page only). #rnp-view 1057x654, body rnp-lyric-page-open/mq-playing, 55 .rnp-lyrics-line after ncm.play (playingState 2), viewText has Feel the sun light...; screenshot visible.
Missing betterncm.app.getSucceededHijacks caused unhandledrejection and failure notice; implemented returning applied keys from __OO_HIJACK_RULE_STATS__; error gone.
onProcessLyrics calls 0; left-side layout clipped at 1057 width observation.
Evidence: results-hijack-rnp-functional.json, results-hijack-rnp-functional-state.json, log-through-hijack-rnp-functional.txt, screenshot-hijack-rnp-functional.png.

## 9-plugin combo regression + negative version gate (2026-12-18)

Loaded 9 (8 regression + RNP) successfully; selected 2, applied 1, getSucceededHijacks returns RefinedNowPlayingNext::redux-dispatch-hook; no plugin errors. BUT click .miniVinylWrapper opens AppleNowPlaying page instead: its capture handleVinyl() calls open(entry) then stopImmediatePropagation, blocking RNP's Qh; #rnp-view absent. Reordering RNP before Apple still same -> functional conflict between two now-playing replacements, not load failure.
Negative: clientVersion=3.1.10 -> selected 1 (only >=2.10.4 core), >=3.1.11 skipped version-not-match, applied 0, stats urlSeen false; loaded 9.
Evidence: results-mixed-9-apple-first.json, results-mixed-9-rnp-first.json, results-hijack-version-negative.json (+state/log/screenshots).

## Conflict attribution: no-Apple 8-plugin control (2026-12-18)

base4 + BGEnhanced + TinyNCM + daily + RNP (no AppleNowPlaying) = 8 plugins. loaded 8, applied 1, #rnp-view restored after miniVinylWrapper click, 55 lyric lines after ncm.play. So the 9-plugin failure is AppleNowPlaying's handleVinyl capture stopImmediatePropagation on the same mini-bar click. Treat RNP and AppleNowPlaying as mutually exclusive now-playing replacements; no conflict UI in PoC.
Evidence: results-mixed-8-no-apple-rnp.json (+state/log/screenshot).
