import test from 'node:test';
import assert from 'node:assert/strict';
import { createHelperOwnership } from '../src/host/helper-ownership.mjs';

test('helper ownership: overlay 独占、关闭释放、v1 无 slug 不抢占/不覆盖', () => {
  const own = createHelperOwnership();
  assert.deepEqual(own.owners(), { overlay: null, audioFft: null });
  own.guardOverlay('a', 'overlay.create');
  assert.equal(own.owners().overlay, 'a');
  assert.throws(() => own.guardOverlay('b', 'overlay.update'), /helper\.overlay 正被插件 a 占用/);
  assert.throws(() => own.guardOverlay('', 'overlay.create'), /helper\.overlay 正被插件 a 占用/);
  own.guardOverlay('a', 'overlay.update');
  own.guardOverlay('a', 'overlay.hide');
  assert.equal(own.owners().overlay, 'a', 'hide/update 不释放 owner');
  own.guardOverlay('a', 'overlay.close');
  assert.equal(own.owners().overlay, null);
  own.guardOverlay('b', 'overlay.create');
  assert.equal(own.owners().overlay, 'b');
  assert.throws(() => own.guardOverlay('', 'overlay.close'), /helper\.overlay 正被插件 b 占用/);
  assert.equal(own.owners().overlay, 'b', 'v1 不能关闭 v2 owner 的悬浮窗');
  own.guardOverlay('b', 'overlay.close');
  own.guardOverlay('', 'overlay.create');
  assert.equal(own.owners().overlay, null, 'v1 调用不登记 owner');
});

test('helper ownership: FFT start/read/stop 按 owner 校验，stop 只释放自己', () => {
  const own = createHelperOwnership();
  assert.equal(own.checkFftStart('a'), false);
  own.claimFft('a');
  assert.equal(own.checkFftStart('b'), true);
  assert.equal(own.checkFftStart('a'), false);
  const busy = own.fftBusyResult();
  assert.equal(busy.busy, true);
  assert.equal(busy.available, false);
  assert.equal(busy.owner, 'a');
  assert.match(busy.error, /audio\.fft 正被插件 a 占用/);
  assert.equal(own.checkFftRead('a'), null);
  assert.equal(own.checkFftRead('b').busy, true);
  assert.equal(own.checkFftRead('').busy, true);
  assert.equal(own.checkFftStop('b').busy, true);
  assert.equal(own.checkFftStop('a'), null);
  assert.equal(own.releaseFft('b'), false, '非 owner 不能释放');
  assert.equal(own.owners().audioFft, 'a');
  assert.equal(own.releaseFft('a'), true);
  assert.equal(own.owners().audioFft, null);
  assert.equal(own.checkFftRead('a').busy, false);
  assert.match(own.checkFftRead('a').error, /未由当前插件启动/);
  assert.equal(own.checkFftRead(''), null);
  assert.equal(own.checkFftStart('', false), false);
});

test('helper ownership: v1 无 slug 不占用 FFT，但也不能抢占 v2 owner', () => {
  const own = createHelperOwnership();
  own.claimFft('');
  assert.equal(own.owners().audioFft, null);
  own.claimFft('a');
  assert.equal(own.checkFftStart(''), true);
  assert.equal(own.checkFftRead('').busy, true);
  assert.equal(own.checkFftStop('').busy, true);
  assert.equal(own.releaseFft(''), false);
  assert.equal(own.owners().audioFft, 'a');
});

test('helper ownership: 页面卸载只释放离线的 owner，未离线插件不受影响', () => {
  const own = createHelperOwnership();
  own.guardOverlay('a', 'overlay.create');
  own.claimFft('a');
  let rel = own.releaseUnloaded(['a', 'other']);
  assert.deepEqual(rel, { overlayReleased: null, audioFftReleased: null });
  assert.deepEqual(own.owners(), { overlay: 'a', audioFft: 'a' });
  rel = own.releaseUnloaded(['other']);
  assert.deepEqual(rel, { overlayReleased: 'a', audioFftReleased: 'a' });
  assert.deepEqual(own.owners(), { overlay: null, audioFft: null });
  assert.deepEqual(own.releaseUnloaded([]), { overlayReleased: null, audioFftReleased: null }, '重复释放是幂等的');
});

test('helper ownership: overlay 与 FFT owner 互相独立', () => {
  const own = createHelperOwnership();
  own.guardOverlay('a', 'overlay.create');
  own.claimFft('b');
  assert.deepEqual(own.owners(), { overlay: 'a', audioFft: 'b' });
  assert.throws(() => own.guardOverlay('b', 'overlay.update'), /helper\.overlay 正被插件 a 占用/);
  const rel = own.releaseUnloaded(['b']);
  assert.deepEqual(rel, { overlayReleased: 'a', audioFftReleased: null });
  assert.deepEqual(own.owners(), { overlay: null, audioFft: 'b' });
  assert.deepEqual(own.releaseUnloaded([]), { overlayReleased: null, audioFftReleased: 'b' });
  assert.deepEqual(own.owners(), { overlay: null, audioFft: null });
});
