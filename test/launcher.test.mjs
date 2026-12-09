import test from 'node:test';
import assert from 'node:assert/strict';
import { findClientPath, isClientRunning, pickPort } from '../src/client/launcher.mjs';

test('pickPort 返回可用端口', async () => {
  const port = await pickPort();
  assert.equal(typeof port, 'number');
  assert.ok(port > 0 && port < 65536);
});

test('findClientPath 返回字符串或 null', () => {
  const p = findClientPath();
  assert.ok(p === null || typeof p === 'string');
});

test('isClientRunning 返回布尔值', () => {
  assert.equal(typeof isClientRunning(), 'boolean');
});
