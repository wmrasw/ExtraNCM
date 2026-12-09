// 打开当前客户端页面的 DevTools（本地 CDP 自带的 frontend）。
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawn } from 'node:child_process';

const rt = JSON.parse(readFileSync(join(process.cwd(), 'runtime', 'runtime.json'), 'utf8'));
if (!rt.cdpPort) { console.error('客户端未附加 CDP'); process.exit(1); }
const list = await (await fetch('http://127.0.0.1:' + rt.cdpPort + '/json/list', { signal: AbortSignal.timeout(5000) })).json();
const page = list.find((t) => t.type === 'page' && String(t.url).includes('/pub/app.html')) || list.find((t) => t.type === 'page');
if (!page || !page.devtoolsFrontendUrl) { console.error('找不到 devtoolsFrontendUrl'); process.exit(1); }
const url = 'http://127.0.0.1:' + rt.cdpPort + (page.devtoolsFrontendUrl.startsWith('/') ? page.devtoolsFrontendUrl : '/' + page.devtoolsFrontendUrl);
console.log(url);
if (process.platform === 'win32') {
  spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore' }).unref();
}
