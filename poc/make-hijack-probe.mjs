import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
mkdirSync(plugins, { recursive: true });
const manifest = {
  manifest_version: 1, name: 'HijackProbe', slug: 'hijack-probe', version: '0.0.1', author: 'skeleton-test',
  description: '验证 hijack（Debugger 脚本改写）',
  injects: { Main: [{ file: 'main.js' }] },
  hijacks: {
    '>= 3.1.0': {
      'orpheus://orpheus/pub/hybrid/app.chunk': [
        { type: 'prepend', id: 'probe-prepend', code: 'window.__HIJACK_PROBE__=(window.__HIJACK_PROBE__||0)+1;' }
      ]
    }
  }
};
const main = "plugin.onLoad(function(){ console.log('[hijack-probe] loaded'); });\n";
writeFileSync(join(plugins, 'HijackProbe.plugin'), Buffer.from(zipSync({ 'manifest.json': strToU8(JSON.stringify(manifest, null, 2)), 'main.js': strToU8(main) })));
console.log('hijack probe installed');
