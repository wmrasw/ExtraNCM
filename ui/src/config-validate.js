// 配置 schema 前端校验与表单状态（管理器与单测共用，不依赖 React/DOM）
const COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export function isConfigNoticeField(schema) {
  return !!(schema && (schema.format === 'notice' || schema.type === 'notice'));
}

export function isConfigSecretField(schema) {
  return !!(schema && (schema.format === 'password' || schema.secret));
}

// visibleWhen: { field: '<其它字段名>', equals|notEquals|in|truthy }. 未知条件按可见处理，避免隐藏用户配置。
export function isConfigFieldVisible(schema, values, properties) {
  const rule = schema && schema.visibleWhen;
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) return true;
  const field = typeof rule.field === 'string' ? rule.field : '';
  if (!field) return true;
  const target = properties && properties[field];
  const value = values && Object.prototype.hasOwnProperty.call(values, field) ? values[field] : (target ? target.default : undefined);
  if (Object.prototype.hasOwnProperty.call(rule, 'equals')) return value === rule.equals;
  if (Object.prototype.hasOwnProperty.call(rule, 'notEquals')) return value !== rule.notEquals;
  if (Array.isArray(rule.in)) return rule.in.some((x) => x === value);
  if (rule.truthy === true) return !!value;
  return true;
}

export function configFieldKind(schema) {
  if (!schema || typeof schema !== 'object' || isConfigNoticeField(schema)) return 'notice';
  if (schema.format === 'date') return 'date';
  if (schema.format === 'file') return 'file';
  if (schema.format === 'font') return 'font';
  if (schema.type === 'number' || schema.type === 'integer') return schema.format === 'slider' ? 'slider' : 'number';
  if (schema.type === 'boolean') return 'boolean';
  if (schema.format === 'color' && !Array.isArray(schema.enum)) return 'color';
  if (Array.isArray(schema.enum)) return 'select';
  if (isConfigSecretField(schema)) return 'secret';
  if (schema.format === 'textarea') return 'textarea';
  return 'text';
}

export function validateConfigValue(schema, value) {
  if (!schema || typeof schema !== 'object' || isConfigNoticeField(schema)) return null;
  if (value === undefined || value === null || value === '') return schema.required ? '必填' : null;
  if (schema.required && typeof value === 'string' && value.trim() === '') return '必填';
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
  if (schema.format === 'date' && typeof value === 'string') {
    const s = value.trim();
    const m = DATE_RE.exec(s);
    if (!m) return '日期格式应为 YYYY-MM-DD';
    const year = Number(m[1]); const month = Number(m[2]); const day = Number(m[3]);
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return '不是有效日期';
    if (typeof schema.minimum === 'string' && s < schema.minimum) return '不能早于 ' + schema.minimum;
    if (typeof schema.maximum === 'string' && s > schema.maximum) return '不能晚于 ' + schema.maximum;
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

export function validateConfigFields(properties, values) {
  const props = properties && typeof properties === 'object' ? properties : {};
  const out = {};
  Object.keys(props).forEach((name) => {
    const schema = props[name] || {};
    if (isConfigNoticeField(schema) || isConfigSecretField(schema)) return;
    if (!isConfigFieldVisible(schema, values, props)) return;
    const value = values && Object.prototype.hasOwnProperty.call(values, name) ? values[name] : schema.default;
    const error = validateConfigValue(schema, value);
    if (error) out[name] = error;
  });
  return out;
}

// 按 schema 顺序构造可比较的表单快照；notice 字段不参与配置与 dirty 判定。
export function configFormSnapshot(properties, values) {
  const props = properties && typeof properties === 'object' ? properties : {};
  const out = {};
  Object.keys(props).forEach((name) => {
    const schema = props[name] || {};
    if (isConfigNoticeField(schema)) return;
    const value = values && Object.prototype.hasOwnProperty.call(values, name) ? values[name] : schema.default;
    if (value !== undefined) out[name] = value;
  });
  return out;
}

export function isConfigDirty(properties, baseline, values) {
  return JSON.stringify(configFormSnapshot(properties, baseline)) !== JSON.stringify(configFormSnapshot(properties, values));
}

export function toColorPickerValue(value) {
  const s = String(value == null ? '' : value).trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s;
  if (/^#[0-9a-fA-F]{3}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  if (/^#[0-9a-fA-F]{8}$/.test(s)) return s.slice(0, 7);
  if (/^#[0-9a-fA-F]{4}$/.test(s)) return '#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3];
  return '#000000';
}
