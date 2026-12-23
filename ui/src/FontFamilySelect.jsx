import React, { useEffect, useMemo, useState } from 'react';
import { AutoComplete } from '@arco-design/web-react';
import { apiGet } from './api.js';
import { fontFamilyCss } from './font-family.js';

let cachedFonts = null;
let pendingFonts = null;

export function loadSystemFonts() {
  if (Array.isArray(cachedFonts)) return Promise.resolve(cachedFonts);
  if (!pendingFonts) {
    pendingFonts = apiGet('/api/app/fonts', { timeoutMs: 30000 }).then((r) => {
      const list = r && r.result && Array.isArray(r.result.fonts) ? r.result.fonts.map((x) => String(x || '').trim()).filter(Boolean) : [];
      if (!list.length) throw new Error('没有返回字体列表');
      cachedFonts = list;
      return list;
    }).finally(() => { pendingFonts = null; });
  }
  return pendingFonts;
}

// 可复用的系统字体选择控件：支持手动输入 + 搜索 + 每项按自身字体预览（v2 config.schema 后续可直接复用）。
export default function FontFamilySelect({ value, onChange, placeholder, disabled, style, error }) {
  const [fonts, setFonts] = useState(() => (Array.isArray(cachedFonts) ? cachedFonts : []));
  const [loading, setLoading] = useState(!Array.isArray(cachedFonts));
  useEffect(() => {
    let alive = true;
    if (Array.isArray(cachedFonts)) { setFonts(cachedFonts); setLoading(false); return undefined; }
    loadSystemFonts().then((list) => { if (alive) { setFonts(list); setLoading(false); } }).catch(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  const data = useMemo(() => fonts.map((name) => ({ value: name, name: <span style={{ fontFamily: fontFamilyCss(name) }}>{name}</span> })), [fonts]);
  return (
    <AutoComplete
      value={value == null ? '' : String(value)}
      onChange={(v) => onChange(v == null ? '' : v)}
      data={data}
      loading={loading}
      status={error ? 'error' : undefined}
      allowClear
      placeholder={placeholder}
      disabled={disabled}
      style={{ width: '100%', ...(style || {}) }}
      virtualListProps={{ height: 320, itemHeight: 32 }}
    />
  );
}
