import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isLocalBootMaskImagePath } from './boot-mask-settings.mjs';

const IMAGE_MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.apng': 'image/apng' };
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export function readBootMaskImageDataUrl(value) {
  const raw = String(value || '').trim();
  if (!isLocalBootMaskImagePath(raw)) throw new Error('not a local image path');
  let file = raw;
  if (/^file:\/\//i.test(file)) file = fileURLToPath(file);
  const ext = path.extname(file).toLowerCase();
  const mime = IMAGE_MIME[ext];
  if (!mime) throw new Error('unsupported image extension: ' + (ext || '(none)'));
  const st = fs.statSync(file);
  if (!st.isFile()) throw new Error('not a file');
  if (st.size > MAX_IMAGE_BYTES) throw new Error('image is larger than 8 MB');
  return 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
}

export function resolveBootMaskImages(settings) {
  const out = Object.assign({}, settings);
  for (const key of ['backgroundImage', 'spinnerImage']) {
    if (!isLocalBootMaskImagePath(out[key])) continue;
    try { out[key] = readBootMaskImageDataUrl(out[key]); } catch (e) { out[key] = ''; }
  }
  return out;
}
