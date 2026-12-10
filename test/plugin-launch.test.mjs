import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeLaunchArgs, validateLaunchArgs } from '../src/shared/plugin-launch.mjs';

test('client.launch: allowlist and normalization', () => {
  assert.deepEqual(normalizeLaunchArgs(['--force-device-scale-factor=1.1', '--evil', '--force-device-scale-factor=1.1']), ['--force-device-scale-factor=1.1']);
  assert.deepEqual(normalizeLaunchArgs(['--force-device-scale-factor=0.4']), []);
  assert.deepEqual(normalizeLaunchArgs(['--force-device-scale-factor=3.1']), []);
  assert.deepEqual(normalizeLaunchArgs('--force-device-scale-factor=1'), []);
});

test('client.launch: validation requires permission', () => {
  assert.deepEqual(validateLaunchArgs(null, []), []);
  assert.ok(validateLaunchArgs(['--force-device-scale-factor=1.25'], []).some((x) => /权限/.test(x)));
  assert.ok(validateLaunchArgs(['--evil'], ['client.launch']).length > 0);
  assert.deepEqual(validateLaunchArgs(['--force-device-scale-factor=1.25'], ['client.launch']), []);
});
