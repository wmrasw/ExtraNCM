// Read-only Open Orpheus host provider for the ExtraNCM manager.
//
// This is the first multi-host vertical slice: read the adapter's published
// snapshot files without touching the Open Orpheus install or changing any of
// the ExtraNCM host's existing behavior. Write actions (toggle, reload, install)
// deliberately remain unsupported until a live control channel exists.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const OPEN_ORPHEUS_ADAPTER_ID = 'com.wmrasw.extrancm-openorpheus';

const CAPABILITIES = Object.freeze({
  pluginList: true,
  pluginConfig: false,
  pluginToggle: false,
  pluginInstall: false,
  market: false,
  reload: false,
});

const READ_ONLY_HOST = Object.freeze({
  id: 'open-orpheus',
  name: 'Open Orpheus',
  mode: 'read-only',
  note: '只读接入：读取适配器最近一次 alpha-results 与版本守卫快照；启停、重载、配置写入、安装与市场暂不可用。',
  capabilities: CAPABILITIES,
});

const MAX_ERROR = 700;

function clip(value, max = MAX_ERROR) {
  const s = value == null ? '' : String(value);
  return s.length > max ? s.slice(0, max) + '…' : s;
}

function strList(value) { return Array.isArray(value) ? value.filter((x) => typeof x === 'string' && x) : []; }

function readJsonFile(file) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return null; }
}

function statMtimeMs(file) {
  try { return fs.statSync(file).mtimeMs; } catch { return null; }
}

function isoFromMs(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms)) return null;
  const d = new Date(ms);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

function isoFromValue(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return isoFromMs(value);
  if (typeof value === 'string' && value) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return null;
}

function listPluginFiles(dir) {
  try {
    return fs.readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.plugin$/i.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch { return []; }
}

function tailLines(file, maxLines = 30) {
  try {
    const text = fs.readFileSync(file, 'utf8');
    return text.split(/\r?\n/).filter(Boolean).slice(-maxLines).map((line) => clip(line, 700));
  } catch { return []; }
}

export function resolveOpenOrpheusDataDir({ env = process.env, dataDir } = {}) {
  if (typeof dataDir === 'string' && dataDir.trim()) return path.resolve(dataDir);
  const custom = env && env.OPEN_ORPHEUS_CUSTOM_DATA_DIR;
  if (typeof custom === 'string' && custom.trim()) return path.resolve(custom);
  const appData = (env && env.APPDATA) || path.join(os.homedir(), 'AppData', 'Roaming');
  return path.join(appData, 'open-orpheus');
}

export function openOrpheusPaths({ env = process.env, dataDir } = {}) {
  const root = resolveOpenOrpheusDataDir({ env, dataDir });
  const adapterDir = path.join(root, 'plugins', OPEN_ORPHEUS_ADAPTER_ID);
  return {
    dataDir: root,
    adapterDir,
    userPluginsDir: path.join(root, 'extrancm-openorheus', 'plugins'),
    logFile: path.join(adapterDir, 'alpha.log'),
    resultsFile: path.join(adapterDir, 'alpha-results.json'),
    guardFile: path.join(adapterDir, 'alpha-guard.json'),
    metadataFile: path.join(adapterDir, 'metadata.json'),
  };
}

function pluginErrors(p) {
  const out = [];
  if (typeof p.sourceError === 'string' && p.sourceError) out.push({ kind: 'source', message: clip(p.sourceError) });
  if (typeof p.onLoadError === 'string' && p.onLoadError) out.push({ kind: 'onLoad', message: clip(p.onLoadError) });
  for (const err of Array.isArray(p.onLoadErrors) ? p.onLoadErrors : []) out.push({ kind: 'onLoad', message: clip(err) });
  if (typeof p.onAllLoadedError === 'string' && p.onAllLoadedError) out.push({ kind: 'onAllLoaded', message: clip(p.onAllLoadedError) });
  return out;
}

/** Build the cross-host overview payload. Pure aside from reading `paths`. */
export function readOpenOrpheusOverview({ env = process.env, dataDir, now = Date.now() } = {}) {
  const paths = openOrpheusPaths({ env, dataDir });
  const metadata = readJsonFile(paths.metadataFile);
  const guard = readJsonFile(paths.guardFile);
  const results = readJsonFile(paths.resultsFile);
  const resultMtimeMs = statMtimeMs(paths.resultsFile);
  const pluginFiles = listPluginFiles(paths.userPluginsDir);
  const logTail = tailLines(paths.logFile);

  const dataDirExists = fs.existsSync(paths.dataDir);
  const adapterInstalled = !!(metadata && typeof metadata === 'object');
  let reason = 'ok';
  let message = '';
  if (!dataDirExists) { reason = 'data-dir-missing'; message = '未找到 Open Orpheus 数据目录：' + paths.dataDir; }
  else if (!adapterInstalled) { reason = 'adapter-not-installed'; message = '未找到 ExtraNCM OpenOrpheus 适配器：' + paths.adapterDir; }
  else if (!results || typeof results !== 'object') { reason = 'adapter-results-missing'; message = '适配器已安装，但还读不到 alpha-results.json（请启用适配器并等待主页面注入）。'; }
  const available = reason === 'ok';

  const guardObj = guard && typeof guard === 'object' ? guard : null;
  const guardErrors = Array.isArray(guardObj && guardObj.errors) ? guardObj.errors.map((x) => clip(x, 300)).filter(Boolean) : [];
  const actual = guardObj && guardObj.actual && typeof guardObj.actual === 'object' ? guardObj.actual : {};
  const environment = {
    guardOk: guardObj ? !!guardObj.ok : null,
    guardErrors,
    hostVersion: strList([actual.hostVersion])[0] || '',
    electronVersion: strList([actual.electronVersion])[0] || '',
    clientVersion: strList([actual.clientVersion])[0] || (results && strList([results.clientVersion])[0]) || '',
  };

  const loaded = results ? strList(results.loadedPluginsAfter) : [];
  const loadedSet = new Set(loaded);
  const pluginResults = results && Array.isArray(results.pluginResults) ? results.pluginResults.filter((p) => p && typeof p === 'object') : [];
  const plugins = pluginResults.map((p) => {
    const errors = pluginErrors(p);
    const slug = String(p.slug || p.name || '');
    return {
      slug,
      name: String(p.name || p.slug || slug),
      version: p.version == null ? '' : String(p.version),
      loaded: loadedSet.has(slug),
      sourceEvaluated: !!p.sourceEvaluated,
      errors,
    };
  });
  const seen = new Set(plugins.map((p) => p.slug));
  for (const slug of loaded) if (!seen.has(slug)) plugins.push({ slug, name: slug, version: '', loaded: true, sourceEvaluated: true, errors: [] });

  const runtimeErrors = results ? strList(results.runtimeErrors).map((x) => clip(x)).filter(Boolean) : [];
  const preloadErrors = results ? strList(results.preloadErrors).map((x) => clip(x)).filter(Boolean) : [];
  const sourceErrors = plugins.flatMap((p) => p.errors.map((e) => ({ slug: p.slug, kind: e.kind, message: e.message })));
  const errors = [
    ...guardErrors.map((m) => ({ scope: 'guard', message: m })),
    ...runtimeErrors.map((m) => ({ scope: 'runtime', message: m })),
    ...preloadErrors.map((m) => ({ scope: 'preload', message: m })),
    ...sourceErrors.map((e) => ({ scope: e.kind, slug: e.slug, message: e.message })),
  ];
  const at = results ? isoFromValue(results.startedAt) : null;
  const pluginCount = results && typeof results.pluginCount === 'number' ? results.pluginCount : plugins.length;
  const injection = {
    hasResults: !!results,
    at,
    resultMtime: isoFromMs(resultMtimeMs),
    pluginCount,
    loadedCount: loaded.length,
    loaded,
    loadOrder: results ? strList(results.multiLoadOrder) : [],
    runtimeErrors,
    preloadErrors,
    sourceErrors,
    errorCount: errors.length,
    errors,
  };

  const adapter = {
    id: metadata && metadata.id ? String(metadata.id) : OPEN_ORPHEUS_ADAPTER_ID,
    name: metadata && metadata.name ? String(metadata.name) : 'ExtraNCM OpenOrpheus',
    version: metadata && metadata.version ? String(metadata.version) : '',
    installed: adapterInstalled,
  };

  return {
    ok: true,
    generatedAt: new Date(now).toISOString(),
    host: Object.assign({}, READ_ONLY_HOST),
    available,
    reason,
    message,
    adapter,
    environment,
    injection,
    plugins,
    pluginFiles,
    paths,
    logTail,
  };
}
