import { writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
const repo = 'https://raw.githubusercontent.com/BetterNCM/LibEAPIRequest/main/dist/';
const manifestText = await (await fetch(repo + 'manifest.json')).text();
const entryText = await (await fetch(repo + 'index.js')).text();
const manifest = JSON.parse(manifestText);
if (!entryText || entryText.length < 100) throw new Error('index.js 下载失败');
const zip = zipSync({
  'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
  'index.js': strToU8(entryText)
});
const out = join(plugins, 'LibEAPIRequest.plugin');
writeFileSync(out, Buffer.from(zip));
console.log('installed:', out);
console.log('manifest:', JSON.stringify(manifest));
console.log('entry bytes:', entryText.length);
console.log('plugins dir:', readdirSync(plugins));
