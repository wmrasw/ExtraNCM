// 管理器主状态同步：宿主快照推送与页面 /api/snapshot 拉取共用同一份 payload 解析与 revision 去重。

export const SNAPSHOT_PREFIX = 'snapshot:';

export function normalizeSnapshot(payload) {
  if (!payload || typeof payload !== 'object' || payload.ok === false) return null;
  const rawPlugins = payload.plugins && typeof payload.plugins === 'object' ? payload.plugins : null;
  const plugins = rawPlugins && Array.isArray(rawPlugins.plugins) ? rawPlugins.plugins : null;
  const runtime = rawPlugins
    ? (rawPlugins.runtime && typeof rawPlugins.runtime === 'object' ? rawPlugins.runtime : { loaded: [], statuses: {} })
    : null;
  return {
    revision: payload.revision ? String(payload.revision) : '',
    context: payload.context && typeof payload.context === 'object' ? payload.context : null,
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
  return {
    shouldApply(snapshot) {
      if (!snapshot) return false;
      const rev = snapshot.revision || '';
      if (rev && rev === lastRevision) return false;
      if (rev) lastRevision = rev;
      return true;
    },
    mark(revision) { if (revision) lastRevision = String(revision); },
    get revision() { return lastRevision; }
  };
}
