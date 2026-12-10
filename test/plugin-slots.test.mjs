import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSlots, findSlotConflicts } from '../src/shared/plugin-slots.mjs';

test('plugin slots: normalize', () => {
  assert.deepEqual(normalizeSlots(['theme', 'theme', 'bad', 'player']), ['theme', 'player']);
  assert.deepEqual(normalizeSlots(undefined, { type: 'theme' }), ['theme']);
  assert.deepEqual(normalizeSlots(null, { type: 'extension' }), []);
  assert.deepEqual(normalizeSlots([], { type: 'theme' }), []);
});

test('plugin slots: conflict matrix', () => {
  const theme = { slug: 'a', slots: ['theme'] };
  const player = { slug: 'b', slots: ['player'] };
  const combo = { slug: 'c', slots: ['theme', 'player'] };
  assert.deepEqual(findSlotConflicts([theme, player], theme).map((x) => x.slug), []);
  assert.deepEqual(findSlotConflicts([theme, player], player).map((x) => x.slug), []);
  assert.deepEqual(findSlotConflicts([theme, combo], player).map((x) => x.slug), ['c']);
  assert.deepEqual(findSlotConflicts([theme, player, combo], combo).map((x) => x.slug), ['a', 'b']);
  assert.deepEqual(findSlotConflicts([theme], { slug: 'x', slots: [] }), []);
});
