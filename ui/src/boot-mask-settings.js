export const BOOT_MASK_DEFAULTS = Object.freeze({
  enabled: true,
  backgroundColor: '#17181b',
  textColor: '#cfd2d6',
  spinnerColor: '#1db954',
  backgroundImage: '',
  spinnerImage: '',
  fontFamily: '',
  loadingText: '',
  showSpinner: true,
  position: 'center',
  scalePercent: 100,
  backgroundBlur: false,
  backgroundDim: false,
});

const HEX = /^#[0-9a-f]{6}$/i;
const DATA_IMAGE = /^data:image\/(?:png|jpeg|jpg|webp|gif|apng);base64,[A-Za-z0-9+/=]+$/i;
const HTTP_IMAGE = /^https?:\/\/[^\s"'()]+$/i;
const LOCAL_PATH = /^(?:[a-z]:[\\/]|\\\\[^\\]+\\[^\\]+|file:\/\/)/i;
const LOCAL_IMAGE = /\.(?:png|jpe?g|webp|gif|bmp|apng)$/i;
const FONT = /^[\w\s,'"().\u4e00-\u9fff-]+$/;

export function isLocalBootMaskImagePath(value) {
  return LOCAL_PATH.test(String(value || '').trim());
}

function normalizedImage(value) {
  if (typeof value !== 'string') return '';
  const s = value.trim();
  if (!s) return '';
  if (DATA_IMAGE.test(s)) return s.length <= 8 * 1024 * 1024 ? s : '';
  if (HTTP_IMAGE.test(s) && s.length <= 2048) return s;
  if (isLocalBootMaskImagePath(s) && LOCAL_IMAGE.test(s) && s.length <= 1024) return s;
  return '';
}

export function normalizeBootMaskSettings(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const color = (value, fallback) => (typeof value === 'string' && HEX.test(value.trim()) ? value.trim().toLowerCase() : fallback);
  const font = typeof src.fontFamily === 'string' ? src.fontFamily.trim() : '';
  const loadingTextInput = typeof src.loadingText === 'string' ? src.loadingText.replace(/[\r\n\t]+/g, ' ').trim() : '';
  const loadingText = loadingTextInput.length <= 80 ? loadingTextInput : '';
  const scaleRaw = Number(src.scalePercent);
  const scalePercent = Number.isFinite(scaleRaw) ? Math.max(50, Math.min(200, Math.round(scaleRaw))) : 100;
  const backgroundImage = normalizedImage(src.backgroundImage);
  const hasBackgroundImage = !!backgroundImage;
  return {
    enabled: src.enabled !== false,
    backgroundColor: color(src.backgroundColor, BOOT_MASK_DEFAULTS.backgroundColor),
    textColor: color(src.textColor, BOOT_MASK_DEFAULTS.textColor),
    spinnerColor: color(src.spinnerColor, BOOT_MASK_DEFAULTS.spinnerColor),
    backgroundImage,
    spinnerImage: normalizedImage(src.spinnerImage),
    fontFamily: font.length <= 120 && FONT.test(font) ? font : '',
    loadingText,
    showSpinner: src.showSpinner !== false,
    position: src.position === 'bottom-right' ? 'bottom-right' : 'center',
    scalePercent,
    backgroundBlur: hasBackgroundImage && src.backgroundBlur === true,
    backgroundDim: hasBackgroundImage && src.backgroundDim === true,
  };
}

export function bootMaskImageCss(image) {
  const value = String(image || '');
  return value ? 'url("' + value.replace(/["\\\r\n]/g, '') + '")' : '';
}

// 启动遮罩提示文字模板：留空 = 使用默认进度文案；含 {loaded}/{total} 时仅在计数可用时生效。
export function formatBootMaskLoadingText(template, loaded, total) {
  const tpl = typeof template === 'string' ? template.trim() : '';
  if (!tpl) return '';
  const hasLoaded = typeof loaded === 'number' && Number.isFinite(loaded) && loaded >= 0;
  const hasTotal = typeof total === 'number' && Number.isFinite(total) && total > 0;
  if ((tpl.includes('{loaded}') || tpl.includes('{total}')) && (!hasLoaded || !hasTotal)) return '';
  return tpl.replace(/\{loaded\}/g, hasLoaded ? String(loaded) : '').replace(/\{total\}/g, hasTotal ? String(total) : '');
}
