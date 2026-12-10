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

// 启动/目录变化时解决已经同时启用的槽位冲突：最近修改的插件优先，其余自动停用。
export function resolveSlotConflicts(records, isDisabled, weightOf) {
  const enabled = records
    .filter(function (rec) { return rec && rec.slug && !isDisabled(rec.slug) && pluginSlots(rec).length > 0; })
    .slice()
    .sort(function (a, b) {
      const wa = typeof weightOf === 'function' ? Number(weightOf(a)) : 0;
      const wb = typeof weightOf === 'function' ? Number(weightOf(b)) : 0;
      if (wb !== wa) return wb - wa;
      return String(a.slug).localeCompare(String(b.slug));
    });
  const occupied = new Set();
  const disabled = [];
  for (const rec of enabled) {
    const owned = pluginSlots(rec);
    if (owned.some(function (slot) { return occupied.has(slot); })) {
      disabled.push({ slug: rec.slug, slots: owned });
      continue;
    }
    owned.forEach(function (slot) { occupied.add(slot); });
  }
  return disabled;
}
