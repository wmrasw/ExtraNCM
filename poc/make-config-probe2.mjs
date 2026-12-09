import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
mkdirSync(plugins, { recursive: true });
const manifest = {
  manifest_version: 1, name: 'ConfigProbe2', slug: 'config-probe2', version: '0.0.1', author: 'skeleton-test',
  description: '验证 schema 配置表单与 host 配置存储',
  injects: { Main: [{ file: 'main.js' }] },
  config: { schema: { type: 'object', properties: {
    enabled: { type: 'boolean', title: '启用' },
    mode: { type: 'string', title: '模式', enum: ['a', 'b', 'c'] },
    limit: { type: 'number', title: '上限' },
    name: { type: 'string', title: '名称' }
  } } }
};
const main = [
  "plugin.onLoad(function () {",
  "  var cfg = { enabled: plugin.getConfig('enabled', false), mode: plugin.getConfig('mode', 'none'), limit: plugin.getConfig('limit', 0), name: plugin.getConfig('name', '') };",
  "  console.log('[config-probe2] loaded', JSON.stringify(cfg));",
  "  window.__CONFIG_PROBE2__ = cfg;",
  "});"
].join('\n');
writeFileSync(join(plugins, 'ConfigProbe2.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest, null, 2)), 'main.js': strToU8(main) })));
console.log('config probe2 installed');
