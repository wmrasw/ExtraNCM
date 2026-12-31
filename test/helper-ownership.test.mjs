import test from 'node:test';
import assert from 'node:assert/strict';
import { createHelperOwnership, downsampleFftBins } from '../src/host/helper-ownership.mjs';

const BUSY = (owner) => 'helper.overlay 正被插件 ' + owner + ' 占用；请等待其关闭或卸载';
const FFT_SOURCE_BUSY = (source) => 'audio.fft 正在以 ' + source + ' 模式采集；请使用相同 source 或等待当前订阅结束';

function assertThrowsMessage(fn, message) {
  assert.throws(fn, function (err) {
    assert.equal(err.message, message);
    return true;
  });
}

function openPage(own, slug, id) {
  const ticket = own.beginOverlay(slug, 'overlay.showPage', {});
  own.commitOverlay(ticket, { id: id });
  return ticket;
}

function openText(own, slug, method) {
  const ticket = own.beginOverlay(slug, method || 'overlay.create', {});
  own.commitOverlay(ticket, {});
  return ticket;
}

test('helper ownership: owners/overlayState summaries, copies and raw availability', () => {
  const own = createHelperOwnership();
  assert.deepEqual(own.owners(), {
    overlay: { text: null, pages: {}, pageCount: 0 },
    audioFft: { subscribers: [], capture: null },
    audioStream: { subscribers: [], capture: null }
  });
  assert.deepEqual(own.overlayState(), { text: null, pages: [], pageCount: 0 });
  assert.equal(own.canUseRawOverlay(), true);
  assert.equal(own.hasAny(), false);

  // pending 文本只占用预留：不算 v2 textOwner/page，但 hasAny 为 true
  const pending = own.beginOverlay('a', 'overlay.update', {});
  assert.deepEqual(own.owners().overlay, { text: null, pages: {}, pageCount: 0 });
  assert.equal(own.canUseRawOverlay(), true);
  assert.equal(own.hasAny(), true);
  own.abortOverlay(pending);
  assert.equal(own.hasAny(), false);

  const tp = openPage(own, 'a', 'win-1');
  assert.equal(tp.kind, 'page');
  const tp2 = openPage(own, 'b', 'win-b');
  assert.equal(tp2.kind, 'page');
  // result.windowId fallback + result.id 优先
  const pageViaWindowId = own.beginOverlay('a', 'overlay.showPage', {});
  own.commitOverlay(pageViaWindowId, { windowId: 'win-2' });
  const pageIdWins = own.beginOverlay('b', 'overlay.showPage', {});
  own.commitOverlay(pageIdWins, { id: 'win-3', windowId: 'ignored' });
  openText(own, 'a');
  const added = own.fftAdd({ slug: 'a', bins: 128, fps: 10, source: 'netease' });
  assert.equal(added.ok, true);

  assert.deepEqual(own.owners(), {
    overlay: { text: 'a', pages: { a: 2, b: 2 }, pageCount: 4 },
    audioFft: {
      subscribers: [{ streamId: 1, slug: 'a', bins: 128, fps: 10, source: 'netease' }],
      capture: { bins: 128, fps: 10, source: 'netease' }
    },
    audioStream: { subscribers: [], capture: null }
  });
  assert.deepEqual(own.overlayState(), {
    text: 'a',
    pages: [
      { windowId: 'win-1', slug: 'a' },
      { windowId: 'win-b', slug: 'b' },
      { windowId: 'win-2', slug: 'a' },
      { windowId: 'win-3', slug: 'b' }
    ],
    pageCount: 4
  });
  assert.equal(own.canUseRawOverlay(), false);

  // 返回值都是副本，修改不会污染内部状态
  const summary = own.owners();
  summary.overlay.text = 'hacked';
  summary.overlay.pages.a = 99;
  summary.overlay.pages.c = 1;
  summary.audioFft.subscribers[0].bins = 1;
  summary.audioFft.subscribers.push({ streamId: 99 });
  summary.audioFft.capture.bins = 1;
  const state = own.overlayState();
  state.pages[0].slug = 'hacked';
  state.pages.push({ windowId: 'x', slug: 'y' });
  state.text = 'hacked';
  const list = own.fftList();
  list[0].fps = 99;
  const got = own.fftGet(1);
  got.slug = 'hacked';
  const fresh = own.owners();
  assert.equal(fresh.overlay.text, 'a');
  assert.deepEqual(fresh.overlay.pages, { a: 2, b: 2 });
  assert.equal(fresh.overlay.pageCount, 4);
  assert.deepEqual(fresh.audioFft.subscribers, [{ streamId: 1, slug: 'a', bins: 128, fps: 10, source: 'netease' }]);
  assert.deepEqual(fresh.audioFft.capture, { bins: 128, fps: 10, source: 'netease' });
  assert.deepEqual(own.fftGet(1), { streamId: 1, slug: 'a', bins: 128, fps: 10, source: 'netease' });
  assert.equal(own.fftGet(999), null);
  assert.deepEqual(own.overlayState().pages[0], { windowId: 'win-1', slug: 'a' });
  assert.equal(own.overlayState().pages.length, 4);
  assert.equal(own.overlayState().text, 'a');
});

test('overlay showPage: requires slug, per-owner cap 4, global cap 8', () => {
  const own = createHelperOwnership();
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.showPage', {}), 'overlay.showPage 需要插件上下文');
  assertThrowsMessage(() => own.beginOverlay(null, 'overlay.showPage', { id: 'x' }), 'overlay.showPage 需要插件上下文');
  assert.equal(own.owners().overlay.pageCount, 0);

  // 未 commit 的 showPage ticket 不占名额
  const aborted = own.beginOverlay('a', 'overlay.showPage', {});
  own.abortOverlay(aborted);
  assert.equal(own.owners().overlay.pageCount, 0);

  for (let i = 0; i < 4; i++) openPage(own, 'a', 'a-' + i);
  assert.deepEqual(own.owners().overlay.pages, { a: 4 });
  assertThrowsMessage(() => own.beginOverlay('a', 'overlay.showPage', {}), '每个插件最多同时打开 4 个 page overlay 窗口');
  assert.equal(own.owners().overlay.pageCount, 4, '失败的 begin 不能改变状态');

  for (let i = 0; i < 4; i++) {
    const t = own.beginOverlay('b', 'overlay.showPage', {});
    own.commitOverlay(t, { windowId: 'b-' + i });
  }
  assert.deepEqual(own.owners().overlay.pages, { a: 4, b: 4 });
  assert.equal(own.owners().overlay.pageCount, 8);
  // 每 owner 上限先于全局上限判断
  assertThrowsMessage(() => own.beginOverlay('a', 'overlay.showPage', {}), '每个插件最多同时打开 4 个 page overlay 窗口');
  assertThrowsMessage(() => own.beginOverlay('c', 'overlay.showPage', {}), 'page overlay 窗口总数已达上限（8）');
  assert.equal(own.owners().overlay.pageCount, 8);

  // 关闭一个 page 后释放全局名额，其它插件可再开一个
  const closeTicket = own.beginOverlay('b', 'overlay.close', { id: 'b-3' });
  own.commitOverlay(closeTicket, { closed: true });
  assert.equal(own.owners().overlay.pageCount, 7);
  openPage(own, 'c', 'c-0');
  assert.deepEqual(own.owners().overlay.pages, { a: 4, b: 3, c: 1 });
  assert.equal(own.owners().overlay.pageCount, 8);
  assertThrowsMessage(() => own.beginOverlay('d', 'overlay.showPage', {}), 'page overlay 窗口总数已达上限（8）');
  // 此时 a 仍受每 owner 上限限制
  assertThrowsMessage(() => own.beginOverlay('a', 'overlay.showPage', {}), '每个插件最多同时打开 4 个 page overlay 窗口');

  // 文本与 page 可共存，不互占名额
  openText(own, 'e', 'overlay.create');
  assert.equal(own.owners().overlay.text, 'e');
  assert.equal(own.owners().overlay.pageCount, 8);
  // 关闭 b 的 page 后 b 可再开，总数仍 8
  const closeB = own.beginOverlay('b', 'overlay.close', { id: 'b-0' });
  own.commitOverlay(closeB, { closed: true });
  openPage(own, 'b', 'b-4');
  assert.equal(own.owners().overlay.pageCount, 8);
  assert.equal(own.owners().overlay.text, 'e');
});

test('overlay page commit: result.id ?? result.windowId and missing id no-op', () => {
  const own = createHelperOwnership();
  const t1 = own.beginOverlay('a', 'overlay.showPage', {});
  own.commitOverlay(t1, { id: null, windowId: 'w-null' });
  const t2 = own.beginOverlay('a', 'overlay.showPage', {});
  own.commitOverlay(t2, { windowId: 42 });
  const t3 = own.beginOverlay('a', 'overlay.showPage', {});
  own.commitOverlay(t3, { id: 'w-id', windowId: 'ignored' });
  const t4 = own.beginOverlay('a', 'overlay.showPage', {});
  own.commitOverlay(t4, {});
  const t5 = own.beginOverlay('a', 'overlay.showPage', {});
  own.commitOverlay(t5, { id: '', windowId: 'w-empty' });
  assert.deepEqual(own.overlayState().pages, [
    { windowId: 'w-null', slug: 'a' },
    { windowId: '42', slug: 'a' },
    { windowId: 'w-id', slug: 'a' }
  ]);
  assert.equal(own.owners().overlay.pageCount, 3);
});

test('overlay page controls enforce ownership and close results', () => {
  const own = createHelperOwnership();
  openPage(own, 'a', 'w-a');
  openPage(own, 'b', 'w-b');

  for (const method of ['overlay.hide', 'overlay.show', 'overlay.setClickThrough', 'overlay.updatePage', 'overlay.setBounds', 'overlay.setOpacity']) {
    const ta = own.beginOverlay('a', method, { id: 'w-a' });
    const tb = own.beginOverlay('b', method, { id: 'w-b' });
    assert.deepEqual(ta, { kind: 'pageControl', slug: 'a', id: 'w-a', method: method });
    assert.deepEqual(tb, { kind: 'pageControl', slug: 'b', id: 'w-b', method: method });
    own.abortOverlay(ta);
    own.abortOverlay(tb);
  }
  // 缺少 id 的 page 几何/更新方法直接报错
  for (const method of ['overlay.updatePage', 'overlay.setBounds', 'overlay.setOpacity']) {
    assertThrowsMessage(() => own.beginOverlay('a', method, {}), '缺少 overlay 窗口 id');
    assertThrowsMessage(() => own.beginOverlay('a', method, { id: '' }), '缺少 overlay 窗口 id');
    assertThrowsMessage(() => own.beginOverlay('', method, {}), '缺少 overlay 窗口 id');
  }
  // 其它 owner 的窗口 id 不允许操作
  for (const method of ['overlay.hide', 'overlay.show', 'overlay.setClickThrough', 'overlay.updatePage', 'overlay.setBounds', 'overlay.setOpacity', 'overlay.close']) {
    assertThrowsMessage(() => own.beginOverlay('a', method, { id: 'w-b' }), 'overlay 窗口不存在或不属于当前插件');
  }
  // 未知 id 允许交给 helper 校验（helper 拒绝不存在的窗口）
  const unknown = own.beginOverlay('a', 'overlay.hide', { id: 'w-unknown' });
  assert.deepEqual(unknown, { kind: 'pageControl', slug: 'a', id: 'w-unknown', method: 'overlay.hide' });
  own.commitOverlay(unknown, {});
  assert.equal(own.owners().overlay.pageCount, 2);

  // 带 id 的控制方法不占用 legacy 文本 owner/pending
  for (const method of ['overlay.hide', 'overlay.show', 'overlay.setClickThrough', 'overlay.updatePage', 'overlay.setBounds', 'overlay.setOpacity']) {
    own.commitOverlay(own.beginOverlay('a', method, { id: 'w-a' }), {});
  }
  assert.equal(own.owners().overlay.text, null);
  assert.equal(own.canUseRawOverlay(), false);

  // v1 原始通道在存在 v2 page 时被拒绝，并报告首个 page owner
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.updatePage', { id: 'w-a' }), BUSY('a'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.hide', { id: 'w-a' }), BUSY('a'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.close', { id: 'w-a' }), BUSY('a'));

  // close 未成功（closed false / closedCount 0）不删除窗口
  for (const result of [{ closed: false }, { closed: false, closedCount: 0 }, { closedCount: 0 }, {}, null]) {
    const t = own.beginOverlay('a', 'overlay.close', { id: 'w-a' });
    assert.deepEqual(t, { kind: 'pageControl', slug: 'a', id: 'w-a', method: 'overlay.close' });
    own.commitOverlay(t, result);
    assert.equal(own.owners().overlay.pageCount, 2);
  }
  // 尚未 commit 的 close 不提前释放
  const closeA = own.beginOverlay('a', 'overlay.close', { id: 'w-a' });
  assert.equal(own.owners().overlay.pageCount, 2);
  own.commitOverlay(closeA, { closed: true });
  assert.equal(own.owners().overlay.pageCount, 1);
  assert.deepEqual(own.owners().overlay.pages, { b: 1 });
  assert.equal(own.canUseRawOverlay(), false);

  // closedCount > 0 也视为关闭成功，只删自己拥有的窗口
  const closeB = own.beginOverlay('b', 'overlay.close', { id: 'w-b' });
  own.commitOverlay(closeB, { closed: false, closedCount: '1' });
  assert.equal(own.owners().overlay.pageCount, 0);
  assert.equal(own.owners().overlay.text, null);
  assert.equal(own.canUseRawOverlay(), true);

  // 无 v2 overlay 资源后，v1 raw pageControl 放行且不登记状态
  const raw = own.beginOverlay('', 'overlay.hide', { id: 'w-a' });
  assert.deepEqual(raw, { kind: 'pageControl', slug: '', id: 'w-a', method: 'overlay.hide' });
  own.commitOverlay(raw, {});
  assert.equal(own.hasAny(), false);
  const rawUpdate = own.beginOverlay('', 'overlay.updatePage', { id: 'w-a' });
  assert.deepEqual(rawUpdate, { kind: 'pageControl', slug: '', id: 'w-a', method: 'overlay.updatePage' });
  own.commitOverlay(rawUpdate, {});
  const rawClose = own.beginOverlay('', 'overlay.close', { id: 'w-a' });
  assert.deepEqual(rawClose, { kind: 'pageControl', slug: '', id: 'w-a', method: 'overlay.close' });
  own.commitOverlay(rawClose, { closed: true });
  assert.equal(own.hasAny(), false);
});

test('overlay legacy text: single-owner conflicts, pending for claiming text methods, hide/setClickThrough no-op without owner', () => {
  for (const method of ['overlay.create', 'overlay.update', 'overlay.show']) {
    const own = createHelperOwnership();
    const ticket = own.beginOverlay('alpha', method, {});
    assert.deepEqual(ticket, { kind: 'text', slug: 'alpha', method: method });
    // 任一 legacy 文本方法都会占用 pending，阻止其它插件并行发起文本操作
    assertThrowsMessage(() => own.beginOverlay('beta', 'overlay.create', {}), BUSY('alpha'));
    assertThrowsMessage(() => own.beginOverlay('beta', 'overlay.update', {}), BUSY('alpha'));
    // 同 owner 的后续文本请求允许，且不会改写 pending
    const same = own.beginOverlay('alpha', 'overlay.update', {});
    assert.deepEqual(same, { kind: 'text', slug: 'alpha', method: 'overlay.update' });
    // page overlay 不受文本 pending 影响，可并行打开
    const page = own.beginOverlay('beta', 'overlay.showPage', {});
    assert.deepEqual(page, { kind: 'page', slug: 'beta', method: 'overlay.showPage' });
    own.abortOverlay(page);
    // commit 成功后才成为 textOwner
    assert.equal(own.owners().overlay.text, null);
    own.commitOverlay(ticket, {});
    own.commitOverlay(same, {});
    assert.equal(own.owners().overlay.text, 'alpha');
    assertThrowsMessage(() => own.beginOverlay('beta', 'overlay.create', {}), BUSY('alpha'));
    // 释放 owner 后可被其它插件接管
    own.commitOverlay(own.beginOverlay('alpha', 'overlay.close', {}), {});
    assert.equal(own.owners().overlay.text, null);
    const next = own.beginOverlay('beta', 'overlay.update', {});
    assert.deepEqual(next, { kind: 'text', slug: 'beta', method: 'overlay.update' });
    own.abortOverlay(next);
    assert.equal(own.hasAny(), false);
  }

  // abort 回滚 pending，不写入 owner，其它插件可立即使用
  const own = createHelperOwnership();
  for (const method of ['overlay.create', 'overlay.update', 'overlay.show']) {
    const t = own.beginOverlay('alpha', method, {});
    assert.equal(own.hasAny(), true);
    own.abortOverlay(t);
    assert.equal(own.hasAny(), false);
    const other = own.beginOverlay('beta', method, {});
    assert.deepEqual(other, { kind: 'text', slug: 'beta', method: method });
    own.abortOverlay(other);
  }
  // hide / setClickThrough 在没有 text owner 时不预留 pending、不写 textOwner（helper 也不创建文本 overlay）
  for (const method of ['overlay.hide', 'overlay.setClickThrough']) {
    const ownNoClaim = createHelperOwnership();
    const noop = ownNoClaim.beginOverlay('alpha', method, {});
    assert.deepEqual(noop, { kind: 'text', slug: 'alpha', method: method });
    assert.equal(ownNoClaim.owners().overlay.text, null);
    assert.equal(ownNoClaim.canUseRawOverlay(), true);
    const other = ownNoClaim.beginOverlay('beta', 'overlay.create', {});
    assert.deepEqual(other, { kind: 'text', slug: 'beta', method: 'overlay.create' });
    assert.equal(ownNoClaim.commitOverlay(noop, {}), true);
    assert.equal(ownNoClaim.owners().overlay.text, null, method + ' 不应占用文本槽');
    ownNoClaim.commitOverlay(other, {});
    assert.equal(ownNoClaim.owners().overlay.text, 'beta');
  }
  // 未知无 id overlay 方法也走文本通道并占用 pending，commit/abort 语义一致
  const unknownTicket = own.beginOverlay('alpha', 'overlay.unknown', {});
  assert.deepEqual(unknownTicket, { kind: 'text', slug: 'alpha', method: 'overlay.unknown' });
  assertThrowsMessage(() => own.beginOverlay('beta', 'overlay.create', {}), BUSY('alpha'));
  own.commitOverlay(unknownTicket, {});
  assert.equal(own.owners().overlay.text, 'alpha');
  openText(own, 'alpha', 'overlay.update');
  assert.equal(own.owners().overlay.text, 'alpha');
  // 已有 textOwner 时同 owner 的 update/hide/show 允许并保持 owner；abort 不释放 owner
  for (const method of ['overlay.update', 'overlay.hide', 'overlay.show', 'overlay.setClickThrough']) {
    const t = own.beginOverlay('alpha', method, {});
    assert.deepEqual(t, { kind: 'text', slug: 'alpha', method: method });
    own.abortOverlay(t);
    assert.equal(own.owners().overlay.text, 'alpha');
  }
  openText(own, 'alpha', 'overlay.hide');
  assert.equal(own.owners().overlay.text, 'alpha');
  openText(own, 'alpha', 'overlay.show');
  assert.equal(own.owners().overlay.text, 'alpha');
  openText(own, 'alpha', 'overlay.setClickThrough');
  assert.equal(own.owners().overlay.text, 'alpha');
});

test('overlay v1 raw access: allowed only without v2 text/pages, blocked otherwise', () => {
  const own = createHelperOwnership();
  // 空状态下 v1 raw 各方法放行，commit 不登记 owner/状态
  const rawCreate = own.beginOverlay('', 'overlay.create', {});
  assert.deepEqual(rawCreate, { kind: 'text', slug: '', method: 'overlay.create' });
  own.commitOverlay(rawCreate, {});
  const rawUpdateText = own.beginOverlay('', 'overlay.update', {});
  assert.deepEqual(rawUpdateText, { kind: 'text', slug: '', method: 'overlay.update' });
  own.abortOverlay(rawUpdateText);
  const rawCloseAny = own.beginOverlay('', 'overlay.close', {});
  assert.deepEqual(rawCloseAny, { kind: 'closeAny', slug: '', method: 'overlay.close' });
  own.commitOverlay(rawCloseAny, {});
  const rawCt = own.beginOverlay('', 'overlay.setClickThrough', {});
  assert.deepEqual(rawCt, { kind: 'text', slug: '', method: 'overlay.setClickThrough' });
  own.abortOverlay(rawCt);
  const rawUnknown = own.beginOverlay('', 'overlay.unknown', {});
  assert.deepEqual(rawUnknown, { kind: 'text', slug: '', method: 'overlay.unknown' });
  own.abortOverlay(rawUnknown);
  assert.equal(own.hasAny(), false);
  assert.equal(own.canUseRawOverlay(), true);

  // 只有 v2 文本 owner 时 raw 被拒
  openText(own, 'alpha', 'overlay.create');
  assert.equal(own.canUseRawOverlay(), false);
  for (const method of ['overlay.create', 'overlay.update', 'overlay.hide', 'overlay.show', 'overlay.setClickThrough', 'overlay.unknown']) {
    assertThrowsMessage(() => own.beginOverlay('', method, {}), BUSY('alpha'));
  }
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.close', {}), BUSY('alpha'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.close', { id: 'w' }), BUSY('alpha'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.hide', { id: 'w' }), BUSY('alpha'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.updatePage', { id: 'w' }), BUSY('alpha'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.updatePage', {}), '缺少 overlay 窗口 id');
  own.commitOverlay(own.beginOverlay('alpha', 'overlay.close', {}), {});
  assert.equal(own.canUseRawOverlay(), true);

  // 只有 v2 page 时 raw 被拒，并报告第一个 page owner
  openPage(own, 'beta', 'w-b');
  assert.equal(own.canUseRawOverlay(), false);
  for (const method of ['overlay.create', 'overlay.update']) {
    assertThrowsMessage(() => own.beginOverlay('', method, {}), BUSY('beta'));
  }
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.close', {}), BUSY('beta'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.hide', { id: 'w-b' }), BUSY('beta'));
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.updatePage', { id: 'w-b' }), BUSY('beta'));
  // 同时存在 text 与 page 时 busy 文案优先报告 textOwner
  openText(own, 'zebra', 'overlay.create');
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.update', {}), BUSY('zebra'));
  // 关掉 zebra 文本后仍被 page 阻塞（报告 beta）
  own.commitOverlay(own.beginOverlay('zebra', 'overlay.close', {}), {});
  assertThrowsMessage(() => own.beginOverlay('', 'overlay.create', {}), BUSY('beta'));
  // 关掉 beta page 后 raw 恢复
  own.commitOverlay(own.beginOverlay('beta', 'overlay.close', {}), {});
  assert.equal(own.canUseRawOverlay(), true);
  assert.deepEqual(own.beginOverlay('', 'overlay.create', {}), { kind: 'text', slug: '', method: 'overlay.create' });
});

test('overlay closeAny closes only caller resources; raw close is blocked by v2 owners', () => {
  const own = createHelperOwnership();
  openText(own, 'a', 'overlay.create');
  openPage(own, 'a', 'p-a1');
  openPage(own, 'a', 'p-a2');
  openPage(own, 'b', 'p-b1');
  openPage(own, 'b', 'p-b2');

  // b 关闭自己的 page，不影响 a 的文本和 page
  const closeB = own.beginOverlay('b', 'overlay.close', {});
  assert.deepEqual(closeB, { kind: 'closeAny', slug: 'b', method: 'overlay.close' });
  assert.deepEqual(own.owners().overlay, { text: 'a', pages: { a: 2, b: 2 }, pageCount: 4 });
  own.commitOverlay(closeB, { closed: true });
  assert.deepEqual(own.owners().overlay, { text: 'a', pages: { a: 2 }, pageCount: 2 });
  assert.equal(own.owners().overlay.text, 'a');
  assert.equal(own.canUseRawOverlay(), false);

  // a 关闭自己的文本和 page
  const closeA = own.beginOverlay('a', 'overlay.close', {});
  assert.deepEqual(closeA, { kind: 'closeAny', slug: 'a', method: 'overlay.close' });
  own.commitOverlay(closeA, {});
  assert.deepEqual(own.owners().overlay, { text: null, pages: {}, pageCount: 0 });
  assert.equal(own.hasAny(), false);
  assert.equal(own.canUseRawOverlay(), true);

  // 没有资源的 owner 也可以 close（幂等）
  const noop = own.beginOverlay('nobody', 'overlay.close', {});
  assert.deepEqual(noop, { kind: 'closeAny', slug: 'nobody', method: 'overlay.close' });
  own.commitOverlay(noop, {});
  assert.equal(own.hasAny(), false);

  // closeAny 会清理同 owner 的 pending
  const own2 = createHelperOwnership();
  own2.beginOverlay('a', 'overlay.update', {});
  const pendingClose = own2.beginOverlay('a', 'overlay.close', {});
  own2.commitOverlay(pendingClose, {});
  assert.equal(own2.hasAny(), false);
  assert.deepEqual(own2.beginOverlay('b', 'overlay.create', {}), { kind: 'text', slug: 'b', method: 'overlay.create' });

  // v1 raw closeAny 在 owner 存在时被拒，且不会误清状态
  const own3 = createHelperOwnership();
  openText(own3, 'a');
  assertThrowsMessage(() => own3.beginOverlay('', 'overlay.close', {}), BUSY('a'));
  assert.equal(own3.owners().overlay.text, 'a');
  assertThrowsMessage(() => own3.beginOverlay('', 'overlay.close', { id: 'x' }), BUSY('a'));
});

test('overlay onPageClosed removes only matching owner pages', () => {
  const own = createHelperOwnership();
  openPage(own, 'a', 'w-a1');
  openPage(own, 'b', 'w-b1');
  openPage(own, 'a', 'w-a2');
  own.onPageClosed('w-a1', 'b');
  assert.equal(own.owners().overlay.pageCount, 3, 'owner 不匹配不删除');
  own.onPageClosed('w-missing', 'a');
  assert.equal(own.owners().overlay.pageCount, 3);
  own.onPageClosed('w-a1', 'a');
  assert.equal(own.owners().overlay.pageCount, 2);
  assert.deepEqual(own.owners().overlay.pages, { a: 1, b: 1 });
  // ownerSlug 为空时按窗口 id 删除
  own.onPageClosed('w-b1', '');
  assert.deepEqual(own.owners().overlay.pages, { a: 1 });
  assert.equal(own.overlayState().pageCount, 1);
  // 删除最后一个 page 后 raw 恢复（无文本）
  own.onPageClosed('w-a2', undefined);
  assert.equal(own.owners().overlay.pageCount, 0);
  assert.equal(own.canUseRawOverlay(), true);
  assert.equal(own.hasAny(), false);
  // 不存在的窗口或空 id 幂等
  own.onPageClosed('w-a1', 'a');
  own.onPageClosed('', 'a');
  assert.equal(own.hasAny(), false);

  // page 关闭不影响 legacy 文本 owner
  const own2 = createHelperOwnership();
  openText(own2, 'a');
  openPage(own2, 'b', 'w-b');
  own2.onPageClosed('w-b', 'b');
  assert.equal(own2.owners().overlay.text, 'a');
  assert.equal(own2.owners().overlay.pageCount, 0);
  assert.equal(own2.canUseRawOverlay(), false);
});

test('releaseUnloaded releases only unloaded overlay and FFT owners', () => {
  const own = createHelperOwnership();
  openPage(own, 'a', 'p1');
  openPage(own, 'b', 'p2');
  openPage(own, 'a', 'p3');
  openText(own, 'c', 'overlay.create');
  const s1 = own.fftAdd({ slug: 'a', bins: 64, fps: 20, source: 'netease' });
  const s2 = own.fftAdd({ slug: 'b', bins: 128, fps: 10 });
  const s3 = own.fftAdd({ slug: 'c', bins: 32, fps: 30 });
  const s4 = own.fftAdd({ slug: 'a', bins: 256, fps: 15 });
  assert.deepEqual([s1, s2, s3, s4].map((s) => s.subscriber.streamId), [1, 2, 3, 4]);
  assert.deepEqual(own.fftCapture(), { bins: 256, fps: 30, source: 'netease' });

  // 仅 a、c 仍加载：b 的 page/FFT 与文本 owner c 保留，其余卸载
  const rel1 = own.releaseUnloaded(['a', 'c']);
  assert.deepEqual(rel1, {
    overlayOwners: ['b'],
    audioFft: { removedStreamIds: [2], removedSlugs: ['b'], remaining: 3, shouldStop: false }
  });
  assert.deepEqual(own.owners().overlay, { text: 'c', pages: { a: 2 }, pageCount: 2 });
  assert.deepEqual(own.overlayState(), {
    text: 'c',
    pages: [{ windowId: 'p1', slug: 'a' }, { windowId: 'p3', slug: 'a' }],
    pageCount: 2
  });
  assert.deepEqual(own.fftList().map((s) => s.streamId), [1, 3, 4]);
  assert.equal(own.fftGet(2), null);
  assert.deepEqual(own.fftCapture(), { bins: 256, fps: 30, source: 'netease' });

  // 所有 owner 都在 loaded 中：不释放任何资源
  const rel2 = own.releaseUnloaded(['a', 'b', 'c']);
  assert.deepEqual(rel2, {
    overlayOwners: [],
    audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 3, shouldStop: false }
  });
  assert.equal(own.overlayState().pageCount, 2);

  // loaded 为空：释放全部 overlay 与 FFT
  const rel3 = own.releaseUnloaded([]);
  assert.deepEqual(rel3, {
    overlayOwners: ['a', 'c'],
    audioFft: { removedStreamIds: [1, 3, 4], removedSlugs: ['a', 'c'], remaining: 0, shouldStop: true }
  });
  assert.equal(own.hasAny(), false);
  assert.equal(own.canUseRawOverlay(), true);
  assert.deepEqual(own.fftList(), []);
  assert.equal(own.fftCapture(), null);

  // 重复释放幂等
  const rel4 = own.releaseUnloaded([]);
  assert.deepEqual(rel4, {
    overlayOwners: [],
    audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false }
  });
});

test('releaseUnloaded edge cases: text-only, pending, raw FFT, partial FFT, non-array loaded', () => {
  // 仅文本 owner（无 page）
  const own = createHelperOwnership();
  openText(own, 'a', 'overlay.create');
  let rel = own.releaseUnloaded(['a']);
  assert.deepEqual(rel, { overlayOwners: [], audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false } });
  assert.equal(own.owners().overlay.text, 'a');
  rel = own.releaseUnloaded([]);
  assert.deepEqual(rel, { overlayOwners: ['a'], audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false } });
  assert.equal(own.hasAny(), false);

  // pending 文本：owner 仍在 loaded 时保留；不在时清理并作为 overlayOwners 上报（helper 可能已执行，需关闭）
  const own2 = createHelperOwnership();
  own2.beginOverlay('p', 'overlay.update', {});
  rel = own2.releaseUnloaded(['p']);
  assert.deepEqual(rel, { overlayOwners: [], audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false } });
  assert.equal(own2.hasAny(), true);
  assertThrowsMessage(() => own2.beginOverlay('other', 'overlay.update', {}), BUSY('p'));
  rel = own2.releaseUnloaded(['other']);
  assert.deepEqual(rel, { overlayOwners: ['p'], audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false } });
  assert.equal(own2.hasAny(), false);
  assert.deepEqual(own2.beginOverlay('other', 'overlay.update', {}), { kind: 'text', slug: 'other', method: 'overlay.update' });

  // FFT 按 slug 保留/移除；无 slug 的订阅在 loaded 不含空串时移除
  const own3 = createHelperOwnership();
  const a1 = own3.fftAdd({ slug: 'a', bins: 64, fps: 20 });
  const raw = own3.fftAdd({ slug: '' });
  const b1 = own3.fftAdd({ slug: 'b', bins: 128, fps: 10 });
  assert.deepEqual([a1.subscriber.streamId, raw.subscriber.streamId, b1.subscriber.streamId], [1, 2, 3]);
  rel = own3.releaseUnloaded(['a']);
  assert.deepEqual(rel, {
    overlayOwners: [],
    audioFft: { removedStreamIds: [2, 3], removedSlugs: ['', 'b'], remaining: 1, shouldStop: false }
  });
  assert.deepEqual(own3.fftList().map((s) => s.slug), ['a']);
  assert.deepEqual(own3.fftCapture(), { bins: 64, fps: 20, source: 'netease' });
  rel = own3.releaseUnloaded(['b']);
  assert.deepEqual(rel, {
    overlayOwners: [],
    audioFft: { removedStreamIds: [1], removedSlugs: ['a'], remaining: 0, shouldStop: true }
  });
  assert.equal(own3.fftCapture(), null);

  // 混合按 owner 部分释放：只保留 loaded owner 的 page 与 FFT
  const own4 = createHelperOwnership();
  openPage(own4, 'a', 'w-a');
  openPage(own4, 'b', 'w-b');
  own4.fftAdd({ slug: 'a', bins: 256, fps: 30 });
  own4.fftAdd({ slug: 'b', bins: 16, fps: 5 });
  rel = own4.releaseUnloaded(['a']);
  assert.deepEqual(rel, {
    overlayOwners: ['b'],
    audioFft: { removedStreamIds: [2], removedSlugs: ['b'], remaining: 1, shouldStop: false }
  });
  assert.deepEqual(own4.owners().overlay, { text: null, pages: { a: 1 }, pageCount: 1 });
  assert.deepEqual(own4.fftCapture(), { bins: 256, fps: 30, source: 'netease' });

  // 非数组 loaded 按全部卸载处理
  const own5 = createHelperOwnership();
  openPage(own5, 'a', 'w');
  own5.fftAdd({ slug: 'a' });
  rel = own5.releaseUnloaded(null);
  assert.deepEqual(rel, {
    overlayOwners: ['a'],
    audioFft: { removedStreamIds: [1], removedSlugs: ['a'], remaining: 0, shouldStop: true }
  });
  assert.equal(own5.hasAny(), false);
});

test('releaseAll clears overlay and FFT state and reports released resources', () => {
  const own = createHelperOwnership();
  openPage(own, 'a', 'p1');
  openPage(own, 'b', 'p2');
  openPage(own, 'a', 'p3');
  openText(own, 'c', 'overlay.create');
  own.fftAdd({ slug: 'a' });
  own.fftAdd({ slug: 'b' });
  own.fftAdd({ slug: 'a' });

  const rel = own.releaseAll();
  assert.deepEqual(rel, {
    overlayOwners: ['a', 'b', 'c'],
    audioFft: { removedStreamIds: [1, 2, 3], removedSlugs: ['a', 'b'], remaining: 0, shouldStop: true }
  });
  assert.deepEqual(own.owners(), {
    overlay: { text: null, pages: {}, pageCount: 0 },
    audioFft: { subscribers: [], capture: null },
    audioStream: { subscribers: [], capture: null }
  });
  assert.deepEqual(own.overlayState(), { text: null, pages: [], pageCount: 0 });
  assert.equal(own.hasAny(), false);
  assert.equal(own.canUseRawOverlay(), true);
  assert.equal(own.fftCapture(), null);

  // pending 被清理；后续可重新占用，streamId 跨 releaseAll 单调递增
  openText(own, 'e', 'overlay.update');
  const z = own.fftAdd({ slug: 'z' });
  assert.equal(z.subscriber.streamId, 4);
  const rel2 = own.releaseAll();
  assert.deepEqual(rel2, {
    overlayOwners: ['e'],
    audioFft: { removedStreamIds: [4], removedSlugs: ['z'], remaining: 0, shouldStop: true }
  });
  const afterClear = own.fftAdd({ slug: 'after-clear' });
  assert.equal(afterClear.subscriber.streamId, 5, 'releaseAll 后 streamId 不回退');
  const rel3 = own.releaseAll();
  assert.deepEqual(rel3, {
    overlayOwners: [],
    audioFft: { removedStreamIds: [5], removedSlugs: ['after-clear'], remaining: 0, shouldStop: true }
  });

  // 仅 pending 文本（未 commit）：releaseAll 清理并作为 overlayOwners 上报
  own.beginOverlay('q', 'overlay.update', {});
  const rel4 = own.releaseAll();
  assert.deepEqual(rel4, {
    overlayOwners: ['q'],
    audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false }
  });
  assert.equal(own.hasAny(), false);
  const r = own.beginOverlay('r', 'overlay.update', {});
  assert.deepEqual(r, { kind: 'text', slug: 'r', method: 'overlay.update' });
  own.abortOverlay(r);
  const rel5 = own.releaseAll();
  assert.deepEqual(rel5, {
    overlayOwners: [],
    audioFft: { removedStreamIds: [], removedSlugs: [], remaining: 0, shouldStop: false }
  });
});

test('audio.fft: add normalizes config, tracks max capture, returns copies', () => {
  const own = createHelperOwnership();
  assert.equal(own.fftCapture(), null);
  assert.deepEqual(own.fftList(), []);
  assert.equal(own.fftGet(1), null);

  const a = own.fftAdd({ slug: 'a', bins: 128, fps: 10, source: 'netease' });
  assert.equal(a.ok, true);
  assert.deepEqual(a.subscriber, { streamId: 1, slug: 'a', bins: 128, fps: 10, source: 'netease' });
  assert.deepEqual(a.capture, { bins: 128, fps: 10, source: 'netease' });
  const b = own.fftAdd({ slug: 'b', bins: 32, fps: 30, source: 'netease' });
  assert.equal(b.ok, true);
  assert.deepEqual(b.subscriber, { streamId: 2, slug: 'b', bins: 32, fps: 30, source: 'netease' });
  assert.deepEqual(b.capture, { bins: 128, fps: 30, source: 'netease' });
  const c = own.fftAdd({ slug: 'a', bins: 256, fps: 25 });
  assert.equal(c.ok, true);
  assert.deepEqual(c.subscriber, { streamId: 3, slug: 'a', bins: 256, fps: 25, source: 'netease' });
  assert.deepEqual(c.capture, { bins: 256, fps: 30, source: 'netease' });
  assert.deepEqual(own.fftCapture(), { bins: 256, fps: 30, source: 'netease' });
  assert.deepEqual(own.fftList().map((s) => s.streamId), [1, 2, 3]);
  assert.deepEqual(own.fftGet(2), { streamId: 2, slug: 'b', bins: 32, fps: 30, source: 'netease' });

  // 返回副本
  const got = own.fftGet(2);
  got.bins = 999;
  assert.equal(own.fftGet(2).bins, 32);
  const list = own.fftList();
  list[0].slug = 'hacked';
  list.pop();
  assert.equal(own.fftList().length, 3);
  assert.equal(own.fftGet(1).slug, 'a');
  a.subscriber.fps = 99;
  const captureCopy = own.fftCapture();
  captureCopy.bins = 1;
  assert.deepEqual(own.fftCapture(), { bins: 256, fps: 30, source: 'netease' });
  assert.equal(own.fftGet(1).fps, 10);

  // 默认值与 Math.round / 上下限
  const own2 = createHelperOwnership();
  const d1 = own2.fftAdd({ slug: 'd' });
  assert.deepEqual(d1.subscriber, { streamId: 1, slug: 'd', bins: 64, fps: 20, source: 'netease' });
  const d2 = own2.fftAdd({ slug: 'd', bins: 12.6, fps: 7.5 });
  assert.deepEqual(d2.subscriber, { streamId: 2, slug: 'd', bins: 13, fps: 8, source: 'netease' });
  const d3 = own2.fftAdd({ slug: 'd', bins: 'abc', fps: NaN });
  assert.deepEqual(d3.subscriber, { streamId: 3, slug: 'd', bins: 64, fps: 20, source: 'netease' });
  const d4 = own2.fftAdd({ slug: 'd', bins: 4.4, fps: 0.4 });
  assert.deepEqual(d4.subscriber, { streamId: 4, slug: 'd', bins: 8, fps: 1, source: 'netease' });
  const d5 = own2.fftAdd({ slug: 'd', bins: 1000, fps: 100 });
  assert.deepEqual(d5.subscriber, { streamId: 5, slug: 'd', bins: 256, fps: 30, source: 'netease' });
  assert.deepEqual(d5.capture, { bins: 256, fps: 30, source: 'netease' });
  const d6 = own2.fftAdd({ slug: 'd', bins: -5, fps: -3 });
  assert.deepEqual(d6.subscriber, { streamId: 6, slug: 'd', bins: 8, fps: 1, source: 'netease' });
  // source 仅精确 'system' 才为 system
  const d7 = own2.fftAdd({ slug: 'd', source: 'SYSTEM' });
  assert.equal(d7.ok, true);
  assert.equal(d7.subscriber.source, 'netease');
  assert.equal(d7.subscriber.streamId, 7);

  // 缺省参数也按默认值/空 slug 登记
  const own3 = createHelperOwnership();
  const fallback = own3.fftAdd();
  assert.deepEqual(fallback, {
    ok: true,
    subscriber: { streamId: 1, slug: '', bins: 64, fps: 20, source: 'netease' },
    capture: { bins: 64, fps: 20, source: 'netease' }
  });
});

test('audio.fft: mixed source rejected with activeSource error, same source allowed', () => {
  const own = createHelperOwnership();
  const s1 = own.fftAdd({ slug: 'sys', bins: 16, fps: 5, source: 'system' });
  assert.equal(s1.ok, true);
  assert.deepEqual(s1.capture, { bins: 16, fps: 5, source: 'system' });

  for (const params of [
    { slug: 'net', source: 'netease' },
    { slug: 'net' },
    { slug: 'net', source: 'System' },
    { slug: 'net', source: 'netEase' },
    { slug: 'net', source: 'SYSTEM' }
  ]) {
    const rejected = own.fftAdd(params);
    assert.deepEqual(rejected, {
      ok: false,
      error: FFT_SOURCE_BUSY('system'),
      activeSource: 'system'
    });
  }
  assert.equal(own.fftList().length, 1, '冲突不能新增订阅');
  assert.equal(own.fftList()[0].streamId, 1, '失败不消耗流 id');

  // 同 source 可继续多订阅；capture 取配置最大值
  const s2 = own.fftAdd({ slug: 'sys2', bins: 128, fps: 30, source: 'system' });
  assert.equal(s2.ok, true);
  assert.deepEqual(s2.subscriber, { streamId: 2, slug: 'sys2', bins: 128, fps: 30, source: 'system' });
  assert.deepEqual(s2.capture, { bins: 128, fps: 30, source: 'system' });

  // 全部停止后可切换 source
  const cleared = own.fftClear();
  assert.deepEqual(cleared.removed.map((s) => s.streamId), [1, 2]);
  const n1 = own.fftAdd({ slug: 'net', bins: 64, fps: 20, source: 'netease' });
  assert.equal(n1.ok, true);
  assert.equal(n1.subscriber.streamId, 3);
  assert.equal(n1.subscriber.source, 'netease');
  assert.deepEqual(n1.capture, { bins: 64, fps: 20, source: 'netease' });

  // netease 模式下 system 请求被拒
  const rejected = own.fftAdd({ slug: 'sys3', bins: 32, fps: 10, source: 'system' });
  assert.deepEqual(rejected, {
    ok: false,
    error: FFT_SOURCE_BUSY('netease'),
    activeSource: 'netease'
  });
  assert.equal(own.fftList().length, 1);

  // 移除当前最后一个订阅后，另一 source 可重新开始
  const removed = own.fftRemove(3, 'net');
  assert.equal(removed.removed, true);
  assert.equal(removed.remaining, 0);
  assert.equal(removed.capture, null);
  const sysAgain = own.fftAdd({ slug: 'sys4', source: 'system' });
  assert.equal(sysAgain.ok, true);
  assert.equal(sysAgain.subscriber.streamId, 4);
  assert.deepEqual(sysAgain.capture, { bins: 64, fps: 20, source: 'system' });
});

test('audio.fft: fftRemove validates ownership and computes remaining/capture', () => {
  const own = createHelperOwnership();
  const a1 = own.fftAdd({ slug: 'a', bins: 64, fps: 20 });
  const b1 = own.fftAdd({ slug: 'b', bins: 128, fps: 10 });
  const a2 = own.fftAdd({ slug: 'a', bins: 32, fps: 30 });
  assert.deepEqual([a1.subscriber.streamId, b1.subscriber.streamId, a2.subscriber.streamId], [1, 2, 3]);
  assert.deepEqual(own.fftCapture(), { bins: 128, fps: 30, source: 'netease' });

  assert.deepEqual(own.fftRemove(999), { removed: false, stale: true, remaining: 3 });
  assert.deepEqual(own.fftRemove('not-a-stream'), { removed: false, stale: true, remaining: 3 });
  assert.deepEqual(own.fftRemove(1, 'b'), { removed: false, error: 'audio.fft 订阅不属于当前插件', remaining: 3 });
  assert.equal(own.fftGet(1).slug, 'a', '所有权失败不能移除订阅');
  assert.equal(own.fftList().length, 3);

  const removed1 = own.fftRemove(1, 'a');
  assert.deepEqual(removed1, {
    removed: true,
    subscriber: { streamId: 1, slug: 'a', bins: 64, fps: 20, source: 'netease' },
    remaining: 2,
    capture: { bins: 128, fps: 30, source: 'netease' }
  });
  assert.equal(own.fftGet(1), null);
  assert.deepEqual(own.fftList().map((s) => s.streamId), [2, 3]);

  // 空 slug 与缺省 slug 不做 owner 校验（host 内部清理）
  const removed2 = own.fftRemove(2, '');
  assert.deepEqual(removed2, {
    removed: true,
    subscriber: { streamId: 2, slug: 'b', bins: 128, fps: 10, source: 'netease' },
    remaining: 1,
    capture: { bins: 32, fps: 30, source: 'netease' }
  });
  const removed3 = own.fftRemove(3);
  assert.deepEqual(removed3, {
    removed: true,
    subscriber: { streamId: 3, slug: 'a', bins: 32, fps: 30, source: 'netease' },
    remaining: 0,
    capture: null
  });
  assert.deepEqual(own.fftRemove(3, 'a'), { removed: false, stale: true, remaining: 0 });
  assert.equal(own.fftCapture(), null);
});

test('audio.fft: fftRemoveBySlug and fftClear return removed copies and recompute capture', () => {
  const own = createHelperOwnership();
  const s1 = own.fftAdd({ slug: 'a', bins: 64, fps: 20 });
  const s2 = own.fftAdd({ slug: 'b', bins: 128, fps: 10 });
  const s3 = own.fftAdd({ slug: 'a', bins: 32, fps: 30 });
  assert.deepEqual([s1.subscriber.streamId, s2.subscriber.streamId, s3.subscriber.streamId], [1, 2, 3]);

  const bySlugA = own.fftRemoveBySlug('a');
  assert.deepEqual(bySlugA, {
    removed: [
      { streamId: 1, slug: 'a', bins: 64, fps: 20, source: 'netease' },
      { streamId: 3, slug: 'a', bins: 32, fps: 30, source: 'netease' }
    ],
    remaining: 1,
    capture: { bins: 128, fps: 10, source: 'netease' }
  });
  assert.deepEqual(own.fftList(), [{ streamId: 2, slug: 'b', bins: 128, fps: 10, source: 'netease' }]);
  const snapshot = own.fftList();
  snapshot[0].bins = 1;
  assert.equal(own.fftGet(2).bins, 128);

  const none = own.fftRemoveBySlug('missing');
  assert.deepEqual(none, { removed: [], remaining: 1, capture: { bins: 128, fps: 10, source: 'netease' } });
  const bySlugB = own.fftRemoveBySlug('b');
  assert.deepEqual(bySlugB, {
    removed: [{ streamId: 2, slug: 'b', bins: 128, fps: 10, source: 'netease' }],
    remaining: 0,
    capture: null
  });

  // 空 slug 匹配无上下文（raw）订阅
  const raw = own.fftAdd({ slug: '', bins: 16, fps: 5 });
  const c = own.fftAdd({ slug: 'c', bins: 32, fps: 10 });
  assert.deepEqual([raw.subscriber.streamId, c.subscriber.streamId], [4, 5]);
  const rawRemoved = own.fftRemoveBySlug('');
  assert.deepEqual(rawRemoved, {
    removed: [{ streamId: 4, slug: '', bins: 16, fps: 5, source: 'netease' }],
    remaining: 1,
    capture: { bins: 32, fps: 10, source: 'netease' }
  });
  own.fftRemoveBySlug('c');
  assert.equal(own.fftCapture(), null);

  // clear 返回全部副本，流 id 保持单调递增
  const s6 = own.fftAdd({ slug: 'a', bins: 64, fps: 20 });
  const s7 = own.fftAdd({ slug: 'b', bins: 128, fps: 10 });
  assert.deepEqual([s6.subscriber.streamId, s7.subscriber.streamId], [6, 7]);
  const cleared = own.fftClear();
  assert.deepEqual(cleared, {
    removed: [
      { streamId: 6, slug: 'a', bins: 64, fps: 20, source: 'netease' },
      { streamId: 7, slug: 'b', bins: 128, fps: 10, source: 'netease' }
    ],
    remaining: 0,
    capture: null
  });
  assert.deepEqual(own.fftList(), []);
  assert.equal(own.fftCapture(), null);
  assert.deepEqual(own.fftClear(), { removed: [], remaining: 0, capture: null });
  const next = own.fftAdd({ slug: 'z' });
  assert.equal(next.subscriber.streamId, 8, 'clear 后 streamId 不回退');
  assert.deepEqual(next.capture, { bins: 64, fps: 20, source: 'netease' });
});

test('helper ownership: hasAny and overlay/FFT resource lifetimes are independent', () => {
  const own = createHelperOwnership();
  assert.equal(own.hasAny(), false);
  const pending = own.beginOverlay('a', 'overlay.show', {});
  assert.equal(own.hasAny(), true, 'pending 文本也算占用');
  own.abortOverlay(pending);
  assert.equal(own.hasAny(), false);

  openText(own, 'a');
  openPage(own, 'b', 'w-b');
  const fft = own.fftAdd({ slug: 'b', bins: 64, fps: 20 });
  assert.equal(fft.ok, true);
  assert.equal(own.hasAny(), true);
  // 关闭 a 的文本不影响 b 的 page/FFT
  own.commitOverlay(own.beginOverlay('a', 'overlay.close', {}), {});
  assert.equal(own.owners().overlay.text, null);
  assert.deepEqual(own.owners().overlay.pages, { b: 1 });
  assert.equal(own.fftList().length, 1);
  // 关闭 b 的 overlay 不影响 FFT
  own.commitOverlay(own.beginOverlay('b', 'overlay.close', {}), {});
  assert.equal(own.owners().overlay.pageCount, 0);
  assert.equal(own.fftList().length, 1);
  assert.equal(own.hasAny(), true);
  // 停止 FFT 后清空
  own.fftRemove(1, 'b');
  assert.equal(own.hasAny(), false);
  assert.equal(own.canUseRawOverlay(), true);
});

test('downsampleFftBins averages groups, pads/truncates, and sanitizes input', () => {
  // 等长返回副本
  const full = [1, 2, 3, 4];
  const eq = downsampleFftBins(full, 4);
  assert.deepEqual(eq, [1, 2, 3, 4]);
  assert.notEqual(eq, full);
  eq[0] = 99;
  assert.deepEqual(full, [1, 2, 3, 4]);

  // 降采样：按 floor(i*N/T)..floor((i+1)*N/T) 连续分组求平均
  assert.deepEqual(downsampleFftBins([1, 2, 3, 4], 2), [1.5, 3.5]);
  assert.deepEqual(downsampleFftBins([0, 10, 20, 30, 40], 2), [5, 30]);
  assert.deepEqual(downsampleFftBins([1, 2, 3, 4, 5, 6, 7, 8], 4), [1.5, 3.5, 5.5, 7.5]);
  assert.deepEqual(downsampleFftBins([-2, 0, 2, 4], 2), [-1, 3]);
  assert.deepEqual(downsampleFftBins([2, 4, 6], 1), [4]);

  // 目标更大时补零
  assert.deepEqual(downsampleFftBins([1, 2, 3], 5), [1, 2, 3, 0, 0]);
  assert.deepEqual(downsampleFftBins([1, 2, 3], 8), [1, 2, 3, 0, 0, 0, 0, 0]);

  // 非有限元素按 0 处理
  assert.deepEqual(downsampleFftBins([1, NaN, Infinity, -Infinity, '3', undefined, null], 7), [1, 0, 0, 0, 3, 0, 0]);
  assert.deepEqual(downsampleFftBins([1, NaN, Infinity, 4], 2), [0.5, 2]);

  // 空/非法完整数组返回 target 长度的全零
  assert.deepEqual(downsampleFftBins([], 4), [0, 0, 0, 0]);
  assert.deepEqual(downsampleFftBins(null, 3), [0, 0, 0]);
  assert.deepEqual(downsampleFftBins('not-an-array', 2), [0, 0]);
  assert.deepEqual(downsampleFftBins(undefined, 1), [0]);

  // target 非正或无效返回 []
  assert.deepEqual(downsampleFftBins([1, 2, 3], 0), []);
  assert.deepEqual(downsampleFftBins([1, 2, 3], -5), []);
  assert.deepEqual(downsampleFftBins([1, 2, 3], NaN), []);
  assert.deepEqual(downsampleFftBins([1, 2, 3], undefined), []);
  assert.deepEqual(downsampleFftBins(null, 0), []);

  // 输出长度始终等于 target，且元素有限
  const full2 = Array.from({ length: 257 }, (_, i) => i + 1);
  for (const target of [1, 8, 16, 64, 128, 256, 257, 300]) {
    const out = downsampleFftBins(full2, target);
    assert.equal(out.length, target);
    assert.ok(out.every(Number.isFinite));
  }
  // 257 -> 256 时按 floor 边界分组：首组只有 1，其它组覆盖相邻 2 个 bin
  const down = downsampleFftBins(full2, 256);
  assert.equal(down.length, 256);
  assert.equal(down[0], 1);
  assert.equal(down[255], (256 + 257) / 2);
});

test('overlay epoch: release 后迟到的 commit 被忽略；pending owner 纳入释放', () => {
  const own = createHelperOwnership();
  const textTicket = own.beginOverlay('late-a', 'overlay.create', {});
  const pageTicket = own.beginOverlay('late-b', 'overlay.showPage', {});
  const rel = own.releaseUnloaded([]);
  assert.deepEqual(rel.overlayOwners, ['late-a', 'late-b'], 'pending text 与在途 showPage owner 都纳入释放');
  assert.equal(own.commitOverlay(textTicket, {}), false, '迟到的 text create 不应重新登记');
  assert.equal(own.commitOverlay(pageTicket, { id: 'w-late' }), false, '迟到的 showPage 不应重新登记');
  assert.equal(own.owners().overlay.text, null);
  assert.equal(own.owners().overlay.pageCount, 0);
  assert.equal(own.hasAny(), false);
  // releaseAll 同理：旧 ticket 在 releaseAll 后失效
  const t2 = own.beginOverlay('late-c', 'overlay.create', {});
  own.releaseAll();
  assert.equal(own.commitOverlay(t2, {}), false);
  assert.equal(own.owners().overlay.text, null);
});

test('overlay epoch: loaded 状态上报不打断在途 showPage；仅被卸载 owner 失效；closeAny 使同 owner 在途请求失效', () => {
  const own = createHelperOwnership();
  const aTicket = own.beginOverlay('a', 'overlay.showPage', {});
  const bTicket = own.beginOverlay('b', 'overlay.showPage', {});
  assert.equal(own.hasAny(), true, '在途 overlay 请求也算占用');
  assert.equal(own.hasActiveOverlay('a'), true);
  // 页面启动后的正常 loaded 上报：a、b 都仍加载 → 不得失效在途请求
  const r1 = own.releaseUnloaded(['a', 'b']);
  assert.deepEqual(r1.overlayOwners, []);
  assert.equal(own.commitOverlay(aTicket, { id: 'w-a' }), true, '已加载 owner 的 showPage 在状态上报后应正常登记');
  assert.deepEqual(own.owners().overlay.pages, { a: 1 });

  // 卸载 b 只失效 b 的在途请求，不影响 a 的在途请求
  const aTicket2 = own.beginOverlay('a', 'overlay.showPage', {});
  const r2 = own.releaseUnloaded(['a']);
  assert.deepEqual(r2.overlayOwners, ['b']);
  assert.equal(own.commitOverlay(bTicket, { id: 'w-b' }), false, '被卸载 owner 的迟到 showPage 不得登记');
  assert.equal(own.commitOverlay(aTicket2, { id: 'w-a2' }), true, '无关 owner 卸载不影响 a 的在途请求');
  assert.deepEqual(own.owners().overlay.pages, { a: 2 });

  // v1 raw 在普通 loaded 上报时保持有效；页面清空（loaded=[]）时失效
  const ownRaw = createHelperOwnership();
  const raw1 = ownRaw.beginOverlay('', 'overlay.create', {});
  const r3 = ownRaw.releaseUnloaded(['a']);
  assert.deepEqual(r3.overlayOwners, []);
  assert.equal(ownRaw.commitOverlay(raw1, {}), true, '普通 loaded 上报不失效 v1 raw 在途请求');
  const raw2 = ownRaw.beginOverlay('', 'overlay.create', {});
  ownRaw.releaseUnloaded([]);
  assert.equal(ownRaw.commitOverlay(raw2, {}), false, 'loaded=[] 清空时 v1 raw 在途请求失效');

  // closeAny 成功会使同 owner 其它在途 overlay 请求失效，避免关闭后又登记迟到窗口
  const own2 = createHelperOwnership();
  openPage(own2, 'a', 'w-1');
  const inFlight = own2.beginOverlay('a', 'overlay.showPage', {});
  assert.equal(own2.hasActiveOverlay('a'), true);
  const closeTicket = own2.beginOverlay('a', 'overlay.close', {});
  assert.equal(own2.commitOverlay(closeTicket, {}), true);
  assert.equal(own2.hasActiveOverlay('a'), false, 'closeAny 成功后同 owner 无在途残留');
  assert.equal(own2.commitOverlay(inFlight, { id: 'w-late' }), false, 'closeAny 后迟到的 showPage 不得重新登记');
  assert.equal(own2.owners().overlay.pageCount, 0);
  assert.equal(own2.hasAny(), false);
});

test('audio.stream: PCM 订阅注册表、与 FFT 共用 source 仲裁与 streamId', () => {
  const own = createHelperOwnership();
  const p1 = own.pcmAdd({ slug: 'a', channels: 2, chunkMs: 40, source: 'system' });
  assert.equal(p1.ok, true);
  assert.deepEqual(p1.subscriber, { streamId: 1, slug: 'a', channels: 2, chunkMs: 40, source: 'system' });
  assert.deepEqual(p1.capture, { channels: 2, chunkMs: 40, source: 'system' });
  const p2 = own.pcmAdd({ slug: 'b', channels: 1, chunkMs: 20, source: 'system' });
  assert.equal(p2.ok, true);
  assert.deepEqual(p2.subscriber, { streamId: 2, slug: 'b', channels: 1, chunkMs: 20, source: 'system' });
  assert.deepEqual(p2.capture, { channels: 2, chunkMs: 20, source: 'system' });
  assert.deepEqual(own.pcmList().map((s) => s.streamId), [1, 2]);
  assert.deepEqual(own.pcmGet(2), { streamId: 2, slug: 'b', channels: 1, chunkMs: 20, source: 'system' });
  const busy = own.pcmAdd({ slug: 'c', channels: 1, chunkMs: 40, source: 'netease' });
  assert.equal(busy.ok, false);
  assert.match(busy.error, /audio\.stream 正在以 system 模式采集/);
  assert.equal(busy.activeSource, 'system');
  // FFT 与 PCM 交叉 source 冲突
  const fftBusy = own.fftAdd({ slug: 'f', bins: 16, fps: 10, source: 'netease' });
  assert.equal(fftBusy.ok, false);
  assert.equal(fftBusy.activeSource, 'system');
  assert.deepEqual(own.owners().audioStream.capture, { channels: 2, chunkMs: 20, source: 'system' });
  assert.equal(own.pcmRemove(1, 'b').removed, false);
  const rem = own.pcmRemove(1, 'a');
  assert.equal(rem.removed, true);
  assert.equal(rem.remaining, 1);
  assert.equal(own.pcmRemoveBySlug('b').removed.length, 1);
  assert.equal(own.pcmCapture(), null);
  // PCM 清空后 FFT 可占 source；PCM 再请求时被 FFT 拒绝
  const f1 = own.fftAdd({ slug: 'f2', bins: 16, fps: 10, source: 'netease' });
  assert.equal(f1.ok, true);
  const p3 = own.pcmAdd({ slug: 'c', channels: 1, chunkMs: 40, source: 'system' });
  assert.equal(p3.ok, false);
  assert.equal(p3.activeSource, 'netease');
  assert.equal(own.pcmAdd({ slug: 'c', channels: 1, chunkMs: 40, source: 'netease' }).ok, true);
  const rel = own.pcmReleaseUnloaded(new Set());
  assert.equal(rel.shouldStop, true);
  assert.equal(rel.removedSlugs[0], 'c');
  assert.equal(own.pcmCapture(), null);
  own.pcmClear();
  own.fftClear();
  assert.equal(own.hasAny(), false);
});
