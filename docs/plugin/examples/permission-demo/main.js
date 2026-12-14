// 授权演示：manifest 声明 files 权限。
// 安装时确认 files 权限；安装后即可使用 ctx.fs。
plugin.onLoad(function (ctx) {
  var host = document.createElement('div');
  host.id = 'ncm-permission-demo';
  host.style.cssText = 'position:fixed;left:22px;bottom:148px;pointer-events:none;';
  var shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = [
    '<style>',
    ':host{all:initial}',
    '.card{pointer-events:auto;font:12px/1.6 -apple-system,BlinkMacSystemFont,Segoe UI,Microsoft YaHei,sans-serif;color:#e8e8ea;background:rgba(23,24,27,.94);border:1px solid #3a3c44;border-radius:10px;box-shadow:0 10px 24px rgba(0,0,0,.35);padding:12px 14px;min-width:230px;max-width:300px}',
    '.title{display:flex;align-items:center;justify-content:space-between;gap:12px;font-weight:700;margin-bottom:6px}',
    '.tag{font-size:10px;color:#8fbf9a;border:1px solid #2f5f3f;background:#1c2a22;border-radius:8px;padding:1px 6px}',
    '.line{color:#b8bdc5}',
    '.hint{color:#7f858d;font-size:11px;margin-top:5px;word-break:break-all}',
    '.x{border:0;background:none;color:#9aa0a6;cursor:pointer;font-size:15px;padding:0 2px}',
    '</style>',
    '<div class="card">',
    '  <div class="title"><span>授权演示</span><span class="tag">files 已声明</span><button class="x" aria-label="关闭">×</button></div>',
    '  <div class="line" id="line">正在读取插件数据…</div>',
    '  <div class="hint" id="hint"></div>',
    '</div>'
  ].join('');
  var offLayer = ctx.layers.mount('floating', host);
  var line = shadow.getElementById('line');
  var hint = shadow.getElementById('hint');
  shadow.querySelector('.x').addEventListener('click', function () { host.remove(); });
  ctx.dispose(function () { try { offLayer(); } catch (e) {} try { host.remove(); } catch (e) {} });

  (async function () {
    try {
      var count = 0;
      if (await ctx.fs.exists('demo.txt')) {
        var raw = await ctx.fs.readFileText('demo.txt');
        count = Number(String(raw).trim()) || 0;
      }
      count += 1;
      await ctx.fs.writeFileText('demo.txt', String(count));
      line.textContent = 'files 权限已生效，第 ' + count + ' 次加载';
      hint.textContent = '数据文件：plugin-data/permission-demo/demo.txt';
      ctx.logger.info('permission demo loaded, count=' + count);
    } catch (e) {
      line.textContent = 'ctx.fs 调用失败';
      hint.textContent = String((e && e.message) || e);
    }
  })();
});
