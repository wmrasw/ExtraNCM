// v2 client.launch：白名单启动参数。插件不直接启动/杀客户端。
export const LAUNCH_FLAG_SCALE = '--force-device-scale-factor';

export function isAllowedLaunchArg(value) {
  const s = String(value || '').trim();
  if (!s || s.length > 120 || /[\r\n\0]/.test(s)) return false;
  const m = s.match(/^--force-device-scale-factor=(\d+(?:\.\d+)?)$/);
  if (!m) return false;
  const n = Number(m[1]);
  return Number.isFinite(n) && n >= 0.5 && n <= 3;
}

export function normalizeLaunchArgs(value) {
  if (!Array.isArray(value)) return [];
  const out = [];
  for (const item of value) {
    const s = String(item || '').trim();
    if (!isAllowedLaunchArg(s)) continue;
    if (out.indexOf(s) < 0) out.push(s);
    if (out.length >= 8) break;
  }
  return out;
}

export function validateLaunchArgs(value, permissions) {
  const errors = [];
  if (value == null) return errors;
  if (!Array.isArray(value)) { errors.push('client.launchArgs 必须是数组'); return errors; }
  if (value.length > 8) errors.push('client.launchArgs 最多 8 项');
  for (const item of value) {
    if (typeof item !== 'string' || !item) errors.push('client.launchArgs 只能是非空字符串');
    else if (!isAllowedLaunchArg(item)) errors.push('不允许的启动参数: ' + item);
  }
  if (value.length && (!Array.isArray(permissions) || permissions.indexOf('client.launch') < 0)) errors.push('client.launchArgs 需要声明 client.launch 权限');
  return errors;
}

export function argKey(value) {
  const s = String(value || '');
  const i = s.indexOf('=');
  return i < 0 ? s : s.slice(0, i);
}
