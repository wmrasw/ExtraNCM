import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAccept, buildDialogFilter, extensionAllowed, safeImportName, normalizeMaxBytes } from '../src/host/plugin-pick.mjs';

test('plugin-pick: accept 必填、过滤和后缀校验', () => {
  assert.throws(() => normalizeAccept(undefined), /accept/);
  assert.throws(() => normalizeAccept([]), /accept/);
  assert.throws(() => normalizeAccept(['exe']), /不支持/);
  const image = normalizeAccept(['image/*', '.PNG']);
  assert.equal(image.all, false);
  assert.equal(extensionAllowed('x.jpg', image), true);
  assert.equal(extensionAllowed('x.exe', image), false);
  assert.match(buildDialogFilter(image), /支持的文件/);
  const any = normalizeAccept(['*/*']);
  assert.equal(any.all, true);
  assert.equal(extensionAllowed('x.exe', any), true);
  assert.equal(normalizeMaxBytes(0), 64 * 1024 * 1024);
  assert.equal(normalizeMaxBytes(999 * 1024 * 1024), 256 * 1024 * 1024);
  const name = safeImportName('../a:b?.png');
  assert.match(name, /^\d+-[a-f0-9]+-/);
  assert.doesNotMatch(name, /[\\/:*?"<>|]/);
});
