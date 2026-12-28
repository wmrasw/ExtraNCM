// 伴生助手进程管理（桌面歌词/悬浮窗等原生能力）
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { log } from '../shared/util.mjs';

export function createHelperManager({ rootDir, onEvent, onExit }) {
  const exe = join(rootDir, 'helper', 'bin', 'extrancm-helper.exe');
  const state = { available: existsSync(exe), running: false, child: null, pending: new Map(), seq: 0, buffer: '', lastError: null, capabilities: null };
  const MAX_BUFFER = 1024 * 1024;

  function handleLine(line) {
    if (!line.trim()) return;
    let msg;
    try { msg = JSON.parse(line); } catch (e) { return; }
    if (msg && msg.event) {
      try { if (typeof onEvent === 'function') onEvent(msg); } catch (e) { log('helper event handler error:', String((e && e.message) || e)); }
      return;
    }
    const p = state.pending.get(String(msg.id));
    if (!p) return;
    state.pending.delete(String(msg.id));
    clearTimeout(p.timer);
    if (msg.ok) p.resolve(msg.result);
    else p.reject(new Error(msg.error || 'helper error'));
  }

  function start() {
    if (!state.available || state.running) return state.running;
    try {
      state.child = spawn(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      state.running = true;
      state.lastError = null;
      state.child.stdout.on('data', (d) => {
        state.buffer += d.toString('utf8');
        if (state.buffer.length > MAX_BUFFER) {
          state.buffer = '';
          state.lastError = 'helper output buffer overflow';
          try { state.child.kill(); } catch (e) {}
          return;
        }
        let i;
        while ((i = state.buffer.indexOf('\n')) >= 0) {
          const line = state.buffer.slice(0, i);
          state.buffer = state.buffer.slice(i + 1);
          handleLine(line);
        }
      });
      state.child.stderr.on('data', (d) => { state.lastError = d.toString('utf8').slice(0, 300); });
      state.child.on('exit', (code, signal) => {
        state.running = false;
        state.child = null;
        state.capabilities = null;
        for (const [, p] of state.pending) { clearTimeout(p.timer); p.reject(new Error('helper exited')); }
        state.pending.clear();
        try { if (typeof onExit === 'function') onExit({ code: code, signal: signal }); } catch (e) { log('helper exit handler error:', String((e && e.message) || e)); }
      });
      // 启动后主动探测一次能力/版本，供 /api/helper/status、管理器与诊断展示；失败不阻塞调用。
      request('capabilities', {}, 1500).then((caps) => { state.capabilities = caps || null; }).catch(() => {});
      return true;
    } catch (e) {
      state.lastError = String((e && e.message) || e);
      return false;
    }
  }

  function request(method, params, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
      if (!state.available) return reject(new Error('helper 未安装（缺少 helper/bin/extrancm-helper.exe）'));
      if (!state.running && !start()) return reject(new Error('helper 启动失败: ' + (state.lastError || 'unknown')));
      const id = ++state.seq;
      const timer = setTimeout(() => { state.pending.delete(String(id)); reject(new Error('helper 超时: ' + method)); }, timeoutMs);
      state.pending.set(String(id), { resolve, reject, timer });
      try { state.child.stdin.write(JSON.stringify({ id, method, params: params || {} }) + '\n'); }
      catch (e) { clearTimeout(timer); state.pending.delete(String(id)); reject(e); }
    });
  }

  function status() {
    return { available: state.available, running: state.running, lastError: state.lastError, capabilities: state.capabilities };
  }

  function stop() {
    try { if (state.child) state.child.kill(); } catch (e) {}
    state.running = false;
    state.child = null;
  }

  return { exe, request, status, stop, start };
}
