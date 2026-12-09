import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
mkdirSync(plugins, { recursive: true });
const manifest = { manifest_version: 1, name: 'PermProbe', slug: 'perm-probe', version: '0.0.1', author: 'skeleton-test', description: '验证权限声明与授权', permissions: ['net.fetch', 'secrets'], injects: { Main: [{ file: 'main.js' }] } };
const main = "plugin.onLoad(function(){ console.log('[perm-probe] loaded'); });\n";
writeFileSync(join(plugins, 'PermProbe.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest, null, 2)), 'main.js': strToU8(main) })));
console.log('perm probe installed');
