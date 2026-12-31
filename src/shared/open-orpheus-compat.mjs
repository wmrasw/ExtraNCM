// Open Orpheus 适配器兼容性判断：供管理器在安装/展示 v2 插件时提示或拦截。
// 适配器版本 -> 支持的权限/ExtraNCM v2 基线，来自本仓 Open Orpheus 适配器各版本的 host-services/manifest。
import { compareVersions, parseVersion, satisfies } from './semver.mjs';

// 0.2.0 起支持的基础 host 权限；audio.* 为 0.2.5 新增（0.3.0 保持同一能力与 v2 基线）。
export const OPEN_ORPHEUS_PERMISSION_MIN_VERSION = Object.freeze({
  files: '0.2.0',
  'net.fetch': '0.2.0',
  'local.net': '0.2.0',
  secrets: '0.2.0',
  'process.spawn': '0.2.0',
  'helper.overlay': '0.2.0',
  'audio.fft': '0.2.5',
  'audio.stream': '0.2.5',
});

// 已在主仓权限模型/适配器 validator 中定义、但 Open Orpheus 适配器从未放行的权限。
export const OPEN_ORPHEUS_UNSUPPORTED_PERMISSIONS = Object.freeze(['market.sources', 'client.launch', 'client.hijack', 'exec']);

// 适配器版本 -> 其 v2 loader 接受的 ExtraNCM 兼容基线（V2_EXTRA_BASELINE）。
const BASELINE_RANGES = [
  { min: '0.2.0', max: '0.2.3', baseline: '1.1.34' },
  { min: '0.2.4', max: '0.2.4', baseline: '1.1.44' },
  { min: '0.2.5', max: '0.2.5', baseline: '1.1.45' },
  { min: '0.3.0', max: '0.3.0', baseline: '1.1.45' },
];

export function normalizeOpenOrpheusEngineRange(range) {
  return String(range == null ? '' : range).trim().split(/\s+/).map(function (part) {
    const m = part.match(/^(\^|~|>=|<=|>|<|=)?(\d+)(?:\.(\d+))?$/);
    if (!m) return part;
    return (m[1] || '=') + m[2] + '.' + (m[3] || '0') + '.0';
  }).join(' ');
}

export function openOrpheusAdapterBaseline(adapterVersion) {
  const v = String(adapterVersion == null ? '' : adapterVersion).trim();
  if (!parseVersion(v)) return null;
  for (const row of BASELINE_RANGES) {
    if (compareVersions(v, row.min) >= 0 && compareVersions(v, row.max) <= 0) return row.baseline;
  }
  return null;
}

function compatInput(input) {
  const src = input && typeof input === 'object' ? input : {};
  const manifest = src.manifest && typeof src.manifest === 'object' ? src.manifest : null;
  const manifestVersion = Number(src.manifestVersion != null ? src.manifestVersion : (manifest && manifest.manifest_version)) || 1;
  const permissions = Array.isArray(src.permissions) ? src.permissions : (manifest && Array.isArray(manifest.permissions) ? manifest.permissions : []);
  const engines = src.engines && typeof src.engines === 'object' ? src.engines : (manifest && manifest.engines && typeof manifest.engines === 'object' ? manifest.engines : null);
  return { adapterVersion: String(src.adapterVersion == null ? '' : src.adapterVersion).trim(), manifestVersion, permissions, engines };
}

/**
 * 检查一个 v2 插件是否能在当前版本的 Open Orpheus 兼容层加载。
 * 只检查管理器已知的权限/引擎约束；适配器版本未知/过旧（alpha）或引擎基线未知（未来版本）时不做版本判定。
 * 返回 { adapterVersion, checked, baseline, ok, issues, messages }。
 */
export function describeOpenOrpheusPluginCompat(input) {
  const { adapterVersion, manifestVersion, permissions, engines } = compatInput(input);
  const adapter = parseVersion(adapterVersion);
  const base = { adapterVersion, manifestVersion, checked: false, baseline: null, ok: true, issues: [], messages: [] };
  if (!adapter || manifestVersion !== 2) return base;
  if (compareVersions(adapter, '0.2.0') < 0) return base;
  const issues = [];
  const seen = new Set();
  for (const raw of permissions) {
    const permission = String(raw == null ? '' : raw).trim();
    if (!permission || permission === 'storage' || seen.has(permission)) continue;
    seen.add(permission);
    if (OPEN_ORPHEUS_UNSUPPORTED_PERMISSIONS.indexOf(permission) >= 0) {
      issues.push({ kind: 'permission', permission, message: '权限 ' + permission + ' 暂不被 Open Orpheus 兼容层支持' });
      continue;
    }
    const min = OPEN_ORPHEUS_PERMISSION_MIN_VERSION[permission];
    if (!min) continue;
    if (compareVersions(adapter, min) < 0) {
      issues.push({ kind: 'permission', permission, requiredAdapterVersion: min, message: '权限 ' + permission + ' 需要兼容层 ' + min + '+（当前 ' + adapterVersion + '）' });
    }
  }
  const baseline = openOrpheusAdapterBaseline(adapterVersion);
  if (engines && baseline) {
    if (engines.extrancm != null && String(engines.extrancm).trim()) {
      const range = normalizeOpenOrpheusEngineRange(engines.extrancm);
      let satisfied = true;
      try { satisfied = satisfies(baseline, range); } catch { satisfied = true; }
      if (!satisfied) issues.push({ kind: 'engine', engine: 'extrancm', required: String(engines.extrancm), baseline, message: '插件要求 ExtraNCM ' + engines.extrancm + '，当前兼容层 ' + adapterVersion + ' 的 v2 基线为 ' + baseline });
    }
    if (engines.api != null && String(engines.api).trim()) {
      const range = normalizeOpenOrpheusEngineRange(engines.api);
      let satisfied = true;
      try { satisfied = satisfies('2.0.0', range); } catch { satisfied = true; }
      if (!satisfied) issues.push({ kind: 'engine', engine: 'api', required: String(engines.api), baseline: '2.0.0', message: '插件要求 v2 API ' + engines.api + '，当前兼容层仅支持 2.0' });
    }
  }
  return { adapterVersion, manifestVersion, checked: true, baseline, ok: issues.length === 0, issues, messages: issues.map(function (x) { return x.message; }) };
}
