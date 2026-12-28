// overlay 位置记忆：显式 opt-in，默认不读不写；只记 x/y，尺寸仍用请求值。
// storage 是用户态 ctx.storage（get/set 同步接口），内部使用保留 key。
export const OVERLAY_POSITION_STORAGE_KEY = '__extrancm.overlayPositions';

export function overlayPositionKey(options) {
  const rp = options && options.rememberPosition;
  if (!rp) return '';
  if (typeof rp === 'string') return rp;
  return String((options && options.page) || '');
}

export function readOverlayPosition(storage, options) {
  const key = overlayPositionKey(options);
  if (!key || !storage || typeof storage.get !== 'function') return null;
  try {
    const map = storage.get(OVERLAY_POSITION_STORAGE_KEY, {});
    const p = map && typeof map === 'object' && !Array.isArray(map) ? map[key] : null;
    if (p && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y))) return { x: Math.round(Number(p.x)), y: Math.round(Number(p.y)) };
  } catch (e) {}
  return null;
}

export function rememberOverlayPosition(storage, options, state) {
  const key = overlayPositionKey(options);
  if (!key || !storage || typeof storage.get !== 'function' || typeof storage.set !== 'function') return false;
  if (!state || !Number.isFinite(Number(state.x)) || !Number.isFinite(Number(state.y))) return false;
  try {
    const old = storage.get(OVERLAY_POSITION_STORAGE_KEY, {});
    const map = old && typeof old === 'object' && !Array.isArray(old) ? Object.assign({}, old) : {};
    map[key] = { x: Math.round(Number(state.x)), y: Math.round(Number(state.y)) };
    return storage.set(OVERLAY_POSITION_STORAGE_KEY, map) !== false;
  } catch (e) { return false; }
}

export function rememberedOverlayOptions(storage, options) {
  const opts = Object.assign({}, options || {});
  const saved = readOverlayPosition(storage, opts);
  if (saved) { opts.x = saved.x; opts.y = saved.y; }
  return opts;
}
