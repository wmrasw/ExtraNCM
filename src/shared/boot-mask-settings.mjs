export const BOOT_MASK_DEFAULTS = Object.freeze({
  enabled: true,
  backgroundColor: '#17181b',
  textColor: '#cfd2d6',
  spinnerColor: '#1db954',
  backgroundImage: '',
  fontFamily: '',
});

const HEX = /^#[0-9a-f]{6}$/i;
const IMAGE = /^(?:https?:\/\/[^\s"'()]+|data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+)$/i;
const FONT = /^[\w\s,'"().\u4e00-\u9fff-]+$/;

export function normalizeBootMaskSettings(raw) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const color = (value, fallback) => (typeof value === 'string' && HEX.test(value.trim()) ? value.trim().toLowerCase() : fallback);
  const image = typeof src.backgroundImage === 'string' ? src.backgroundImage.trim() : '';
  const font = typeof src.fontFamily === 'string' ? src.fontFamily.trim() : '';
  return {
    enabled: src.enabled !== false,
    backgroundColor: color(src.backgroundColor, BOOT_MASK_DEFAULTS.backgroundColor),
    textColor: color(src.textColor, BOOT_MASK_DEFAULTS.textColor),
    spinnerColor: color(src.spinnerColor, BOOT_MASK_DEFAULTS.spinnerColor),
    backgroundImage: image.length <= 2048 && IMAGE.test(image) ? image : '',
    fontFamily: font.length <= 120 && FONT.test(font) ? font : '',
  };
}

export function bootMaskImageCss(image) {
  const value = String(image || '');
  return value ? 'url("' + value.replace(/["\\\r\n]/g, '') + '")' : '';
}
