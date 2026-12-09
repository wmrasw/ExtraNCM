import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTargetUrl } from '../src/host/net.mjs';

test('net: 只允许 https 公网目标', () => {
  assert.equal(validateTargetUrl('https://example.com/api').ok, true);
  assert.equal(validateTargetUrl('http://example.com').ok, false);
  assert.equal(validateTargetUrl('https://127.0.0.1/x').ok, false);
  assert.equal(validateTargetUrl('https://10.1.2.3/x').ok, false);
  assert.equal(validateTargetUrl('https://192.168.1.1/x').ok, false);
  assert.equal(validateTargetUrl('https://169.254.1.1/x').ok, false);
  assert.equal(validateTargetUrl('https://localhost/x').ok, false);
  assert.equal(validateTargetUrl('https://foo.local/x').ok, false);
  assert.equal(validateTargetUrl('ftp://example.com').ok, false);
  assert.equal(validateTargetUrl('not a url').ok, false);
});
