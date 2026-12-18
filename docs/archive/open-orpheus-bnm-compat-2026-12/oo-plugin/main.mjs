import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { app, BrowserWindow, ipcMain, dialog } from 'electron';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LOG_FILE = path.join(HERE, 'poc.log');
const RESULTS_FILE = path.join(HERE, 'poc-results.json');
let timer = null;
let injected = false;
let tickCount = 0;
let watchedWc = null;
let injectionRun = 0;
let hijackConfig = null;
let hijackStarted = false;
let hijackBlocking = false;
let hijackPauseSeen = false;
let hijackState = null;
let hijackNoPauseTimer = null;
const BRIDGE_CHANNEL = 'bnm-compat:bridge';
let bridgeRegistered = false;
let bridgeCallCount = 0;
const SYNC_BRIDGE_CHANNEL = 'bnm-compat:bridge-sync';
let syncBridgeListener = null;

function log(...args) {
  const line = new Date().toISOString() + ' ' + args.map((a) => typeof a === 'string' ? a : JSON.stringify(a)).join(' ');
  try { fs.appendFileSync(LOG_FILE, line + '\n'); } catch {}
}

function writeHijackState() { if (!hijackState) return; try { fs.writeFileSync(path.join(HERE, 'poc-hijack.json'), JSON.stringify(hijackState, null, 2)); } catch {} }
function readHijackConfig() { try { const f = path.join(HERE, 'fixture', 'hijack-test.json'); if (fs.existsSync(f)) hijackConfig = JSON.parse(fs.readFileSync(f, 'utf8')); } catch (e) { log('hijack-test parse error', String(e)); } }
function hijackSend(wc, method, params, ms) {
  return Promise.race([
    wc.debugger.sendCommand(method, params),
    new Promise((_, reject) => setTimeout(() => reject(new Error('hijack command timeout: ' + method)), ms || 8000)),
  ]);
}
function noteHijackError(msg) { if (!hijackState) hijackState = {}; hijackState.errors = hijackState.errors || []; hijackState.errors.push(String(msg).slice(0, 1000)); writeHijackState(); log('hijack error', String(msg).slice(0, 800)); }

async function handleHijackPause(wc, params) {
  if (hijackPauseSeen) { try { await wc.debugger.sendCommand('Debugger.resume'); } catch (e) {} return; }
  hijackPauseSeen = true;
  if (hijackNoPauseTimer) { clearTimeout(hijackNoPauseTimer); hijackNoPauseTimer = null; }
  const st = hijackState = hijackState || {};
  st.pausedAt = Date.now(); st.pauseSeen = true;
  let wd = null;
  try {
    const frame = params && params.callFrames && params.callFrames[0] ? params.callFrames[0] : null;
    st.pausedUrl = frame ? String(frame.url || '') : null; st.pauseReason = params && params.reason || null; st.scriptId = frame ? frame.scriptId : null;
    st.pauseInfo = { reason: params && params.reason || null, hitBreakpoints: params && params.hitBreakpoints || null, callFrameCount: params && params.callFrames ? params.callFrames.length : null, frame0: frame ? { scriptId: frame.scriptId || null, url: String(frame.url || '').slice(0, 300), functionName: frame.functionName || null, location: frame.location || null } : null, dataKeys: params && params.data ? Object.keys(params.data) : null };
    if (st.scriptId == null && st.lastParsedScriptId != null) st.scriptId = st.lastParsedScriptId;
    writeHijackState(); log('hijack paused', { url: st.pausedUrl, reason: st.pauseReason, scriptId: st.scriptId, parsed: st.lastParsedScriptId || null, pauseInfo: st.pauseInfo });
    wd = setTimeout(function () { try { wc.debugger.sendCommand('Debugger.resume').catch(function () {}); } catch (e) {} noteHijackError('pause watchdog fired after 15000ms'); }, 15000);
    const src = await hijackSend(wc, 'Debugger.getScriptSource', { scriptId: st.scriptId }, 8000);
    const text = src && src.scriptSource ? src.scriptSource : '';
    st.sourceLength = text.length; st.sourceHead = text.slice(0, 200); writeHijackState();
    const marker = hijackConfig && hijackConfig.marker ? hijackConfig.marker : 'window.__OO_HIJACK_PROBE__ = (window.__OO_HIJACK_PROBE__ || 0) + 1;';
    const insertion = '\n;' + marker + '\n';
    const mapIdx = text.lastIndexOf('//# sourceMappingURL=');
    const patched = mapIdx >= 0 ? text.slice(0, mapIdx) + insertion + text.slice(mapIdx) : text + insertion;
    const setRes = await hijackSend(wc, 'Debugger.setScriptSource', { scriptId: st.scriptId, scriptSource: patched, dryRun: false }, 15000);
    st.setResult = setRes ? JSON.parse(JSON.stringify(setRes)) : null; writeHijackState();
    if (setRes && setRes.status && setRes.status !== 'Ok' && setRes.status !== 'ok') noteHijackError('setScriptSource status: ' + setRes.status);
    if (setRes && setRes.exceptionDetails) noteHijackError('setScriptSource exception: ' + JSON.stringify(setRes.exceptionDetails).slice(0, 500));
    st.applied = !(setRes && setRes.exceptionDetails) && st.applied !== false && (!setRes || !setRes.status || setRes.status === 'Ok' || setRes.status === 'ok');
    st.patchedLength = patched.length;
    await hijackSend(wc, 'Debugger.resume', {}, 5000); st.resumed = true; writeHijackState();
    log('hijack resume', { applied: st.applied, status: st.setResult && st.setResult.status || null });
  } catch (e) { noteHijackError('pause handling: ' + String(e && e.stack || e)); try { await wc.debugger.sendCommand('Debugger.resume'); } catch (e2) {} }
  if (wd) clearTimeout(wd);
  try { wc.debugger.detach(); st.detached = true; writeHijackState(); } catch (e) {}
  hijackBlocking = false;
}

async function startStartupProbe(wc) {
  hijackState = { enabled: true, mode: 'startup', startedAt: Date.now() }; writeHijackState(); log('startup probe start');
  try {
    wc.debugger.attach('1.3'); hijackState.attached = true; writeHijackState();
    await hijackSend(wc, 'Page.enable', {}, 5000); hijackState.pageEnabled = true; writeHijackState();
    let source = hijackConfig.startupSource || "window.__OO_STARTUP_PROBE__ = (window.__OO_STARTUP_PROBE__ || 0) + 1; window.__OO_STARTUP_READYSTATE__ = document.readyState;";
    if (hijackConfig.manifestRules) {
      try {
        const collected = collectManifestHijackRules(hijackConfig.clientVersion || readClientVersion());
        hijackState.manifestRulesSelected = collected.rules.length;
        hijackState.manifestRules = collected.rules.map((r) => ({ key: r.key, id: r.id, plugin: r.plugin, versionRange: r.versionRange, urlPrefix: r.urlPrefix, type: r.type, builtin: r.builtin || null, fromLength: typeof r.from === "string" ? r.from.length : null, toLength: typeof r.to === "string" ? r.to.length : null, codeLength: typeof r.code === "string" ? r.code.length : null }));
        hijackState.manifestSkipped = collected.skipped;
        if (collected.pluginErrors.length) hijackState.manifestPluginErrors = collected.pluginErrors;
        source = source.split("__OO_HIJACK_RULES_JSON__").join(JSON.stringify(collected.rules));
        hijackState.manifestRulesInjected = true; writeHijackState(); log("manifest hijack rules selected", hijackState.manifestRules);
      } catch (eCollect) { noteHijackError("collect manifest rules: " + String(eCollect && eCollect.stack || eCollect)); }
    }
    const res = await hijackSend(wc, 'Page.addScriptToEvaluateOnNewDocument', { source: source }, 5000);
    hijackState.addScriptResult = res ? JSON.parse(JSON.stringify(res)) : null; hijackState.sourceLength = source.length; writeHijackState(); log('startup script added', hijackState.addScriptResult);
    hijackState.reloadAt = Date.now(); writeHijackState();
    wc.reload();
    setTimeout(function () {
      if (hijackBlocking) { log('startup probe gate release'); hijackBlocking = false; }
      try { if (!hijackState.detached) { wc.debugger.detach(); hijackState.detached = true; writeHijackState(); } } catch (e) {}
    }, 2500);
  } catch (e) { noteHijackError('startup start: ' + String(e && e.stack || e)); hijackBlocking = false; try { wc.debugger.detach(); } catch (e2) {} }
}

async function startHijackProbe(wc) {
  if (hijackConfig && hijackConfig.mode === 'startup') return startStartupProbe(wc);
  hijackState = hijackState || {};
  hijackState.startedAt = Date.now(); hijackState.urlRegex = hijackConfig.urlRegex || null; hijackState.enabled = true; writeHijackState();
  log('hijack probe start', { urlRegex: hijackState.urlRegex });
  try {
    wc.debugger.attach('1.3');
    hijackState.attached = true; writeHijackState();
    await hijackSend(wc, 'Debugger.enable', {}, 5000); hijackState.debuggerEnabled = true; writeHijackState();
    const bp = await hijackSend(wc, 'Debugger.setBreakpointByUrl', { urlRegex: hijackConfig.urlRegex, lineNumber: 0, columnNumber: 0 }, 5000);
    hijackState.breakpoint = bp; writeHijackState();
    wc.debugger.on('message', function (_event, method, params) {
      if (method === 'Debugger.scriptParsed') {
        const pu = params && params.url || '';
        try { if (hijackConfig && hijackConfig.urlRegex && pu && new RegExp(hijackConfig.urlRegex).test(pu)) { hijackState.lastParsedScriptId = params.scriptId; hijackState.lastParsedUrl = pu; hijackState.lastParsedAt = Date.now(); writeHijackState(); log('hijack scriptParsed', { scriptId: params.scriptId, url: pu }); } } catch (e) {}
        return;
      }
      if (method === 'Debugger.paused') { handleHijackPause(wc, params || {}).catch(function (e) { noteHijackError('handle pause: ' + String(e && e.stack || e)); }); }
    });
    hijackState.reloadAt = Date.now(); writeHijackState();
    wc.reload();
    hijackNoPauseTimer = setTimeout(function () {
      if (hijackPauseSeen || !hijackBlocking) return;
      noteHijackError('no Debugger.paused within 8000ms after reload');
      try { wc.debugger.detach(); } catch (e) {}
      hijackBlocking = false;
    }, 8000);
  } catch (e) { noteHijackError('start: ' + String(e && e.stack || e)); hijackBlocking = false; }
}


function readZipEntries(buf) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i >= buf.length - 22 - 65535; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP EOCD not found');
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  const out = {};
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error('bad ZIP central header at ' + off);
    const method = buf.readUInt16LE(off + 10);
    const csize = buf.readUInt32LE(off + 20);
    const nlen = buf.readUInt16LE(off + 28);
    const elen = buf.readUInt16LE(off + 30);
    const clen = buf.readUInt16LE(off + 32);
    const lho = buf.readUInt32LE(off + 42);
    const name = buf.toString('utf8', off + 46, off + 46 + nlen);
    const lnlen = buf.readUInt16LE(lho + 26);
    const lelen = buf.readUInt16LE(lho + 28);
    const start = lho + 30 + lnlen + lelen;
    const comp = buf.subarray(start, start + csize);
    let data;
    if (method === 0) data = comp;
    else if (method === 8) data = zlib.inflateRawSync(comp);
    else throw new Error('unsupported ZIP method ' + method + ' for ' + name);
    out[name] = data;
    off += 46 + nlen + elen + clen;
  }
  return out;
}

function readPluginInput(zipPath, index) {
  const entries = readZipEntries(fs.readFileSync(zipPath));
  if (!entries['manifest.json']) throw new Error('manifest.json missing');
  const manifest = JSON.parse(entries['manifest.json'].toString('utf8'));
  if (manifest.manifest_version !== 1) throw new Error('not a BetterNCM manifest v1 package');
  const injects = manifest.injects && manifest.injects.Main;
  const files = Array.isArray(injects) ? injects : (injects ? [injects] : [{ file: 'main.js' }]);
  let file = files[0] && files[0].file ? files[0].file : 'main.js';
  const norm = (x) => String(x).replace(/^\.\//, '').replace(/\\/g, '/');
  if (!entries[file]) { const n = norm(file); const k = Object.keys(entries).find((x) => norm(x) === n); if (k) file = k; }
  if (!entries[file]) throw new Error('inject file missing from zip: ' + file);
  let code = entries[file].toString('utf8');
  code = code.split('(0, import_react3.createElement)').join('window.React.createElement');
  code = code.split('import_react2.default.createElement').join('window.React.createElement');
  code = code.split('import_react.default.createContext').join('window.React.createContext');
  const fallbackSlug = path.basename(zipPath).replace(/\.plugin$/i, '').replace(/^\d+[-_]/, '').replace(/-\d[\w.-]*$/, '') || manifest.name;
  const slug = String(manifest.slug || fallbackSlug || manifest.name || ('plugin-' + index));
  return { index, zipPath, zipName: path.basename(zipPath), slug, name: manifest.name || slug, version: manifest.version, manifest, code, file, entries };
}

function readPluginInputs() {
  const dir = path.join(HERE, 'fixture', 'plugins');
  let zipPaths = [];
  if (fs.existsSync(dir)) zipPaths = fs.readdirSync(dir).filter((f) => /\.plugin$/i.test(f)).sort().map((f) => path.join(dir, f));
  if (!zipPaths.length) {
    const active = path.join(HERE, 'fixture', 'active.plugin');
    const legacy = path.join(HERE, 'fixture', 'bnm-poc.plugin');
    zipPaths = [fs.existsSync(active) ? active : legacy];
  }
  const list = []; const errors = []; const seen = new Map();
  for (let i = 0; i < zipPaths.length; i++) {
    let item = null;
    try { item = readPluginInput(zipPaths[i], i); } catch (e) { errors.push({ zip: path.basename(zipPaths[i]), error: String(e && e.message || e) }); continue; }
    if (seen.has(item.slug)) { errors.push({ zip: item.zipName, error: 'duplicate slug: ' + item.slug + ' (already from ' + seen.get(item.slug) + ')' }); continue; }
    seen.set(item.slug, item.zipName);
    try { item.pluginPath = extractFixture(item.entries, String(i).padStart(2, '0') + '-' + item.slug); } catch (e) { errors.push({ zip: item.zipName, error: 'extract: ' + String(e && e.message || e) }); continue; }
    delete item.entries;
    list.push(item);
  }
  return { list, errors };
}

function extractFixture(entries, slug) {
  const root = path.join(HERE, 'fixture', 'unpacked', String(slug).replace(/[^a-zA-Z0-9._-]/g, '_'));
  fs.rmSync(root, { recursive: true, force: true });
  fs.mkdirSync(root, { recursive: true });
  for (const [name, data] of Object.entries(entries)) {
    const rel = String(name).replace(/\\/g, '/').replace(/^\.\//, '');
    if (!rel || rel.includes('..') || path.isAbsolute(rel)) continue;
    const dest = path.join(root, rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, data);
  }
  return root;
}

function readClientVersion() {
  try {
    const v = JSON.parse(fs.readFileSync(path.join(app.getAppPath(), 'versions.json'), 'utf8'));
    if (v && v.version && v.build) return v.version + '.' + v.build;
  } catch {}
  return '3.1.44.205670';
}

function vparse(v) { return String(v || "").replace(/^v/, "").split(/[.\-+]/).map((x) => parseInt(x, 10) || 0); }
function vcmp(a, b) { const n = Math.max(a.length, b.length); for (let i = 0; i < n; i++) { const d = (a[i] || 0) - (b[i] || 0); if (d) return d; } return 0; }
function versionSatisfies(version, range) {
  let s = String(range || "").trim(); if (!s) return true;
  s = s.replace(/(>=|<=|>|<|==|=|\^|~)\s+/g, "$1");
  const parts = s.split(/\s+/);
  for (const tok of parts) {
    const m = tok.match(/^(>=|<=|>|<|==|=|\^|~)?v?(\d+(?:\.\d+)*)$/);
    if (!m) return false;
    const op = m[1] || "="; const a = vparse(version); const b = vparse(m[2]); const c = vcmp(a, b);
    if (op === ">=") { if (!(c >= 0)) return false; } else if (op === "<=") { if (!(c <= 0)) return false; } else if (op === ">") { if (!(c > 0)) return false; } else if (op === "<") { if (!(c < 0)) return false; } else if (op === "=" || op === "==") { if (c !== 0) return false; } else if (op === "^") { if (c < 0 || a[0] !== b[0]) return false; } else if (op === "~") { if (c < 0 || a[0] !== b[0] || (a[1] || 0) !== (b[1] || 0)) return false; } else return false;
  }
  return true;
}
function loadHijackBuiltins() {
  const candidates = [path.join(HERE, "fixture", "hijack-builtins.json"), path.join(HERE, "hijack-builtins.json"), path.join(HERE, "..", "..", "..", "..", "data", "hijack-builtins.json")];
  for (const f of candidates) { try { if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) {} }
  return {};
}
function collectManifestHijackRules(clientVersion) {
  const agg = readPluginInputs(); const rules = []; const skipped = []; const builtins = loadHijackBuiltins();
  for (const plugin of agg.list) {
    const h = plugin.manifest && plugin.manifest.hijacks;
    if (!h || typeof h !== "object") continue;
    for (const [range, urlMap] of Object.entries(h)) {
      if (!versionSatisfies(clientVersion, range)) { skipped.push({ plugin: plugin.slug, range, reason: "version-not-match" }); continue; }
      if (!urlMap || typeof urlMap !== "object") continue;
      for (const [prefix, rule] of Object.entries(urlMap)) {
        if (!rule || typeof rule !== "object") continue;
        let type = String(rule.type || "replace");
        let from = rule.from; let to = rule.to; let builtinName = null;
        const br = rule.rule || rule.builtin || null;
        if (typeof br === "string" && br.indexOf("builtin:") === 0) { builtinName = br; const b = builtins[br]; if (!b) { skipped.push({ plugin: plugin.slug, range, prefix, id: rule.id || null, reason: "missing-builtin:" + br }); continue; } type = String(b.type || "replace"); from = b.from; to = b.to; }
        let code = null;
        if (type === "replace" || type === "regex") {
          if (typeof from !== "string" || !from || typeof to !== "string") { skipped.push({ plugin: plugin.slug, range, prefix, id: rule.id || null, reason: "invalid-" + type }); continue; }
        } else if (type === "prepend" || type === "append") {
          code = rule.code; if (typeof code !== "string" || !code) { skipped.push({ plugin: plugin.slug, range, prefix, id: rule.id || null, reason: "missing-code" }); continue; }
          from = null; to = null;
        } else { skipped.push({ plugin: plugin.slug, range, prefix, id: rule.id || null, reason: "unsupported:" + type }); continue; }
        const key = plugin.slug + "::" + (rule.id || builtinName || (prefix + "::" + rules.length));
        rules.push({ key, id: rule.id || builtinName || null, builtin: builtinName, plugin: plugin.slug, versionRange: range, urlPrefix: prefix, type, from, to, code });
      }
    }
  }
  return { rules, skipped, pluginErrors: agg.errors || [] };
}
function stringList(value) { return Array.isArray(value) ? value.filter((x) => typeof x === 'string' && x) : []; }

function sortPluginInputs(list) {
  const items = (Array.isArray(list) ? list : []).filter((p) => p && p.slug);
  const index = new Map(); items.forEach((p, i) => { if (!index.has(p.slug)) index.set(p.slug, i); });
  const prereqs = new Map(); items.forEach((p) => prereqs.set(p.slug, new Set()));
  const missing = new Set();
  function addPrereq(slug, dep) { if (!slug || !dep || slug === dep) return; if (!prereqs.has(dep)) { missing.add(dep); return; } prereqs.get(slug).add(dep); }
  items.forEach((p) => {
    const m = p.manifest || {};
    stringList(m.loadAfter).concat(stringList(m.requirements)).forEach((dep) => addPrereq(p.slug, dep));
    stringList(m.loadBefore).forEach((target) => addPrereq(target, p.slug));
  });
  const remaining = items.slice(); const done = new Set(); const result = []; let cyclic = [];
  while (remaining.length) {
    let pick = -1;
    for (let i = 0; i < remaining.length; i++) {
      const p = remaining[i];
      const pending = Array.from(prereqs.get(p.slug) || []).filter((dep) => !done.has(dep));
      if (pending.length === 0) { pick = i; break; }
    }
    if (pick < 0) { cyclic = remaining.map((p) => p.slug); remaining.forEach((p) => result.push(p)); break; }
    const p = remaining.splice(pick, 1)[0]; done.add(p.slug); result.push(p);
  }
  const warnings = [];
  if (cyclic.length) warnings.push({ kind: 'cycle', slugs: cyclic.slice() });
  if (missing.size) warnings.push({ kind: 'missing', slugs: Array.from(missing) });
  return { order: result, cyclic, missing: Array.from(missing), warnings, scanned: items.map((p) => p.slug), sorted: result.map((p) => p.slug) };
}

function readBootstrap() {
  const loaded = readPluginInputs();
  if (!loaded.list.length) throw new Error('no valid plugin in fixture/plugins: ' + JSON.stringify(loaded.errors));
  const bootstrap = fs.readFileSync(path.join(HERE, 'bootstrap-multi.js'), 'utf8');
  const orderInfo = sortPluginInputs(loaded.list);
  const sortedPlugins = orderInfo.order;
  const first = sortedPlugins[0];
  let lifecycleTest = null;
  try { const lf = path.join(HERE, 'fixture', 'lifecycle-test.json'); if (fs.existsSync(lf)) lifecycleTest = JSON.parse(fs.readFileSync(lf, 'utf8')); } catch (e) { log('lifecycle-test parse error', String(e)); }
  let uiTest = null;
  try { const uf = path.join(HERE, 'fixture', 'ui-test.json'); if (fs.existsSync(uf)) uiTest = JSON.parse(fs.readFileSync(uf, 'utf8')); } catch (e) { log('ui-test parse error', String(e)); }
  let configHostCss = '';
  try { configHostCss = fs.readFileSync(path.join(HERE, 'config-host.css'), 'utf8'); } catch (e) { log('config-host.css read error', String(e)); }
  const input = {
    clientVersion: readClientVersion(),
    dataPath: app.getPath('userData'),
    pluginPath: first.pluginPath,
    plugins: sortedPlugins,
    loadErrors: loaded.errors,
    loadOrderInfo: { scanned: orderInfo.scanned, sorted: orderInfo.sorted, cyclic: orderInfo.cyclic, missing: orderInfo.missing, warnings: orderInfo.warnings },
    lifecycleTest: lifecycleTest,
    uiTest: uiTest,
    configHostCss: configHostCss,
  };
  log('plugin inputs', { count: sortedPlugins.length, plugins: sortedPlugins.map((p) => ({ slug: p.slug, version: p.version, zip: p.zipName })), scanned: orderInfo.scanned, sorted: orderInfo.sorted, errors: loaded.errors, orderWarnings: orderInfo.warnings });
  return bootstrap.split('__BNM_POC_INPUT__').join(JSON.stringify(input));
}

function bridgePath(value) {
  if (typeof value !== 'string' || !value.trim()) throw new Error('invalid fs path');
  return value;
}

async function handleBridge(_event, payload) {
  const op = payload && typeof payload.op === 'string' ? payload.op : '';
  const args = payload && Array.isArray(payload.args) ? payload.args : [];
  bridgeCallCount++;
  if (op === 'exists') return fs.existsSync(bridgePath(args[0]));
  if (op === 'mkdir') { await fs.promises.mkdir(bridgePath(args[0]), { recursive: true }); return true; }
  if (op === 'writeFileText') { await fs.promises.writeFile(bridgePath(args[0]), args[1] == null ? '' : String(args[1]), 'utf8'); return true; }
  if (op === 'readFileText') return fs.promises.readFile(bridgePath(args[0]), 'utf8');
  if (op === 'readDir') {
    const dir = bridgePath(args[0]);
    const entries = await fs.promises.readdir(dir, { withFileTypes: true });
    const out = [];
    for (const e of entries) { let st = null; try { st = await fs.promises.stat(path.join(dir, e.name)); } catch {} out.push({ name: e.name, dir: e.isDirectory(), mtimeMs: st ? st.mtimeMs : null, size: st ? st.size : null }); }
    return out;
  }
  if (op === 'remove') { await fs.promises.rm(bridgePath(args[0]), { recursive: true, force: true }); return true; }
  if (op === 'rename') { await fs.promises.rename(bridgePath(args[0]), bridgePath(args[1])); return true; }
  if (op === 'mountFile') {
    const p = bridgePath(args[0]);
    const data = await fs.promises.readFile(p);
    const ext = path.extname(p).toLowerCase();
    const mimes = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.mp4': 'video/mp4', '.webm': 'video/webm' };
    return 'data:' + (mimes[ext] || 'application/octet-stream') + ';base64,' + data.toString('base64');
  }
  if (op === 'openFileDialog') {
    const filterArg = String(args[0] || '');
    const initial = String(args[1] || '');
    const exts = filterArg.split(/[\0,;\s]+/).map((s) => s.replace(/^\./, '')).filter(Boolean);
    const options = { properties: ['openFile'] };
    if (exts.length) options.filters = [{ name: 'Files', extensions: exts }];
    if (initial && initial !== './' && initial !== '.' && fs.existsSync(initial)) options.defaultPath = initial;
    const win = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];
    const res = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
    return res.canceled ? '' : (res.filePaths && res.filePaths[0] || '');
  }
  throw new Error('unknown bridge op: ' + op);
}

function handleSyncBridge(event, payload) {
  try {
    const op = payload && typeof payload.op === 'string' ? payload.op : '';
    const args = payload && Array.isArray(payload.args) ? payload.args : [];
    if (op === 'exists') event.returnValue = { ok: true, value: fs.existsSync(bridgePath(args[0])) };
    else if (op === 'readFileText') { const t = fs.readFileSync(bridgePath(args[0]), 'utf8'); log('bridge sync', { op, length: t.length }); event.returnValue = { ok: true, value: t }; }
    else if (op === 'readDir') { event.returnValue = { ok: true, value: fs.readdirSync(bridgePath(args[0]), { withFileTypes: true }).map((e) => { let st = null; try { st = fs.statSync(path.join(bridgePath(args[0]), e.name)); } catch {} return { name: e.name, dir: e.isDirectory(), mtimeMs: st ? st.mtimeMs : null, size: st ? st.size : null }; }) }; }
    else if (op === 'writeFileText') { fs.writeFileSync(bridgePath(args[0]), args[1] == null ? '' : String(args[1]), 'utf8'); event.returnValue = { ok: true, value: true }; }
    else if (op === 'mkdir') { fs.mkdirSync(bridgePath(args[0]), { recursive: true }); event.returnValue = { ok: true, value: true }; }
    else if (op === 'remove') { fs.rmSync(bridgePath(args[0]), { recursive: true, force: true }); event.returnValue = { ok: true, value: true }; }
    else if (op === 'rename') { fs.renameSync(bridgePath(args[0]), bridgePath(args[1])); event.returnValue = { ok: true, value: true }; }
    else throw new Error('unknown sync bridge op: ' + op);
    if (op !== 'readFileText' && op !== 'exists') log('bridge sync', { op, ok: true });
  } catch (e) { log('bridge sync error', { op: payload && payload.op, error: String(e && e.stack || e) }); event.returnValue = { ok: false, error: String(e && e.message || e) }; }
}

function registerBridge() {
  if (bridgeRegistered) return;
  ipcMain.handle(BRIDGE_CHANNEL, async (event, payload) => {
    try { const result = await handleBridge(event, payload); log('bridge ok', { op: payload && payload.op, result: typeof result === 'string' ? result.slice(0, 160) : result }); return result; }
    catch (e) { log('bridge error', { op: payload && payload.op, error: String(e && e.stack || e) }); throw e; }
  });
  syncBridgeListener = (event, payload) => handleSyncBridge(event, payload);
  ipcMain.on(SYNC_BRIDGE_CHANNEL, syncBridgeListener);
  bridgeRegistered = true;
  log('bridge handler registered');
}

function unregisterBridge() { if (!bridgeRegistered) return; try { ipcMain.removeHandler(BRIDGE_CHANNEL); } catch {} if (syncBridgeListener) { try { ipcMain.removeListener(SYNC_BRIDGE_CHANNEL, syncBridgeListener); } catch {} syncBridgeListener = null; } bridgeRegistered = false; }

function findMainWebContents() {
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue;
    const wc = win.webContents;
    let url = '';
    try { url = wc.getURL(); } catch {}
    if (url.includes('orpheus://orpheus/pub/app.html')) return wc;
  }
  return null;
}

function watchForReload(wc) {
  if (watchedWc === wc) return;
  watchedWc = wc;
  try {
    wc.on('did-finish-load', () => {
      if (!injected) {
        if (hijackBlocking && hijackConfig && hijackConfig.mode === 'startup') {
          log('startup reload finished; releasing gate');
          hijackBlocking = false;
          try { wc.debugger.detach(); hijackState.detached = true; writeHijackState(); } catch (e) {}
          setTimeout(tick, 200);
        }
        return;
      }
      log('main page reload detected', { url: (() => { try { return wc.getURL(); } catch { return ''; } })() });
      injected = false;
      tickCount = 0;
      if (!timer) timer = setInterval(tick, 500);
      setTimeout(tick, 300);
    });
  } catch (e) { log('watch reload error', String(e)); }
}

function tick() {
  if (injected) return;
  tickCount++;
  let wc = null;
  try { wc = findMainWebContents(); } catch (e) { log('tick find error', String(e)); return; }
  if (!wc) {
    if (tickCount <= 4 || tickCount % 20 === 0) log('waiting for main window', { tickCount, windows: BrowserWindow.getAllWindows().map((w) => { try { return { url: w.webContents.getURL(), loading: w.webContents.isLoading() }; } catch { return null; } }) });
    return;
  }
  watchForReload(wc);
  let loading = true;
  try { loading = wc.isLoading(); } catch {}
  if (loading) { if (tickCount <= 8 || tickCount % 20 === 0) log('main window still loading', { tickCount }); return; }
  if (hijackConfig && hijackConfig.enabled) {
    if (!hijackStarted) { hijackStarted = true; hijackBlocking = true; startHijackProbe(wc).catch(function (e) { noteHijackError('start promise: ' + String(e && e.stack || e)); hijackBlocking = false; }); return; }
    if (hijackBlocking) return;
  }
  if (injected) return;
  injected = true;
  if (timer) { clearInterval(timer); timer = null; }
  let script;
  try { script = readBootstrap(); } catch (e) { log('read fixture/bootstrap failed', String(e && e.stack || e)); return; }
  const run = ++injectionRun;
  log('inject start', { run, url: wc.getURL(), scriptLength: script.length });
  Promise.resolve().then(() => wc.executeJavaScript(script, true)).then((returned) => {
    let results = returned;
    if (typeof returned === 'string') { try { results = JSON.parse(returned); } catch {} }
    try {
      const json = JSON.stringify(results, null, 2);
      fs.writeFileSync(RESULTS_FILE, json, 'utf8');
      fs.writeFileSync(path.join(HERE, 'poc-results-run' + run + '.json'), json, 'utf8');
      log('results written', { run, file: 'poc-results-run' + run + '.json' });
    } catch {}
    log('injection resolved', { run, returnedType: typeof returned, sample: typeof returned === 'string' ? returned.slice(0, 1200) : returned });
    if (results && typeof results === 'object') {
      if (Array.isArray(results.pluginResults)) log('multi summary', { pluginCount: results.pluginCount, loadedPlugins: results.loadedPluginsAfter, loadOrder: results.multiLoadOrder, lifecycle: results.lifecycleTest ? Object.keys(results.lifecycleTest) : null, reload: results.lifecycleTest ? results.lifecycleTest.reload : null, postReload: results.lifecycleTest ? results.lifecycleTest.postReload : null, runtimeErrors: results.runtimeErrors, fatal: results.fatal });
      log('summary', { onLoadCalled: results.onLoadCalled, onConfigInvoked: results.onConfigInvoked, ncmCallOk: results.ncmCallOk, callRaw: results.callRaw, call: results.call, configHtml: results.configHtml, sourceError: results.sourceError, fatal: results.fatal });
    }
    setTimeout(() => { try { Promise.resolve(wc.capturePage()).then((img) => { const png = img.toPNG(); const out = path.join(HERE, 'poc-screen.png'); fs.writeFileSync(out, png); log('screenshot saved', { bytes: png.length, size: img.getSize() }); }).catch((e) => log('screenshot error', String(e && e.stack || e))); } catch (e) { log('screenshot call error', String(e)); } }, 2500);
  }).catch((e) => { log('injection error', String(e && e.stack || e)); });
}

export async function activate(runtime) {
  registerBridge();
  log('activate', { pid: process.pid, app: app.getVersion(), electron: process.versions.electron, windows: BrowserWindow.getAllWindows().length });
  readHijackConfig();
  if (hijackConfig && hijackConfig.enabled) { hijackState = { enabled: true, mode: hijackConfig.mode || 'debugger', urlRegex: hijackConfig.urlRegex || null, startedAt: null }; writeHijackState(); }
  tick();
  timer = setInterval(tick, 500);
}

export function deactivate() {
  if (timer) { clearInterval(timer); timer = null; }
  unregisterBridge();
  log('deactivate');
}
