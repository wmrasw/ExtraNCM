import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSlots, findSlotConflicts, resolveSlotConflicts } from '../src/shared/plugin-slots.mjs';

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

test('plugin slots: resolve startup conflicts keeps most recent', () => {
  const records = [
    { slug: 'theme-old', slots: ['theme'] },
    { slug: 'theme-new', slots: ['theme'] },
    { slug: 'player', slots: ['player'] },
    { slug: 'combo', slots: ['theme', 'player'] }
  ];
  const weights = { 'theme-old': 1, 'theme-new': 10, player: 5, combo: 20 };
  const disabled = resolveSlotConflicts(records, () => false, (r) => weights[r.slug]);
  assert.deepEqual(disabled.map((x) => x.slug), ['theme-new', 'player', 'theme-old']);
  assert.deepEqual(disabled[0].slots, ['theme']);
});
