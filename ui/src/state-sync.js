// 管理器主状态同步：宿主快照推送与页面 /api/snapshot 拉取共用同一份 payload 解析与 revision 去重。
// revision 是内容 hash，只用于去重，不能比较先后；快照的先后用以下顺序信息来源比较：
//   1) context.bootId       host 进程标识（变化说明 host 重启，重置排序）；
//   2) context.eventLoop.samples  每秒 +1 的单调计数（同秒内并列）；
//   3) context.eventLoop.at       生成快照时的 Date.now()（同秒内的毫秒排序）。
// 旧快照乱序到达时不得把已应用的新状态回退；同一 revision 的重复快照仍去重。

export const SNAPSHOT_PREFIX = 'snapshot:';

export function snapshotStamp(payload) {
  try {
    const at = payload && payload.context && payload.context.eventLoop && payload.context.eventLoop.at;
    const n = Number(at);
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch (e) { return 0; }
}

export function snapshotTick(payload) {
  try {
    const samples = payload && payload.context && payload.context.eventLoop && payload.context.eventLoop.samples;
    const n = Number(samples);
    return Number.isFinite(n) && n >= 0 ? n : 0;
  } catch (e) { return 0; }
}

export function normalizeSnapshot(payload) {
  if (!payload || typeof payload !== 'object' || payload.ok === false) return null;
  const rawPlugins = payload.plugins && typeof payload.plugins === 'object' ? payload.plugins : null;
  const plugins = rawPlugins && Array.isArray(rawPlugins.plugins) ? rawPlugins.plugins : null;
  const rawRuntime = rawPlugins
    ? (rawPlugins.runtime && typeof rawPlugins.runtime === 'object' ? rawPlugins.runtime : { loaded: [], statuses: {} })
    : null;
  const context = payload.context && typeof payload.context === 'object' ? payload.context : null;
  // 防御旧快照/旧 host：客户端已断开时，不把上一轮 runtime.loaded 当作当前已加载。
  const runtime = rawRuntime && context && context.attached === false
    ? { loaded: [], statuses: {} }
    : rawRuntime;
  return {
    revision: payload.revision ? String(payload.revision) : '',
    stamp: snapshotStamp(payload),
    tick: snapshotTick(payload),
    session: context && context.bootId ? String(context.bootId) : '',
    context,
    plugins,
    runtime,
    hijacks: payload.hijacks && typeof payload.hijacks === 'object' ? payload.hijacks : null
  };
}

export function parseSnapshotMessage(raw) {
  if (typeof raw !== 'string' || raw.indexOf(SNAPSHOT_PREFIX) !== 0) return null;
  try { return normalizeSnapshot(JSON.parse(raw.slice(SNAPSHOT_PREFIX.length))); } catch (e) { return null; }
}

export function createSnapshotGate() {
  let lastRevision = '';
  let lastStamp = 0;
  let lastTick = 0;
  let lastSession = '';
  let loadSeq = 0;
  const seenSessions = new Set();

  function compareOrder(snapshot) {
    const stamp = Number(snapshot.stamp) || 0;
    const tick = Number(snapshot.tick) || 0;
    if (tick !== lastTick) return tick > lastTick ? 1 : -1;
    if (stamp !== lastStamp) return stamp > lastStamp ? 1 : -1;
    return 0;
  }

  return {
    // 每次 /api/snapshot 拉取领一个递增令牌；只有最新一次拉取的响应可以应用，
    // 先发后至的并发 load 响应（以及它们的错误/loading）一律丢弃。
    beginLoad() { loadSeq += 1; return loadSeq; },
    isLatestLoad(token) { return token === loadSeq; },
    shouldApply(snapshot) {
      if (!snapshot) return false;
      const rev = snapshot.revision || '';
      const stamp = Number(snapshot.stamp) || 0;
      const tick = Number(snapshot.tick) || 0;
      const session = snapshot.session || '';
      // host 重启（bootId 变化）：旧序号不再可比，重置排序并接受新会话。
      // 已见过的旧 bootId 迟到快照一律拒绝，避免旧 host 的快照把新会话状态回退。
      if (session && lastSession && session !== lastSession) {
        if (seenSessions.has(session)) return false;
        lastSession = session; lastTick = tick; lastStamp = stamp;
        if (rev && rev === lastRevision) return false;
        lastRevision = rev;
        seenSessions.add(session);
        return true;
      }
      if (session) { lastSession = session; seenSessions.add(session); }
      const order = compareOrder(snapshot);
      // 生成时间早于已接受快照的旧快照一律拒绝（即使 revision 不同），避免状态回退。
      if (order < 0) return false;
      if (rev && rev === lastRevision) {
        // 同内容去重；仍推进排序，让更早生成的快照被拒绝。
        if (order > 0) { lastTick = tick; lastStamp = stamp; }
        return false;
      }
      if (order > 0) { lastTick = tick; lastStamp = stamp; }
      if (rev) lastRevision = rev;
      return true;
    },
    mark(revision) { if (revision) lastRevision = String(revision); },
    get revision() { return lastRevision; },
    get stamp() { return lastStamp; },
    get tick() { return lastTick; }
  };
}
