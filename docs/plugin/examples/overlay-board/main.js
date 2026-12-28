// overlay-board — v2 overlay 多窗口示例（ExtraNCM 1.1.25+）
// 同 owner 开两个窗口：桌面歌词条（默认底部居中、初始点透）+ 控制条（左上角）。
// 演示：handle id 隔离、page→host postMessage、host→page update、onReady/onClosed、
// ctx.events 播放事件、ctx.dispose 清理；歌词为示例句子，不是真实 LRC。
plugin.onLoad(async function (ctx) {
  var LINES = [
    '把晚风折成一只纸船',
    '沿着你哼的旋律靠岸',
    '窗外的灯火轻轻摇晃',
    '这一刻只想把歌听完'
  ];
  var state = {
    index: 0,
    song: '',
    artist: '',
    playing: false,
    progress: 0,
    clickThrough: true,
    ready: [],
    errors: []
  };
  var lyric = null;
  var controls = null;
  var offs = [];
  var closing = false;
  var disposed = false;
  var pushTimer = null;
  var syncTimer = null;
  var drag = null;

  function log(msg) { try { if (ctx.logger && ctx.logger.info) ctx.logger.info('overlay-board: ' + msg); } catch (e) {} }
  function normalizeSong(raw) {
    if (!raw || typeof raw !== 'object') return null;
    var data = raw.data && typeof raw.data === 'object' ? raw.data : raw;
    if (!data || (data.id == null && !data.name && !data.title)) return null;
    return { data: data, artists: raw.artists || data.artists || null };
  }
  function artistsText(raw) {
    var data = raw && raw.data ? raw.data : {};
    var list = data.artists || (raw && raw.artists);
    if (Array.isArray(list)) {
      var names = [];
      for (var i = 0; i < list.length; i++) {
        var it = list[i];
        var n = typeof it === 'string' ? it : (it && (it.name || it.nickname));
        if (n) names.push(String(n));
      }
      return names.join(' / ');
    }
    if (typeof data.artist === 'string') return data.artist;
    return '';
  }
  function applySong(raw) {
    var info = normalizeSong(raw);
    state.song = info ? String(info.data.name || info.data.title || '') : '';
    state.artist = info ? artistsText(info) : '';
  }
  function applyPlayback(raw) {
    if (!raw || typeof raw !== 'object') return;
    if (typeof raw.state === 'string') state.playing = raw.state === 'playing';
    if (typeof raw.playingState === 'number') state.playing = raw.playingState === 2;
  }
  function applyProgress(p) {
    if (!p || typeof p !== 'object') return;
    var ratio = Number(p.ratio);
    if (!isFinite(ratio)) {
      var pos = Number(p.position != null ? p.position : p.current);
      var dur = Number(p.duration);
      ratio = dur > 0 && isFinite(pos) ? pos / dur : 0;
    }
    state.progress = Math.round(Math.max(0, Math.min(1, ratio || 0)) * 1000) / 1000;
  }
  function lyricData() {
    return {
      song: state.song || '未在播放', artist: state.artist,
      line: LINES[state.index], index: state.index, count: LINES.length,
      playing: state.playing, progress: state.progress, clickThrough: state.clickThrough
    };
  }
  function controlData() {
    return { song: state.song || '未在播放', index: state.index, count: LINES.length, playing: state.playing, clickThrough: state.clickThrough };
  }
  function schedulePush() {
    if (disposed || pushTimer) return;
    pushTimer = setTimeout(function () { pushTimer = null; push(); }, 70);
  }
  function push() {
    if (disposed || !lyric || !controls) return;
    try { lyric.update(lyricData()).catch(function (e) { if (!closing) log('lyric.update: ' + (e && e.message || e)); }); } catch (e) {}
    try { controls.update(controlData()).catch(function (e) { if (!closing) log('controls.update: ' + (e && e.message || e)); }); } catch (e) {}
  }
  function callNcm(method, cb) {
    try {
      if (!ctx.ncm || typeof ctx.ncm[method] !== 'function') return;
      var r = ctx.ncm[method]();
      if (r && typeof r.then === 'function') r.then(cb).catch(function () {});
      else cb(r);
    } catch (e) {}
  }
  function syncFromNcm() {
    if (disposed) return;
    callNcm('getPlayingSong', function (song) { applySong(song); schedulePush(); });
    callNcm('getPlaybackState', function (st) { applyPlayback(st); schedulePush(); });
    callNcm('getPlayingProgress', function (p) { applyProgress(p); schedulePush(); });
  }
  function step(delta) {
    state.index = (state.index + delta + LINES.length) % LINES.length;
    push();
  }
  function togglePlayback() {
    try { if (ctx.ncm && typeof ctx.ncm.togglePlay === 'function') ctx.ncm.togglePlay(); } catch (e) { log('togglePlay: ' + (e && e.message || e)); }
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(function () { syncTimer = null; syncFromNcm(); }, 280);
  }
  function toggleClickThrough() {
    state.clickThrough = !state.clickThrough;
    if (lyric) {
      Promise.resolve(lyric.setClickThrough(state.clickThrough)).then(function (s) {
        if (s && typeof s.clickThrough === 'boolean') state.clickThrough = s.clickThrough;
        schedulePush();
      }).catch(function (e) { log('setClickThrough: ' + (e && e.message || e)); });
    } else schedulePush();
  }
  function flushDrag() {
    if (!drag || drag.busy || !drag.pending) return;
    var d = drag;
    var p = d.pending;
    d.pending = null;
    d.busy = true;
    var h = d.which === 'lyric' ? lyric : controls;
    var target = { x: Math.round(d.x + p.dx), y: Math.round(d.y + p.dy) };
    if (typeof d.width === 'number') target.width = d.width;
    if (typeof d.height === 'number') target.height = d.height;
    Promise.resolve(h.setBounds(target)).then(function (s) {
      d.busy = false;
      if (s && typeof s.x === 'number') state.bounds[d.which] = { x: s.x, y: s.y, width: s.width != null ? s.width : d.width, height: s.height != null ? s.height : d.height };
      if (d.pending) flushDrag();
      else if (d.done && drag === d) drag = null;
    }).catch(function (e) { d.busy = false; if (drag === d) drag = null; log('drag: ' + (e && e.message || e)); });
  }
  function onDrag(which, msg) {
    if (msg.type === 'dragStart') {
      var b = state.bounds && state.bounds[which];
      if (b) drag = { which: which, x: b.x, y: b.y, width: b.width, height: b.height, busy: false, pending: null, done: false };
      return true;
    }
    if (msg.type === 'drag') {
      if (drag && drag.which === which) { drag.pending = { dx: Number(msg.dx) || 0, dy: Number(msg.dy) || 0 }; flushDrag(); }
      return true;
    }
    if (msg.type === 'dragEnd') {
      if (drag && drag.which === which) { drag.done = true; if (!drag.busy) drag = null; }
      return true;
    }
    return false;
  }
  function onMessage(which, msg) {
    if (!msg || typeof msg !== 'object') return;
    if (window.__overlayBoard) { window.__overlayBoard.lastMessage = msg; if (msg.type === 'ack' && window.__overlayBoard.acks.length < 80) window.__overlayBoard.acks.push(msg); }
    if (onDrag(which, msg)) return;
    if (msg.type === 'next') step(1);
    else if (msg.type === 'prev') step(-1);
    else if (msg.type === 'toggle') togglePlayback();
    else if (msg.type === 'clickThrough') toggleClickThrough();
  }
  function onClosed(which, reason) {
    if (window.__overlayBoard) window.__overlayBoard.closed.push([which, reason]);
    if (!closing) closeAll();
  }
  function closeAll() {
    if (closing) return Promise.resolve();
    closing = true;
    var jobs = [];
    if (controls) { try { jobs.push(Promise.resolve(controls.close()).catch(function () {})); } catch (e) {} }
    if (lyric) { try { jobs.push(Promise.resolve(lyric.close()).catch(function () {})); } catch (e) {} }
    return Promise.all(jobs);
  }

  window.__overlayBoard = { state: state, acks: [], closed: [], lastMessage: null, step: step, togglePlayback: togglePlayback, toggleClickThrough: toggleClickThrough, closeAll: closeAll, ids: function () { return { lyric: lyric && lyric.id, controls: controls && controls.id }; } };

  try {
    lyric = await ctx.host.overlay.showPage({
      page: 'lyric.html', width: 760, height: 150, opacity: 0.96, clickThrough: true, rememberPosition: 'lyric',
      data: lyricData()
    });
    controls = await ctx.host.overlay.showPage({
      page: 'controls.html', x: 40, y: 40, width: 420, height: 92, rememberPosition: 'controls',
      data: controlData()
    });
  } catch (e) {
    await closeAll();
    throw e;
  }

  state.bounds = {
    lyric: { x: lyric.state.x, y: lyric.state.y, width: lyric.state.width, height: lyric.state.height },
    controls: { x: controls.state.x, y: controls.state.y, width: controls.state.width, height: controls.state.height }
  };
  lyric.onMessage(function (msg) { onMessage('lyric', msg); });
  controls.onMessage(function (msg) { onMessage('controls', msg); });
  lyric.onReady(function () { state.ready.push('lyric'); });
  controls.onReady(function () { state.ready.push('controls'); });
  lyric.onClosed(function (r) { onClosed('lyric', r); });
  controls.onClosed(function (r) { onClosed('controls', r); });
  lyric.onError(function (e) { state.errors.push(['lyric', e && e.message || String(e)]); log('lyric error: ' + (e && e.message || e)); });
  controls.onError(function (e) { state.errors.push(['controls', e && e.message || String(e)]); log('controls error: ' + (e && e.message || e)); });

  try { offs.push(ctx.events.on('song-changed', function (song) { applySong(song); schedulePush(); })); } catch (e) {}
  try { offs.push(ctx.events.on('playback-state', function (st) { applyPlayback(st); schedulePush(); })); } catch (e) {}
  try { offs.push(ctx.events.on('progress', function (p) { applyProgress(p); schedulePush(); })); } catch (e) {}

  syncFromNcm();
  schedulePush();
  ctx.dispose(function () {
    disposed = true;
    if (pushTimer) { clearTimeout(pushTimer); pushTimer = null; }
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }
    for (var i = 0; i < offs.length; i++) { try { offs[i](); } catch (e) {} }
    closeAll();
  });
  log('opened ' + lyric.id + ' + ' + controls.id);
});
