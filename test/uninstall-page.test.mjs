import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { uninstallPageExpression, parseUninstallPageResult } from '../src/host/uninstall-page.mjs';

test('official uninstall page expression awaits onUninstall hooks then removes standard localStorage', async () => {
  const events = [];
  const store = new Map([
    ['config.betterncm.demo', '{"a":1}'],
    ['storage.betterncm.demo', '{"b":2}'],
    ['unrelated.key', 'keep'],
  ]);
  const localStorage = {
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    removeItem(k) { events.push('remove:' + k); store.delete(k); },
  };
  const ctx = { __hooks: { uninstall: [
    async function () { events.push('h1-start'); await new Promise((r) => setTimeout(r, 5)); events.push('h1-end'); },
    function () { events.push('h2'); throw new Error('boom'); },
  ] } };
  const raw = await vm.runInNewContext(uninstallPageExpression('demo'), { window: { loadedPlugins: { demo: ctx } }, localStorage, setTimeout });
  const result = parseUninstallPageResult(raw);
  assert.equal(result.ok, true);
  assert.equal(result.hooks, 2);
  assert.deepEqual(result.removedKeys, ['config.betterncm.demo', 'storage.betterncm.demo']);
  assert.equal(result.errors.length, 1);
  assert.match(result.errors[0], /boom/);
  assert.deepEqual(events, ['h1-start', 'h1-end', 'h2', 'remove:config.betterncm.demo', 'remove:storage.betterncm.demo']);
  assert.equal(store.get('unrelated.key'), 'keep');
});

test('official uninstall page expression succeeds when the plugin has no loaded context', async () => {
  const localStorage = { getItem() { return null; }, removeItem() {} };
  const raw = await vm.runInNewContext(uninstallPageExpression('missing'), { window: { loadedPlugins: {} }, localStorage });
  const result = parseUninstallPageResult(raw);
  assert.equal(result.ok, true);
  assert.equal(result.hooks, 0);
  assert.deepEqual(result.errors, []);
});
