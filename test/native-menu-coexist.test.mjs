import test from 'node:test';
import assert from 'node:assert/strict';

test('native-menu runtime: 早期 hook 在内层，v1 主题 wrapper 在外层时 ctx.menu 修改后应用', async () => {
  const calls = [];
  let themeRuns = 0;
  const baseCall = function (name, cb, args) { calls.push({ name, cb, args }); };
  const win = { __EXTRANCM_CONFIG__: {}, addEventListener: () => {}, removeEventListener: () => {}, channel: { call: baseCall } };
  globalThis.window = win;
  const mod = await import('../src/page/runtime/native-menu.js');
  const earlyHook = win.channel.call;
  assert.notEqual(earlyHook, baseCall, 'module load 应提前安装 channel.call wrapper');
  function themeCall(name, cb, args) {
    if (name === 'winhelper.popupMenu') {
      themeRuns++;
      const payload = args[0];
      const items = JSON.parse(payload.content);
      for (const it of items) if (it.image_color) it.image_color = '#ff0000ff';
      payload.content = JSON.stringify(items);
    }
    return earlyHook.apply(this, arguments);
  }
  win.channel.call = themeCall;
  const ctx = { slug: 'coexist', apiVersion: 2, manifest: {} };
  const cleanups = [];
  mod.installNativeMenuApi(ctx, (fn) => cleanups.push(fn));
  let view = null;
  ctx.menu.onOpen((menu) => { view = menu; menu.update('favorite', { iconColor: '#00aa55' }); menu.addAfter('favorite', { id: 'after', text: 'After' }); });
  const payload = { content: JSON.stringify([{ text: '播放', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'play.svg', menu_id: 'play' }, { text: '收藏', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'fav.svg', menu_id: 'favorite' }]), hotkey: '{}' };
  win.channel.call('winhelper.popupMenu', function () {}, [payload, 0]);
  assert.equal(themeRuns, 1);
  assert.equal(view.find('play').iconColor, '#ff0000', 'ctx.menu handler 应看到主题已经改过的颜色');
  const out = JSON.parse(calls[0].args[0].content);
  assert.equal(out[0].image_color, '#ff0000ff', '未覆盖的项保留主题色');
  assert.equal(out[1].image_color, '#ff55aa00', 'ctx.menu 的 iconColor 在主题之后生效');
  assert.equal(out[2].text, 'After');
  for (const fn of cleanups) fn();
});

test('native-menu runtime: channel 对象被替换后重新包装；原调用同步抛错只调用一次', async () => {
  const mod = await import('../src/page/runtime/native-menu.js');
  const win = globalThis.window;
  let calls = 0;
  const seen = [];
  win.channel = {
    call: function (name) { calls++; seen.push(name); throw new Error('boom'); },
    registerCall: function () {}
  };
  const ctx = { slug: 'rehook', apiVersion: 2, manifest: {} };
  const cleanups = [];
  mod.installNativeMenuApi(ctx, (fn) => cleanups.push(fn));
  ctx.menu.onOpen((menu) => { menu.update('favorite', { text: 'Hook' }); });
  assert.equal(win.channel.call.__extrancmNativeMenuHook, true, '新 channel 应重新安装 wrapper');
  const payload = { content: JSON.stringify([{ text: '收藏', menu: true, enable: true, separator: false, children: null, menu_id: 'favorite' }]), hotkey: '{}' };
  assert.throws(() => win.channel.call('winhelper.popupMenu', function () {}, [payload, 0]), /boom/);
  assert.equal(calls, 1, '原调用抛错后不能 catch 再回退调用第二次');
  assert.deepEqual(seen, ['winhelper.popupMenu']);
  for (const fn of cleanups) fn();
});
