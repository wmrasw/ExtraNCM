import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPlayingSong } from '../src/page/runtime/playing-song.js';

test('playing-song: normal track shape preserved and resource cover backfilled', () => {
  const track = { id: '100', name: 'Song', duration: 180000, picUrl: 'https://cover/song.jpg', artists: [{ name: 'Singer' }] };
  const song = buildPlayingSong({ curTrack: JSON.stringify(track), resourceArtists: JSON.stringify([{ name: 'Singer' }]), playingState: 2, playId: 'p1', playingVolume: 0.8 });
  assert.equal(song.data.name, 'Song');
  assert.equal(song.data.picUrl, 'https://cover/song.jpg');
  assert.deepEqual(song.artists, [{ name: 'Singer' }]);
  assert.equal(song.playId, 'p1');
  assert.equal(song.state, 2);
  const noCover = buildPlayingSong({ curTrack: JSON.stringify({ id: '101', name: 'NoCover', duration: 1000 }), resourceCoverUrl: 'https://cover/fallback.jpg', playingState: 1 });
  assert.equal(noCover.data.picUrl, 'https://cover/fallback.jpg');
});

test('playing-song: voice uses curVoice cover and creator when curTrack/resource fields are empty', () => {
  const voice = { programId: '2537713701', name: '「使一颗心免于哀伤」吟唱版', coverUrl: 'https://cover/voice.jpg', duration: 39000, creator: { id: '6358933577', nickname: '爱莉希雅便是此生永恒不变的信仰' }, audio: { name: '无音源游戏与动漫OP/ED收集' }, mainTrackId: '2123633642' };
  const song = buildPlayingSong({ curTrack: null, curVoice: voice, resourceTrackId: '2123633642', resourceName: voice.name, resourceDuration: 39, resourceCoverUrl: '', resourceArtists: '[]', playingState: 1, playId: 'voice-play' });
  assert.equal(song.data.id, '2123633642');
  assert.equal(song.data.name, voice.name);
  assert.equal(song.data.duration, 39000);
  assert.equal(song.data.picUrl, 'https://cover/voice.jpg');
  assert.equal(song.data.album.name, '无音源游戏与动漫OP/ED收集');
  assert.equal(song.artists[0].name, '爱莉希雅便是此生永恒不变的信仰');
  assert.equal(song.playId, 'voice-play');
  assert.equal(song.state, 1);
});
