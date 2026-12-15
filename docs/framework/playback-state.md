# A2 播放状态：侦察结论与实现计划（2026-12-08 历史调研）

> **历史快照**：本文 §1–§7 记录 2026-12-08 的侦察结论与首版实现计划，**不是当前实现说明**；当前状态唯一事实源是 [STATUS.md](../STATUS.md)，v2 API 以 [api-reference-v2.md](../plugin/api-reference-v2.md) 的 `ctx.events` / `ctx.ncm` 为准。下方保留原始调研与实现记录，后续变化见文末 §8。
>
> **当前实现（2026-12-15，1.0）**：播放状态/进度优先在客户端 webpack 模块缓存中查找 `AudioPlayer`，通过 `AudioPlayer.subscribePlayStatus` 订阅 `seek` / `playprogress` / `playstate`（找不到时回退旧 `legacyNativeCmder` 事件桥）；按原生目标位置校准 `progressOffset`，`progress` 事件约 250ms 节流，覆盖原生进度条拖动、暂停中 seek、恢复播放与 `ctx.ncm.seek`。`ctx.events` 对外提供 `song-changed` / `playback-state` / `progress`。详见 §8 与 [api-reference-v2.md](../plugin/api-reference-v2.md)。
>
> 来源：recon/notes/playback-state.md（子代理侦察，2026-12-08）；基于客户端 3.1.41.205564 / 运行包 COMMITHASH=83304b1。

## 1. 状态在哪里（按优先级，全部需真机复核）

1. **`window.__autotest__`**（QA 门面）：含同步 getter `playingInfo / playingStatus / playingProgress / playingPlaylist / playingIndex`（app.chunk@5205139，getter @5208355/5208689/5208852）——如果存在，这是最简路径；**是否在页面出现未验证**。
2. **React fiber → store**：`#root._reactRootContainer._internalRoot` 找到 `memoizedProps.store` / `props.app._store`；生态实证：InfLink-rs、ActionEnhancement 都这么做。
3. **启动后合成 chunk 拿 `__webpack_require__`** → 扫 `require.c` 找 dva-tool（module 8）→ 读 store。禁止在 document-start 拦截 webpackJsonp（3.1.41 实测白屏）。
4. 旧 `findApiFunction('getPlaying')` 不可行：当前包中 `getPlaying` 只是内部名；`player.getPlayingSong` 命令在当前 JS 中 **0 次出现**（v3 的实现是它自己发明的命令）。

## 2. 进度与事件

- 进度不在 redux：用 `legacyNativeCmder.appendRegisterCall('PlayProgress','audioplayer')`（args: playId,current,cacheProgress,force；current 为秒）或 `audioplayer.getPlayedTime({playId})`；
- 83304b1 新增了 `audioplayer.*` 命名空间（旧 native-commands.json 基于 477f8a2，未收录）；
- 5 个 host→page 事件里没有播放事件；`player.*` 39 条全是 setter。

## 3. 控制播放

- 优先 dispatch redux action：`playing/resume|pause|switchResumeOrPause|stop|setPlayingPosition|setVolume|switchMute|switchPlayingMode`；换歌用 **`playingList/jump2Track`**（payload `{flag:±1,type:'call',triggerScene}`）；
- 直连 `audioplayer.play/pause/stop/seek/setVolume` 仅作兜底。

## 4. 旧 API 兼容映射（关键）

- 上游 `getPlayingSong()` 是**同步**的；v3 改成 Promise 会打断 Taskbar-Lyrics 等消费方——我们必须保持同步语义（用缓存 + 启动后轮询/事件更新）；
- `getPlaying()` 继续返回 `getPlayingSong().data`，且同步、永不返回 null（返回空对象/缓存）。

## 5. 实现步骤

1. 真机实验（带调试客户端）：验证 `__autotest__` 是否存在、fiber→store 可达性、`PlayProgress`/`PlayState` 事件与参数、合成 chunk 安全性；
2. 选最稳的一条实现 `getPlayingSong`（同步缓存）/ `getPlaying` / 事件订阅；
3. 补 `playing/*` 控制 API（`betterncm.ncm.play` 等新 API 或映射旧方法）；
4. 用真实插件验收：Taskbar-Lyrics（同步 getPlaying）、RefinedNowPlaying、amll-lyrics（InfLink 替代路径）。

---

## 6. 真机实验结果（2026-12-08，3.1.41.205564 / 83304b1）

| 路线 | 结果 |
|---|---|
| `window.__autotest__` | **不存在**（`{exists:false}`），此路作废 |
| React fiber → store | **可行且稳定**：从 `#root._reactRootContainer._internalRoot.current` 有界遍历 3 个节点即找到 store（`getState/dispatch`） |
| play 命令/事件 | `player.*` 无 getter；`PlayProgress/PlayState/Seek/Load/SongChange` 注册成功但未触发（暂停状态）；需播放中再测 |
| `Network.getResponseBody` | **可读取 orpheus:// chunk 正文**（app.chunk 5,378,081 字节、vendors~app~subApp 3.4MB）→ 可用于规则 dry-run 校验 |
| CDP Fetch 拦截 | Fetch 可见 http/https（27/12 个请求），**看不到 orpheus:// chunk**；Network.setRequestInterception 同样只看到 http(s)（6 个）→ **hijack 路线 A（Fetch 响应改写）不可行** |

## 7. 已实现（2026-12-08 首版：sync API + 控制）

- `findStore()`：fiber 有界遍历（上限 4000 节点），750ms 轮询 `store.getState().playing`；
- `betterncm.ncm.getPlayingSong()`：**同步**返回缓存 `{data, from, artists, playId, state, volume}` 或 null；
- `betterncm.ncm.getPlaying()`：同步返回 `{id, title, type:'normal'}` 或 null；
- `betterncm.ncm.getPlayingProgress()`：返回 `{playId, current, duration, ratio, updatedAt}`；
  - **进度实现**：每 1 秒调用 `legacyNativeCmder.call('audioplayer.getPlayedTime', {playId}, cb)` → `{playedTime, playedAudioTime, result}`，写入缓存；
  - `PlayProgress` 事件本身可用（实验时注册后 4 秒收到 153 条：playId、当前秒、ratio），但注册时机不稳定（运行时早期注册后收不到、客户端稳定后手动注册也曾收不到），故第一版用主动查询保证可靠，事件作为后续优化。
- 控制：`play()` / `pause()` / `togglePlay()` / `next()` / `prev()` / `dispatch(type,payload)`；
- 状态语义实测：`playingState === 2` 播放中，`=== 1` 暂停；`play()` 与 `pause()` 已验证生效；`togglePlay()` 按状态切换。
- 待验证：`next/prev` 的 action payload、进度、事件回调、播放页 subApp 窗口。

---

## 8. 后续演进与当前实现（2026-12-15 补记）

> 本节纠正上文 2026-12-08 记录中已过时的实现细节；当前状态仍以 [STATUS.md](../STATUS.md) 为准。

- **原生事件优先**：0.14 起优先在客户端 webpack 模块缓存中查找 `AudioPlayer`，调用 `AudioPlayer.subscribePlayStatus` 订阅 `playprogress`（原生约 30ms 一次）、`seek`（拖动结束/跳转位置）与 `playstate`（暂停/恢复）；找不到 `AudioPlayer` 时回退旧 `legacyNativeCmder` 的 `Seek`/`PlayProgress` 事件桥。首版的 1Hz `audioplayer.getPlayedTime` 主动查询仍保留，用于采样原始时间轴基线、校准 seek 与暂停/回退，但不再是播放中进度的唯一来源。
- **seek 与 offset 校准**：0.13 新增 `getPlaybackState()` 与 `seek(seconds)`，`getPlayingProgress()` 增加 `position` 别名（与 `current` 同为秒）；0.13.2 修复 `getPlayedTime` 旧时间轴导致的回读偏移；0.14 改为按原生 `seek` 目标校准 offset，并在播放中约每 250ms 用 `playprogress` 对齐真实位置、发出 `progress` 事件；`seek` 来源包括 `ctx.ncm.seek` 与用户直接拖动原生 footer/进度条。
- **对外事件**：`ctx.events` 提供 `song-changed` / `playback-state` / `progress`；`progress` 约 250ms 节流，`playback-state` 由原生 `playstate` 即时同步（`playingState`: 2=playing / 1=paused / 0=stopped / -1=ended）。
- **2026-12-08 待验证项**：`next`/`prev` 的 `triggerScene` payload 已在 0.14 修正（`play`/`togglePlay` 的 `resume` 同步补 `{ triggerScene: 'unknown' }`）；事件回调已接入上述原生订阅；多 target 注入已由 loader 实现（见 [hijacks.md](./hijacks.md) §10）；布局矩阵（3.1.41、一起听、语音/旧式回退页等）缺口仍见 [STATUS.md](../STATUS.md)“已知限制”。
- **验证记录**：真实鼠标拖动原生进度条、暂停中 seek、恢复播放与自绘 seek 的 0.14 验证见 [player-takeover-0.13.2.md](../compatibility/player-takeover-0.13.2.md)“进度同步修复”节；接口细节见 [api-reference-v2.md](../plugin/api-reference-v2.md) 的 `ctx.events` / `ctx.ncm`。
