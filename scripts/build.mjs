import { mkdirSync } from 'node:fs';
import { build } from 'esbuild';

mkdirSync('build', { recursive: true });

await build({
  entryPoints: ['src/page/runtime/index.js'],
  bundle: true,
  format: 'iife',
  target: 'chrome91',
  outfile: 'build/runtime.js',
  logLevel: 'warning',
  banner: { js: '(function(){if(window.__EXTRANCM_BUNDLE__){return;}window.__EXTRANCM_BUNDLE__=true;' },
  footer: { js: '})();' }
});
console.log('[build] build/runtime.js');
