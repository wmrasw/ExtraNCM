import { writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
const repo = 'https://raw.githubusercontent.com/BetterNCM/ActionEnhancement/main/';
const manifestText = await (await fetch(repo + 'manifest.json')).text();
const mainText = await (await fetch(repo + 'main.js')).text();
const manifest = JSON.parse(manifestText);
if (!mainText || mainText.length < 100) throw new Error('main.js 下载失败');
const zip = zipSync({
  'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
  'main.js': strToU8(mainText)
});
const out = join(plugins, 'ActionEnhancement.plugin');
writeFileSync(out, Buffer.from(zip));
console.log('installed:', out, '| entry bytes:', mainText.length);
console.log('plugins dir:', readdirSync(plugins));
