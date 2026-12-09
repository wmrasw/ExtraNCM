import { spawn, execFileSync } from 'node:child_process';
const p = spawn('helper/bin/extrancm-helper.exe', [], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = ''; const waiters = new Map(); let seq = 0;
p.stdout.on('data', (d) => { buf += d.toString(); let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; try { const m = JSON.parse(line); const w = waiters.get(String(m.id)); if (w) { waiters.delete(String(m.id)); w(m); } } catch (e) {} } });
const rpc = (method, params) => new Promise((resolve, reject) => { const id = ++seq; const t = setTimeout(() => reject(new Error('timeout ' + method)), 5000); waiters.set(String(id), (m) => { clearTimeout(t); resolve(m); }); p.stdin.write(JSON.stringify({ id, method, params: params || {} }) + '\n'); });
console.log('create:', JSON.stringify(await rpc('overlay.create', { text: 'ExtraNCM 桌面歌词 · 默认位置', fontSize: 26, opacity: 0.9 })));
await new Promise((r) => setTimeout(r, 1200));
execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'poc/screenshot-screen.ps1', '-Out', 'poc/artifacts/helper-default.png'], { stdio: 'ignore' });
await rpc('quit');
