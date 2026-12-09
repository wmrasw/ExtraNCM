import { spawn, execFileSync } from 'node:child_process';
const p = spawn('helper/bin/extrancm-helper.exe', [], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = ''; const waiters = new Map(); let seq = 0;
p.stdout.on('data', (d) => { buf += d.toString(); let i; while ((i = buf.indexOf('\n')) >= 0) { const line = buf.slice(0, i); buf = buf.slice(i + 1); if (!line.trim()) continue; try { const m = JSON.parse(line); const w = waiters.get(String(m.id)); if (w) { waiters.delete(String(m.id)); w(m); } } catch (e) {} } });
const rpc = (method, params) => new Promise((resolve, reject) => { const id = ++seq; const t = setTimeout(() => reject(new Error('timeout ' + method)), 5000); waiters.set(String(id), (m) => { clearTimeout(t); resolve(m); }); p.stdin.write(JSON.stringify({ id, method, params: params || {} }) + '\n'); });
const c = await rpc('overlay.create', { text: 'POINT TEST', fontSize: 26, opacity: 1.0 });
console.log('hwnd:', c.result.hwnd);
await new Promise((r) => setTimeout(r, 1000));
for (const pt of [[413,877],[313,313],[500,900]]) {
  try {
    const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'poc/point-window.ps1', '-X', String(pt[0]), '-Y', String(pt[1])], { encoding: 'utf8' });
    console.log('point', pt.join(','), '=>', out.trim().replace(/\r?\n/g, ' || '));
  } catch (e) { console.log('point failed', pt, String(e).slice(0,200)); }
}
await rpc('quit');
