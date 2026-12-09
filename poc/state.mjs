import fs from 'node:fs';
const PORT = 9223;
const json = (o) => JSON.stringify(o, null, 2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function httpJSON(url, t = 2000) { const ac = new AbortController(); const ti = setTimeout(() => ac.abort(), t); try { const r = await fetch(url, { signal: ac.signal }); return r.ok ? r.json() : null; } catch { return null; } finally { clearTimeout(ti); } }
function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let seq = 0; const pending = new Map();
    ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); } };
    ws.onerror = () => reject(new Error('ws error'));
    ws.onopen = () => resolve({ send: (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); }), close: () => ws.close() });
  });
}
let ver = null;
for (let i = 0; i < 40 && !ver; i++) { await sleep(500); ver = await httpJSON('http://127.0.0.1:' + PORT + '/json/version'); }
console.log('CDP: ' + (ver ? ver.Browser : 'NOT AVAILABLE'));
if (!ver) process.exit(1);
let targets = null;
for (let i = 0; i < 40 && !(targets && targets.length); i++) { await sleep(500); targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list'); }
const page = (targets || []).find((t) => t.type === 'page');
console.log('TARGET: ' + JSON.stringify((targets || []).map((t) => ({ type: t.type, url: t.url }))));
if (!page) process.exit(1);
const cdp = await connect(page.webSocketDebuggerUrl);
await cdp.send('Page.enable').catch(() => {});
const expr = '(() => { const q = (s) => { try { return document.querySelectorAll(s).length; } catch (e) { return -1; } };'
  + ' return { ready: document.readyState, w: innerWidth, h: innerHeight, body: !!document.body,'
  + ' appver: (window.APP_CONF && window.APP_CONF.appver) || null,'
  + ' channelKeys: window.channel ? Object.keys(window.channel).length : 0,'
  + ' dbgCommands: window.dbg && window.dbg.Command ? Object.keys(window.dbg.Command).length : 0,'
  + ' react: window.React ? window.React.version : null, webpackJsonp: !!window.webpackJsonp,'
  + ' counts: { oldSetting: q(".cmd-icon-setting"), mainPlayer: q("#main-player"), gmn: q("section.g-mn"),'
  + '   leftScroll: q("[class^=LeftScrollContainer_]"), rightContainer: q("[class^=RightContainer_]"),'
  + '   appScroll: q("[class^=AppScrollContainer_]"), player: q("[class^=DefaultPlayerContainer_]"),'
  + '   miniBar: q("[class^=MiniModeIconBar_]"), settingByTitle: q("[title*=设置]"), svg: q("svg") } }; })()';
let r = null;
for (let i = 0; i < 30; i++) { r = await cdp.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r && r.result && r.result.value && r.result.value.ready === 'complete') break; await sleep(500); }
console.log(json(r.result.value));
try {
  const shot = await Promise.race([cdp.send('Page.captureScreenshot', { format: 'png' }), sleep(10000).then(() => { throw new Error('timeout'); })]);
  fs.writeFileSync('C:\\Users\\su\\Documents\\NextNCM\\poc\\artifacts\\state-now.png', Buffer.from(shot.data, 'base64'));
  console.log('screenshot: ok');
} catch (e) { console.log('screenshot: ' + e.message); }
cdp.close();
