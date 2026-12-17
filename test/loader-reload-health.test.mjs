import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = readFileSync('src/loader/index.mjs', 'utf8');

test('loader: main-frame navigation and external reload reset the health grace clock', () => {
  assert.match(
    source,
    /if \(m\.method === 'Page\.frameNavigated'[^\n]*\{[\s\S]{0,500}?loadAt = Date\.now\(\);/,
    'Page.frameNavigated should reset loadAt before proving the new document stuck'
  );
  const start = source.indexOf('reloadPage: async');
  assert.ok(start >= 0, 'reloadPage entry missing');
  const block = source.slice(start, source.indexOf('\n    stop: () =>', start));
  assert.match(block, /loadAt = Date\.now\(\);/, 'external reloadPage should reset loadAt explicitly');
});
