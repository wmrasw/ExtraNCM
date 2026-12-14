import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfigValue, toColorPickerValue } from '../ui/src/config-validate.js';

test('config-validate: number 范围/步进', () => {
  const s = { type: 'integer', minimum: 0, maximum: 24, multipleOf: 2 };
  assert.equal(validateConfigValue(s, 10), null);
  assert.match(validateConfigValue(s, 25), /不能大于 24/);
  assert.match(validateConfigValue(s, -1), /不能小于 0/);
  assert.match(validateConfigValue(s, 3.5), /整数/);
  assert.match(validateConfigValue(s, 5), /倍数/);
  assert.equal(validateConfigValue(s, ''), null);
});

test('config-validate: color 格式与取色器归一化', () => {
  const s = { type: 'string', format: 'color' };
  for (const v of ['#fff', '#7c9cff', '#7c9cffcc', '#abcd']) assert.equal(validateConfigValue(s, v), null, v);
  for (const v of ['red', '7c9cff', '#12', '#gggggg']) assert.match(validateConfigValue(s, v), /十六进制/, v);
  assert.equal(toColorPickerValue('#abc'), '#aabbcc');
  assert.equal(toColorPickerValue('#7c9cffcc'), '#7c9cff');
  assert.equal(toColorPickerValue('bad'), '#000000');
});

test('config-validate: pattern 与 enum', () => {
  assert.equal(validateConfigValue({ type: 'string', pattern: '^[a-z]+$' }, 'abc'), null);
  assert.match(validateConfigValue({ type: 'string', pattern: '^[a-z]+$' }, 'ABC'), /格式/);
  assert.match(validateConfigValue({ type: 'string', enum: ['a', 'b'] }, 'c'), /可选值/);
  assert.equal(validateConfigValue({ type: 'string', enum: ['a', 'b'] }, 'a'), null);
  assert.equal(validateConfigValue({ type: 'string', pattern: '[' }, 'anything'), null);
});
