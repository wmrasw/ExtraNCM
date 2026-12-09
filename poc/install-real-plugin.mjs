import { writeFileSync, unlinkSync, rmSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

const data = join(process.env.LOCALAPPDATA, 'ExtraNCM');
const plugins = join(data, 'plugins');

// 清掉骨架自检插件（会往页面里插标记）
for (const f of ['HelloTest.plugin', 'BrokenPlugin.plugin']) {
  const p = join(plugins, f);
  if (existsSync(p)) unlinkSync(p);
}
const devDir = join(data, 'plugins_dev', 'DevHello');
if (existsSync(devDir)) rmSync(devDir, { recursive: true, force: true });

const repoBase = 'https://raw.githubusercontent.com/BetterNCM/RemoveTrackingAttribute/main/';
const manifestText = await (await fetch(repoBase + 'manifest.json')).text();
const mainText = await (await fetch(repoBase + 'main.js')).text();
JSON.parse(manifestText);
if (mainText.length < 50) throw new Error('main.js 下载失败: ' + mainText.slice(0, 80));

const manifest = JSON.parse(manifestText);
const zip = zipSync({
  'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
  'main.js': strToU8(mainText)
});
const out = join(plugins, 'RemoveTrackingAttribute.plugin');
writeFileSync(out, Buffer.from(zip));
console.log('installed:', out);
console.log('manifest:', JSON.stringify(manifest));
console.log('main.js bytes:', mainText.length);
console.log('plugins dir now:', readdirSync(plugins));
