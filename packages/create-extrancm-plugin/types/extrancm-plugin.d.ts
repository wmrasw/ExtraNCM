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
  writeFileText(path: string, text: string): Promise<unknown>;
  readFile(path: string): Promise<Blob>;
  writeFile(path: string, blob: Blob): Promise<unknown>;
  exists(path: string): Promise<boolean>;
  mkdir(path: string): Promise<unknown>;
  remove(path: string): Promise<unknown>;
  unzip(zip: string, dest: string): Promise<unknown>;
  rename(path: string, dest: string): Promise<unknown>;
  pickFile(options: { accept: string[]; maxBytes?: number }): Promise<ExtraNCMPickedFile>;
}

export interface ExtraNCMPickedFile {
  path: string;
  name: string;
  storedName?: string;
  size: number;
}

export interface ExtraNCMHttp {
  fetch(url: string, options?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string | Uint8Array;
    responseType?: 'text' | 'json' | 'base64';
    maxBytes?: number;
    timeoutMs?: number;
  }): Promise<unknown>;
}

export interface ExtraNCMSecrets {
  get(name: string): Promise<string | null>;
  set(name: string, value: string): Promise<boolean>;
  remove(name: string): Promise<boolean>;
}

export interface ExtraNCMOverlay {
  showText(text: string, options?: Record<string, unknown>): Promise<unknown>;
  update(text: string, options?: Record<string, unknown>): Promise<unknown>;
  hide(): Promise<unknown>;
  close(): Promise<unknown>;
}

export interface ExtraNCMHost {
  overlay: ExtraNCMOverlay;
}

export interface ExtraNCMProcess {
  spawn(options: { binary: string; args?: string[] }): Promise<{ pid?: number; binary?: string; path?: string }>;
  kill(pid: number): Promise<unknown>;
}

export interface ExtraNCMFftStream {
  available: boolean;
  error?: string;
  streamId?: number;
  close(): Promise<boolean | unknown>;
}

export interface ExtraNCMAudio {
  openFFT(options: {
    bins?: number;
    fps?: number;
    source?: string;
    onData?: (bins: number[], meta: {
      at: number | null;
      sentAt: number | null;
      receivedAt: number;
      streamId?: number | null;
    }) => void;
  }): Promise<ExtraNCMFftStream>;
}

export interface ExtraNCMMarketSource {
  id?: string;
  name?: string;
  url?: string;
  baseUrl?: string;
}

export interface ExtraNCMMarket {
  addSource(source: ExtraNCMMarketSource): Promise<unknown>;
  removeSource(id: string): Promise<unknown>;
  listOwnSources(): Promise<unknown>;
}

export interface ExtraNCMManifest {
  slug: string;
  name?: string;
  version: string;
  author?: string;
  description?: string;
  type?: 'extension' | 'theme' | 'dependency' | 'library';
  permissions?: string[];
  requirements?: string[];
  incompatibleWith?: string[];
  library?: { apiVersion: string };
  slots?: Array<'theme' | 'player'>;
  userVisible?: boolean;
  engines?: Record<string, string>;
  config?: Record<string, unknown>;
  injects?: Record<string, Array<{ file: string }>>;
  hijacks?: Record<string, Record<string, unknown>>;
  [key: string]: unknown;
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

export interface ExtraNCMNcm {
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
  // 布局、chrome 透明化、隐藏底栏、安全区 padding 等表现策略由插件直接使用 DOM/CSS 处理（框架不代管，也不提供 fullBleed/hideFooter 选项）。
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

export interface ExtraNCMPluginContext {
  slug: string;
  apiVersion: 1 | 2;
  ctx: ExtraNCMPluginContext;
  manifest: ExtraNCMManifest;
  target: 'main' | 'subApp' | string;
  pluginPath: string;
  path: string;
  logger: ExtraNCMLogger;
  storage: ExtraNCMStorage;
  events: ExtraNCMEvents;
  layers: ExtraNCMLayers;
  pages?: ExtraNCMPages;
  theme?: ExtraNCMTheme;
  library?: ExtraNCMLibrary;
  libraries: ExtraNCMLibraries;
  config: Record<string, unknown>;
  fs: ExtraNCMFs;
  http: ExtraNCMHttp;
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
  onLoad(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onAllPluginsLoaded(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onConfig(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
  onConfigChange(fn: (ctx: ExtraNCMPluginContext, next: Record<string, unknown>) => void | Promise<void>): void;
  onUninstall(fn: (ctx: ExtraNCMPluginContext) => void | Promise<void>): void;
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
  onUnload(fn: () => void | Promise<void>): void;
  onDisable(fn: () => void | Promise<void>): void;
}

// ---------- v1 兼容全局（v2 也可以直接使用） ----------
// v2 API 是 v1 的扩展：v2 插件仍运行在页面上下文，可直接访问 DOM 与 v1 兼容桥；
// 这些全局是 v2 可用能力的一部分，不必事事等待框架提供 ctx 封装。
// 注意：权限声明只约束 ctx/host 托管路径（ctx.fs / ctx.http / ctx.secrets 等），不是安全沙箱；
// 直接调用 betterncm.* / betterncm_native.* / DOM 时按 v1 兼容语义执行。

export interface ExtraNCMBetterncmApp {
  getBetterNCMVersion(): Promise<string>;
  getDataPath(): Promise<string>;
  getNCMPath(): Promise<string>;
  getNCMWinPos(): Promise<{ x: number; y: number; width?: number; height?: number }>;
  reloadPlugins(): Promise<boolean>;
  restart(): boolean;
  crash(): boolean;
  readConfig(key: string, defaultValue?: unknown): Promise<unknown>;
  writeConfig(key: string, value: unknown): Promise<unknown>;
  exec(command: string, elevate?: boolean, showWindow?: boolean): Promise<boolean>;
  setRoundedCorner(enable?: boolean): Promise<boolean>;
  takeBackgroundScreenshot(): Promise<Blob | null>;
  showConsole(show?: boolean): Promise<boolean>;
  openFileDialog(filter?: string, initialDir?: string): Promise<string>;
  isLightTheme(): boolean;
  getSucceededHijacks(): Promise<string[]>;
}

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
  app: ExtraNCMBetterncmApp;
  fs: ExtraNCMBetterncmFs;
  ncm: ExtraNCMNcm;
  services: Record<string, unknown>;
  host: ExtraNCMBetterncmHost;
  utils: Record<string, unknown>;
  plugin: Record<string, unknown>;
  reload(): void;
}

export interface ExtraNCMBetterncmNative {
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
    reloadIgnoreCache(): boolean;
    restart(): boolean;
    crash(): boolean;
  };
}

declare global {
  const plugin: ExtraNCMPluginGlobal;
  /** v1 兼容桥：v2 插件可直接使用（与 ctx.ncm / ctx.services 等为同一对象或同一能力）。 */
  const betterncm: ExtraNCMBetterncmCompat;
  /** v1 原生同步桥：v2 插件可直接使用。 */
  const betterncm_native: ExtraNCMBetterncmNative;
  /** host 相对路径 fetch 包装，自动带 x-extrancm-token。 */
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
  }
}
