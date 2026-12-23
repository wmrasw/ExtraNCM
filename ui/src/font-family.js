export function fontFamilyCss(family) {
  const s = String(family || '').trim();
  if (!s) return '';
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}
