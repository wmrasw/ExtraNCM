// helper 资源状态：overlay 多 owner（page 窗口 + legacy 文本）与 audioFft 多订阅注册表。
// 纯逻辑模块：不做 I/O，便于单测；main.mjs 负责实际的 helper 调用与释放动作。

const OVERLAY_PAGE_LIMIT_PER_OWNER = 4;
const OVERLAY_PAGE_LIMIT_TOTAL = 8;
const OVERLAY_ID_REQUIRED_METHODS = new Set(['overlay.updatePage', 'overlay.setBounds', 'overlay.setOpacity']);
const OVERLAY_PAGE_CONTROL_ID_METHODS = new Set(['overlay.close', 'overlay.hide', 'overlay.show', 'overlay.setClickThrough']);

function overlayBusyError(owner) {
  return new Error('helper.overlay 正被插件 ' + owner + ' 占用；请等待其关闭或卸载');
}

function copySubscriber(subscriber) {
  return {
    streamId: subscriber.streamId,
    slug: subscriber.slug,
    bins: subscriber.bins,
    fps: subscriber.fps,
    source: subscriber.source
  };
}

function copyPcmSubscriber(subscriber) {
  return {
    streamId: subscriber.streamId,
    slug: subscriber.slug,
    channels: subscriber.channels,
    chunkMs: subscriber.chunkMs,
    source: subscriber.source
  };
}

function normalizeFftInt(value, min, max, fallback) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

// 把 fullBins 等距分组求平均降到 targetBins；目标更大时补零，长度始终等于 targetBins。
// 非数值/非有限元素按 0 处理；targetBins 非正或无效时返回空数组。
function textClaimsOwner(method) {
  return method !== 'overlay.hide' && method !== 'overlay.setClickThrough';
}

export function downsampleFftBins(fullBins, targetBins) {
  const target = Math.floor(Number(targetBins));
  if (!Number.isFinite(target) || target <= 0) return [];
  const full = Array.isArray(fullBins) ? fullBins : [];
  const clean = Array.from(full, function (value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  });
  const n = clean.length;
  if (n === 0) return new Array(target).fill(0);
  if (target === n) return clean.slice();
  if (target > n) return clean.concat(new Array(target - n).fill(0));
  const out = new Array(target);
  for (let i = 0; i < target; i++) {
    const start = Math.floor(i * n / target);
    const end = Math.floor((i + 1) * n / target);
    let sum = 0;
    for (let j = start; j < end; j++) sum += clean[j];
    const count = end - start;
    const avg = count > 0 ? sum / count : 0;
    out[i] = Number.isFinite(avg) ? avg : 0;
  }
  return out;
}

export function createHelperOwnership() {
  let textOwner = null;
  let textPending = null;
  // 迟到 commit 的保护按 owner 维度：页面启动/运行时的 loaded 上报只让被卸载 owner 的在途请求失效，
  // 不会打断仍在加载/已加载 owner 的 showPage（WebView2 初始化可耗时数百毫秒以上）。
  let allEpoch = 0;
  const ownerEpochs = new Map();
  const activeTickets = new Set();
  const ticketMeta = new WeakMap();
  const pages = new Map();
  let nextStreamId = 1;
  const fftSubscribers = new Map();
  const pcmSubscribers = new Map();

  function ticketSlug(ticket) {
    return ticket && ticket.slug !== undefined && ticket.slug !== null ? String(ticket.slug) : '';
  }

  function ownerEpoch(slug) {
    const key = slug === undefined || slug === null ? '' : String(slug);
    return ownerEpochs.get(key) || 0;
  }

  function bumpOwnerEpoch(slug) {
    const key = slug === undefined || slug === null ? '' : String(slug);
    ownerEpochs.set(key, (ownerEpochs.get(key) || 0) + 1);
  }

  function issue(ticket) {
    const slug = ticketSlug(ticket);
    ticketMeta.set(ticket, { slug: slug, epoch: ownerEpoch(slug), allEpoch: allEpoch });
    activeTickets.add(ticket);
    return ticket;
  }

  function ticketValid(ticket) {
    const meta = ticketMeta.get(ticket);
    if (!meta) return true;
    return meta.allEpoch === allEpoch && meta.epoch === ownerEpoch(meta.slug);
  }

  function settleTicket(ticket) {
    if (ticket) activeTickets.delete(ticket);
  }

  function canUseRawOverlay() {
    return !textOwner && pages.size === 0;
  }

  function firstPageOwner() {
    const first = pages.values().next();
    return first.done ? '' : first.value;
  }

  function rawOverlayOwner() {
    return textOwner || firstPageOwner() || '其他插件';
  }

  function pageCounts() {
    const counts = new Map();
    pages.forEach(function (slug) {
      counts.set(slug, (counts.get(slug) || 0) + 1);
    });
    return Object.fromEntries(counts);
  }

  function overlayState() {
    const list = [];
    pages.forEach(function (slug, windowId) {
      list.push({ windowId: windowId, slug: slug });
    });
    return { text: textOwner, pages: list, pageCount: pages.size };
  }

  function owners() {
    return {
      overlay: { text: textOwner, pages: pageCounts(), pageCount: pages.size },
      audioFft: { subscribers: fftList(), capture: fftCapture() },
      audioStream: { subscribers: pcmList(), capture: pcmCapture() }
    };
  }

  function hasAny() {
    return !!(textOwner || textPending || pages.size > 0 || fftSubscribers.size > 0 || pcmSubscribers.size > 0 || activeTickets.size > 0);
  }

  function hasActiveOverlay(slug) {
    const who = String(slug || '');
    if (!who) return false;
    let found = false;
    activeTickets.forEach(function (ticket) { if (ticketSlug(ticket) === who) found = true; });
    return found;
  }

  // ---- overlay 状态机 ----
  // page overlay 可按 owner 多开（每 owner 4 / 全局 8），legacy 文本 overlay 仍按单 owner 独占。
  // beginOverlay 只做检查/预留，helper.request 成功后 commitOverlay 才写入状态；
  // 失败/超时 abortOverlay 回滚预留（如 textPending）。
  function beginOverlay(slug, method, params) {
    const who = String(slug || '');
    const p = params && typeof params === 'object' ? params : {};
    const rawId = p.id === undefined || p.id === null ? '' : p.id;
    const id = rawId === '' ? '' : String(rawId);
    const m = String(method || '');

    if (m === 'overlay.showPage') {
      if (!who) throw new Error('overlay.showPage 需要插件上下文');
      let owned = 0;
      pages.forEach(function (owner) { if (owner === who) owned++; });
      if (owned >= OVERLAY_PAGE_LIMIT_PER_OWNER) throw new Error('每个插件最多同时打开 4 个 page overlay 窗口');
      if (pages.size >= OVERLAY_PAGE_LIMIT_TOTAL) throw new Error('page overlay 窗口总数已达上限（8）');
      return issue({ kind: 'page', slug: who, method: m });
    }

    const needsId = OVERLAY_ID_REQUIRED_METHODS.has(m);
    if (needsId && !id) throw new Error('缺少 overlay 窗口 id');
    const pageControl = needsId || (!!id && OVERLAY_PAGE_CONTROL_ID_METHODS.has(m));
    if (pageControl) {
      if (!who) {
        if (!canUseRawOverlay()) throw overlayBusyError(rawOverlayOwner());
        return issue({ kind: 'pageControl', slug: '', id: id, method: m });
      }
      const pageOwner = pages.get(id);
      if (pageOwner !== undefined && pageOwner !== who) throw new Error('overlay 窗口不存在或不属于当前插件');
      return issue({ kind: 'pageControl', slug: who, id: id, method: m });
    }

    if (m === 'overlay.close') {
      if (!who) {
        if (!canUseRawOverlay()) throw overlayBusyError(rawOverlayOwner());
        return issue({ kind: 'closeAny', slug: '', method: m });
      }
      return issue({ kind: 'closeAny', slug: who, method: m });
    }

    // legacy 文本 overlay 及未知/无 id 的 overlay 方法：单 owner 独占，但可与 page overlay 共存。
    if (!who) {
      if (!canUseRawOverlay()) throw overlayBusyError(rawOverlayOwner());
      return issue({ kind: 'text', slug: '', method: m });
    }
    if (textOwner && textOwner !== who) throw overlayBusyError(textOwner);
    if (textPending && textPending !== who) throw overlayBusyError(textPending);
    if (!textOwner && !textPending && textClaimsOwner(m)) textPending = who;
    return issue({ kind: 'text', slug: who, method: m });
  }

  function commitOverlay(ticket, result) {
    if (!ticket) return false;
    if (!ticketValid(ticket)) { settleTicket(ticket); return false; }
    settleTicket(ticket);
    if (ticket.kind === 'page') {
      let rawId = '';
      if (result) {
        if (result.id !== undefined && result.id !== null) rawId = result.id;
        else if (result.windowId !== undefined && result.windowId !== null) rawId = result.windowId;
      }
      const id = rawId === '' || rawId === undefined || rawId === null ? '' : String(rawId);
      if (id && ticket.slug) pages.set(id, ticket.slug);
      return true;
    }
    if (ticket.kind === 'pageControl') {
      if (ticket.method === 'overlay.close' && result && (result.closed === true || Number(result.closedCount) > 0) && ticket.id) {
        if (pages.has(ticket.id)) {
          const pageOwner = pages.get(ticket.id);
          if (pageOwner === ticket.slug || ticket.slug === '') pages.delete(ticket.id);
        }
      }
      return true;
    }
    if (ticket.kind === 'text') {
      if (textPending === ticket.slug) textPending = null;
      if (ticket.slug && textClaimsOwner(ticket.method)) textOwner = ticket.slug;
      return true;
    }
    if (ticket.kind === 'closeAny') {
      const slug = ticket.slug;
      if (!slug) return true;
      const drop = [];
      pages.forEach(function (owner, windowId) { if (owner === slug) drop.push(windowId); });
      drop.forEach(function (windowId) { pages.delete(windowId); });
      if (textOwner === slug) textOwner = null;
      if (textPending === slug) textPending = null;
      // close 成功：同 owner 其它仍在途的 overlay 请求随之失效，避免关闭后又登记迟到窗口/文本。
      bumpOwnerEpoch(slug);
      activeTickets.forEach(function (t) { if (ticketSlug(t) === slug) activeTickets.delete(t); });
      return true;
    }
    return true;
  }

  function abortOverlay(ticket) {
    if (!ticket) return;
    settleTicket(ticket);
    if (ticket.kind === 'text' && textPending === ticket.slug) textPending = null;
  }

  function onPageClosed(windowId, ownerSlug) {
    const id = windowId === undefined || windowId === null ? '' : String(windowId);
    if (!id || !pages.has(id)) return;
    const owner = ownerSlug === undefined || ownerSlug === null ? '' : String(ownerSlug);
    if (owner && pages.get(id) !== owner) return;
    pages.delete(id);
  }

  function collectOverlayOwnersNotLoaded(loadedSet) {
    const list = [];
    const seen = new Set();
    function add(slug) {
      if (slug && !loadedSet.has(slug) && !seen.has(slug)) { seen.add(slug); list.push(slug); }
    }
    pages.forEach(function (slug) { add(slug); });
    if (textOwner) add(textOwner);
    if (textPending) add(textPending);
    activeTickets.forEach(function (ticket) { add(ticketSlug(ticket)); });
    return list;
  }

  // ---- FFT 多订阅注册表 ----
  function fftCapture() {
    if (fftSubscribers.size === 0) return null;
    let bins = 0;
    let fps = 0;
    let source = 'netease';
    let first = true;
    fftSubscribers.forEach(function (subscriber) {
      if (first) { source = subscriber.source; first = false; }
      if (subscriber.bins > bins) bins = subscriber.bins;
      if (subscriber.fps > fps) fps = subscriber.fps;
    });
    return { bins: bins, fps: fps, source: source };
  }

  function audioActiveSource() {
    if (fftSubscribers.size > 0) return fftSubscribers.values().next().value.source;
    if (pcmSubscribers.size > 0) return pcmSubscribers.values().next().value.source;
    return null;
  }

  function fftAdd(params) {
    const p = params && typeof params === 'object' ? params : {};
    const slug = String(p.slug || '');
    const bins = normalizeFftInt(p.bins, 8, 256, 64);
    const fps = normalizeFftInt(p.fps, 1, 30, 20);
    const source = p.source === 'system' ? 'system' : 'netease';
    if (fftSubscribers.size > 0 || pcmSubscribers.size > 0) {
      const activeSource = audioActiveSource();
      if (activeSource !== source) {
        return {
          ok: false,
          error: 'audio.fft 正在以 ' + activeSource + ' 模式采集；请使用相同 source 或等待当前订阅结束',
          activeSource: activeSource
        };
      }
    }
    const subscriber = { streamId: nextStreamId++, slug: slug, bins: bins, fps: fps, source: source };
    fftSubscribers.set(subscriber.streamId, subscriber);
    return { ok: true, subscriber: copySubscriber(subscriber), capture: fftCapture() };
  }

  function fftGet(streamId) {
    const subscriber = fftSubscribers.get(Number(streamId));
    return subscriber ? copySubscriber(subscriber) : null;
  }

  function fftList() {
    return Array.from(fftSubscribers.values(), copySubscriber);
  }

  function fftRemove(streamId, slug) {
    const id = Number(streamId);
    const subscriber = fftSubscribers.get(id);
    if (!subscriber) return { removed: false, stale: true, remaining: fftSubscribers.size };
    const who = slug === undefined || slug === null ? '' : String(slug);
    if (who && subscriber.slug !== who) {
      return { removed: false, error: 'audio.fft 订阅不属于当前插件', remaining: fftSubscribers.size };
    }
    fftSubscribers.delete(id);
    return { removed: true, subscriber: copySubscriber(subscriber), remaining: fftSubscribers.size, capture: fftCapture() };
  }

  function fftRemoveBySlug(slug) {
    const who = String(slug || '');
    const removed = [];
    fftSubscribers.forEach(function (subscriber) {
      if (subscriber.slug === who) removed.push(copySubscriber(subscriber));
    });
    removed.forEach(function (subscriber) { fftSubscribers.delete(subscriber.streamId); });
    return { removed: removed, remaining: fftSubscribers.size, capture: fftCapture() };
  }

  function fftClear() {
    const removed = fftList();
    fftSubscribers.clear();
    return { removed: removed, remaining: 0, capture: null };
  }

  function removeFftUnloaded(loadedSet) {
    const removed = [];
    fftSubscribers.forEach(function (subscriber) {
      if (!loadedSet.has(subscriber.slug)) removed.push(copySubscriber(subscriber));
    });
    removed.forEach(function (subscriber) { fftSubscribers.delete(subscriber.streamId); });
    return removed;
  }


  // ---- PCM（openStream）订阅注册表：与 FFT 共用 nextStreamId 与逻辑 source ----
  function pcmCapture() {
    if (pcmSubscribers.size === 0) return null;
    let channels = 1;
    let chunkMs = 250;
    let source = 'netease';
    let first = true;
    pcmSubscribers.forEach(function (subscriber) {
      if (first) { source = subscriber.source; first = false; }
      if (subscriber.channels > channels) channels = subscriber.channels;
      if (subscriber.chunkMs < chunkMs) chunkMs = subscriber.chunkMs;
    });
    return { channels: channels, chunkMs: chunkMs, source: source };
  }

  function pcmAdd(params) {
    const p = params && typeof params === 'object' ? params : {};
    const slug = String(p.slug || '');
    const channels = Number(p.channels) === 2 ? 2 : 1;
    const chunkMs = normalizeFftInt(p.chunkMs, 20, 250, 40);
    const source = p.source === 'system' ? 'system' : 'netease';
    const activeSource = audioActiveSource();
    if (activeSource && activeSource !== source) {
      return {
        ok: false,
        error: 'audio.stream 正在以 ' + activeSource + ' 模式采集；请使用相同 source 或等待当前订阅结束',
        activeSource: activeSource
      };
    }
    const subscriber = { streamId: nextStreamId++, slug: slug, channels: channels, chunkMs: chunkMs, source: source };
    pcmSubscribers.set(subscriber.streamId, subscriber);
    return { ok: true, subscriber: copyPcmSubscriber(subscriber), capture: pcmCapture() };
  }

  function pcmGet(streamId) {
    const subscriber = pcmSubscribers.get(Number(streamId));
    return subscriber ? copyPcmSubscriber(subscriber) : null;
  }

  function pcmList() {
    return Array.from(pcmSubscribers.values(), copyPcmSubscriber);
  }

  function pcmRemove(streamId, slug) {
    const id = Number(streamId);
    const subscriber = pcmSubscribers.get(id);
    if (!subscriber) return { removed: false, stale: true, remaining: pcmSubscribers.size };
    const who = slug === undefined || slug === null ? '' : String(slug);
    if (who && subscriber.slug !== who) {
      return { removed: false, error: 'audio.stream 订阅不属于当前插件', remaining: pcmSubscribers.size };
    }
    pcmSubscribers.delete(id);
    return { removed: true, subscriber: copyPcmSubscriber(subscriber), remaining: pcmSubscribers.size, capture: pcmCapture() };
  }

  function pcmRemoveBySlug(slug) {
    const who = String(slug || '');
    const removed = [];
    pcmSubscribers.forEach(function (subscriber) {
      if (subscriber.slug === who) removed.push(copyPcmSubscriber(subscriber));
    });
    removed.forEach(function (subscriber) { pcmSubscribers.delete(subscriber.streamId); });
    return { removed: removed, remaining: pcmSubscribers.size, capture: pcmCapture() };
  }

  function pcmClear() {
    const removed = pcmList();
    pcmSubscribers.clear();
    return {
      removedStreamIds: removed.map(function (s) { return s.streamId; }),
      removedSlugs: removedSlugsOf(removed),
      remaining: 0,
      shouldStop: removed.length > 0
    };
  }

  function pcmReleaseUnloaded(loadedSet) {
    const removed = [];
    pcmSubscribers.forEach(function (subscriber) {
      if (!loadedSet.has(subscriber.slug)) removed.push(copyPcmSubscriber(subscriber));
    });
    removed.forEach(function (subscriber) { pcmSubscribers.delete(subscriber.streamId); });
    const remaining = pcmSubscribers.size;
    return {
      removedStreamIds: removed.map(function (s) { return s.streamId; }),
      removedSlugs: removedSlugsOf(removed),
      remaining: remaining,
      shouldStop: removed.length > 0 && remaining === 0
    };
  }

  function removedSlugsOf(removed) {
    const list = [];
    const seen = new Set();
    removed.forEach(function (subscriber) {
      if (!seen.has(subscriber.slug)) { seen.add(subscriber.slug); list.push(subscriber.slug); }
    });
    return list;
  }

  function releaseUnloaded(loaded) {
    const loadedSet = new Set(Array.isArray(loaded) ? loaded.map(String) : []);
    const overlayOwners = collectOverlayOwnersNotLoaded(loadedSet);
    const staleOwners = new Set(overlayOwners);
    // 未加载 owner 的在途 overlay 请求失效；已加载 owner 的请求继续有效。
    // 页面冷启动/重载的 loaded=[] 同时让无 owner 的 v1 raw 在途请求失效；普通状态上报不影响 raw。
    activeTickets.forEach(function (ticket) {
      const slug = ticketSlug(ticket);
      if (slug) { if (!loadedSet.has(slug)) staleOwners.add(slug); }
      else if (loadedSet.size === 0) staleOwners.add('');
    });
    const dropPages = [];
    pages.forEach(function (slug, windowId) { if (!loadedSet.has(slug)) dropPages.push(windowId); });
    dropPages.forEach(function (windowId) { pages.delete(windowId); });
    if (textOwner && !loadedSet.has(textOwner)) textOwner = null;
    if (textPending && !loadedSet.has(textPending)) textPending = null;
    staleOwners.forEach(function (slug) { bumpOwnerEpoch(slug); });
    activeTickets.forEach(function (ticket) {
      if (staleOwners.has(ticketSlug(ticket))) activeTickets.delete(ticket);
    });
    const removed = removeFftUnloaded(loadedSet);
    const remaining = fftSubscribers.size;
    return {
      overlayOwners: overlayOwners,
      audioFft: {
        removedStreamIds: removed.map(function (subscriber) { return subscriber.streamId; }),
        removedSlugs: removedSlugsOf(removed),
        remaining: remaining,
        shouldStop: removed.length > 0 && remaining === 0
      }
    };
  }

  function releaseAll() {
    allEpoch += 1;
    const overlayOwners = collectOverlayOwnersNotLoaded(new Set());
    pages.clear();
    textOwner = null;
    textPending = null;
    activeTickets.clear();
    const removed = fftList();
    fftSubscribers.clear();
    return {
      overlayOwners: overlayOwners,
      audioFft: {
        removedStreamIds: removed.map(function (subscriber) { return subscriber.streamId; }),
        removedSlugs: removedSlugsOf(removed),
        remaining: 0,
        shouldStop: removed.length > 0
      }
    };
  }

  return {
    owners: owners,
    overlayState: overlayState,
    canUseRawOverlay: canUseRawOverlay,
    beginOverlay: beginOverlay,
    commitOverlay: commitOverlay,
    abortOverlay: abortOverlay,
    onPageClosed: onPageClosed,
    releaseUnloaded: releaseUnloaded,
    releaseAll: releaseAll,
    hasAny: hasAny,
    hasActiveOverlay: hasActiveOverlay,
    fftAdd: fftAdd,
    fftGet: fftGet,
    fftList: fftList,
    fftCapture: fftCapture,
    fftRemove: fftRemove,
    fftRemoveBySlug: fftRemoveBySlug,
    fftClear: fftClear,
    pcmAdd: pcmAdd,
    pcmGet: pcmGet,
    pcmList: pcmList,
    pcmCapture: pcmCapture,
    pcmRemove: pcmRemove,
    pcmRemoveBySlug: pcmRemoveBySlug,
    pcmClear: pcmClear,
    pcmReleaseUnloaded: pcmReleaseUnloaded
  };
}
