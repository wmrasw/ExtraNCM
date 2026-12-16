import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const assets = join(root, 'assets');

function pngSize(file) {
  const buf = readFileSync(file);
  assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file + ' PNG signature');
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}

function icoSizes(file) {
  const buf = readFileSync(file);
  assert.equal(buf.readUInt16LE(0), 0, 'ICO reserved');
  assert.equal(buf.readUInt16LE(2), 1, 'ICO type');
  const count = buf.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    const off = 6 + i * 16;
    const w = buf[off] === 0 ? 256 : buf[off];
    const h = buf[off + 1] === 0 ? 256 : buf[off + 1];
    const bytes = buf.readUInt32LE(off + 8);
    const dataOff = buf.readUInt32LE(off + 12);
    assert.equal(w, h, 'ICO square frame');
    assert.ok(dataOff + bytes <= buf.length, 'ICO frame in range');
    sizes.push(w);
  }
  return sizes.sort((a, b) => a - b);
}

test('icon: 正式 ENCM 图标源与多尺寸 ICO 就位，旧占位已替换', () => {
  const svg = readFileSync(join(assets, 'extrancm.svg'), 'utf8');
  assert.match(svg, /#FEB692/);
  assert.match(svg, /#EA5455/);
  assert.match(svg, /ENCM app icon/);
  assert.match(svg, /viewBox="48 48 928 928"/); // 去透明留白：viewBox 与圆角底板边界一致
  assert.match(svg, /<rect x="48" y="48" width="928" height="928"/);
  assert.doesNotMatch(svg, /viewBox="0 0 1024 1024"/);
  const ico = join(assets, 'extrancm.ico');
  assert.ok(existsSync(ico));
  assert.deepEqual(icoSizes(ico), [16, 20, 24, 32, 40, 48, 64, 128, 256]);
  assert.deepEqual(readdirSync(assets).filter((f) => f.endsWith('.ico')), ['extrancm.ico']);
  assert.deepEqual(pngSize(join(assets, 'extrancm-256.png')), { width: 256, height: 256 });
});

test('icon: 管理器/UI/favicon/README/安装向导均按要求接入图标', () => {
  assert.ok(existsSync(join(root, 'ui', 'public', 'favicon.png')));
  assert.equal(existsSync(join(root, 'ui', 'public', 'icon.png')), false, '关于页标题图标已按要求移除');
  assert.deepEqual(pngSize(join(root, 'ui', 'public', 'favicon.png')), { width: 64, height: 64 });
  const index = readFileSync(join(root, 'ui', 'index.html'), 'utf8');
  assert.match(index, /rel="icon"/);
  assert.match(index, /favicon\.png/);
  const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');
  assert.doesNotMatch(app, /src="\.\/icon\.png"/);
  assert.match(app, /<Card title="ExtraNCM">/);
  assert.match(app, /© 2026 wmrasw · Apache License 2\.0/);
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  assert.match(readme, /assets\/extrancm-256\.png/);
  const mhBuild = readFileSync(join(root, 'scripts', 'build-manager-host.mjs'), 'utf8');
  assert.match(mhBuild, /'\/win32icon:'/);
  const host = readFileSync(join(root, 'manager-host', 'ManagerHost.cs'), 'utf8');
  assert.match(host, /ExtractAssociatedIcon\(Application\.ExecutablePath\)/);
  const portable = readFileSync(join(root, 'scripts', 'build-portable.mjs'), 'utf8');
  assert.match(portable, /'\/win32icon:'/);
  const iss = readFileSync(join(root, 'packaging', 'ExtraNCM.iss'), 'utf8');
  assert.doesNotMatch(iss, /SetupIconFile=/); // setup 程序图标保持 Inno 默认
  assert.match(iss, /WizardSmallImageFile=\.\.\\assets\\extrancm-256\.png/); // 仅向导右上角使用新图标
  assert.match(iss, /AppCopyright=Copyright \(c\) wmrasw\./);
});
