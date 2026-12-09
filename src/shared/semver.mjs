// 极简 semver 比较/范围匹配：满足插件 engines 的基本需求
export function parseVersion(input) {
  const s = String(input == null ? '' : input).trim().replace(/^v/i, '');
  const m = s.match(/^(\d+)\.(\d+)\.(\d+)(?:\.\d+)?(?:-([0-9A-Za-z.-]+))?$/);
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]), patch: Number(m[3]), pre: m[4] || '' };
}
export function compareVersions(a, b) {
  const pa = typeof a === 'string' ? parseVersion(a) : a;
  const pb = typeof b === 'string' ? parseVersion(b) : b;
  if (!pa || !pb) return 0;
  for (const k of ['major', 'minor', 'patch']) { if (pa[k] !== pb[k]) return pa[k] < pb[k] ? -1 : 1; }
  if (!pa.pre && pb.pre) return 1;
  if (pa.pre && !pb.pre) return -1;
  if (pa.pre === pb.pre) return 0;
  return String(pa.pre) < String(pb.pre) ? -1 : 1;
}
export function satisfies(version, range) {
  const v = parseVersion(version);
  if (!v) return false;
  const raw = String(range == null ? '' : range).trim();
  if (!raw || raw === '*') return true;
  return raw.split(/\s+/).every(function (part) {
    const m = part.match(/^(>=|<=|>|<|=|\^|~)?(.+)$/);
    if (!m) return false;
    const op = m[1] || '=';
    const target = parseVersion(m[2]);
    if (!target) return false;
    const cmp = compareVersions(v, target);
    if (op === '>=') return cmp >= 0;
    if (op === '<=') return cmp <= 0;
    if (op === '>') return cmp > 0;
    if (op === '<') return cmp < 0;
    if (op === '^') return v.major === target.major && cmp >= 0;
    if (op === '~') return v.major === target.major && v.minor === target.minor && cmp >= 0;
    return cmp === 0;
  });
}
