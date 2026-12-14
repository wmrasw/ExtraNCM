// 本地背景选择：验证 v2 ctx.fs.pickFile + ctx.fs.readFile 的最小实用示例
plugin.onLoad(function (ctx) {
  var KEY_PATH = 'background.path';
  var KEY_OPACITY = 'background.opacity';
  var MAX_BYTES = 20 * 1024 * 1024;
  var blobUrl = null;
  var host = document.createElement('div');
  host.id = 'ncm-local-background';
  host.style.cssText = 'position:fixed;inset:0;z-index:-1;pointer-events:none;background-position:center;background-size:cover;background-repeat:no-repeat;opacity:0;transition:opacity .25s ease;';
  var controls = document.createElement('div');
  controls.style.cssText = 'position:fixed;right:22px;bottom:148px;font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI","Microsoft YaHei",sans-serif;color:#e8e8ea;display:flex;flex-direction:column;align-items:flex-end;gap:8px;';
  var panel = document.createElement('div');
  panel.style.cssText = 'display:none;width:230px;padding:12px;border-radius:12px;background:rgba(24,25,30,.92);border:1px solid rgba(255,255,255,.14);box-shadow:0 10px 30px rgba(0,0,0,.35);backdrop-filter:blur(10px);';
  var title = document.createElement('div');
  title.textContent = '本地背景';
  title.style.cssText = 'font-weight:600;font-size:13px;margin-bottom:8px;';
  var pick = document.createElement('button');
  pick.type = 'button';
  pick.textContent = '选择图片';
  pick.style.cssText = 'width:100%;padding:7px 10px;border:0;border-radius:8px;background:#6c8cff;color:#fff;cursor:pointer;';
  var clear = document.createElement('button');
  clear.type = 'button';
  clear.textContent = '清除背景';
  clear.style.cssText = 'width:100%;padding:7px 10px;margin-top:6px;border:1px solid rgba(255,255,255,.18);border-radius:8px;background:transparent;color:inherit;cursor:pointer;';
  var opacityWrap = document.createElement('label');
  opacityWrap.style.cssText = 'display:flex;align-items:center;gap:8px;margin-top:10px;';
  var opacityText = document.createElement('span');
  opacityText.textContent = '透明度';
  var opacity = document.createElement('input');
  opacity.type = 'range'; opacity.min = '5'; opacity.max = '100'; opacity.step = '5'; opacity.value = '35';
  opacity.style.cssText = 'flex:1;';
  opacityWrap.appendChild(opacityText); opacityWrap.appendChild(opacity);
  var status = document.createElement('div');
  status.style.cssText = 'margin-top:8px;color:#aeb4c2;min-height:16px;word-break:break-all;';
  status.textContent = '最多 20MB，仅复制到插件数据目录。';
  panel.appendChild(title); panel.appendChild(pick); panel.appendChild(clear); panel.appendChild(opacityWrap); panel.appendChild(status);
  var toggle = document.createElement('button');
  toggle.type = 'button'; toggle.textContent = '背景'; toggle.title = '本地背景设置';
  toggle.style.cssText = 'padding:7px 12px;border:1px solid rgba(255,255,255,.16);border-radius:18px;background:rgba(24,25,30,.82);color:#e8e8ea;cursor:pointer;backdrop-filter:blur(8px);';
  controls.appendChild(panel); controls.appendChild(toggle);
  var opacityTimer = null;
  function setStatus(text) { status.textContent = String(text || ''); }
  function removeFile(path) { if (!path) return; try { ctx.fs.remove(path).catch(function () {}); } catch (e) {} }
  function decodeImage(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('所选文件不是可解码的图片')); };
      img.src = url;
    });
  }
  function applyOpacity(value) {
    var n = Math.max(5, Math.min(100, Number(value) || 35));
    opacity.value = String(n);
    host.style.opacity = String(n / 100);
    if (opacityTimer) clearTimeout(opacityTimer);
    opacityTimer = setTimeout(function () { opacityTimer = null; ctx.storage.set(KEY_OPACITY, n); }, 150);
  }
  function setBackground(blob) {
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }
    blobUrl = blob ? URL.createObjectURL(blob) : null;
    host.style.backgroundImage = blobUrl ? 'url("' + blobUrl + '")' : 'none';
  }
  async function chooseImage() {
    setStatus('正在打开文件选择框…');
    var pickedPath = '';
    var oldPath = ctx.storage.get(KEY_PATH, '');
    try {
      var picked = await ctx.fs.pickFile({ accept: ['image/*', '.png', '.jpg', '.jpeg', '.webp'], maxBytes: MAX_BYTES });
      pickedPath = picked.path;
      var blob = await ctx.fs.readFile(picked.path);
      await decodeImage(blob);
      setBackground(blob);
      ctx.storage.set(KEY_PATH, picked.path);
      if (oldPath && oldPath !== picked.path) removeFile(oldPath);
      setStatus('已使用 ' + picked.name + '（' + (picked.size < 1024 ? picked.size + ' B' : Math.round(picked.size / 1024) + ' KB') + '）');
      ctx.logger.info('background picked', picked.path);
    } catch (e) {
      var msg = String((e && e.message) || e);
      if (/未选择文件|取消/.test(msg)) { setStatus('已取消'); return; }
      if (pickedPath) removeFile(pickedPath);
      setStatus('未设置：' + msg);
    }
  }
  async function restore() {
    var path = ctx.storage.get(KEY_PATH, '');
    applyOpacity(ctx.storage.get(KEY_OPACITY, 35));
    if (!path) return;
    try {
      var blob = await ctx.fs.readFile(path);
      setBackground(blob);
      setStatus('已恢复上次背景');
    } catch (e) {
      ctx.storage.remove(KEY_PATH);
      setStatus('上次图片已不存在，请重新选择');
    }
  }
  pick.addEventListener('click', chooseImage);
  clear.addEventListener('click', function () {
    var oldPath = ctx.storage.get(KEY_PATH, '');
    setBackground(null);
    ctx.storage.remove(KEY_PATH);
    removeFile(oldPath);
    setStatus('已清除背景');
  });
  opacity.addEventListener('input', function () { applyOpacity(opacity.value); });
  toggle.addEventListener('click', function () { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; });
  (document.body || document.documentElement).appendChild(host);
  var offControls = ctx.layers.mount('floating', controls);
  restore();
  ctx.onUninstall(function () {
    var path = ctx.storage.get(KEY_PATH, '');
    ctx.storage.remove(KEY_PATH);
    ctx.storage.remove(KEY_OPACITY);
    removeFile(path);
  });
  ctx.dispose(function () {
    if (opacityTimer) { clearTimeout(opacityTimer); opacityTimer = null; }
    if (blobUrl) { try { URL.revokeObjectURL(blobUrl); } catch (e) {} }
    try { offControls(); } catch (e) {}
    try { host.remove(); } catch (e) {}
  });
});
