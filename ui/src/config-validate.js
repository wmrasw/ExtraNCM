// 配置 schema 前端校验（管理器与单测共用，不依赖 React/DOM）
const COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

export function validateConfigValue(schema, value) {
  if (!schema || typeof schema !== 'object') return null;
  if (value === undefined || value === null || value === '') return null;
  if (schema.type === 'number' || schema.type === 'integer') {
    const n = Number(value);
    if (!Number.isFinite(n)) return '必须是数字';
    if (schema.type === 'integer' && !Number.isInteger(n)) return '必须是整数';
    if (typeof schema.minimum === 'number' && n < schema.minimum) return '不能小于 ' + schema.minimum;
    if (typeof schema.maximum === 'number' && n > schema.maximum) return '不能大于 ' + schema.maximum;
    if (typeof schema.multipleOf === 'number' && schema.multipleOf > 0) {
      const q = n / schema.multipleOf;
      if (Math.abs(q - Math.round(q)) > 1e-9) return '必须是 ' + schema.multipleOf + ' 的倍数';
    }
  }
  if (typeof value === 'string' && schema.pattern) {
    try {
      if (!new RegExp(schema.pattern).test(value)) return '格式不符合 ' + schema.pattern;
    } catch (e) {}
  }
  if (schema.format === 'color' && typeof value === 'string' && !COLOR_RE.test(value.trim())) {
    return '必须是十六进制颜色（如 #7c9cff / #abc）';
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((x) => x === value)) return '必须是可选值之一';
  return null;
}

export function toColorPickerValue(value) {
  const s = String(value == null ? '' : value).trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  if (/^#[0-9a-fA-F]{8}$/.test(s)) return s.slice(0, 7);
  if (/^#[0-9a-fA-F]{4}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return '#000000';
}
