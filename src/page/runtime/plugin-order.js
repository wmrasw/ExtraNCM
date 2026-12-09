// 插件加载顺序：requirements / loadAfter 表示“排在这些之后”，loadBefore 表示“排在这些之前”。
// 稳定拓扑排序；成环时保持原始顺序并返回 cyclic 供调用方记录。
export function sortPluginRecords(list) {
  const items = (Array.isArray(list) ? list : []).filter((p) => p && p.slug);
  const index = new Map();
  items.forEach((p, i) => { if (!index.has(p.slug)) index.set(p.slug, i); });
  const prereqs = new Map();
  items.forEach((p) => prereqs.set(p.slug, new Set()));
  function addPrereq(slug, dep) {
    if (!slug || !dep || slug === dep || !prereqs.has(slug) || !prereqs.has(dep)) return;
    prereqs.get(slug).add(dep);
  }
  items.forEach((p) => {
    [].concat(p.loadAfter || [], p.requirements || []).forEach((dep) => addPrereq(p.slug, dep));
    (p.loadBefore || []).forEach((target) => addPrereq(target, p.slug));
  });
  const remaining = items.slice();
  const done = new Set();
  const result = [];
  let cyclic = [];
  while (remaining.length) {
    let pick = -1;
    for (let i = 0; i < remaining.length; i++) {
      const p = remaining[i];
      const pending = Array.from(prereqs.get(p.slug) || []).filter((dep) => !done.has(dep));
      if (pending.length === 0) { pick = i; break; }
    }
    if (pick < 0) {
      cyclic = remaining.map((p) => p.slug);
      remaining.forEach((p) => result.push(p));
      break;
    }
    const p = remaining.splice(pick, 1)[0];
    done.add(p.slug);
    result.push(p);
  }
  return { order: result, cyclic: cyclic };
}
