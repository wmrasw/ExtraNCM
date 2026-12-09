// F5 客户端托管服务能力探测：托盘 / 全局热键 / 系统通知
// 用法：先以 --remote-debugging-port=9223 启动客户端，再 node poc/services-probe.mjs
import { writeFileSync } from 'node:fs';

const PORT = 9223;
const OUT = 'docs/services-probe.md';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpJSON(url) {
  const ac = new AbortController();
  const t = setTimeout(() => ac.abort(), 2000);
  try { const r = await fetch(url, { signal: ac.signal }); return r.ok ? r.json() : null; } catch { return null; } finally { clearTimeout(t); }
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let seq = 0; const pending = new Map();
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(String(m.id))) {
        const p = pending.get(String(m.id)); pending.delete(String(m.id));
        m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
      }
    };
    ws.onerror = () => reject(new Error('ws error'));
    ws.onopen = () => resolve({
      send: (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(String(id), { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); }),
      close: () => ws.close()
    });
  });
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r && r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r && r.result ? r.result.value : undefined;
}

const HELPERS = "var callN = function(name, args){ return new Promise(function(resolve){ var done=false; var timer=setTimeout(function(){ if(done) return; done=true; resolve({timeout:true}); },2500); try { legacyNativeCmder.call.apply(legacyNativeCmder,[name].concat(args, [function(v){ if(done) return; done=true; clearTimeout(timer); resolve({ok:true,value:v}); }])); } catch(e){ if(done) return; done=true; clearTimeout(timer); resolve({ok:false,error:String(e)}); } }); };";

async function main() {
  const targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list');
  const page = (targets || []).find((t) => t.type === 'page');
  if (!page) { console.error('no page target; 请先以调试端口启动客户端'); process.exit(1); }
  const cdp = await connect(page.webSocketDebuggerUrl);
  const report = { capturedAt: new Date().toISOString(), steps: {} };

  // A. 能力/状态自省
  report.steps.capabilities = await evaluate(cdp, '(function(){' + HELPERS + ' return (async function(){'
    + ' var out = { cmder: typeof legacyNativeCmder, channel: typeof channel };'
    + ' try { out.methods = Object.getOwnPropertyNames(Object.getPrototypeOf(legacyNativeCmder)).filter(function(k){ return typeof legacyNativeCmder[k] === "function"; }); } catch(e) {}'
    + ' out.notificationState = await callN("os.queryUserNotificationState", []);'
    + ' out.trayWasInstall = await callN("trayicon.wasInstall", []);'
    + ' out.trayIcon = await callN("trayicon.getIcon", []);'
    + ' out.trayToolTip = await callN("trayicon.getToolTip", []);'
    + ' return JSON.stringify(out); })(); })()');

  // B. 托盘 click / rightclick 注册与注销
  report.steps.trayEvents = await evaluate(cdp, '(function(){' + HELPERS + ' var out = {};'
    + ' function cb(){ window.__probeTrayClick = (window.__probeTrayClick || 0) + 1; }'
    + ' try { legacyNativeCmder.appendRegisterCall("click","trayicon",cb); out.clickRegistered = true; } catch(e) { out.clickRegisterError = String(e); }'
    + ' try { legacyNativeCmder.removeRegisterCall("click","trayicon",cb); out.clickRemoved = true; } catch(e) { out.clickRemoveError = String(e); }'
    + ' function cb2(){ window.__probeTrayRightClick = (window.__probeTrayRightClick || 0) + 1; }'
    + ' try { legacyNativeCmder.appendRegisterCall("rightclick","trayicon",cb2); out.rightClickRegistered = true; } catch(e) { out.rightClickRegisterError = String(e); }'
    + ' try { legacyNativeCmder.removeRegisterCall("rightclick","trayicon",cb2); out.rightClickRemoved = true; } catch(e) { out.rightClickRemoveError = String(e); }'
    + ' return JSON.stringify(out); })()');

  // C. 全局热键注册/结果/注销
  report.steps.hotkey = await evaluate(cdp, '(function(){ return new Promise(function(resolve){'
    + ' var result = null; var done = false;'
    + ' function cleanupAndResolve(extra){ if (done) return; done = true;'
    + '   try { legacyNativeCmder.removeRegisterCall("RegisterHotkeyResult","winhelper",onResult); } catch(e) {}'
    + '   try { legacyNativeCmder.call("winhelper.unregisterHotkey","extrancm-probe",true,{id:"probe"},function(){ resolve(JSON.stringify(Object.assign({registered:result},extra,{unregistered:true}))); }); }'
    + '   catch(e){ resolve(JSON.stringify(Object.assign({registered:result},extra,{unregisterError:String(e)}))); }'
    + ' }'
    + ' function onResult(name,isGlobal,code,extra){ result = {name:name,isGlobal:isGlobal,code:code,id:extra&&extra.id}; cleanupAndResolve({}); }'
    + ' try { legacyNativeCmder.appendRegisterCall("RegisterHotkeyResult","winhelper",onResult); } catch(e) { resolve(JSON.stringify({appendError:String(e)})); return; }'
    + ' try { legacyNativeCmder.call("winhelper.registerHotkey","extrancm-probe",["17","18","16","77"],true,{id:"probe"}); } catch(e) { resolve(JSON.stringify({callError:String(e)})); return; }'
    + ' setTimeout(function(){ cleanupAndResolve({timeout:true}); }, 3000);'
    + ' }); })()');

  // D. 系统通知（托盘气泡）
  report.steps.notify = await evaluate(cdp, '(function(){' + HELPERS + ' try {'
    + ' legacyNativeCmder.call("trayicon.popBalloon", { title: "ExtraNCM 探测", text: "如果你看到这条系统通知，说明通知能力可用", icon: "path", hasSound: false, delayTime: 2000 });'
    + ' return JSON.stringify({called:true}); } catch(e) { return JSON.stringify({called:false,error:String(e)}); } })()');

  // E. 清理确认
  report.steps.cleanup = await evaluate(cdp, '(function(){' + HELPERS + ' return (async function(){'
    + ' var out = {};'
    + ' try { legacyNativeCmder.clearRegisterCall("click","trayicon"); out.clearedClick = true; } catch(e) { out.clearClickError = String(e); }'
    + ' try { legacyNativeCmder.clearRegisterCall("rightclick","trayicon"); out.clearedRightClick = true; } catch(e) { out.clearRightClickError = String(e); }'
    + ' out.trayAfter = await callN("trayicon.getToolTip", []);'
    + ' return JSON.stringify(out); })(); })()');

  cdp.close();
  const lines = ['# 客户端托管服务探测（F5）', '', '> 采集时间：' + report.capturedAt, '', '```json', JSON.stringify(report, null, 2), '```', ''];
  writeFileSync(OUT, lines.join('\n'), 'utf8');
  console.log(JSON.stringify(report, null, 2));
}

main().catch((e) => { console.error('probe failed:', e); process.exit(1); });
