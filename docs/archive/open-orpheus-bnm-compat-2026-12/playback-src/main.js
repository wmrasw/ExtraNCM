(function () {
  var R = window.__BNM_POC_RESULTS__ = window.__BNM_POC_RESULTS__ || { steps: [] };
  function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function summary(label) {
    var song = null; var err = null;
    try { song = betterncm.ncm.getPlayingSong(); } catch (e) { err = String(e && e.message || e); }
    var st = null; var prog = null; var playing = null;
    try { st = betterncm.ncm.getPlaybackState(); } catch (e) {}
    try { prog = betterncm.ncm.getPlayingProgress(); } catch (e) {}
    try { playing = betterncm.ncm.getPlaying(); } catch (e) {}
    R.playbackProbe.push({ label: label, at: Date.now(), song: song && song.data ? { id: song.data.id, name: song.data.name, duration: song.data.duration, playId: song.playId } : null, playing: playing, state: st, progress: prog, error: err });
  }
  plugin.onLoad(async function () {
    R.playbackProbe = R.playbackProbe || [];
    summary('initial');
    try { R.nextResult = betterncm.ncm.next(); } catch (e) { R.nextError = String(e && e.stack || e); }
    await sleep(1500); summary('after-next-1.5s');
    await sleep(1500); summary('after-next-3s');
    var song = betterncm.ncm.getPlayingSong();
    if (song) {
      try { if (betterncm.ncm.getPlaybackState().state !== 'playing') { R.playResult = betterncm.ncm.play(); await sleep(900); summary('after-play'); } } catch (e) { R.playError = String(e && e.stack || e); }
      var p = betterncm.ncm.getPlayingProgress();
      var dur = p && p.duration ? p.duration : ((song.data && song.data.duration) || 0) / 1000;
      R.seekTarget = Math.min(30, Math.max(5, dur * 0.3));
      try { R.seekResult = betterncm.ncm.seek(R.seekTarget); } catch (e) { R.seekError = String(e && e.stack || e); }
      await sleep(600); summary('after-seek-0.6s');
      await sleep(1200); summary('after-seek-1.8s');
      try { R.pauseResult = betterncm.ncm.pause(); } catch (e) { R.pauseError = String(e && e.stack || e); }
      await sleep(800); summary('after-pause');
    } else {
      R.noSongAfterNext = true;
    }
  });
})();
