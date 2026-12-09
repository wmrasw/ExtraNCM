import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

const plugins = join(process.env.LOCALAPPDATA, 'ExtraNCM', 'plugins');
const manifest = {
  manifest_version: 1,
  name: 'StartupProbe',
  slug: 'startup-probe',
  version: '0.0.1',
  author: 'skeleton-test',
  description: '验证 startup_script 时机与全局可用性',
  startup_script: 'startup.js',
  injects: { Main: [{ file: 'main.js' }] }
};
const startup = [
  'window.__STARTUP_PROBE__ = {',
  '  ranAt: Date.now(),',
  '  readyState: document.readyState,',
  '  hasBody: !!document.body,',
  '  hasDocumentElement: !!document.documentElement,',
  '  hasBetterncm: typeof window.betterncm,',
  '  hasBetterncmServices: !!(window.betterncm && window.betterncm.services),',
  '  hasNative: typeof window.betterncm_native,',
  '  hasPlugin: typeof window.plugin,',
  '  hasConfig: !!(window.__EXTRANCM_CONFIG__),',
  '  hasJQuery: typeof window.webpackJsonp,',
  '};',
  "console.log('[startup-probe] startup ran', window.__STARTUP_PROBE__);",
  ''
].join('\n');
const main = "plugin.onLoad(function(){ console.log('[startup-probe] main loaded'); });\n";
writeFileSync(join(plugins, 'StartupProbe.plugin'), Buffer.from(zipSync({
  'manifest.json': strToU8(JSON.stringify(manifest, null, 2)),
  'startup.js': strToU8(startup),
  'main.js': strToU8(main)
})));
console.log('startup probe installed');
