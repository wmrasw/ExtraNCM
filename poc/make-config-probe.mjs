import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
mkdirSync(plugins, { recursive: true });
const manifest = { manifest_version: 1, name: 'ConfigProbe', slug: 'config-probe', version: '0.0.1', author: 'skeleton-test', description: '验证管理器打开插件 onConfig 设置页', injects: { Main: [{ file: 'main.js' }] } };
const main = [
  "plugin.onLoad(function () { console.log('[config-probe] loaded'); });",
  "plugin.onConfig(function () {",
  "  var d = document.createElement('div');",
  "  d.innerHTML = '<h3 style=\"margin:0 0 8px\">ConfigProbe 设置</h3><p style=\"color:#9aa0a6\">这是由 onConfig 返回的 DOM 配置页。</p><label style=\"display:block;margin-top:10px\"><input type=\"checkbox\" id=\"cfg-check\" checked> 测试开关</label>'",
  "  return d;",
  "});"
].join('\n');
writeFileSync(join(plugins, 'ConfigProbe.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest, null, 2)), 'main.js': strToU8(main) })));
console.log('config probe installed');
