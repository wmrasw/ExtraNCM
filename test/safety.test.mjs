import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createSafetyState } from '../src/host/safety.mjs';

test('safety state: default / set / crash / launch error', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ncm-safety-'));
  const s = createSafetyState(dir);
  assert.equal(s.get().safeMode, false);
  s.setSafeMode(true);
  assert.equal(s.get().safeMode, true);
  s.noteCrash();
  assert.ok(s.get().lastCrashAt);
  s.noteLaunchError('boom');
  assert.equal(s.get().lastLaunchError, 'boom');
  s.noteLaunchError(null);
  assert.equal(s.get().lastLaunchError, null);
  rmSync(dir, { recursive: true, force: true });
});
