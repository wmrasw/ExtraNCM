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
  onData: (bins) => { /* 0..1 Float bins */ }
});
if (stream.available) await stream.close();
~~~

helper 不可用时返回 available:false，插件应降级。
