import { mkdirSync, readFileSync } from 'node:fs';
import { build } from 'esbuild';

mkdirSync('build', { recursive: true });
const pkg = JSON.parse(readFileSync('package.json', 'utf8'));

await build({
  entryPoints: ['src/page/runtime/index.js'],
  bundle: true,
  format: 'iife',
  target: 'chrome91',
  outfile: 'build/runtime.js',
  logLevel: 'warning',
  define: { __EXTRANCM_RUNTIME_VERSION__: JSON.stringify(String(pkg.version || '0.0.0')) },
  banner: { js: '(function(){if(window.__EXTRANCM_BUNDLE__){return;}window.__EXTRANCM_BUNDLE__=true;' },
  footer: { js: '})();' }
});
console.log('[build] build/runtime.js');
