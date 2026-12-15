// 页面运行时 - 纯函数（无 DOM/运行时依赖，便于单测）
// closing 仍视为打开：动画期间保持 player 模式与安全内容区，避免 region 切回主页面导致接管层被挤到右侧。
const PLAYER_OPEN_STATES = { opening: true, opened: true, closing: true };
function safeString(value, fallback) {
  return value == null ? fallback : String(value);
}

export function derivePageSnapshot(input) {
  const raw = input || {};
  const vinyl = raw.vinylPage && typeof raw.vinylPage === 'object' ? raw.vinylPage : {};
  const playerState = safeString(vinyl.pageState, 'closed');
  const vinylOpen = !!PLAYER_OPEN_STATES[playerState];
  const fallbackId = !vinylOpen && raw.fallbackPageId ? String(raw.fallbackPageId) : null;
  const open = vinylOpen || !!fallbackId;
  const source = vinylOpen ? 'vinyl' : (fallbackId ? 'page' : null);
  const state = source === 'page' ? 'opened' : playerState;
  const mainId = raw.mainId ? String(raw.mainId) : null;
  const route = raw.route && typeof raw.route === 'object' ? raw.route : {};
  const kind = open ? 'player' : (mainId ? 'main' : 'other');
  return {
    kind: kind,
    player: {
      open: open,
      state: state,
      source: source,
      pageId: fallbackId,
      fullscreen: source === 'vinyl' ? !!vinyl.isVinylFullscreen : false,
      headerHidden: source === 'vinyl' ? !!vinyl.externalBarHidden : false,
      footerHidden: !!raw.footerHidden,
      displayType: source === 'vinyl' && vinyl.displayType != null ? String(vinyl.displayType) : null
    },
    main: { id: mainId },
    route: {
      pathname: safeString(route.pathname, '/'),
      search: safeString(route.search, ''),
      hash: safeString(route.hash, '')
    }
  };
}

export function computeContentRegion(input) {
  const raw = input || {};
  const viewport = raw.viewport || {};
  const width = Math.max(0, Number(viewport.width) || 0);
  const height = Math.max(0, Number(viewport.height) || 0);
  let left = 0;
  let top = 0;
  let right = width;
  let bottom = height;
  function visibleRect(rect) {
    if (!rect) return false;
    return Number(rect.width) > 0 && Number(rect.height) > 0;
  }
  if (raw.mode === 'player') {
    if (visibleRect(raw.header)) top = Math.max(top, Number(raw.header.bottom) || 0);
    if (visibleRect(raw.footer)) bottom = Math.min(bottom, Number(raw.footer.top) || height);
  } else {
    if (visibleRect(raw.sidebar)) left = Math.max(left, Number(raw.sidebar.right) || 0);
    if (visibleRect(raw.topbar)) top = Math.max(top, Number(raw.topbar.bottom) || 0);
    if (visibleRect(raw.bottomBar)) bottom = Math.min(bottom, Number(raw.bottomBar.top) || height);
  }
  left = Math.max(0, Math.min(width, left));
  top = Math.max(0, Math.min(height, top));
  right = Math.max(left, Math.min(width, right));
  bottom = Math.max(top, Math.min(height, bottom));
  const w = right - left;
  const h = bottom - top;
  return {
    left: Math.round(left),
    top: Math.round(top),
    width: Math.round(w),
    height: Math.round(h),
    right: Math.round(left + w),
    bottom: Math.round(top + h)
  };
}

