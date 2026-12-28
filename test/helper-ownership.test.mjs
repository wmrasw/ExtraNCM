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

test('helper ownership: overlay 仅 helper 调用成功后占用，失败/超时回滚不污染 owner', async () => {
  const own = createHelperOwnership();
  const t = own.beginOverlay('a', 'overlay.create');
  assert.deepEqual(own.owners(), { overlay: null, audioFft: null }, 'begin 只是预留，不写 owner');
  assert.throws(() => own.beginOverlay('b', 'overlay.create'), /helper\.overlay 正被插件 a 占用/);
  own.abortOverlay(t);
  assert.deepEqual(own.owners(), { overlay: null, audioFft: null });

  await assert.rejects(own.runOverlay('a', 'overlay.create', () => Promise.reject(new Error('helper 超时: overlay.create'))), /helper 超时/);
  assert.deepEqual(own.owners(), { overlay: null, audioFft: null }, '失败/超时后 owner 必须仍为空');
  // 失败后其它插件必须可以立即占用，不能被“幽灵 owner”卡住
  const ok = await own.runOverlay('b', 'overlay.create', () => Promise.resolve({ ok: true }));
  assert.deepEqual(ok, { ok: true });
  assert.equal(own.owners().overlay, 'b');

  assert.throws(() => own.runOverlay('c', 'overlay.create', () => Promise.resolve({})), /helper\.overlay 正被插件 b 占用/);
  assert.equal(own.owners().overlay, 'b', '被占用时拒绝不应修改 owner');

  // 同步抛错同样要回滚预留
  own.guardOverlay('b', 'overlay.close');
  assert.equal(own.owners().overlay, null);
  assert.throws(() => own.runOverlay('c', 'overlay.create', () => { throw new Error('helper 启动失败'); }), /helper 启动失败/);
  assert.equal(own.owners().overlay, null);

  // close 也只在 helper 成功后释放：begin 后 owner 尚在，commit 才清空
  const t1 = own.beginOverlay('c', 'overlay.create');
  own.commitOverlay(t1);
  assert.equal(own.owners().overlay, 'c');
  own.beginOverlay('c', 'overlay.close');
  assert.equal(own.owners().overlay, 'c', 'close 请求尚未成功，owner 不能被提前清空');
  const t2 = own.beginOverlay('c', 'overlay.close');
  own.commitOverlay(t2);
  assert.equal(own.owners().overlay, null);
});

test('helper ownership: releaseOverlay clears owner after page-side close', () => {
  const own = createHelperOwnership();
  own.guardOverlay('page-owner', 'overlay.showPage');
  assert.equal(own.owners().overlay, 'page-owner');
  assert.equal(own.releaseOverlay('page-owner'), true);
  assert.equal(own.owners().overlay, null);
  assert.equal(own.releaseOverlay('page-owner'), false);
  own.guardOverlay('next-owner', 'overlay.showPage');
  assert.equal(own.owners().overlay, 'next-owner');
});

test('helper ownership: non-final window close keeps owner; release only at remaining 0', async () => {
  const own = createHelperOwnership();
  await own.runOverlay('a', 'overlay.showPage', () => Promise.resolve({ ok: true }));
  assert.equal(own.owners().overlay, 'a');
  await own.runOverlay('a', 'overlay.close', () => Promise.resolve({ closed: true, remaining: 1 }), { keepOwnerOnClose: true });
  assert.equal(own.owners().overlay, 'a');
  await own.runOverlay('a', 'overlay.close', () => Promise.resolve({ closed: true, remaining: 0 }), { keepOwnerOnClose: true });
  own.releaseOverlay('a');
  assert.equal(own.owners().overlay, null);
  own.guardOverlay('b', 'overlay.showPage');
  assert.equal(own.owners().overlay, 'b');
});
