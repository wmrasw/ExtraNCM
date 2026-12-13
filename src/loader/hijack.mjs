// hijack 规则引擎：版本区间 + URL 前缀 + replace/regex/append/prepend
export function compareVersions(a, b) {
  const pa = String(a || '').replace(/^v/i, '').split(/[.\-+]/);
  const pb = String(b || '').replace(/^v/i, '').split(/[.\-+]/);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const x = pa[i] === undefined ? 0 : pa[i];
    const y = pb[i] === undefined ? 0 : pb[i];
    const nx = Number(x); const ny = Number(y);
    if (Number.isFinite(nx) && Number.isFinite(ny)) { if (nx !== ny) return nx < ny ? -1 : 1; }
    else { const sx = String(x); const sy = String(y); if (sx !== sy) return sx < sy ? -1 : 1; }
  }
  return 0;
}

function caretRange(v) {
  const p = String(v).split('.').map(Number);
  const major = p[0] || 0; const minor = p[1] || 0; const patch = p[2] || 0;
  let upper;
  if (major > 0) upper = (major + 1) + '.0.0';
  else if (minor > 0) upper = '0.' + (minor + 1) + '.0';
  else upper = '0.0.' + (patch + 1);
  return { lower: v, upper: upper };
}

export function satisfiesRange(version, range) {
  if (!range || !String(range).trim()) return true;
  if (!version) return false;
  const text = String(range);
  const re = /(>=|<=|>|<|=|\^|~)?\s*v?([0-9][0-9A-Za-z.\-+]*)/g;
  let matched = false;
  let m;
  while ((m = re.exec(text)) !== null) {
    if (!m[2]) continue;
    matched = true;
    const op = m[1] || '=';
    const target = m[2];
    if (op === '^' || op === '~') {
      const cr = caretRange(target);
      if (compareVersions(version, cr.lower) < 0 || compareVersions(version, cr.upper) >= 0) return false;
      continue;
    }
    const cmp = compareVersions(version, target);
    if (op === '>=' && cmp < 0) return false;
    if (op === '>' && cmp <= 0) return false;
    if (op === '<=' && cmp > 0) return false;
    if (op === '<' && cmp >= 0) return false;
    if (op === '=' && cmp !== 0) return false;
  }
  return matched;
}

function appendCode(source, code) {
  const idx = source.lastIndexOf('//# sourceMappingURL=');
  if (idx >= 0) return source.slice(0, idx) + '\n' + code + '\n' + source.slice(idx);
  return source + '\n' + code;
}

export function applyHijackRules(source, url, version, rules) {
  let code = source;
  const applied = [];
  const errors = [];
  (rules || []).forEach((rule) => {
    try {
      if (!rule) return;
      if (rule.url && String(url).indexOf(rule.url) !== 0) return;
      if (!satisfiesRange(version, rule.range)) return;
      const before = code;
      if (rule.type === 'replace') {
        if (!rule.from) return;
        code = code.split(rule.from).join(rule.to || '');
      } else if (rule.type === 'regex') {
        if (!rule.from) return;
        const re = new RegExp(rule.from, 'g');
        code = code.replace(re, rule.to || '');
      } else if (rule.type === 'append') {
        if (!rule.code) return;
        code = appendCode(code, rule.code);
      } else if (rule.type === 'prepend') {
        if (!rule.code) return;
        code = rule.code + '\n' + code;
      } else {
        errors.push({ slug: rule.slug, id: rule.id, error: 'unknown type: ' + rule.type });
        return;
      }
      if (code !== before) applied.push({ slug: rule.slug, name: rule.name || '', id: rule.id || '' });
    } catch (e) {
      errors.push({ slug: rule && rule.slug, id: rule && rule.id, error: String((e && e.message) || e) });
    }
  });
  return { code: code, applied: applied, errors: errors };
}
