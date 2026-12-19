import test from 'node:test';
import assert from 'node:assert/strict';

test('legacy config panel follows prefers-color-scheme (AppleNowPlaying dark CSS)', async () => {
  globalThis.window = globalThis.window || {};
  const prev = globalThis.matchMedia;
  try {
    globalThis.matchMedia = () => ({ matches: true });
    const { clientTheme } = await import('../src/page/runtime/config-page.js');
    const dark = clientTheme();
    assert.equal(dark.light, false);
    assert.equal(dark.bg, '#1b1c21');
    assert.equal(dark.fg, '#e8e8ea');
    globalThis.matchMedia = () => ({ matches: false });
    const light = clientTheme();
    assert.equal(light.light, true);
    assert.equal(light.bg, '#f7f9fc');
    assert.equal(light.fg, '#283248');
  } finally {
    globalThis.matchMedia = prev;
  }
});
