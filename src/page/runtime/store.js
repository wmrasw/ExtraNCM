// 页面运行时 - 从 React fiber 找到 dva store，缓存播放状态（同步 API 的基础）
import { log } from './core.js';

let store = null;
let timer = null;
let snapshot = { song: null, playing: null, updatedAt: 0, found: false };
let progress = { playId: null, current: 0, ratio: 0, updatedAt: 0 };
let progressBusy = false;

let lastSongKey = null;
let lastState = null;
let lastProgressKey = null;
let progressOffset = 0; // seek 后 getPlayedTime 仍返回旧时间轴，用 offset 校正到真实位置
let lastRawProgress = null; // { time, at, playId, playing }：最近一次 getPlayedTime 原始时间轴
let pendingSeek = null; // { target, at, playId, playing }：缺少原始时间基线时的待校准 seek
let lastSeekNote = null; // { target, at, playId, source }：避免 ctx.ncm.seek 与原生 Seek 事件重复校准
let nativeAudioBound = false;
let legacyEventBound = false;
let progressEmitAt = 0;
const eventListeners = new Map();

function isPlayingNow() {
  try { return !!(snapshot.playing && Number(snapshot.playing.playingState) === 2); } catch (e) { return false; }
}

function estimateRawNow(playId) {
  if (!lastRawProgress || String(lastRawProgress.playId) !== String(playId)) return null;
  var value = Number(lastRawProgress.time) || 0;
  if (lastRawProgress.playing && isPlayingNow() && Date.now() > lastRawProgress.at) {
    value += (Date.now() - lastRawProgress.at) / 1000;
  }
  return value;
}

// 客户端 AudioPlayer 的 subscribePlayStatus 是可靠的原生进度/seek/播放状态来源（"seek" 拖动结束、
// "playprogress" 约 30ms 一次、"playstate" 暂停/恢复）；旧版事件桥 legacyNativeCmder 仅作回退。
function findAudioPlayer() {
  try {
    var req = window.__NCM_REQUIRE__;
    if (!req) return null;
    var cache = null;
    try { cache = req.c || null; } catch (e) {}
    if (cache) {
      var ids = [];
      try { ids = Object.keys(cache); } catch (e) {}
      for (var i = 0; i < ids.length; i++) {
        var mod = null;
        try { mod = cache[ids[i]]; } catch (e) { continue; }
        var exp = mod && mod.exports;
        if (exp && exp.AudioPlayer && typeof exp.AudioPlayer.subscribePlayStatus === 'function') return exp.AudioPlayer;
      }
    }
    if (typeof req === 'function') {
      var known = req(4);
      if (known && known.AudioPlayer && typeof known.AudioPlayer.subscribePlayStatus === 'function') return known.AudioPlayer;
    }
  } catch (e) {}
  return null;
}

function onNativePlayState(payload) {
  try {
    var eventId = payload && payload.resumeOrPauseId ? String(payload.resumeOrPauseId) : '';
    var next = null;
    if (/\|resume\|/.test(eventId)) next = 2;
    else if (/\|pause\|/.test(eventId)) next = 1;
    if (next == null) return;
    if (snapshot.playing) snapshot.playing.playingState = next;
    snapshot.updatedAt = Date.now();
    if (next !== lastState) {
      lastState = next;
      emitEvent('playback-state', { state: eventStateName(next), playingState: next });
    }
  } catch (e) {}
}

function bindNativeSeekEvents() {
  if (nativeAudioBound) return;
  var ap = findAudioPlayer();
  if (ap) {
    try {
      ap.subscribePlayStatus({ type: 'playprogress', callback: function (payload) {
        try { if (payload) onNativeProgress(payload.playId, payload.current); } catch (e) {}
      } });
      ap.subscribePlayStatus({ type: 'seek', callback: function (payload) {
        try {
          if (!payload) return;
          var target = Number(payload.position);
          if (!isFinite(target) || target < 0) return;
          noteSeek(target, { source: 'native', playId: payload.playId ? String(payload.playId) : '' });
        } catch (e) {}
      } });
      ap.subscribePlayStatus({ type: 'playstate', callback: function (payload) {
        try { onNativePlayState(payload); } catch (e) {}
      } });
      nativeAudioBound = true;
      return;
    } catch (e) { log('订阅 AudioPlayer 事件失败:', e); }
  }
  if (legacyEventBound) return;
  var c = window.legacyNativeCmder;
  if (!c || typeof c.appendRegisterCall !== 'function') return;
  try {
    c.appendRegisterCall('Seek', 'audioplayer', function (playId, eventName, code, seconds) {
      try {
        var target = Number(seconds);
        if (!isFinite(target) || target < 0) return;
        noteSeek(target, { source: 'native', playId: playId ? String(playId) : '' });
      } catch (e) {}
    });
    c.appendRegisterCall('PlayProgress', 'audioplayer', function (playId, current) {
      try { onNativeProgress(playId, current); } catch (e) {}
    });
    legacyEventBound = true;
  } catch (e) { log('注册原生回退事件失败:', e); }
}

function onNativeProgress(playId, current) {
  var target = Number(current);
  if (!isFinite(target) || target < 0) return;
  var now = Date.now();
  var snapPlayId = (snapshot.playing && snapshot.playing.playId) || '';
  var knownPlayId = snapPlayId || progress.playId || '';
  if (playId && knownPlayId && String(playId) !== String(knownPlayId)) return;
  // 暂停时 PlayProgress 可能是缓存/旧值（实测出现 60.16s vs 目标 45.2s）；暂停中的 seek 交给 Seek 与回读，恢复播放后再用 PlayProgress 对齐。
  if (!isPlayingNow()) return;
  var song = snapshot.song;
  var durationMs = (song && song.data && song.data.duration) || 0;
  var duration = durationMs > 0 ? durationMs / 1000 : 0;
  var pid = playId ? String(playId) : knownPlayId;
  var raw = estimateRawNow(pid);
  if (raw != null) {
    progressOffset = target - raw;
    pendingSeek = null;
  } else {
    pendingSeek = { target: target, at: now, playId: pid, playing: true };
  }
  progress.playId = pid || progress.playId;
  progress.current = target;
  progress.updatedAt = now;
  progress.ratio = duration > 0 ? Math.min(1, target / duration) : 0;
  lastProgressKey = String(progress.playId || '') + ':' + String(target);
  if (now - progressEmitAt >= 250) {
    progressEmitAt = now;
    emitEvent('progress', { position: target, duration: duration, ratio: progress.ratio, playId: progress.playId || pid || null });
  }
}

function eventStateName(value) {
  if (value === 2) return 'playing';
  if (value === 1) return 'paused';
  if (value === -1) return 'ended';
  if (value === 0) return 'stopped';
  return 'unknown';
}
function emitEvent(type, payload) {
  var set = eventListeners.get(type);
  if (!set) return;
  Array.from(set).forEach(function (fn) {
    try { fn(payload); } catch (e) { log('播放事件处理失败:', type, e); }
  });
}
export function onPlaybackEvent(type, fn) {
  var allowed = ['song-changed', 'playback-state', 'progress'];
  if (allowed.indexOf(String(type)) < 0) throw new Error('未知播放事件: ' + type);
  if (typeof fn !== 'function') throw new Error('事件回调必须是函数');
  var key = String(type);
  var set = eventListeners.get(key);
  if (!set) { set = new Set(); eventListeners.set(key, set); }
  set.add(fn);
  var off = function () { set.delete(fn); if (!set.size) eventListeners.delete(key); };
  return off;
}


export function findStore() {
  try {
    var root = document.getElementById('root');
    if (!root) return null;
    var container = root._reactRootContainer || root.__reactRootContainer;
    var fiber = container && container._internalRoot && container._internalRoot.current;
    if (!fiber) return null;
    var stack = [fiber];
    var seen = 0;
    while (stack.length && seen < 4000) {
      var f = stack.pop();
      seen++;
      if (!f) continue;
      try {
        var mp = f.memoizedProps;
        if (mp) {
          if (mp.store && typeof mp.store.getState === 'function') return mp.store;
          if (mp.value && typeof mp.value.getState === 'function' && mp.value.dispatch) return mp.value;
        }
        var sn = f.stateNode;
        if (sn && sn.store && typeof sn.store.getState === 'function') return sn.store;
      } catch (e) {}
      try { if (f.child) stack.push(f.child); if (f.sibling) stack.push(f.sibling); } catch (e) {}
    }
  } catch (e) {}
  return null;
}

function parseMaybe(v) {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch (e) { return null; }
}

function buildSong(playing) {
  if (!playing) return null;
  var track = parseMaybe(playing.curTrack);
  if (!track && playing.resourceTrackId) {
    track = { id: playing.resourceTrackId, name: playing.resourceName, duration: (playing.resourceDuration || 0) * 1000 };
  }
  if (!track || typeof track !== 'object' || !track.id) return null;
  var artists = parseMaybe(playing.resourceArtists);
  return {
    data: track,
    from: { fm: false },
    artists: Array.isArray(artists) ? artists : (track.artists || null),
    playId: playing.playId || null,
    state: playing.playingState,
    volume: playing.playingVolume
  };
}

function refresh() {
  if (!store) store = findStore();
  if (!store) return;
  snapshot.found = true;
  try {
    var st = store.getState();
    snapshot.playing = st && st.playing ? st.playing : null;
    snapshot.song = buildSong(snapshot.playing);
    snapshot.updatedAt = Date.now();
    var songKey = snapshot.song && snapshot.song.data && snapshot.song.data.id ? String(snapshot.song.data.id) : null;
    var newPlayId = snapshot.playing && snapshot.playing.playId ? String(snapshot.playing.playId) : '';
    if (songKey !== lastSongKey) {
      lastSongKey = songKey;
      progressOffset = 0;
      lastRawProgress = null;
      if (pendingSeek && pendingSeek.playId && String(pendingSeek.playId) !== newPlayId) pendingSeek = null;
      if (lastSeekNote && lastSeekNote.playId && String(lastSeekNote.playId) !== newPlayId) lastSeekNote = null;
      emitEvent('song-changed', snapshot.song);
    }
    var state = snapshot.playing ? Number(snapshot.playing.playingState) : null;
    if (state !== lastState) {
      lastState = state;
      emitEvent('playback-state', { state: eventStateName(state), playingState: state });
    }
  } catch (e) {}
}

export function startStorePolling() {
  if (timer) return;
  bindNativeSeekEvents();
  refresh();
  refreshProgress();
  var ticks = 0;
  timer = setInterval(function () {
    refresh();
    ticks++;
    if (ticks % 2 === 0) refreshProgress();
  }, 500);
}

export function getPlayingSnapshot() { return snapshot; }

export function getProgressSnapshot() { return progress; }

function refreshProgress() {
  if (progressBusy) return;
  bindNativeSeekEvents();
  var s = snapshot;
  if (!s.song || !s.playing) return;
  var playId = s.playing.playId || s.song.playId || '';
  if (!playId) return;
  // 快照 playId 还没切到新会话时不要用旧时间轴覆盖已收到的 seek 目标。
  if (pendingSeek && pendingSeek.playId && String(pendingSeek.playId) !== String(playId)) return;
  var c = window.legacyNativeCmder;
  if (!c || typeof c.call !== 'function') return;
  progressBusy = true;
  var done = false;
  function finish(v) {
    if (done) return;
    done = true;
    progressBusy = false;
    if (v && typeof v.playedTime === 'number') {
      var rawTime = Math.max(0, Number(v.playedTime) || 0);
      var now = Date.now();
      var playingNow = isPlayingNow();
      if (progress.playId && String(progress.playId) !== String(playId)) {
        progressOffset = 0;
        lastRawProgress = null;
        if (!pendingSeek || String(pendingSeek.playId || '') !== String(playId)) pendingSeek = null;
        if (!lastSeekNote || String(lastSeekNote.playId || '') !== String(playId)) lastSeekNote = null;
      }
      if (pendingSeek && (!pendingSeek.playId || String(pendingSeek.playId) === String(playId))) {
        var elapsed = pendingSeek.playing && now > pendingSeek.at ? (now - pendingSeek.at) / 1000 : 0;
        progressOffset = pendingSeek.target - Math.max(0, rawTime - elapsed);
        pendingSeek = null;
      }
      lastRawProgress = { time: rawTime, at: now, playId: playId, playing: playingNow };
      progress.playId = playId;
      var actual = Math.max(0, rawTime + progressOffset);
      progress.current = actual;
      progress.updatedAt = now;
      var durationMs = (s.song.data && s.song.data.duration) || 0;
      progress.ratio = durationMs > 0 ? Math.min(1, (actual * 1000) / durationMs) : 0;
      var progressKey = playId + ':' + String(actual);
      if (progressKey !== lastProgressKey) {
        lastProgressKey = progressKey;
        emitEvent('progress', { position: progress.current, duration: durationMs / 1000, ratio: progress.ratio, playId: playId });
      }
    }
  }
  try { c.call('audioplayer.getPlayedTime', { playId: playId }, finish); }
  catch (e) { progressBusy = false; }
  setTimeout(function () { if (!done) { done = true; progressBusy = false; } }, 1500);
}

export function noteSeek(seconds, options) {
  try {
    var target = Number(seconds);
    if (!isFinite(target)) return;
    var s = snapshot;
    var durationMs = (s.song && s.song.data && s.song.data.duration) || 0;
    var duration = durationMs > 0 ? durationMs / 1000 : 0;
    target = Math.max(0, duration > 0 ? Math.min(duration, target) : target);
    var snapPlayId = (s.playing && s.playing.playId) || '';
    var eventPlayId = options && options.playId ? String(options.playId) : '';
    var playId = eventPlayId || snapPlayId || progress.playId || '';
    var source = options && options.source ? String(options.source) : 'custom';
    var now = Date.now();
    // 原生事件可能先于 store 快照切到新 playId：先记录待校准目标，等快照追上后再按新时间轴校准。
    if (eventPlayId && snapPlayId && eventPlayId !== snapPlayId) {
      pendingSeek = { target: target, at: now, playId: eventPlayId, playing: isPlayingNow() };
      lastSeekNote = { target: target, at: now, playId: eventPlayId, source: source };
      progress.current = target;
      progress.updatedAt = now;
      progress.ratio = duration > 0 ? Math.min(1, target / duration) : 0;
      lastProgressKey = String(eventPlayId) + ':' + String(target);
      emitEvent('progress', { position: target, duration: duration, ratio: progress.ratio, playId: eventPlayId });
      return;
    }
    // ctx.ncm.seek 已乐观更新，原生随后回传同一 Seek 事件时不再重复调整 offset。
    if (source === 'native' && lastSeekNote
      && String(lastSeekNote.playId || '') === String(playId || '')
      && Math.abs(target - lastSeekNote.target) <= 1
      && now - lastSeekNote.at < 1200) {
      var prev = Number(progress.current) || 0;
      lastSeekNote = { target: target, at: now, playId: playId, source: source };
      if (pendingSeek) pendingSeek.target = target;
      progress.current = target;
      progress.updatedAt = now;
      progress.ratio = duration > 0 ? Math.min(1, target / duration) : 0;
      if (Math.abs(target - prev) > 0.1) {
        emitEvent('progress', { position: target, duration: duration, ratio: progress.ratio, playId: progress.playId || playId || null });
      }
      return;
    }
    var raw = estimateRawNow(playId);
    if (raw != null) {
      progressOffset = target - raw;
      pendingSeek = null;
    } else {
      pendingSeek = { target: target, at: now, playId: playId, playing: isPlayingNow() };
    }
    lastSeekNote = { target: target, at: now, playId: playId, source: source };
    progress.playId = playId || progress.playId;
    progress.current = target;
    progress.updatedAt = now;
    progress.ratio = duration > 0 ? Math.min(1, target / duration) : 0;
    lastProgressKey = String(progress.playId || '') + ':' + String(target);
    if (progress.playId || (s.playing && s.playing.playId)) {
      emitEvent('progress', { position: target, duration: duration, ratio: progress.ratio, playId: progress.playId || (s.playing && s.playing.playId) || null });
    }
  } catch (e) {}
}

export function getStore() {
  if (!store) store = findStore();
  return store;
}

export function dispatchPlaying(type, payload) {
  var s = getStore();
  if (!s) { log('dva store 未找到，无法 dispatch', type); return false; }
  try {
    s.dispatch(payload === undefined ? { type: type } : { type: type, payload: payload });
    return true;
  } catch (e) { log('dispatch 失败', type, e); return false; }
}
