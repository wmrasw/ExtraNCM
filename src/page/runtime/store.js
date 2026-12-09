// 页面运行时 - 从 React fiber 找到 dva store，缓存播放状态（同步 API 的基础）
import { log } from './core.js';

let store = null;
let timer = null;
let snapshot = { song: null, playing: null, updatedAt: 0, found: false };
let progress = { playId: null, current: 0, ratio: 0, updatedAt: 0 };
let progressBusy = false;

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
      progress.playId = playId;
      progress.current = v.playedTime;
      progress.updatedAt = Date.now();
      var durationMs = (s.song.data && s.song.data.duration) || 0;
      progress.ratio = durationMs > 0 ? Math.min(1, (v.playedTime * 1000) / durationMs) : 0;
    }
  }
  try { c.call('audioplayer.getPlayedTime', { playId: playId }, finish); }
  catch (e) { progressBusy = false; }
  setTimeout(function () { if (!done) { done = true; progressBusy = false; } }, 1500);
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
