// A2 跟进实验：store 状态形状 / 事件 / Fetch 对不同阶段的可见性
import { writeFileSync } from 'node:fs';
const PORT = Number(process.argv[2] || 0);
const OUT = 'poc/artifacts/a2-probe2.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function httpJSON(url) { const ac = new AbortController(); const t = setTimeout(() => ac.abort(), 2000); try { const r = await fetch(url, { signal: ac.signal }); return r.ok ? r.json() : null; } catch { return null; } finally { clearTimeout(t); } }
function connect(wsUrl) { return new Promise((resolve, reject) => {
  const ws = new WebSocket(wsUrl); let seq = 0; const pending = new Map(); const listeners = [];
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(String(m.id))) { const p = pending.get(String(m.id)); pending.delete(String(m.id)); m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result); return; } listeners.forEach((fn) => { try { fn(m); } catch (e) {} }); };
  ws.onerror = () => reject(new Error('ws error'));
  ws.onopen = () => resolve({ send: (method, params) => new Promise((res, rej) => { const id = ++seq; pending.set(String(id), { resolve: res, reject: rej }); ws.send(JSON.stringify({ id, method, params: params || {} })); }), on: (fn) => listeners.push(fn), close: () => ws.close() });
}); }
async function ev(cdp, expression) { const r = await cdp.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r && r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails).slice(0, 300)); return r && r.result ? r.result.value : undefined; }
const report = { startedAt: new Date().toISOString(), steps: {} };
async function main() {
  const targets = await httpJSON('http://127.0.0.1:' + PORT + '/json/list');
  const page = (targets || []).find((t) => t.type === 'page');
  if (!page) throw new Error('no page target');
  const cdp = await connect(page.webSocketDebuggerUrl);
  await cdp.send('Page.enable').catch(() => {});
  await cdp.send('Runtime.enable').catch(() => {});

  // A. store 形状
  report.steps.storeShape = await ev(cdp, "(function(){ function safe(x,n){ try{ var s=JSON.stringify(x); return s?s.slice(0,n||800):String(x);}catch(e){return String(x);} } var root=document.getElementById('root'); var container=root&&(root._reactRootContainer||root.__reactRootContainer); var fiber=container&&container._internalRoot&&container._internalRoot.current; var found=null,stack=fiber?[fiber]:[],seen=0; while(stack.length&&seen<4000&&!found){ var f=stack.pop(); seen++; try{ var mp=f.memoizedProps; if(mp){ if(mp.store&&typeof mp.store.getState==='function'){found=mp.store;break;} if(mp.value&&typeof mp.value.getState==='function'&&mp.value.dispatch){found=mp.value;break;} } }catch(e){} try{ if(f.child)stack.push(f.child); if(f.sibling)stack.push(f.sibling);}catch(e){} } if(!found) return JSON.stringify({found:false}); window.__A2_STORE__=found; var st=found.getState(); var out={found:true, playingListKeys: st.playingList?Object.keys(st.playingList).slice(0,20):null, playingListSample: st.playingList?{curPlayingList: safe(st.playingList.curPlayingList,300), listLength: st.playingList.list?st.playingList.list.length:null, currentIndex: st.playingList.currentIndex}:null, playing: { playId: st.playing.playId, playingState: st.playing.playingState, resourceTrackId: st.playing.resourceTrackId, resourceName: st.playing.resourceName, resourceDuration: st.playing.resourceDuration, curTrack: safe(st.playing.curTrack,300), curPlaying: safe(st.playing.curPlaying,300), curVoice: safe(st.playing.curVoice,200), resourceArtists: safe(st.playing.resourceArtists,200), playingVolume: st.playing.playingVolume } }; return JSON.stringify(out); })()").catch((e) => 'ERR:' + e.message);

  // B. 播放按钮候选
  report.steps.buttons = await ev(cdp, "(function(){ var out=[]; var els=document.querySelectorAll('button,[role=button],[class*=Button],[class*=Btn]'); for(var i=0;i<els.length&&out.length<60;i++){ var e=els[i]; var r=e.getBoundingClientRect(); if(r.width<10||r.height<10) continue; var info={tag:e.tagName, cls:String(e.className).slice(0,80), title:e.getAttribute('title'), aria:e.getAttribute('aria-label'), text:(e.innerText||'').slice(0,20), x:Math.round(r.x), y:Math.round(r.y), w:Math.round(r.width), h:Math.round(r.height)}; if(/play|播放|pause|暂停/i.test((info.title||'')+(info.aria||'')+(info.text||'')+(info.cls||''))) out.push(info); } return JSON.stringify(out); })()").catch((e) => 'ERR:' + e.message);

  // C. 事件 + resume 尝试后状态
  report.steps.events2 = await ev(cdp, "(function(){ return new Promise(function(resolve){ var store=window.__A2_STORE__; var events=[]; var regs=[]; [['PlayProgress','audioplayer'],['PlayState','audioplayer'],['Seek','audioplayer'],['Load','audioplayer'],['SongChange','audioplayer']].forEach(function(p){ try{ var cb=function(){ var args=Array.prototype.slice.call(arguments); events.push({ev:p[0],args:args.map(function(a){try{return JSON.stringify(a).slice(0,200);}catch(e){return String(a);}})}); }; legacyNativeCmder.appendRegisterCall(p[0],p[1],cb); regs.push([p[0],p[1],cb]); }catch(e){} }); var before=null; try{ before=JSON.stringify(store.getState().playing.playingState); }catch(e){} setTimeout(function(){ try{ store.dispatch({type:'playing/switchResumeOrPause'}); }catch(e){ try{ store.dispatch({type:'playing/resume'}); }catch(x){} } },600); setTimeout(function(){ regs.forEach(function(r){ try{ legacyNativeCmder.removeRegisterCall(r[0],r[1],r[2]); }catch(e){} }); var after=null; try{ after=JSON.stringify(store.getState().playing.playingState); }catch(e){} resolve(JSON.stringify({registered:regs.length,eventCount:events.length,events:events.slice(0,30),playingStateBefore:before,playingStateAfter:after})); },5000); }); })()").catch((e) => 'ERR:' + e.message);

  // D. Fetch 可见性：Request 阶段 + Response 阶段 + Network 拦截
  async function fetchTest(stage) {
    const res = { stage: stage, paused: 0, urls: [], errors: [] };
    let paused = new Set();
    const handler = async (m) => {
      if (m.method === 'Fetch.requestPaused') { res.paused++; if (res.urls.length < 10) res.urls.push((m.params.request || {}).url || ''); const id = m.params.requestId; paused.add(id); try { await cdp.send('Fetch.continueRequest', { requestId: id }); } catch (e) {} paused.delete(id); }
    };
    cdp.on(handler);
    try {
      await cdp.send('Fetch.enable', { patterns: [{ urlPattern: '*', requestStage: stage }] });
      await cdp.send('Page.reload', { ignoreCache: false });
      await sleep(8000);
    } catch (e) { res.errors.push(String(e.message || e).slice(0, 200)); }
    finally { for (const id of paused) { try { await cdp.send('Fetch.continueRequest', { requestId: id }); } catch (e) {} } try { await cdp.send('Fetch.disable'); } catch (e) {} }
    return res;
  }
  report.steps.fetchRequestStage = await fetchTest('Request');
  report.steps.fetchResponseStage = await fetchTest('Response');
  try {
    let intercepted = 0;
    cdp.on((m) => { if (m.method === 'Network.requestIntercepted') intercepted++; });
    await cdp.send('Network.setRequestInterception', { patterns: [{ urlPattern: '*' }] });
    await cdp.send('Page.reload', { ignoreCache: false });
    await sleep(6000);
    report.steps.networkInterception = { supported: true, intercepted: intercepted };
    await cdp.send('Network.setRequestInterception', { patterns: [] }).catch(() => {});
  } catch (e) { report.steps.networkInterception = { supported: false, error: String(e.message || e).slice(0, 200) }; }
  report.finishedAt = new Date().toISOString();
  cdp.close();
  writeFileSync(OUT, JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2).slice(0, 7000));
}
main().catch((e) => { console.error('probe2 failed:', e); process.exit(1); });
