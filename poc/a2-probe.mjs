// A2 播放状态 + hijack Fetch 可行性实验（只读/可回滚）
import { writeFileSync } from 'node:fs';

const PORT = Number(process.argv[2] || 0);
if (!PORT) { console.error('usage: node poc/a2-probe.mjs <cdpPort>'); process.exit(1); }
const OUT = 'poc/artifacts/a2-probe.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function httpJSON(url) {
  const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 2000);
  try { const r = await fetch(url, { signal: ac.signal }); return r.ok ? r.json() : null; } catch { return null; } finally { clearTimeout(t); }
}

function connect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let seq = 0; const pending = new Map(); const listeners = [];
    ws.onmessage = (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(String(m.id))) { const p = pending.get(String(m.id)); pending.delete(String(m.id)); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; }
      listeners.forEach((fn) => { try { fn(m); } catch (e) {} });
    };
    ws.onerror = () => reject(new Error('ws error'));
    ws.onopen = () => resolve({
      send: (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(String(id), { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); }),
      on: (fn) => listeners.push(fn),
      close: () => ws.close()
    });
  });
}

async function evaluate(cdp, expression) {
  const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r && r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 400));
  return r && r.result ? r.result.value : undefined;
}

const report = { startedAt: new Date().toISOString(), steps: {} };

async function main() {
  const targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list');
  const page = (targets || []).find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const cdp = await connect(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable').catch(() => {});
  await cdp.send('Runtime.enable').catch(() => {});

  // A. __autotest__
  report.steps.autotest = await evaluate(cdp, "(function(){ var a=window.__autotest__; if(!a) return JSON.stringify({exists:false}); var out={exists:true, own:Object.getOwnPropertyNames(a).slice(0,60), proto:Object.getOwnPropertyNames(Object.getPrototypeOf(a)).slice(0,60)}; ['playingInfo','playingStatus','playingProgress','playingPlaylist','playingIndex'].forEach(function(k){ try{ var v=a[k]; if(typeof v==='function') out[k]='function'; else if(v===undefined) out[k]='undefined'; else out[k]=JSON.stringify(v).slice(0,400); }catch(e){ out[k]='ERR:'+e.message; } }); return JSON.stringify(out); })()").catch((e) => 'ERR:' + e.message);

  // B. React fiber -> store
  report.steps.fiber = await evaluate(cdp, "(function(){ function safe(x){ try{ return JSON.stringify(x).slice(0,600);}catch(e){return String(x);} } var root=document.getElementById('root'); if(!root) return JSON.stringify({error:'no #root'}); var container=root._reactRootContainer||root.__reactRootContainer; var fiber=null; try{ fiber=(container&&container._internalRoot&&container._internalRoot.current)||null; }catch(e){} var found=null, seen=0, stack=fiber?[fiber]:[]; while(stack.length&&seen<4000){ var f=stack.pop(); seen++; if(!f) continue; try{ var mp=f.memoizedProps; if(mp){ if(mp.store&&typeof mp.store.getState==='function'){found=mp.store;break;} if(mp.value&&typeof mp.value.getState==='function'&&mp.value.dispatch){found=mp.value;break;} } var sn=f.stateNode; if(sn&&sn.store&&typeof sn.store.getState==='function'){found=sn.store;break;} }catch(e){} try{ if(f.child) stack.push(f.child); if(f.sibling) stack.push(f.sibling); }catch(e){} } var out={hasContainer:!!container, hasFiber:!!fiber, seen:seen, foundStore:!!found}; if(found){ window.__A2_STORE__=found; try{ var st=found.getState(); out.stateKeys=Object.keys(st).slice(0,30); var playing=st.playing||st.player; if(playing){ out.playingKeys=Object.keys(playing).slice(0,40); out.playingSample=safe({current:playing.current||playing.currentSong||playing.currentTrack||null, status:playing.status, progress:playing.progress}); } }catch(e){ out.getStateError=String(e); } } return JSON.stringify(out); })()").catch((e) => 'ERR:' + e.message);

  // C. 事件 + 控制（尝试 resume）
  report.steps.events = await evaluate(cdp, "(function(){ return new Promise(function(resolve){ var events=[]; var store=window.__A2_STORE__; var names=[['PlayProgress','audioplayer'],['PlayState','audioplayer'],['Seek','audioplayer'],['Load','audioplayer'],['SongChange','audioplayer']]; var regs=[]; names.forEach(function(p){ try{ var cb=function(){ var args=Array.prototype.slice.call(arguments); events.push({ev:p[0], args:args.map(function(a){try{return JSON.stringify(a).slice(0,200);}catch(e){return String(a);}})}); }; legacyNativeCmder.appendRegisterCall(p[0],p[1],cb); regs.push([p[0],p[1],cb]); }catch(e){} }); setTimeout(function(){ if(store){ try{ store.dispatch({type:'playing/switchResumeOrPause'}); }catch(e){ try{ store.dispatch({type:'playing/resume'}); }catch(x){} } } }, 800); setTimeout(function(){ regs.forEach(function(r){ try{ legacyNativeCmder.removeRegisterCall(r[0],r[1],r[2]); }catch(e){} }); resolve(JSON.stringify({registered:regs.length, eventCount:events.length, events:events.slice(0,40)})); }, 6000); }); })()").catch((e) => 'ERR:' + e.message);

  // D. webpack require 扫描（dva/store）
  report.steps.requireScan = await evaluate(cdp, "(function(){ var req=window.__NCM_REQUIRE__; if(!req||!req.c) return JSON.stringify({hasRequire:false}); var ids=Object.keys(req.c); var hits=[]; for(var i=0;i<ids.length&&hits.length<20;i++){ var mod=req.c[ids[i]]; if(!mod) continue; var exp; try{ exp=mod.exports; }catch(e){ continue; } if(!exp||typeof exp!=='object') continue; var keys; try{ keys=Object.keys(exp); }catch(e){ continue; } if(keys.length>200) keys=keys.slice(0,200); for(var k=0;k<keys.length;k++){ var v; try{ v=exp[keys[k]]; }catch(e){ continue; } if(v&&typeof v==='object'){ try{ if(typeof v.getState==='function'||typeof v.dispatch==='function'){ hits.push({id:ids[i], key:keys[k], getState:typeof v.getState==='function', dispatch:typeof v.dispatch==='function'}); break; } }catch(e){} } } } return JSON.stringify({hasRequire:true, modules:ids.length, hits:hits}); })()").catch((e) => 'ERR:' + e.message);

  // E. Network 读响应（只读）
  const net = { requests: [], bodies: [] };
  cdp.on((m) => {
    if (m.method === 'Network.responseReceived') {
      const r = m.params.response || {};
      if (r.url && /\/pub\/hybrid\/.*\.js$/.test(r.url)) net.requests.push({ id: m.params.requestId, url: r.url, status: r.status, mime: r.mimeType });
    }
  });
  await cdp.send('Network.enable').catch(() => {});
  await cdp.send('Page.reload', { ignoreCache: false });
  await sleep(12000);
  for (const req of net.requests.slice(0, 8)) {
    try {
      const body = await cdp.send('Network.getResponseBody', { requestId: req.id });
      net.bodies.push({ url: req.url, length: body && body.body ? body.body.length : 0, base64: body && body.base64Encoded });
    } catch (e) { net.bodies.push({ url: req.url, error: String(e.message || e).slice(0, 160) }); }
  }
  report.steps.networkRead = { count: net.requests.length, sample: net.requests.slice(0, 5).map((r) => r.url), bodies: net.bodies };

  // F. Fetch 拦截（Response 阶段）
  const fetchTest = { supported: false, paused: 0, bodies: [], errors: [] };
  const pausedIds = new Set();
  cdp.on(async (m) => {
    if (m.method === 'Fetch.requestPaused') {
      fetchTest.paused++;
      const id = m.params.requestId; pausedIds.add(id);
      try {
        const body = await cdp.send('Fetch.getResponseBody', { requestId: id });
        fetchTest.bodies.push({ url: m.params.request && m.params.request.url, length: body && body.body ? body.body.length : 0, base64: body && body.base64Encoded });
      } catch (e) { fetchTest.errors.push(String(e.message || e).slice(0, 160)); }
      try { await cdp.send('Fetch.continueRequest', { requestId: id }); } catch (e) {}
      pausedIds.delete(id);
    }
  });
  try {
    await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*app.chunk*', requestStage: 'Response' }] });
    fetchTest.supported = true;
    await cdp.send('Page.reload', { ignoreCache: false });
    await sleep(10000);
  } catch (e) {
    fetchTest.errors.push('Fetch.enable/reload failed: ' + String(e.message || e).slice(0, 200));
  } finally {
    for (const id of pausedIds) { try { await cdp.send('Fetch.continueRequest', { requestId: id }); } catch (e) {} }
    try { await cdp.send('Fetch.disable'); } catch (e) {}
  }
  report.steps.fetch = fetchTest;

  report.finishedAt = new Date().toISOString();
  cdp.close();
  writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2).slice(0, 6000));
}

main().catch((e) => { console.error('probe failed:', e); process.exit(1); });
