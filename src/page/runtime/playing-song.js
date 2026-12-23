// 播放快照纯函数：把 dva playing store 归一化为 ctx.ncm.getPlayingSong() 的形状。
// 语音/播客在 playing.curVoice（而不是 curTrack）中携带封面与主播信息，
// 3.1.44 的 resourceCoverUrl / resourceArtists 在语音场景可能为空，需要回退到 curVoice。
function parseMaybe(v) {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v); } catch (e) { return null; }
}

export function buildPlayingSong(playing) {
  if (!playing) return null;
  var voice = parseMaybe(playing.curVoice);
  if (!voice || typeof voice !== 'object') voice = null;
  var track = parseMaybe(playing.curTrack);
  if (track && typeof track === 'object') track = Object.assign({}, track);
  if (!track && voice) {
    var voiceTrack = voice.track && typeof voice.track === 'object' ? voice.track : {};
    var voiceId = voice.mainTrackId || voiceTrack.id || playing.resourceTrackId || voice.programId || voice.id;
    if (voiceId) {
      track = Object.assign({}, voiceTrack, {
        id: voiceId,
        name: voice.name || voiceTrack.name || playing.resourceName || '',
        duration: Number(voice.duration) || Number(voiceTrack.duration) || (Number(playing.resourceDuration) || 0) * 1000
      });
      var voiceCover = voice.coverUrl || playing.resourceCoverUrl || voiceTrack.picUrl || '';
      if (voiceCover) track.picUrl = String(voiceCover);
      if (!track.album && voice.audio && voice.audio.name) track.album = { name: String(voice.audio.name) };
    }
  }
  if (!track && playing.resourceTrackId) {
    track = { id: playing.resourceTrackId, name: playing.resourceName, duration: (playing.resourceDuration || 0) * 1000 };
  }
  if (!track || typeof track !== 'object' || !track.id) return null;
  if (!track.picUrl && playing.resourceCoverUrl) track.picUrl = String(playing.resourceCoverUrl);
  var artists = parseMaybe(playing.resourceArtists);
  if ((!Array.isArray(artists) || !artists.length) && Array.isArray(track.artists) && track.artists.length) artists = track.artists;
  if ((!Array.isArray(artists) || !artists.length) && voice && voice.creator && voice.creator.nickname) {
    artists = [{ name: String(voice.creator.nickname), id: voice.creator.id != null ? voice.creator.id : null }];
  }
  return {
    data: track,
    from: { fm: false },
    artists: Array.isArray(artists) ? artists : (track.artists || null),
    playId: playing.playId || null,
    state: playing.playingState,
    volume: playing.playingVolume
  };
}
