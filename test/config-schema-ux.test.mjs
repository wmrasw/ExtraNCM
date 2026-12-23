import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  configFieldKind, isConfigNoticeField, isConfigSecretField, validateConfigValue,
  validateConfigFields, configFormSnapshot, isConfigDirty
} from '../ui/src/config-validate.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

test('config-validate: date 与 required 校验', () => {
  const date = { type: 'string', format: 'date' };
  assert.equal(validateConfigValue(date, '2026-12-22'), null);
  assert.match(validateConfigValue(date, '2026-02-30'), /有效日期/);
  assert.match(validateConfigValue(date, '2026/12/22'), /YYYY-MM-DD/);
  assert.match(validateConfigValue({ type: 'string', required: true }, ''), /必填/);
  assert.match(validateConfigValue({ type: 'string', required: true }, '   '), /必填/);
  assert.equal(validateConfigValue({ type: 'string' }, ''), null);
  assert.match(validateConfigValue({ ...date, minimum: '2026-01-01' }, '2025-12-31'), /不能早于/);
  assert.match(validateConfigValue({ ...date, maximum: '2026-12-31' }, '2027-01-01'), /不能晚于/);
});

test('config-validate: 新控件类型、notice 与字段级错误', () => {
  const props = {
    notice: { format: 'notice', title: '提示', description: '说明' },
    date: { type: 'string', format: 'date' },
    file: { type: 'string', format: 'file', accept: ['image/*'] },
    slider: { type: 'integer', format: 'slider', minimum: 0, maximum: 10 },
    secret: { type: 'string', format: 'password', secret: true, required: true },
    requiredText: { type: 'string', required: true }
  };
  assert.equal(isConfigNoticeField(props.notice), true);
  assert.equal(isConfigSecretField(props.secret), true);
  assert.equal(configFieldKind(props.date), 'date');
  assert.equal(configFieldKind(props.file), 'file');
  assert.equal(configFieldKind(props.slider), 'slider');
  assert.equal(configFieldKind(props.notice), 'notice');
  assert.deepEqual(
    validateConfigFields(props, { date: '2026-02-30', slider: 20, requiredText: '' }),
    { date: '不是有效日期', slider: '不能大于 10', requiredText: '必填' }
  );
  assert.deepEqual(validateConfigFields(props, { date: '2026-02-28', slider: 10, requiredText: 'ok', secret: '' }), {});
});

test('config-dirty: 默认值、新字段与 notice 不参与保存前快照比较', () => {
  const props = {
    enabled: { type: 'boolean', default: true },
    name: { type: 'string', default: '默认' },
    n: { type: 'integer' },
    secret: { type: 'string', format: 'password', secret: true },
    notice: { format: 'notice', title: '提示' }
  };
  assert.equal(isConfigDirty(props, { enabled: true, name: '默认' }, { enabled: true }), false);
  assert.equal(isConfigDirty(props, { enabled: true, name: '默认' }, { enabled: true, n: 2 }), true);
  assert.equal(isConfigDirty(props, { enabled: true, name: '默认' }, { enabled: true, notice: 'ignored' }), false);
  assert.equal(isConfigDirty(props, { enabled: true, name: '默认' }, { enabled: true, secret: 'new' }), true);
  assert.deepEqual(configFormSnapshot(props, { enabled: true, n: 2, notice: 'ignored' }), { enabled: true, name: '默认', n: 2 });
});

test('config schema UX source: 描述/错误/dirty/三选一离页守卫与四种新控件已接入', () => {
  assert.match(app, /validateConfigFields\(props, cfgValues\)/);
  assert.match(app, /isConfigDirty\(props, cfgBaseline, cfgValues\)/);
  assert.match(app, /requestGuardedNavigation\(/);
  assert.match(app, /留在此页/);
  assert.match(app, /放弃并离开/);
  assert.match(app, /保存并离开/);
  assert.match(app, /id=\{'cfg-field-' \+ name\}/);
  assert.match(app, /<DatePicker/);
  assert.match(app, /<Slider/);
  assert.match(app, /pickSchemaFileFor/);
  assert.match(app, /isConfigNoticeField\(schema\)/);
  assert.match(app, /cfgField\b|cfgShowErrors/);
});

test('config schema font format: string font field uses the reusable FontFamilySelect and only required validation applies', () => {
  const font = { type: 'string', format: 'font' };
  assert.equal(configFieldKind(font), 'font');
  assert.equal(configFieldKind({ type: 'string', format: 'textarea' }), 'textarea');
  assert.equal(validateConfigValue(font, ''), null);
  assert.equal(validateConfigValue(font, 'Microsoft YaHei'), null);
  assert.match(validateConfigValue({ ...font, required: true }, ' '), /必填/);
  assert.match(app, /if \(kind === 'font'\) return <FontFamilySelect value=\{val \|\| ''\} onChange=\{onChange\} placeholder=\{schema\.placeholder \|\| '默认字体'\} error=\{!!error\} \/>;/);
  const component = readFileSync(join(root, 'ui', 'src', 'FontFamilySelect.jsx'), 'utf8');
  assert.match(component, /status=\{error \? 'error' : undefined\}/);
  assert.match(component, /export default function FontFamilySelect\(\{ value, onChange, placeholder, disabled, style, error \}\)/);
});
