// v2 独占槽位：theme（全局主题）/ player（播放页接管）
export const SLOT_VALUES = ['theme', 'player'];

export function normalizeSlots(value, options) {
  const opts = options || {};
  const type = String(opts.type || '');
  // 显式 slots（包括 []）优先；只有完全没写 slots 时才按 type=theme 兼容映射。
  let raw = value == null ? (type === 'theme' ? ['theme'] : []) : (Array.isArray(value) ? value : []);
  const out = [];
  for (const item of raw) {
    const slot = String(item || '').trim();
    if (SLOT_VALUES.indexOf(slot) < 0) continue;
    if (out.indexOf(slot) < 0) out.push(slot);
  }
  return out;
}

export function pluginSlots(record) {
  return Array.isArray(record && record.slots) ? record.slots : [];
}

export function slotIntersection(a, b) {
  const bs = new Set(b || []);
  return (a || []).filter(function (slot) { return bs.has(slot); });
}

export function findSlotConflicts(records, target) {
  const wanted = pluginSlots(target);
  if (!wanted.length) return [];
  const out = [];
  for (const rec of records || []) {
    if (!rec || rec.slug === target.slug) continue;
    if (slotIntersection(wanted, pluginSlots(rec)).length) out.push(rec);
  }
  return out;
}
