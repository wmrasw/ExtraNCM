import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';

test('helper overlay DPI: per-monitor DIP↔px layout covers mixed scale, sides, clamping', () => {
  // npm test 的 pretest 只构建 runtime/ui；helper exe 在 Windows 本地 build:helper 后存在时才跑 selftest。
  // Linux CI 只做源码断言，避免 ENOENT。
  if (process.platform === 'win32' && existsSync('helper/bin/extrancm-helper.exe')) {
    const r = spawnSync('helper/bin/extrancm-helper.exe', ['--dpi-selftest'], { encoding: 'utf8', timeout: 20000, windowsHide: true });
    assert.equal(r.status, 0, r.stderr || r.error?.message);
    const cases = JSON.parse(String(r.stdout || '').trim());
    const byName = Object.fromEntries(cases.map((c) => [c.name, c]));
    assert.deepEqual(byName['single-150'], { name: 'single-150', targetDpi: 144, targetPrimary: true, dip: [100, 100, 720, 230], px: [150, 150, 1080, 345] });
    assert.deepEqual(byName['right-150-to-100'], { name: 'right-150-to-100', targetDpi: 96, targetPrimary: false, dip: [1400, 100, 720, 230], px: [2040, 100, 720, 230] });
    assert.deepEqual(byName['right-100-to-150'], { name: 'right-100-to-150', targetDpi: 144, targetPrimary: false, dip: [2200, 100, 720, 230], px: [2340, 150, 1080, 345] });
    assert.deepEqual(byName['left-100-of-150'].px, [-1800, 100, 720, 230]);
    assert.deepEqual(byName['above-100-of-150'].px, [100, -500, 720, 230]);
    assert.deepEqual(byName['clamp-to-right'].dip, [1280, 100, 1920, 230]);
    assert.deepEqual(byName['clamp-to-right'].px, [1920, 100, 1920, 230]);
  }

  const helper = readFileSync('helper/ExtraNCMHelper.cs', 'utf8');
  const form = readFileSync('helper/WebOverlayForm.cs', 'utf8');
  const build = readFileSync('scripts/build-helper.mjs', 'utf8');
  assert.ok(helper.includes('SetProcessDpiAwarenessContext(new IntPtr(-4))'));
  assert.ok(helper.includes('OverlayGeometry.NormalizeRect'));
  assert.ok(!helper.includes('NormalizeOverlayBoundsDip('));
  assert.ok(form.includes('OverlayGeometry.ToPixels(dip, DisplayInfo)'));
  assert.ok(form.includes('OverlayGeometry.ToDip(r, DisplayInfo)'));
  assert.ok(build.includes("helper', 'OverlayGeometry.cs'"));
});
