# v2 能力 manifest 示例

## 主题槽位

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "my-theme",
  "version": "1.0.0",
  "type": "theme",
  "slots": ["theme"],
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

## 播放页槽位

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "my-player",
  "version": "1.0.0",
  "slots": ["player"],
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

组合插件同时占用两个槽位：

~~~json
"slots": ["theme", "player"]
~~~

主题 + 播放页分开装不冲突；组合插件会与任一占用者冲突。

## 纯库

~~~json
{
  "manifest_version": 2,
  "api_version": "2.0",
  "slug": "shared-lib",
  "version": "1.0.0",
  "type": "library",
  "userVisible": false,
  "library": { "apiVersion": "1" },
  "slots": [],
  "injects": { "Main": [{ "file": "main.js" }] },
  "engines": { "ncm": ">=3.1.41", "extrancm": ">=1.0.0", "api": ">=2.0" }
}
~~~

## client.launch

~~~json
{
  "permissions": ["client.launch"],
  "client": {
    "launchArgs": ["--force-device-scale-factor=1.1"]
  }
}
~~~

当前只允许 `--force-device-scale-factor=0.5..3`。

## market.sources

~~~json
{
  "permissions": ["market.sources"]
}
~~~

~~~js
const added = await ctx.market.addSource({
  name: "My Source",
  url: "https://example.com/plugins/"
});
await ctx.market.listOwnSources();
// id 由宿主生成，移除时使用 addSource 返回的 source.id（不要传自定义 id）。
await ctx.market.removeSource(added.source.id);
~~~

## audio.fft

~~~json
{
  "permissions": ["audio.fft"]
}
~~~

~~~js
const stream = await ctx.audio.openFFT({
  bins: 64,
  fps: 20,
  source: "netease", // 默认：尝试网易云进程树 loopback（失败回退系统输出）；"system" 显式全系统输出
  onData: (bins, meta) => { /* 0..1 Float bins；meta: { at, sentAt, receivedAt, streamId, seq, sampleRate, channels, sourceUsed, fallback, fallbackReason } */ },
  onError: (err) => { /* 流中断/终态错误一次 */ },
  onClosed: (reason) => { /* 'plugin' | 'error' */ }
});
// 返回 { available:true, streamId, bins, fps, sampleRate, channels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close }
const latest = stream.getSnapshot(); // 最近一帧 { bins, meta } 或 null
if (stream.available) await stream.close(); // 只移除本次订阅；最后一个订阅离开才停止采集
~~~

多插件、同插件多次调用可并发订阅并共享一路 helper 采集，各自获得唯一 `streamId`；`close()` / 卸载只移除自己的订阅。采集源是 capture 级：活跃采集以逻辑 source X 运行时，请求不同 source 会返回 `{ available:false, error:'audio.fft 正在以 X 模式采集；请使用相同 source 或等待当前订阅结束', activeSource:'X', close }`。`source:'netease'` 在旧 Windows（低于 build 20348；Windows 11 / Server 2022+ 才支持进程 loopback）、缺少客户端/PID 或采集失败时会回退系统 loopback，以 `sourceUsed` / `fallback` / `fallbackReason` 判断实际来源；helper 不可用或启动失败时返回 `available:false`，插件应降级。完整限制见 [helper.md](../../framework/helper.md)。

## audio.stream

~~~json
{
  "permissions": ["audio.stream"]
}
~~~

~~~js
// 插件自行计算 RMS / FFT / 波形；宿主只给处理后的 PCM（Float32LE，-1..1）
const stream = await ctx.audio.openStream({
  channels: 1, chunkMs: 40, source: "netease",
  onData: (pcm, meta) => {
    let sum = 0;
    for (let i = 0; i < pcm.length; i++) sum += pcm[i] * pcm[i];
    const rms = Math.sqrt(sum / Math.max(1, pcm.length));
    // meta: { at, sentAt, receivedAt, streamId, seq, sampleRate, channels, frames, sourceUsed, fallback }
  },
  onError: (err) => {},
  onClosed: (reason) => {}
});
// 返回 { available, streamId, channels, chunkMs, format:"f32le", sampleRate, captureChannels, source, sourceUsed, fallback, fallbackReason?, getSnapshot(), close() }
if (stream.available) await stream.close();
~~~

与 `openFFT` 共享 helper 采集与 source 仲裁（可同时订阅，需相同 source）；`chunkMs` 20–250（默认 40）；不重采样，按 `meta.sampleRate` 处理；`channels=2` 时 PCM 为交错立体声。`audio.stream` 是独立权限（含原始音频，可被插件录音/转存）；仅需频谱可视化时优先用 `audio.fft`。完整限制见 [helper.md](../../framework/helper.md)。

## ctx.menu（payload 级原生右键菜单）

无需权限；ExtraNCM ≥ 1.1.33。`ctx.menu` 只改 `winhelper.popupMenu` 的 payload，不渲染 HTML，也不改原生菜单 CSS。完整可安装示例见 [menu-custom](./menu-custom)。

~~~js
ctx.menu.onOpen(function (menu) {
  if (menu.kind !== 'song') return;
  menu.hide('download');
  menu.update('favorite', { text: '收藏（示例）', iconColor: '#e11d48' });
  menu.addAfter('favorite', {
    id: 'tip', text: '菜单示例：点我提示', icon: menu.find('share').icon,
    onClick: function (info) { ctx.logger.info(info.menuId + ' / appMode=' + info.appMode); }
  });
});
~~~

`menu.kind` 是 best-effort（`song` / `playlist` / `tray` / `other`）；`onClick(info)` 为 `{menuId, actionId, appMode}`。官方客户端 `iconColor` 生效，OO 0.22.4 不消费 `image_color`；自绘菜单主题（md3e-glass）会接管菜单，此时 ctx.menu 不参与。
