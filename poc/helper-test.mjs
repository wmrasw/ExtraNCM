import { spawn, execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const exe = 'helper/bin/extrancm-helper.exe';
const p = spawn(exe, [], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = ''; const waiters = new Map(); let seq = 0;
p.stdout.on('data', (d) => {
  buf += d.toString('utf8');
  let idx;
  while ((idx = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, idx); buf = buf.slice(idx + 1);
    if (!line.trim()) continue;
    try { const msg = JSON.parse(line); const w = waiters.get(String(msg.id)); if (w) { waiters.delete(String(msg.id)); w(msg); } } catch (e) {}
  }
});
function rpc(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++seq; const t = setTimeout(() => reject(new Error('timeout ' + method)), 5000);
    waiters.set(String(id), (msg) => { clearTimeout(t); resolve(msg); });
    p.stdin.write(JSON.stringify({ id, method, params: params || {} }) + '\n');
  });
}
const shot = (out) => { execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'poc/screenshot-screen.ps1', '-Out', out], { stdio: 'ignore' }); };
console.log('ping:', JSON.stringify(await rpc('ping')));
console.log('caps:', JSON.stringify(await rpc('capabilities')));
console.log('create:', JSON.stringify(await rpc('overlay.create', { text: 'ExtraNCM 伴生助手 · 桌面歌词测试', fontSize: 26, opacity: 0.9 })));
await new Promise((r) => setTimeout(r, 1500));
shot('poc/artifacts/helper-overlay-1.png');
console.log('update:', JSON.stringify(await rpc('overlay.update', { text: '更新后的歌词行 · 第二句', fontSize: 24 })));
await new Promise((r) => setTimeout(r, 1200));
shot('poc/artifacts/helper-overlay-2.png');
console.log('hide:', JSON.stringify(await rpc('overlay.hide')));
await new Promise((r) => setTimeout(r, 600));
shot('poc/artifacts/helper-overlay-3.png');
console.log('close:', JSON.stringify(await rpc('overlay.close')));
console.log('quit:', JSON.stringify(await rpc('quit')));
await new Promise((r) => setTimeout(r, 600));
try { p.kill(); } catch (e) {}
console.log('done');
