import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeMenuColor, encodeMenuColor, normalizeMenuTree, createMenuView, serializeMenuTree, collectMenuActions } from '../src/shared/native-menu.mjs';

test('native-menu: 颜色 AABBGGRR 与 CSS 互转', () => {
  assert.equal(decodeMenuColor('#ff7e6f68'), '#686f7e');
  assert.equal(encodeMenuColor('#686f7e'), '#ff7e6f68');
  assert.equal(encodeMenuColor('#ff0000'), '#ff0000ff');
  assert.equal(encodeMenuColor('rgba(255, 0, 0, 0.5)'), '#800000ff');
  assert.equal(decodeMenuColor('#00000000'), 'rgba(0, 0, 0, 0)');
});

test('native-menu: normalize/hide/add/update/serialize 保留原字段并折叠分隔线', () => {
  const raw = [
    { text: '播放', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'play.svg', menu_id: 'play', hotkey: 'Enter' },
    { text: '菜单项', menu: true, enable: true, separator: true, children: null, image_color: '#ff7e6f68', menu_id: null },
    { text: '收藏', menu: true, enable: true, separator: false, children: [], image_color: '#ff7e6f68', image_path: 'favorite.svg', menu_id: 'favorite', hotkey: 'Ctrl S' },
    { text: '下载', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'download.svg', menu_id: 'download' },
    { text: '菜单项', menu: true, enable: true, separator: true, children: null, image_color: '#ff7e6f68', menu_id: null }
  ];
  const items = normalizeMenuTree(raw);
  const menu = createMenuView(items, { appMode: 0, slug: 'demo' });
  assert.equal(menu.kind, 'song');
  assert.equal(menu.find('favorite').iconColor, '#686f7e');
  assert.equal(menu.hide('download'), true);
  assert.equal(menu.update('favorite', { text: '喜欢', icon: 'heart.svg', iconColor: '#ffcc00' }), true);
  const added = menu.addAfter('favorite', { id: 'copy-name', text: '复制歌名', icon: 'copy.svg', onClick: () => {} });
  assert.equal(added.id, 'copy-name');
  assert.equal(added.__menuId, 'extrancm.demo.copy-name');
  const out = serializeMenuTree(menu.items);
  assert.deepEqual(out.map((i) => i.separator ? 'sep' : i.text), ['播放', 'sep', '喜欢', '复制歌名']);
  assert.equal(out[2].menu_id, 'favorite');
  assert.equal(out[2].image_path, 'heart.svg');
  assert.equal(out[2].image_color, '#ff00ccff');
  assert.equal(out[2].hotkey, 'Ctrl S');
  assert.equal(out[3].menu_id, 'extrancm.demo.copy-name');
  const calls = [];
  collectMenuActions(menu.items, (id, fn) => calls.push([id, fn]));
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0], 'extrancm.demo.copy-name');
});

test('native-menu: iconColor:null 清除显式颜色并去掉原 image_color', () => {
  const raw = [{ text: '收藏', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'favorite.svg', menu_id: 'favorite' }];
  const menu = createMenuView(normalizeMenuTree(raw), { appMode: 0, slug: 'demo' });
  menu.setIconColor('#ff0000');
  assert.equal(serializeMenuTree(menu.items)[0].image_color, '#ff0000ff');
  menu.setIconColor(null);
  assert.equal('image_color' in serializeMenuTree(menu.items)[0], false);
  menu.update('favorite', { iconColor: '#00ff00' });
  assert.equal(serializeMenuTree(menu.items)[0].image_color, '#ff00ff00');
  menu.update('favorite', { iconColor: null });
  assert.equal('image_color' in serializeMenuTree(menu.items)[0], false);
});

test('native-menu: 没改过的菜单可以无损回写', () => {
  const raw = [{ text: '查看列表', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'link.svg', menu_id: 'link' }];
  const items = normalizeMenuTree(raw);
  const menu = createMenuView(items, { appMode: 0, slug: 'demo' });
  assert.equal(menu.kind, 'playlist');
  assert.deepEqual(serializeMenuTree(menu.items), raw);
  assert.equal(menu.appModeName, 'main');
  const trayView = createMenuView(normalizeMenuTree([{ text: '退出', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', menu_id: 'exitApp' }]), { appMode: 2, slug: 'demo' });
  assert.equal(trayView.kind, 'tray');
  assert.equal(trayView.appModeName, 'taskBar');
});

test('native-menu runtime: onOpen 改写 channel.call payload；清理后原样透传', async () => {
  const prevWindow = globalThis.window;
  const prevDocument = globalThis.document;
  const calls = [];
  let cb = null;
  const win = globalThis.__nativeMenuTestWindow || (globalThis.__nativeMenuTestWindow = { __EXTRANCM_CONFIG__: {}, addEventListener: () => {}, removeEventListener: () => {}, channel: { call: function (name, callback, params) { calls.push({ name, callback, params }); } } });
  if (!win.__registered) { win.__registered = {}; win.channel.registerCall = function (name, fn) { win.__registered[name] = fn; }; }
  globalThis.window = win;
  globalThis.document = { getElementById: () => null, body: {} };
  try {
    const { installNativeMenuApi } = await import('../src/page/runtime/native-menu.js');
    const ctx = { slug: 'demo', apiVersion: 2, manifest: {} };
    const cleanups = [];
    installNativeMenuApi(ctx, (fn) => cleanups.push(fn));
    let clicked = 0;
    ctx.menu.onOpen((menu) => {
      menu.hide('unused');
      menu.update('favorite', { text: '喜欢' });
      menu.addAfter('favorite', { id: 'ping', text: 'Ping', iconColor: '#112233', onClick: () => { clicked++; } });
    });
    const payload = { content: JSON.stringify([
      { text: '收藏', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'favorite.svg', menu_id: 'favorite' },
      { text: '下载', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'download.svg', menu_id: 'unused' }
    ]), hotkey: '{}', left_border_size: 0, menu_type: 'normal' };
    cb = function () {};
    win.channel.call('winhelper.popupMenu', cb, [payload, 0]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].callback, cb);
    const out = JSON.parse(calls[0].params[0].content);
    assert.deepEqual(out.map((i) => i.text), ['喜欢', 'Ping']);
    assert.equal(out[1].menu_id, 'extrancm.demo.ping');
    assert.equal(out[1].image_color, '#ff332211');
    assert.equal(payload.content.includes('Ping'), false, '原 payload 不应被原地改写');
    assert.equal(typeof win.__registered['winhelper.onmenuclick'], 'function');
    assert.equal(win.__registered['winhelper.onmenuclick']._from, 'pc-new');
    win.__registered['winhelper.onmenuclick']('extrancm.demo.ping', 0);
    assert.equal(clicked, 1);
    for (const fn of cleanups.splice(0)) fn();
    calls.length = 0;
    win.channel.call('winhelper.popupMenu', cb, [payload, 0]);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].params[0], payload, '清理后应原样透传同一个 payload');
    assert.equal(calls[0].params[0].content.includes('Ping'), false);
  } finally {
    if (prevWindow === undefined) delete globalThis.window; else globalThis.window = prevWindow;
    if (prevDocument === undefined) delete globalThis.document; else globalThis.document = prevDocument;
  }
});


test('native-menu runtime: 添加项 onClick 通过 pc-new 的 winhelper.onmenuclick 监听触发', async () => {
  const win = globalThis.__nativeMenuTestWindow;
  globalThis.window = win;
  let clicks = 0;
  let seen = null;
  const { installNativeMenuApi } = await import('../src/page/runtime/native-menu.js');
  const ctx = { slug: 'action-demo', apiVersion: 2, manifest: {} };
  const cleanups = [];
  installNativeMenuApi(ctx, (fn) => cleanups.push(fn));
  ctx.menu.onOpen((menu) => { menu.addAfter('favorite', { id: 'ping', text: 'Ping', onClick: (info) => { clicks++; seen = info; } }); });
  const payload = { content: JSON.stringify([{ text: '收藏', menu: true, enable: true, separator: false, children: null, image_color: '#ff7e6f68', image_path: 'favorite.svg', menu_id: 'favorite' }]), hotkey: '{}' };
  win.channel.call('winhelper.popupMenu', function () {}, [payload, 0]);
  win.__registered['winhelper.onmenuclick']('extrancm.action-demo.ping', 0);
  assert.equal(clicks, 1);
  assert.deepEqual(seen, { menuId: 'extrancm.action-demo.ping', actionId: 'extrancm.action-demo.ping', appMode: 0 });
  win.__registered['winhelper.onmenuclick']('favorite', 0);
  assert.equal(clicks, 1);
  for (const fn of cleanups) fn();
  win.__registered['winhelper.onmenuclick']('extrancm.action-demo.ping', 0);
  assert.equal(clicks, 1, 'cleanup 后 callbacks 应移除');
});
