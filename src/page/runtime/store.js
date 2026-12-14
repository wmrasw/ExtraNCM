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
const eventListeners = new Map();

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
    if (songKey !== lastSongKey) {
      lastSongKey = songKey;
      progressOffset = 0;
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
  var s = snapshot;
  if (!s.song || !s.playing) return;
  var playId = s.playing.playId || s.song.playId || '';
  if (!playId) return;
  var c = window.legacyNativeCmder;
  if (!c || typeof c.call !== 'function') return;
  progressBusy = true;
  var done = false;
  function finish(v) {
    if (done) return;
    done = true;
    progressBusy = false;
    if (v && typeof v.playedTime === 'number') {
      if (progress.playId && String(progress.playId) !== String(playId)) progressOffset = 0;
      progress.playId = playId;
      var rawTime = Math.max(0, Number(v.playedTime) || 0);
      var actual = Math.max(0, rawTime + progressOffset);
      progress.current = actual;
      progress.updatedAt = Date.now();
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

export function noteSeek(seconds) {
  try {
    var target = Number(seconds);
    if (!isFinite(target)) return;
    var s = snapshot;
    var durationMs = (s.song && s.song.data && s.song.data.duration) || 0;
    var duration = durationMs > 0 ? durationMs / 1000 : 0;
    target = Math.max(0, duration > 0 ? Math.min(duration, target) : target);
    progressOffset = progressOffset + (target - (Number(progress.current) || 0));
    progress.current = target;
    progress.updatedAt = Date.now();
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
