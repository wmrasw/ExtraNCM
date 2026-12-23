import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fontFamilyCss } from '../ui/src/font-family.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const component = readFileSync(join(root, 'ui', 'src', 'FontFamilySelect.jsx'), 'utf8');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');
const main = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
const server = readFileSync(join(root, 'src', 'host', 'server.mjs'), 'utf8');

test('fontFamilyCss quotes family names for style values', () => {
  assert.equal(fontFamilyCss('Microsoft YaHei'), '"Microsoft YaHei"');
  assert.equal(fontFamilyCss(' 微软雅黑 '), '"微软雅黑"');
  assert.equal(fontFamilyCss('a"b\\c'), '"a\\"b\\\\c"');
  assert.equal(fontFamilyCss(''), '');
});

test('font-family component: reusable AutoComplete with per-option font preview and host system-font API', () => {
  assert.ok(component.includes('AutoComplete'));
  assert.ok(component.includes("apiGet('/api/app/fonts'"));
  assert.ok(component.includes('fontFamilyCss(name)'));
  assert.ok(component.includes('style={{ fontFamily: fontFamilyCss(name) }}'));
  assert.ok(component.includes('virtualListProps={{ height: 320, itemHeight: 32 }}'));
  assert.ok(component.includes('loadSystemFonts'));
  assert.ok(app.includes("import FontFamilySelect from './FontFamilySelect.jsx';"));
  assert.ok(app.includes('<FontFamilySelect value={bootMaskDraft.fontFamily}'));
  assert.match(main, /async function listSystemFonts\(\)/);
  assert.ok(main.includes('InstalledFontCollection'));
  assert.ok(main.includes('getSystemFonts: () => listSystemFonts()'));
  assert.ok(server.includes("route === '/api/app/fonts'"));
});
