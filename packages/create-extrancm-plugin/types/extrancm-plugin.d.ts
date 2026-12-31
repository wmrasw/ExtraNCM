/**
 * ExtraNCM v2 插件 API 类型声明
 * 复制到插件目录 types/extrancm-plugin.d.ts，并在 jsconfig.json 中 include。
 */

export interface ExtraNCMLogger {
  debug(...args: unknown[]): void;
  info(...args: unknown[]): void;
  warn(...args: unknown[]): void;
  error(...args: unknown[]): void;
}

export interface ExtraNCMStorage {
  get<T = unknown>(key: string, defaultValue?: T): T;
  set(key: string, value: unknown): boolean;
  remove(key: string): boolean;
}

export interface ExtraNCMFs {
  readDir(path: string): Promise<string[]>;
  readFileText(path: string): Promise<string>;
  writeFileText(path: string, text: string): Promise<boolean>;
  readFile(path: string): Promise<Blob>;
  /** 接受 Blob / ArrayBuffer / 类型化数组；流式上传，不经过 base64。 */
  writeFile(path: string, data: Blob | ArrayBuffer | ArrayBufferView): Promise<boolean>;
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<boolean>;
  remove(path: string): Promise<boolean>;
  unzip(zip: string, dest: string): Promise<boolean>;
  rename(path: string, dest: string): Promise<boolean>;
  pickFile(options: { accept: string[]; maxBytes?: number }): Promise<ExtraNCMPickedFile>;
}

export interface ExtraNCMPickedFile {
  path: string;
  name: string;
  storedName?: string;
  size: number;
}

export interface ExtraNCMHttpResponse {
  ok: boolean;
  status: number;
  contentType: string;
  size: number;
  /** 最多前 200000 字符；responseType: 'base64' 时为空串。 */
  text: string;
  bodyBase64: string | null;
  /** 由完整响应解析；解析失败或 base64 时为 null。 */
  json: unknown;
}

export interface ExtraNCMHttp {
  fetch(url: string, options?: {
    method?: string;
    headers?: Record<string, string>;
    /** 字符串按原样发送；对象/数组会 JSON 序列化；不支持二进制/FormData。 */
    body?: string | Record<string, unknown> | unknown[];
    responseType?: 'text' | 'json' | 'base64';
    maxBytes?: number;
    timeoutMs?: number;
  }): Promise<ExtraNCMHttpResponse>;
}

export interface ExtraNCMSecrets {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<boolean>;
  remove(name: string): Promise<boolean>;
}

export interface ExtraNCMOverlayState {
  hwnd?: number;
  visible?: boolean;
  left?: number;
  top?: number;
  width?: number;
  height?: number;
  hidden?: boolean;
  closed?: boolean;
  [key: string]: unknown;
}

export interface ExtraNCMOverlayPageOptions {
  /** 插件包内 HTML 相对路径（如 'overlay.html'）；禁止外部 URL。 */
  page: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  /** 窗口整体透明度 0.05..1（默认 1）。 */
  opacity?: number;
  /** true 时整窗鼠标穿透。 */
  clickThrough?: boolean;
  /** 初始 data，页面经 window.extrancmOverlay.onData 收到。 */
  data?: unknown;
  /** 可选：记忆最后一次 setBounds 的 x/y（不记宽高）。true 以 page 为 key；字符串为同页多窗口自定义 key；不传则每次按请求位置显示。 */
  rememberPosition?: boolean | string;
}

export interface ExtraNCMOverlayPageState extends ExtraNCMOverlayState {
  /** 本窗口的 handle id（如 w1）；用于逐窗口路由。 */
  id?: string;
  windowId?: string;
  /** 当前活动 page 窗口总数（全局上限 8）。 */
  windowCount?: number;
  /** 当前 owner 的活动 page 窗口数（每 owner 上限 4）。 */
  ownerWindowCount?: number;
  open?: boolean;
  page?: string;
  kind?: 'page';
  x?: number;
  y?: number;
  opacity?: number;
  clickThrough?: boolean;
}

export interface ExtraNCMOverlayPageHandle {
  /** 本窗口的 handle id（如 w1）；同一 owner 最多 4 个 page 窗口，可与其他 owner 的 page 窗口共存。 */
  readonly id: string;
  state: ExtraNCMOverlayPageState;
  update(data: unknown): Promise<ExtraNCMOverlayPageState>;
  setBounds(bounds: { x?: number; y?: number; width?: number; height?: number }): Promise<ExtraNCMOverlayPageState>;
  setOpacity(opacity: number): Promise<ExtraNCMOverlayPageState>;
  setClickThrough(enabled: boolean): Promise<ExtraNCMOverlayPageState>;
  hide(): Promise<ExtraNCMOverlayPageState>;
  show(): Promise<ExtraNCMOverlayPageState>;
  close(): Promise<ExtraNCMOverlayState>;
  /** 页面 window.extrancmOverlay.postMessage(payload) 到达时回调；返回取消订阅函数。 */
  onMessage(handler: (data: unknown) => void): () => void;
  /** 页面调用 window.extrancmOverlay.ready() 时触发；已就绪会立即回调。 */
  onReady(handler: () => void): () => void;
  /** overlay 关闭时触发 reason: plugin / page / host / crashed；已关闭会立即回调。 */
  onClosed(handler: (reason: string) => void): () => void;
  /** 运行期错误（如 renderer/WebView2 process failed）时触发；已发生会立即回调。 */
  onError(handler: (error: { message: string }) => void): () => void;
}

export interface ExtraNCMOverlayPageBridge {
  onData(callback: (data: unknown) => void): void | (() => void);
  ready(): void;
  /** 发 JSON 数据到插件 handle.onMessage；返回 false 表示序列化/发送失败。 */
  postMessage(payload: unknown): boolean;
  /** 请求 host 关闭当前 overlay（handle.onClosed 收到 reason=page）。 */
  close(): boolean;
}

export interface ExtraNCMOverlay {
  showText(text: string, options?: Record<string, unknown>): Promise<ExtraNCMOverlayState>;
  /** 更新当前 owner 的 legacy 文本 overlay；无人持有时可创建/占用（沿用旧 EnsureOverlay 语义）。 */
  update(text: string, options?: Record<string, unknown>): Promise<ExtraNCMOverlayState>;
  /** 隐藏当前 owner 的 legacy 文本 overlay（无文本时不创建、不占槽，直接返回 hidden；不影响 page 窗口，page 窗口用 handle.hide()）。 */
  hide(): Promise<ExtraNCMOverlayState>;
  /** 关闭当前 owner 的 legacy 文本 overlay 与其全部 page 窗口；不触碰其它插件的窗口。 */
  close(): Promise<ExtraNCMOverlayState>;
  /** 打开插件包内自定义 HTML overlay 窗口；page 窗口支持多 owner 共存，同 owner 最多 4 个、全局最多 8 个，每个 handle 带独立 id。 */
  showPage(options: ExtraNCMOverlayPageOptions): Promise<ExtraNCMOverlayPageHandle>;
}

export interface ExtraNCMHost {
  overlay: ExtraNCMOverlay;
}

export interface ExtraNCMProcess {
  spawn(options: { binary: string; args?: string[] }): Promise<{ pid?: number | null; binary?: string; path?: string }>;
  kill(pid: number): Promise<{ killed: boolean }>;
}

export interface ExtraNCMFftFrameMeta {
  /** 采集帧时间（helper 采集侧 UTC ms；旧 helper 回退 host 读到时间）。 */
  at: number | null;
  sentAt: number | null;
  receivedAt: number;
  streamId?: number | null;
  /** 采集帧序号（helper 递增；旧 helper 为 null）。 */
  seq?: number | null;
  sampleRate?: number | null;
  channels?: number | null;
  sourceUsed?: 'netease' | 'system' | null;
  fallback?: boolean;
  fallbackReason?: string;
}

export interface ExtraNCMFftSnapshot {
  bins: number[];
  meta: ExtraNCMFftFrameMeta;
}

export interface ExtraNCMFftStream {
  available: boolean;
  error?: string;
  /** 多订阅：本订阅的独立 id；close() 只释放该订阅，最后一个订阅关闭才停止采集。 */
  streamId?: number;
  /** 请求的 bins/fps（host 按订阅降采样并节流）。 */
  bins?: number;
  fps?: number;
  /** 请求的逻辑音频来源。 */
  source?: 'netease' | 'system';
  /** 实际来源：netease 进程树 loopback 不可用或失败时回退为 system。 */
  sourceUsed?: 'netease' | 'system';
  fallback?: boolean;
  fallbackReason?: string;
  /** source 冲突时说明当前采集的逻辑来源。 */
  activeSource?: 'netease' | 'system';
  sampleRate?: number;
  channels?: number;
  /** 最近一帧快照（副本）；尚无帧或不可用时为 null。 */
  getSnapshot(): ExtraNCMFftSnapshot | null;
  close(): Promise<boolean | unknown>;
}

export interface ExtraNCMPcmFrameMeta {
  /** 采集块时间（helper 采集侧 UTC ms）。 */
  at: number | null;
  sentAt: number | null;
  receivedAt: number;
  streamId?: number | null;
  /** 本订阅分块序号（递增）。 */
  seq?: number | null;
  sampleRate?: number | null;
  channels?: number | null;
  /** 本块每声道采样帧数（pcm.length / channels）。 */
  frames?: number | null;
  sourceUsed?: 'netease' | 'system' | null;
  fallback?: boolean;
}

export interface ExtraNCMPcmSnapshot {
  pcm: Float32Array;
  meta: ExtraNCMPcmFrameMeta;
}

export interface ExtraNCMPcmStream {
  available: boolean;
  error?: string;
  streamId?: number;
  /** 请求 / 实际适配的声道数（1=mono，2=stereo 交错）。 */
  channels?: number;
  chunkMs?: number;
  format?: 'f32le';
  sampleRate?: number;
  source?: 'netease' | 'system';
  sourceUsed?: 'netease' | 'system';
  fallback?: boolean;
  fallbackReason?: string;
  activeSource?: 'netease' | 'system';
  /** 最近一块 PCM 快照（副本）；尚无帧或不可用时为 null。 */
  getSnapshot(): ExtraNCMPcmSnapshot | null;
  close(): Promise<boolean | unknown>;
}

export interface ExtraNCMAudio {
  openFFT(options: {
    bins?: number;
    fps?: number;
    /** 'netease'（默认）：尝试抓网易云进程树；客户端未运行/PID 不可验证/不可用时自动回退系统 loopback。'system'：全系统输出；其它值 reject。 */
    source?: 'netease' | 'system';
    onData?: (bins: number[], meta: ExtraNCMFftFrameMeta) => void;
    /** 流中断/终态错误时回调（一次）；open 阶段返回 available:false 不触发。 */
    onError?: (error: Error) => void;
    /** 流关闭时回调一次（reason: 'plugin' | 'error'）。 */
    onClosed?: (reason: string) => void;
  }): Promise<ExtraNCMFftStream>;
  /** 需要权限 audio.stream：订阅处理后的 PCM（Float32LE，-1..1），由插件自行做 FFT/波形/节拍分析。与 openFFT 共享 helper 采集。 */
  openStream(options: {
    /** 1（默认）或 2；2 为立体声交错。 */
    channels?: 1 | 2;
    /** 每块目标时长 20–250ms（默认 40）；实际 frames 以 meta.frames 为准。 */
    chunkMs?: number;
    /** 'netease'（默认，进程树 loopback，失败回退 system）/ 'system'；其它值 reject。 */
    source?: 'netease' | 'system';
    onData?: (pcm: Float32Array, meta: ExtraNCMPcmFrameMeta) => void;
    onError?: (error: Error) => void;
    onClosed?: (reason: string) => void;
  }): Promise<ExtraNCMPcmStream>;
}

export interface ExtraNCMMarketSource {
  id: string;
  name?: string;
  url?: string;
  baseUrl?: string;
  ownerSlug?: string | null;
}

export interface ExtraNCMMarket {
  /** 返回的 id 由宿主生成；移除时使用返回的 source.id。 */
  addSource(source: { url: string; name?: string }): Promise<{ source: ExtraNCMMarketSource; sources: ExtraNCMMarketSource[] }>;
  removeSource(id: string): Promise<{ sources: ExtraNCMMarketSource[] }>;
  listOwnSources(): Promise<{ sources: ExtraNCMMarketSource[] }>;
}

/** 原始 manifest 字段（允许插件作者声明的内容；ctx.manifest 为规范化快照，见 ExtraNCMManifestSnapshot）。 */
export type ExtraNCMInjectEntry = { file: string } | string;

export interface ExtraNCMManifest {
  manifest_version?: 1 | 2;
  api_version?: string;
  slug: string;
  name?: string;
  version: string;
  author?: string;
  description?: string;
  type?: 'extension' | 'theme' | 'dependency' | 'library';
  permissions?: string[];
  requirements?: string[];
  incompatibleWith?: string[];
  library?: { apiVersion: string } | null;
  slots?: Array<'theme' | 'player'>;
  userVisible?: boolean;
  engines?: Record<string, string> | null;
  entry?: { main?: string; startup?: string };
  client?: Record<string, unknown>;
  binaries?: unknown;
  loadAfter?: string[];
  loadBefore?: string[];
  startup_script?: string | false;
  config?: Record<string, unknown>;
  injects?: Record<string, ExtraNCMInjectEntry | ExtraNCMInjectEntry[]>;
  hijacks?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
}

/** ctx.manifest 的规范化摘要（与 src/page/runtime/plugins.js 的 makePluginContext 一致）。 */
export interface ExtraNCMManifestSnapshot {
  name: string;
  version: string;
  author: string;
  description: string;
  slug: string;
  type: 'extension' | 'theme' | 'dependency' | 'library';
  native_plugin: string | null;
  'ncm3-compatible': boolean | null;
  permissions: string[];
  betterncm_version: string | null;
  requirements: string[];
  library: { apiVersion: string } | null;
  injects?: Record<string, string[]>;
  slots: Array<'theme' | 'player'>;
  userVisible: boolean;
  incompatibleWith: string[];
  engines: { ncm: string | null; extrancm: string | null; api: string | null } | null;
  manifest_version: 1 | 2;
  api_version: string;
}

export interface ExtraNCMSongEvent {
  data?: { id?: string | number; name?: string; duration?: number; [key: string]: unknown };
  from?: { fm?: boolean };
  artists?: unknown[];
  playId?: string | null;
  state?: number;
  volume?: number;
}

export interface ExtraNCMPlaybackStateEvent {
  state: 'playing' | 'paused' | 'stopped' | 'ended' | 'unknown';
  playingState: number | null;
}

export interface ExtraNCMProgressEvent {
  position: number;
  duration: number;
  ratio: number;
  playId: string | null;
}

export interface ExtraNCMEvents {
  on(type: 'song-changed', fn: (song: ExtraNCMSongEvent | null) => void): () => void;
  on(type: 'playback-state', fn: (state: ExtraNCMPlaybackStateEvent) => void): () => void;
  on(type: 'progress', fn: (progress: ExtraNCMProgressEvent) => void): () => void;
  once(type: 'song-changed', fn: (song: ExtraNCMSongEvent | null) => void): () => void;
  once(type: 'playback-state', fn: (state: ExtraNCMPlaybackStateEvent) => void): () => void;
  once(type: 'progress', fn: (progress: ExtraNCMProgressEvent) => void): () => void;
}

export type ExtraNCMLayerName = 'underlay' | 'content' | 'takeover' | 'floating' | 'overlay' | 'modal' | 'toast';

export interface ExtraNCMLayers {
  mount(layer: ExtraNCMLayerName, node: Element): () => void;
  z(layer: ExtraNCMLayerName): number;
}

export interface ExtraNCMLibrary {
  export(api: unknown): boolean;
}

export interface ExtraNCMLibraries {
  get(slug: string): unknown;
  require(slug: string, options?: { apiVersion?: string }): Promise<unknown>;
}


export interface ExtraNCMNcmPlaybackState {
  state: 'playing' | 'paused' | 'stopped' | 'ended' | 'unknown';
  playingState: number | null;
  volume: number | null;
  playId: string | null;
}

export interface ExtraNCMNcmProgress {
  playId: string | null;
  current: number;
  position?: number;
  duration: number;
  ratio: number;
  updatedAt?: number;
}

export interface ExtraNCMNcmLyrics {
  call(name: string, args?: unknown[]): unknown;
  setLyrics(data: unknown): unknown;
  setInfo(data: unknown): unknown;
  setOffset(sec: number): unknown;
  setSlogan(text: string): unknown;
  setTotalTime(sec: number): unknown;
  setColor(value: unknown): unknown;
  setOutlineColor(value: unknown): unknown;
  setOutlineShadow(value: unknown): unknown;
  setFont(value: unknown): unknown;
  setTextAlign(value: unknown): unknown;
  setTopMost(on: boolean): unknown;
  setLineMode(on: boolean): unknown;
  showHorizontal(on: boolean): unknown;
  setTranslateMode(mode: string): unknown;
  setLock(on: boolean): unknown;
  setStatus(status: string): unknown;
  renderPreview(font: unknown, imagePath: string): Promise<unknown>;
  onAction(cb: (...args: unknown[]) => void): () => void;
  onMousewheel(cb: (...args: unknown[]) => void): () => void;
  onFontSize(cb: (...args: unknown[]) => void): () => void;
}

export interface ExtraNCMNcm {
  getNCMPackageVersion(): string | null;
  getNCMFullVersion(): string | null;
  getNCMVersion(): string | null;
  getNCMBuild(): string | null;
  findNativeFunction(obj: Record<string, unknown>, identifiers: string): string | undefined;
  findApiFunction(nameOrFinder: string | ((...args: unknown[]) => unknown)): unknown;
  searchApiFunction(nameOrFinder: string | ((...args: unknown[]) => unknown)): unknown[];
  searchForData(...args: unknown[]): null;
  lyrics: ExtraNCMNcmLyrics;
  getPlayingSong(): ExtraNCMSongEvent | null;
  getPlaying(): { id?: unknown; title?: string; type?: string } | null;
  getPlayingProgress(): ExtraNCMNcmProgress | null;
  getPlaybackState(): ExtraNCMNcmPlaybackState;
  play(): boolean | Promise<boolean>;
  pause(): boolean | Promise<boolean>;
  togglePlay(): boolean | Promise<boolean>;
  next(): boolean | Promise<boolean>;
  prev(): boolean | Promise<boolean>;
  seek(seconds: number): boolean | Promise<boolean>;
  dispatch(type: string, payload?: unknown): boolean;
  openUrl(url: string): boolean;
  call(...args: unknown[]): unknown;
}


export interface ExtraNCMPageSnapshot {
  kind: 'player' | 'main' | 'other';
  player: {
    open: boolean;
    state: 'opening' | 'opened' | 'closing' | 'closed' | string;
    source: 'vinyl' | 'page' | null;
    pageId: string | null;
    fullscreen: boolean;
    headerHidden: boolean;
    footerHidden: boolean;
    displayType: string | null;
  };
  main: { id: string | null };
  route: { pathname: string; search: string; hash: string };
}

export interface ExtraNCMRect {
  left: number;
  top: number;
  width: number;
  height: number;
  right: number;
  bottom: number;
}

export interface ExtraNCMPages {
  current(): ExtraNCMPageSnapshot;
  onChange(fn: (page: ExtraNCMPageSnapshot) => void): () => void;
  region(kind?: 'content'): ExtraNCMRect;
  watchRegion(kind: 'content', fn: (rect: ExtraNCMRect) => void): () => void;
  // slot:'player-content'：只把节点插入原生播放页容器并隔离原生内容，由原生展开/收起动画带动；
  // 布局、chrome 透明化、隐藏底栏、安全区 padding 等表现策略由插件直接使用 DOM/CSS 处理，框架不代管。
  mount(node: Element, options?: { area?: 'content'; layer?: 'content' | 'takeover'; isolate?: boolean | 'player'; slot?: 'player-content' }): () => void;
  back(): Promise<{ ok: boolean; method?: string; error?: string }>; // source:'vinyl' 原生关闭；source:'page' 尝试 Esc
}


export interface ExtraNCMThemeStyleHandle {
  id: string;
  update(css: string): ExtraNCMThemeStyleHandle;
  remove(): void;
}

export interface ExtraNCMThemeOwnerState {
  owner: string | null;
  active: boolean;
}

export interface ExtraNCMTheme {
  registerStyle(css: string, options?: { id?: string }): ExtraNCMThemeStyleHandle;
  isActive(): boolean;
  owner(): string | null;
  onOwnerChange(fn: (state: ExtraNCMThemeOwnerState) => void): () => void;
}

/** 插件可读的宿主/框架环境快照；只读，按需使用，不代表能力探测。 */
export interface ExtraNCMPluginEnv {
  /** 提供当前 ExtraNCM 运行时/兼容层的框架 ID。 */
  readonly framework: 'extrancm';
  /** ExtraNCM 版本；在 Open Orpheus 适配层下为适配层版本。 */
  readonly frameworkVersion: string | null;
  /** 当前宿主：官方网易云客户端 ncm，或 Open Orpheus。 */
  readonly host: 'ncm' | 'open-orpheus' | 'unknown';
  /** ncm 客户端版本，或 Open Orpheus 版本。 */
  readonly hostVersion: string | null;
  /** 仅 Open Orpheus 兼容层：ExtraNCM-OpenOrpheus 适配层版本。 */
  readonly adapterVersion?: string;
}

export interface ExtraNCMMenuItem {
  /** 稳定标识（通常来自原生 menu_id）；分隔线/部分匿名项为 null。 */
  id: string | null;
  text: string;
  enabled: boolean;
  separator: boolean;
  /** 图标路径/URL（客户端 image_path）；null 表示无图标。 */
  icon: string | null;
  /** CSS 颜色（#rrggbb / #rrggbbaa / rgb()）；与客户端 #AABBGGRR 双向转换。 */
  iconColor: string | null;
  hotkey: string | null;
  children: ExtraNCMMenuItem[];
  /** 设为 true 或在 onOpen 中调用 menu.hide(id) 隐藏。 */
  hidden: boolean;
}

export interface ExtraNCMMenuItemInit {
  id?: string;
  text?: string;
  enabled?: boolean;
  separator?: boolean;
  icon?: string | null;
  iconColor?: string | null;
  hotkey?: string | null;
  hidden?: boolean;
  children?: ExtraNCMMenuItemInit[];
  /** 新增项点击回调；运行时追加 pc-new namespace 的 winhelper.onmenuclick 监听，不覆盖页面 websdk 原菜单动作。 */
  onClick?: (info: { menuId: string; actionId: string; appMode?: number }) => void;
  /** 指定原生 menu_id；不填时 onClick 项自动命中 extrancm.<slug>.<id>。 */
  menuId?: string;
}

export interface ExtraNCMMenu {
  /** 客户端 appMode：0 main / 1 mini / 2 taskBar / 3 desktopLyrics。 */
  appMode: number | null;
  appModeName: 'main' | 'mini' | 'taskBar' | 'desktopLyrics' | 'unknown';
  /** best-effort 菜单类型（按 menu_id 判断；无法识别为 other）。 */
  kind: 'song' | 'playlist' | 'tray' | 'other';
  items: ExtraNCMMenuItem[];
  find(id: string): ExtraNCMMenuItem | null;
  has(id: string): boolean;
  /** 把项标为 hidden，序列化时移除并折叠空分隔线。 */
  hide(id: string): boolean;
  update(id: string, patch: Partial<Pick<ExtraNCMMenuItem, 'text' | 'enabled' | 'icon' | 'iconColor' | 'hotkey' | 'hidden'>>): boolean;
  addAfter(anchorId: string, item: ExtraNCMMenuItemInit): ExtraNCMMenuItem | null;
  addBefore(anchorId: string, item: ExtraNCMMenuItemInit): ExtraNCMMenuItem | null;
  append(item: ExtraNCMMenuItemInit): ExtraNCMMenuItem;
  prepend(item: ExtraNCMMenuItemInit): ExtraNCMMenuItem;
  setIconColor(color: string | null): number;
}

export interface ExtraNCMMenuApi {
  /** 注册原生右键菜单 payload 改写项；显式调用后才包装 winhelper.popupMenu。 */
  onOpen(fn: (menu: ExtraNCMMenu) => void): () => void;
  /** 所有非分隔线菜单项图标统一着色（等价于 onOpen 中 menu.setIconColor）。 */
  setIconColor(color: string | null): () => void;
}

export interface ExtraNCMPluginContext {
  slug: string;
  apiVersion: 1 | 2;
  /** 环境探测：框架/宿主 ID 与版本；v2 首选入口（v1 也可读 ctx.env）。 */
  env: ExtraNCMPluginEnv;
  ctx: ExtraNCMPluginContext;
  manifest: ExtraNCMManifestSnapshot;
  /** 当前页面 target 的事件目标（同名事件总线）。 */
  mainPlugin: EventTarget;
  target: 'main' | 'subApp' | string;
  pluginPath: string;
  path: string;
  logger: ExtraNCMLogger;
  storage: ExtraNCMStorage;
  events: ExtraNCMEvents;
  layers: ExtraNCMLayers;
  pages?: ExtraNCMPages;
  theme?: ExtraNCMTheme;
  /** v2：原生右键菜单（winhelper.popupMenu payload）改写；不渲染 HTML。 */
  menu?: ExtraNCMMenuApi;
  library?: ExtraNCMLibrary;
  libraries: ExtraNCMLibraries;
  config: Record<string, unknown>;
  fs: ExtraNCMFs;
  /** 走 host 的 HTTPS 公网代理（需 net.fetch）。 */
  http: ExtraNCMHttp;
  /** 访问本机 / 局域网 HTTP(S) 服务（需 local.net；不做逐主机白名单）。 */
  local: ExtraNCMHttp;
  secrets: ExtraNCMSecrets;
  host: ExtraNCMHost;
  assets: { url(file: string): string };
  audio: ExtraNCMAudio;
  market: ExtraNCMMarket;
  process: ExtraNCMProcess;
  /** 与 betterncm.ncm 为同一对象；v2 可直接使用 betterncm.ncm。 */
  ncm: ExtraNCMNcm | null;
  /** 与 betterncm.services 为同一对象；v2 可直接使用 betterncm.services。 */
  services: Record<string, unknown> | null;
  dispose(fn: () => void): void;
  /** 唯一会被 await 的生命周期钩子。 */
  onLoad(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  /** 全部插件加载后调用，回调参数为 ctx。Promise 不被 await，仅捕获拒绝。 */
  onAllPluginsLoaded(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  /** v2 禁用：调用被忽略并向插件开发者输出提醒；请使用 config.schema 或 config.page。v1 仍可用于旧配置页。 */
  onConfig(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  /** 配置保存后调用；不等待 Promise，请同步完成关键清理/切换。 */
  onConfigChange(fn: (ctx: ExtraNCMPluginContext, next: Record<string, unknown>) => void | Promise<void>): void;
  /** 卸载前调用；不等待 Promise，请同步完成关键清理。 */
  onUninstall(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  /** 卸载时调用；不等待 Promise，请同步完成清理。 */
  onUnload(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onDisable(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  getConfig<T = unknown>(key: string, defaultValue?: T): T;
  setConfig(key: string, value: unknown): boolean;
  saveConfig(config: Record<string, unknown>): boolean;
}

export interface ExtraNCMPluginGlobal {
  ctx: ExtraNCMPluginContext;
  onLoad(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onAllPluginsLoaded(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onConfig(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onConfigChange(fn: (ctx: ExtraNCMPluginContext, next: Record<string, unknown>) => void | Promise<void>): void;
  onUninstall(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onUnload(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onDisable(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
}

// ---------- v1 兼容全局（v2 词法入口经兼容桥守卫） ----------
// v2 是 v1 的扩展：安全/通用的 v1 能力可直接使用；但 v2 插件参数里的 betterncm /
// betterncm_native / betterncmFetch 由守卫包装：高风险能力抛 EXTRANCM_V2_COMPAT_BLOCKED，
// 中等风险能力首次调用输出 [v2-compat] 开发者提醒。完整规则见 docs/plugin/v2-compat-guard.md。
// 下面保留完整 v1 兼容面类型；标有“v2 拦截/提醒”的成员在 v2 词法入口不可用或会提醒。
// 直接访问 window.betterncm 等原始全局可绕过（守卫不是沙箱）；v1 插件不受影响。
// 权限声明只约束 ctx/host 托管路径，不是安全沙箱。

export interface ExtraNCMBetterncmApp {
  getBetterNCMVersion(): Promise<string>;
  getDataPath(): Promise<string>;
  getNCMPath(): Promise<string>;
  getNCMWinPos(): Promise<{ x: number; y: number; width?: number; height?: number }>;
  /** v2 提醒：建议由用户/管理器触发整页重载 */
  reloadPlugins(): Promise<boolean>;
  /** v2 提醒：建议由用户/管理器触发重启 */
  restart(): boolean;
  crash(): boolean;
  /** v2 提醒：请使用 ctx.config / ctx.storage */
  readConfig(key: string, defaultValue?: unknown): Promise<unknown>;
  /** v2 提醒：请使用 ctx.saveConfig / ctx.storage */
  writeConfig(key: string, value: unknown): Promise<unknown>;
  /** v2 拦截：请使用 ctx.process.spawn + manifest binaries */
  exec(command: string, elevate?: boolean, showWindow?: boolean): Promise<boolean>;
  setRoundedCorner(enable?: boolean): Promise<boolean>;
  /** v2 提醒：敏感能力，确认用户知情并清理 */
  takeBackgroundScreenshot(): Promise<Blob | null>;
  showConsole(show?: boolean): Promise<boolean>;
  /** v2 拦截：请使用 ctx.fs.pickFile */
  openFileDialog(filter?: string, initialDir?: string): Promise<string>;
  isLightTheme(): boolean;
  getSucceededHijacks(): Promise<string[]>;
}

/** v2 拦截：旧版任意路径文件 API；请使用 ctx.fs / ctx.fs.pickFile / ctx.assets.url（v1 或直接 window 绕过不受守卫） */
export interface ExtraNCMBetterncmFs {
  readDir(path: string): Promise<string[]>;
  readFileText(path: string): Promise<string>;
  readFile(path: string): Promise<Blob>;
  writeFileText(path: string, text: string): Promise<unknown>;
  writeFile(path: string, content: string | Blob | ArrayBuffer | ArrayBufferView): Promise<unknown>;
  mkdir(path: string): Promise<unknown>;
  exists(path: string): Promise<boolean>;
  remove(path: string): Promise<unknown>;
  unzip(zip: string, dest?: string): Promise<unknown>;
  rename(path: string, dest: string): Promise<unknown>;
  mountFile(path: string): string;
  mountDir(path: string): string;
}

/** v2 拦截：原始 host 通道（会绕过托管权限）；请使用 ctx.http.fetch / ctx.secrets / ctx.host.overlay */
export interface ExtraNCMBetterncmHost {
  helperStatus(): Promise<unknown>;
  rpc(method: string, params?: Record<string, unknown>): Promise<unknown>;
  capabilities(): Promise<unknown>;
  net: { fetch(url: string, options?: RequestInit & Record<string, unknown>): Promise<unknown> };
  secrets: {
    get(key: string): Promise<unknown>;
    set(key: string, value: unknown): Promise<unknown>;
    remove(key: string): Promise<unknown>;
    list(prefix?: string): Promise<string[]>;
  };
  overlay: {
    showText(text: string, options?: Record<string, unknown>): Promise<unknown>;
    update(text: string, options?: Record<string, unknown>): Promise<unknown>;
    hide(): Promise<unknown>;
    close(): Promise<unknown>;
    setClickThrough(enabled: boolean): Promise<unknown>;
  };
}

export interface ExtraNCMBetterncmCompat {
  version: string;
  /** 环境探测：v1 首选入口（与 ctx.env 同一份只读快照）。 */
  env: ExtraNCMPluginEnv;
  app: ExtraNCMBetterncmApp;
  fs: ExtraNCMBetterncmFs;
  ncm: ExtraNCMNcm;
  services: Record<string, unknown>;
  host: ExtraNCMBetterncmHost;
  utils: Record<string, unknown>;
  /** v2 拦截：不提供直接读取其他插件上下文；请使用 ctx.library / libraries 与事件 */
  plugin: Record<string, unknown>;
  reload(): void;
}

export interface ExtraNCMBetterncmNative {
  /** v2 拦截：请使用 ctx.fs（plugin-data/<slug>） */
  fs: {
    readFileText(path: string): string;
    readFileTextAsync(path: string, callback: (value: string | undefined) => void): void;
    readDir(path: string): string[];
    watchDirectory(path: string, callback: (dir: string, file: string) => void): void;
    unzip(zip: string, dest?: string): unknown;
    rename(path: string, dest: string): unknown;
    writeFileText(path: string, text: string): unknown;
    remove(path: string): unknown;
    exists(path: string): boolean;
  };
  app: {
    version(): string;
    datapath(): string;
    ncmpath(): string;
    /** v2 提醒：整页重载建议由用户触发 */
    reloadIgnoreCache(): boolean;
    /** v2 提醒：重启建议由用户/管理器触发 */
    restart(): boolean;
    crash(): boolean;
  };
}

declare global {
  const plugin: ExtraNCMPluginGlobal;
  /** v1 兼容桥：v2 词法入口经兼容桥守卫（allow/block/warn，见 docs/plugin/v2-compat-guard.md）。 */
  const betterncm: ExtraNCMBetterncmCompat;
  /** v1 原生同步桥：v2 下 `fs` 被拦截，`app` 重启/重载会提醒；其余只读方法可用。 */
  const betterncm_native: ExtraNCMBetterncmNative;
  /** v2 拦截：带 host token 的原始 fetch；请使用 ctx.http.fetch / ctx.assets.url / ctx.fs。 */
  const betterncmFetch: (url: string, init?: RequestInit) => Promise<Response>;
  /** v1 DOM 创建助手：dom(tag, attrs, ...children)。 */
  const dom: (tag: string, settings?: Record<string, unknown>, ...children: unknown[]) => HTMLElement;
  /** React 注入后的 createElement / Fragment 桥；v2 可按需直接使用（仅在运行时检测到 window.React 后可用）。 */
  const h: (...args: unknown[]) => unknown;
  const f: unknown;
  /** v1 兼容：require 仅支持 'betterncm'。 */
  const require: (name: string) => unknown;
  /** 客户端版本信息兜底对象（启动早期可用）。 */
  const APP_CONF: { appver: string; version: string; buildver: string };
  const BETTERNCM_FILES_PATH: string;
  const BETTERNCM_API_PATH: string;
  const BETTERNCM_API_KEY: string;
  const BETTERNCM_API_PORT: number;
  interface Window {
    loadedPlugins?: Record<string, unknown>;
    betterncm?: ExtraNCMBetterncmCompat;
    betterncm_native?: ExtraNCMBetterncmNative;
    /** 仅在 ctx.host.overlay.showPage 的 overlay 页面内存在。 */
    extrancmOverlay?: ExtraNCMOverlayPageBridge;
  }
}
