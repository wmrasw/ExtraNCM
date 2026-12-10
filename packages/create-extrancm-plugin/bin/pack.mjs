#!/usr/bin/env node
import { packPlugin } from '../pack.mjs';

const args = process.argv.slice(2);
let out = '';
const positional = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--out') out = args[++i];
  else if (!args[i].startsWith('--')) positional.push(args[i]);
}
if (!positional[0]) { console.error('用法: extrancm-pack <插件目录> [--out file.plugin]'); process.exit(2); }
try {
  const r = packPlugin(positional[0], { out });
  console.log('packed ' + r.out + ' (' + r.bytes + ' bytes, ' + r.files + ' files)');
} catch (e) { console.error(String(e && e.message || e)); process.exit(1); }
