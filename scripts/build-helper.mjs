// 用 .NET Framework 自带 csc 编译 helper（无需 SDK）
import { spawnSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const csc = 'C:/Windows/Microsoft.NET/Framework64/v4.0.30319/csc.exe';
if (!existsSync(csc)) { console.error('找不到 csc.exe，无法构建 helper'); process.exit(1); }
mkdirSync(join(ROOT, 'helper', 'bin'), { recursive: true });
const out = join(ROOT, 'helper', 'bin', 'extrancm-helper.exe');
const args = [
  '/nologo', '/target:winexe', '/platform:x64', '/optimize+',
  '/out:' + out,
  '/r:System.Windows.Forms.dll', '/r:System.Drawing.dll', '/r:System.Web.Extensions.dll', '/r:System.Core.dll',
  join(ROOT, 'helper', 'ExtraNCMHelper.cs')
];
const r = spawnSync(csc, args, { stdio: 'inherit' });
if (r.status !== 0) { console.error('helper 构建失败, exit=' + r.status); process.exit(r.status || 1); }
console.log('[build] helper -> ' + out);
