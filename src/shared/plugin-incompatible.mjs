// 兼容上游 BetterNCM 的旧字段名 incompatible：ExtraNCM 规范字段为 incompatibleWith。
// 索引与 manifest 都读，两处合并去重（最多 16 项），非法 slug 丢弃。
const SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;

export function incompatibleSlugs(source) {
  if (!source || typeof source !== "object") return [];
  const out = [];
  for (const key of ["incompatibleWith", "incompatible"]) {
    const list = source[key];
    if (!Array.isArray(list)) continue;
    for (const value of list) {
      if (typeof value !== "string" || !SLUG_RE.test(value) || out.indexOf(value) >= 0) continue;
      out.push(value);
      if (out.length >= 16) return out;
    }
  }
  return out;
}

export function mergeIncompatible(...sources) {
  const out = [];
  for (const source of sources) {
    for (const slug of incompatibleSlugs(source)) {
      if (out.indexOf(slug) < 0) out.push(slug);
      if (out.length >= 16) return out;
    }
  }
  return out;
}
