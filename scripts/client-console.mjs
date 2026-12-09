// 在客户端页面执行 JS，绕开不可用的 F12。
// 用法:
//   node scripts/client-console.mjs "return await betterncm.app.getNCMWinPos()"
//   node scripts/client-console.mjs "document.title"
// 不带参数时进入简单 REPL。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline';

const RUNTIME_FILE = join(process.cwd(), 'runtime', 'runtime.json');
const rt = JSON.parse(readFileSync(RUNTIME_FILE, 'utf8'));
if (!rt.cdpPort) { console.error('客户端未附加 CDP'); process.exit(1); }
const list = await (await fetch('http://127.0.0.1:' + rt.cdpPort + '/json/list', { signal: AbortSignal.timeout(5000) })).json();
const page = list.find((t) => t.type === 'page' && String(t.url).includes('/pub/app.html')) || list.find((t) => t.type === 'page');
if (!page || !page.webSocketDebuggerUrl) { console.error('找不到客户端页面 target'); process.exit(1); }

const ws = new WebSocket(page.webSocketDebuggerUrl);
let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (!m.id || !pending.has(String(m.id))) return;
  const p = pending.get(String(m.id));
  pending.delete(String(m.id));
  m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
};
await new Promise((resolve, reject) => {
  ws.onopen = resolve;
  ws.onerror = () => reject(new Error('WebSocket 连接失败'));
});
function send(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    const timer = setTimeout(() => { pending.delete(String(id)); reject(new Error('CDP timeout')); }, 30000);
    pending.set(String(id), {
      resolve: (v) => { clearTimeout(timer); resolve(v); },
      reject: (e) => { clearTimeout(timer); reject(e); }
    });
    ws.send(JSON.stringify({ id, method, params: params || {} }));
  });
}
await send('Runtime.enable');

async function evaluate(code) {
  const direct = await send('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true, userGesture: true });
  if (!direct.exceptionDetails) return direct;
  const wrapped = '(async function(){ ' + code + ' })()';
  return send('Runtime.evaluate', { expression: wrapped, returnByValue: true, awaitPromise: true, userGesture: true });
}
function format(r) {
  if (r && r.exceptionDetails) {
    const d = r.exceptionDetails;
    return { error: (d.exception && d.exception.description) || d.text || 'evaluation error' };
  }
  if (!r || !r.result) return { error: 'empty result' };
  const v = r.result;
  if (Object.prototype.hasOwnProperty.call(v, 'value')) return { value: v.value };
  return { type: v.type, description: v.description };
}

const code = process.argv.slice(2).join(' ').trim();
if (code) {
  try {
    const out = format(await evaluate(code));
    console.log(typeof out.value === 'string' ? out.value : JSON.stringify(out, null, 2));
    if (out.error) process.exitCode = 1;
  } catch (e) { console.error(String(e.message || e)); process.exitCode = 1; }
  finally { ws.close(); }
} else {
  console.log('客户端 JS REPL（exit 退出）。输入表达式，或 return 开头的语句。');
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  rl.on('line', async (line) => {
    const text = line.trim();
    if (!text) return;
    if (text === 'exit' || text === 'quit') { rl.close(); ws.close(); return; }
    try {
      const out = format(await evaluate(text));
      console.log(typeof out.value === 'string' ? out.value : JSON.stringify(out, null, 2));
    } catch (e) { console.error(String(e.message || e)); }
  });
  rl.on('close', () => ws.close());
}
