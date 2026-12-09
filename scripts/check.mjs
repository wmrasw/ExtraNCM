import { readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

const ROOT = process.cwd();
const DIRS = ['src', 'scripts', 'test', 'poc'];
const SKIP = new Set(['node_modules', 'build', 'runtime', 'recon', '.git']);
const files = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (SKIP.has(name)) continue;
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (p.endsWith('.js') || p.endsWith('.mjs')) files.push(p);
  }
}
for (const d of DIRS) {
  try { walk(join(ROOT, d)); } catch (e) {}
}
let failed = 0;
for (const f of files) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { failed++; console.error('SYNTAX FAIL:', f); console.error(String(e.stderr || e)); }
}
console.log('checked ' + files.length + ' files, failed ' + failed);
if (failed) process.exit(1);
