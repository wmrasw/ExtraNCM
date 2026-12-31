// 伴生助手进程管理（桌面歌词/悬浮窗等原生能力）
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { log } from '../shared/util.mjs';

export function createHelperManager({ rootDir, onEvent, onExit, spawnFn }) {
  const exe = join(rootDir, 'helper', 'bin', 'extrancm-helper.exe');
  const spawnChild = typeof spawnFn === 'function' ? spawnFn : spawn;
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

  function rejectPending(reason) {
    for (const [, p] of state.pending) { clearTimeout(p.timer); p.reject(new Error(reason)); }
    state.pending.clear();
  }

  function start() {
    if (!state.available || state.running) return state.running;
    try {
      const child = spawnChild(exe, [], { stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
      state.child = child;
      state.running = true;
      state.lastError = null;
      state.buffer = '';
      // helper 崩溃/被杀后继续写 stdin 会触发 EPIPE；必须消费流错误并拒绝等待者，不能让未处理 error 崩溃 host。
      child.stdin.on('error', (err) => {
        if (state.child !== child) return;
        state.lastError = 'helper stdin error: ' + String((err && err.message) || err);
        rejectPending(state.lastError);
        try { child.kill(); } catch (e) {}
      });
      child.stdout.on('error', (err) => {
        if (state.child !== child) return;
        state.lastError = 'helper stdout error: ' + String((err && err.message) || err);
      });
      child.stderr.on('error', (err) => {
        if (state.child !== child) return;
        state.lastError = 'helper stderr error: ' + String((err && err.message) || err);
      });
      child.stdout.on('data', (d) => {
        if (state.child !== child) return;
        state.buffer += d.toString('utf8');
        if (state.buffer.length > MAX_BUFFER) {
          state.buffer = '';
          state.lastError = 'helper output buffer overflow';
          try { child.kill(); } catch (e) {}
          return;
        }
        let i;
        while ((i = state.buffer.indexOf('\n')) >= 0) {
          const line = state.buffer.slice(0, i);
          state.buffer = state.buffer.slice(i + 1);
          handleLine(line);
        }
      });
      child.stderr.on('data', (d) => {
        if (state.child !== child) return;
        state.lastError = d.toString('utf8').slice(0, 300);
      });
      child.on('error', (err) => {
        if (state.child !== child) return;
        const msg = 'helper 启动/运行错误: ' + String((err && err.message) || err);
        state.lastError = msg;
        state.running = false;
        state.child = null;
        state.capabilities = null;
        state.buffer = '';
        rejectPending(msg);
        try { if (typeof onExit === 'function') onExit({ code: null, signal: null, error: msg }); } catch (e) { log('helper exit handler error:', String((e && e.message) || e)); }
      });
      child.on('exit', (code, signal) => {
        if (state.child !== child) return;
        state.running = false;
        state.child = null;
        state.capabilities = null;
        state.buffer = '';
        rejectPending('helper exited');
        try { if (typeof onExit === 'function') onExit({ code: code, signal: signal }); } catch (e) { log('helper exit handler error:', String((e && e.message) || e)); }
      });
      // 启动后主动探测一次能力/版本，供 /api/helper/status、管理器与诊断展示；失败不阻塞调用。
      request('capabilities', {}, 1500).then((caps) => { state.capabilities = caps || null; }).catch(() => {});
      return true;
    } catch (e) {
      state.lastError = String((e && e.message) || e);
      state.running = false;
      state.child = null;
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
      const child = state.child;
      if (!child || !child.stdin || child.stdin.destroyed) { clearTimeout(timer); state.pending.delete(String(id)); reject(new Error('helper 未运行')); return; }
      try {
        child.stdin.write(JSON.stringify({ id, method, params: params || {} }) + '\n', function (err) {
          if (!err) return;
          const pending = state.pending.get(String(id));
          if (!pending) return;
          state.pending.delete(String(id));
          clearTimeout(pending.timer);
          pending.reject(err);
        });
      }
      catch (e) { clearTimeout(timer); state.pending.delete(String(id)); reject(e); }
    });
  }

  function status() {
    return { available: state.available, running: state.running, lastError: state.lastError, capabilities: state.capabilities };
  }

  function stop() {
    const child = state.child;
    state.running = false;
    state.child = null;
    state.capabilities = null;
    state.buffer = '';
    rejectPending('helper stopped');
    try { if (child) child.kill(); } catch (e) {}
  }

  return { exe, request, status, stop, start };
}
