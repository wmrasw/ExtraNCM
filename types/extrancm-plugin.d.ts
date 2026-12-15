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
  netFetch(url: string, options?: Record<string, unknown>): Promise<unknown>;
  overlay: ExtraNCMOverlay;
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
  // slot:'player-content' 可选 fullBleed:true：节点铺满整个原生播放页容器（位于原生页头/页脚下方），
  // 节点上提供 --extrancm-player-inset-top / --extrancm-player-inset-bottom；原生页头/页脚背景临时透明，卸载时恢复。
  // slot:'player-content' 另可选 hideFooter:true：挂载期间隐藏原生底栏（display:none），inset-bottom 归零；卸载/重建时恢复。
  mount(node: Element, options?: { area?: 'content'; layer?: 'content' | 'takeover'; isolate?: boolean | 'player'; slot?: 'player-content'; fullBleed?: boolean; hideFooter?: boolean }): () => void;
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
  ncm: ExtraNCMNcm | null;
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

declare global {
  const plugin: ExtraNCMPluginGlobal;
  interface Window {
    loadedPlugins?: Record<string, unknown>;
    betterncm?: Record<string, unknown>;
  }
}
