import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Button, Card, Modal, Space, Spin, Table, Tag } from '@arco-design/web-react';
import { apiGet, apiPost } from './api.js';

const OVERVIEW_URL = '/api/open-orpheus/overview';
const ACTION_URL = '/api/open-orpheus/action';
const POLL_MS = 5000;

const PATH_LABEL = {
  dataDir: '数据目录',
  adapterDir: '适配器目录',
  userPluginsDir: '用户插件目录',
  resultsFile: '结果文件',
  guardFile: '版本守卫文件',
  metadataFile: '适配器元数据',
  logFile: '日志文件'
};
const PATH_ORDER = ['dataDir', 'adapterDir', 'userPluginsDir', 'resultsFile', 'guardFile', 'metadataFile', 'logFile'];

const SCOPE_LABEL = {
  guard: '环境守卫',
  runtime: '运行时',
  preload: '预加载',
  source: '源码',
  onLoad: 'onLoad',
  onAllLoaded: 'onAllLoaded'
};

const CAPABILITY_LABEL = [
  ['pluginList', '插件列表'],
  ['pluginConfig', '插件配置'],
  ['pluginToggle', '启用/停用'],
  ['pluginInstall', '安装/卸载'],
  ['market', '插件市场'],
  ['reload', '重载/注入']
];

const REASON_HINT = {
  'data-dir-missing': '请确认已安装并至少启动过一次 Open Orpheus；如使用自定义数据目录，请设置 OPEN_ORPHEUS_CUSTOM_DATA_DIR。',
  'adapter-not-installed': '尚未安装 ExtraNCM OpenOrpheus 适配器。请按下方步骤在 Open Orpheus Plugin Manager 中安装并启用。',
  'adapter-results-missing': '适配器已安装，但还没有 alpha-results.json。请在 Plugin Manager 中启用适配器，等待主页面完成注入。',
  'provider-not-configured': '当前管理器没有配置 Open Orpheus 宿主提供器，请确认后端版本。'
};

const CONTROL_REASON = {
  ok: '控制通道正常',
  'no-control-file': '未发现适配器控制通道 control.json（适配器可能未运行或尚未启用控制通道）',
  'control-timeout': '控制通道无响应（超时）',
  'control-unreachable': '无法连接控制通道（适配器可能未运行或已退出）',
  'control-invalid-response': '控制通道返回了无效响应'
};

function arr(value) {
  return Array.isArray(value) ? value : [];
}

function str(value) {
  return value === null || value === undefined ? '' : String(value);
}

function countOr(value, fallback) {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function actionErrorText(value) {
  if (!value || typeof value !== 'object') return '操作失败';
  return str(value.error) || str(value.message) || '操作失败';
}

function errorMessage(entry) {
  if (entry === null || entry === undefined) return '';
  if (typeof entry === 'string') return entry;
  if (typeof entry === 'object') {
    if (entry.message !== undefined && entry.message !== null && entry.message !== '') return String(entry.message);
    if (entry.error !== undefined && entry.error !== null && entry.error !== '') return String(entry.error);
    try { return JSON.stringify(entry); } catch (e) { return String(entry); }
  }
  return String(entry);
}

function fmtTime(value) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleString('zh-CN', { hour12: false });
}

function fmtClock(ms) {
  if (!ms) return '';
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('zh-CN', { hour12: false });
}

function collectErrors(injection, plugins) {
  const inj = injection || {};
  const out = [];
  const seen = new Set();
  const push = (entry, fallbackScope, fallbackSlug) => {
    let scope = fallbackScope || '';
    let slug = fallbackSlug || '';
    let message = '';
    if (typeof entry === 'string') {
      message = entry;
    } else if (entry && typeof entry === 'object') {
      scope = str(entry.scope || entry.kind) || scope;
      slug = str(entry.slug) || slug;
      message = errorMessage(entry);
    } else if (entry !== null && entry !== undefined) {
      message = String(entry);
    }
    message = message.trim();
    if (!message) return;
    const key = JSON.stringify([scope, slug, message]);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ scope: scope, slug: slug, message: message });
  };
  arr(inj.errors).forEach((entry) => push(entry));
  arr(inj.runtimeErrors).forEach((entry) => push(entry, 'runtime'));
  arr(inj.preloadErrors).forEach((entry) => push(entry, 'preload'));
  arr(inj.sourceErrors).forEach((entry) => push(entry, 'source'));
  arr(plugins).forEach((plugin) => {
    arr(plugin && plugin.errors).forEach((entry) => {
      const kind = entry && typeof entry === 'object' ? (entry.kind || entry.scope) : '';
      push(entry, str(kind) || '', plugin && plugin.slug);
    });
  });
  return out;
}

const PLUGIN_COLUMNS = [
  {
    title: '插件',
    dataIndex: 'name',
    align: 'left',
    render: (_, record) => (
      <div>
        <div style={{ color: '#e8e8ea' }}>{str(record.name) || str(record.slug) || '（未命名）'}</div>
        <div className="ncm-muted" style={{ marginTop: 2, wordBreak: 'break-all' }}>{str(record.slug) || '—'}</div>
      </div>
    )
  },
  {
    title: '版本',
    dataIndex: 'version',
    width: 130,
    align: 'left',
    render: (value) => str(value) || '—'
  },
  {
    title: '状态',
    dataIndex: 'loaded',
    width: 110,
    align: 'left',
    render: (_, record) => {
      if (record.disabled) return <Tag color="orange">已禁用</Tag>;
      return (
        <div>
          {record.loaded ? <Tag color="green">已加载</Tag> : <Tag color="red">失败</Tag>}
          {record.sourceEvaluated === false ? <div className="ncm-muted" style={{ marginTop: 4 }}>源码未求值</div> : null}
        </div>
      );
    }
  },
  {
    title: '首个错误',
    dataIndex: 'errors',
    align: 'left',
    render: (_, record) => {
      const list = arr(record.errors);
      if (!list.length) return <span className="ncm-muted">—</span>;
      const first = list[0];
      const kind = first && typeof first === 'object' ? str(first.kind) : '';
      return (
        <div>
          {kind ? <span className="ncm-muted">[{kind}] </span> : null}
          <span style={{ color: '#f59e0b', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{errorMessage(first) || '（无错误文本）'}</span>
          {list.length > 1 ? <div className="ncm-muted" style={{ marginTop: 4 }}>另有 {list.length - 1} 条错误，见下方错误详情</div> : null}
        </div>
      );
    }
  }
];

function KeyValue({ label, children }) {
  return (
    <div className="ncm-detail-row">
      <span className="ncm-detail-label" style={{ width: 120 }}>{label}</span>
      <span className="ncm-detail-value" style={{ flex: 1, minWidth: 0 }}>{children}</span>
    </div>
  );
}

export default function OpenOrpheusHostView({ notify }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastSuccessAt, setLastSuccessAt] = useState(0);
  const [reloading, setReloading] = useState(false);
  const [toggleBusy, setToggleBusy] = useState({});
  const [confirmState, setConfirmState] = useState(null);
  const seqRef = useRef(0);
  const reloadingRef = useRef(false);
  const timersRef = useRef([]);
  const notifyRef = useRef(notify);
  notifyRef.current = notify;

  const load = useCallback(async (manual) => {
    const seq = ++seqRef.current;
    setLoading(true);
    if (manual) setRefreshing(true);
    try {
      const response = await apiGet(OVERVIEW_URL);
      if (seq !== seqRef.current) return;
      if (!response || typeof response !== 'object') throw new Error('宿主返回了无法识别的响应');
      if (response.ok === false) throw new Error(str(response.message) || str(response.error) || '宿主返回失败');
      setData(response);
      setError('');
      setLastSuccessAt(Date.now());
      if (manual && notifyRef.current) notifyRef.current.success('Open Orpheus 宿主状态已刷新');
    } catch (e) {
      if (seq !== seqRef.current) return;
      const message = str(e && e.message) || '未知错误';
      setError(message);
      if (manual && notifyRef.current) notifyRef.current.error('刷新 Open Orpheus 宿主状态失败：' + message);
    } finally {
      if (seq === seqRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    load(false);
    const timer = setInterval(() => { load(false); }, POLL_MS);
    return () => {
      clearInterval(timer);
      seqRef.current += 1;
      timersRef.current.forEach((id) => clearTimeout(id));
      timersRef.current = [];
    };
  }, [load]);

  const scheduleRefresh = (delays) => {
    arr(delays).forEach((delay) => {
      const id = setTimeout(() => {
        timersRef.current = timersRef.current.filter((x) => x !== id);
        load(false);
      }, delay);
      timersRef.current.push(id);
    });
  };

  const host = data && data.host && typeof data.host === 'object' ? data.host : {};
  const hostName = str(host.name) || 'Open Orpheus';
  const available = !!(data && data.available === true);
  const adapter = data && data.adapter && typeof data.adapter === 'object' ? data.adapter : {};
  const environment = data && data.environment && typeof data.environment === 'object' ? data.environment : {};
  const injection = data && data.injection && typeof data.injection === 'object' ? data.injection : {};
  const plugins = arr(data && data.plugins);
  const pluginFiles = arr(data && data.pluginFiles);
  const logTail = arr(data && data.logTail);
  const paths = data && data.paths && typeof data.paths === 'object' ? data.paths : {};
  const errors = collectErrors(injection, plugins);
  const errorCount = countOr(injection.errorCount, errors.length);
  const loaded = arr(injection.loaded);
  const loadOrder = arr(injection.loadOrder);
  const loadedCount = countOr(injection.loadedCount, plugins.filter((p) => p && p.loaded).length);
  const pluginCount = countOr(injection.pluginCount, plugins.length);
  const guardOk = environment.guardOk;
  const guardText = guardOk === true ? '通过' : guardOk === false ? '未通过' : '无守卫记录';
  const guardColor = guardOk === true ? 'green' : guardOk === false ? 'red' : 'gray';
  const guardErrors = arr(environment.guardErrors);
  const capabilities = host.capabilities && typeof host.capabilities === 'object' ? host.capabilities : {};
  const reason = str(data && data.reason);
  const message = str(data && data.message);
  const reasonHint = REASON_HINT[reason] || '';
  const unavailableMessage = message || reasonHint || 'Open Orpheus 宿主当前不可用。';
  const pathKeys = PATH_ORDER.filter((key) => str(paths[key])).concat(Object.keys(paths).filter((key) => PATH_ORDER.indexOf(key) < 0 && str(paths[key])));

  const controlled = str(host.mode) === 'controlled';
  const control = data && data.control && typeof data.control === 'object' ? data.control : null;
  const controlAvailable = !!(control && control.available === true);
  const controlState = control && control.state && typeof control.state === 'object' ? control.state : null;
  const controlReason = control ? str(control.reason) : '';
  const controlReasonText = CONTROL_REASON[controlReason] || controlReason || '未知原因';
  const pageStateText = controlState ? (controlState.injected ? '主页面已注入' : (controlState.active ? '等待注入' : '未激活')) : '状态未知';
  const disabledSlugs = arr(injection.disabled);
  const disabledList = disabledSlugs.length ? disabledSlugs : plugins.filter((p) => p && p.disabled).map((p) => str(p.slug));
  const disabledCount = disabledList.length;
  const toggleBusyAny = Object.keys(toggleBusy).length > 0;
  const actionsBusy = reloading || toggleBusyAny;

  const reloadMainPage = async () => {
    if (reloadingRef.current) return;
    reloadingRef.current = true;
    setReloading(true);
    try {
      const r = await apiPost(ACTION_URL, { action: 'reload' });
      if (!r || r.ok !== true) throw new Error(actionErrorText(r));
      if (r.result && r.result.ok === false) throw new Error(actionErrorText(r.result));
      if (notifyRef.current) notifyRef.current.success('已请求重载 Open Orpheus 主页面');
      scheduleRefresh([1000, 3000]);
    } catch (e) {
      if (notifyRef.current) notifyRef.current.error('重载 Open Orpheus 主页面失败：' + (str(e && e.message) || '未知错误'));
    } finally {
      reloadingRef.current = false;
      setReloading(false);
    }
  };

  const togglePlugin = async (slug, name, enabled) => {
    if (!slug) return;
    setToggleBusy((prev) => Object.assign({}, prev, { [slug]: true }));
    try {
      const r = await apiPost(ACTION_URL, { action: 'set-plugin-enabled', slug: slug, enabled: !!enabled });
      if (!r || r.ok !== true) throw new Error(actionErrorText(r));
      if (r.result && r.result.ok === false) throw new Error(actionErrorText(r.result));
      if (notifyRef.current) notifyRef.current.success((enabled ? '已请求启用 ' : '已请求禁用 ') + (str(name) || slug) + '，Open Orpheus 主页面将重载');
      scheduleRefresh([1000, 3000]);
    } catch (e) {
      if (notifyRef.current) notifyRef.current.error((enabled ? '启用插件失败：' : '禁用插件失败：') + (str(e && e.message) || '未知错误'));
    } finally {
      setToggleBusy((prev) => {
        const next = Object.assign({}, prev);
        delete next[slug];
        return next;
      });
    }
  };

  const confirmReload = () => {
    setConfirmState({ kind: 'reload' });
  };

  const confirmTogglePlugin = (record) => {
    const slug = str(record && record.slug);
    if (!slug) return;
    setConfirmState({ kind: 'toggle', slug: slug, name: str(record.name) || slug, enabled: !!record.disabled });
  };

  const handleConfirmOk = async () => {
    const pending = confirmState;
    if (!pending) return;
    if (pending.kind === 'reload') await reloadMainPage();
    else if (pending.kind === 'toggle') await togglePlugin(pending.slug, pending.name, pending.enabled);
    setConfirmState(null);
  };

  const pluginColumns = PLUGIN_COLUMNS.slice();
  if (capabilities.pluginToggle === true) {
    pluginColumns.push({
      title: '操作',
      dataIndex: 'disabled',
      width: 96,
      align: 'left',
      render: (_, record) => {
        const slug = str(record && record.slug);
        const enabling = !!(record && record.disabled);
        const busy = !!toggleBusy[slug];
        return (
          <Button
            size="mini"
            loading={busy}
            disabled={actionsBusy || !slug}
            onClick={() => confirmTogglePlugin(record)}
          >
            {enabling ? '启用' : '禁用'}
          </Button>
        );
      }
    });
  }

  const hostModeText = controlled ? '基础控制（实验）' : '只读';
  const hostNote = str(host.note) || (controlled
    ? '基础控制（实验）：可重载主页面、启用/停用 v1 插件；配置编辑、安装与市场仍不支持。'
    : '只读接入：读取 Open Orpheus 适配器最近一次注入快照。');

  const banner = (
    <div className="ncm-oo-banner">
      <div style={{ minWidth: 0 }}>
        <div className="ncm-oo-banner-title">宿主：{hostName} · {hostModeText}</div>
        <div className="ncm-muted" style={{ marginTop: 6, lineHeight: 1.6 }}>
          {hostNote}
        </div>
      </div>
      <Space size={10} align="center" wrap>
        <span className="ncm-muted">{lastSuccessAt ? '每 5 秒自动刷新 · 上次读取 ' + fmtClock(lastSuccessAt) : '每 5 秒自动刷新'}</span>
        <Button onClick={() => load(true)} loading={refreshing}>刷新</Button>
        {capabilities.reload === true ? (
          <Button status="warning" onClick={confirmReload} loading={reloading} disabled={actionsBusy}>重载主页面</Button>
        ) : null}
      </Space>
    </div>
  );

  const readOnlyNotice = (
    <Alert
      type={controlled ? 'warning' : 'info'}
      content={(
        <div style={{ lineHeight: 1.7 }}>
          <div style={{ fontWeight: 600 }}>
            {controlled ? '基础控制（实验）· 操作经由适配器控制通道执行' : '只读接入 · 本页只展示适配器最近一次注入快照'}
          </div>
          <div>
            {controlled
              ? '基础控制（实验）：可重载主页面、启用/停用 v1 插件；配置编辑、安装/卸载、市场仍不支持。BetterNCM 插件配置仍在 BNM 浮窗。'
              : '不提供插件启用/停用、配置编辑、安装/卸载或插件市场，也没有重载/注入操作。BetterNCM 插件配置仍请在客户端内通过 BNM 浮窗打开。'}
          </div>
          {available ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {CAPABILITY_LABEL.map(([key, label]) => {
                const on = capabilities[key] === true;
                return <Tag key={key} color={on ? 'green' : 'gray'}>{label} · {on ? '支持' : '不支持'}</Tag>;
              })}
            </div>
          ) : null}
        </div>
      )}
    />
  );

  const controlCard = controlAvailable ? (
    <Card title={'控制通道：在线 · ' + pageStateText} extra={<Tag color="green">实时</Tag>}>
      <div className="ncm-detail-grid">
        <KeyValue label="主页面状态">
          {controlState ? (
            <>
              <Tag color={controlState.injected ? 'green' : (controlState.active ? 'orange' : 'gray')}>{pageStateText}</Tag>
              {controlState.mainPageLoading === true ? <span className="ncm-muted"> · 页面加载中</span> : null}
              <span className="ncm-muted"> · tick {countOr(controlState.tickCount, 0)}</span>
              {controlState.active ? null : <span className="ncm-muted"> · 适配器未激活</span>}
            </>
          ) : <span className="ncm-muted">控制通道在线，但未返回实时状态。</span>}
        </KeyValue>
        <KeyValue label="主页面地址">
          {controlState && controlState.mainPageUrl ? (
            <span style={{ fontFamily: 'Consolas, "Cascadia Mono", monospace' }}>{String(controlState.mainPageUrl)}</span>
          ) : <span className="ncm-muted">—</span>}
        </KeyValue>
        <KeyValue label="激活时间">{controlState && controlState.activatedAt ? fmtTime(controlState.activatedAt) : <span className="ncm-muted">—</span>}</KeyValue>
        <KeyValue label="通道启动时间">{control.startedAt ? fmtTime(control.startedAt) : <span className="ncm-muted">—</span>}</KeyValue>
        <KeyValue label="PID">{control.pid === null || control.pid === undefined ? <span className="ncm-muted">—</span> : String(control.pid)}</KeyValue>
        {control.adapterId ? <KeyValue label="控制适配器">{String(control.adapterId)}</KeyValue> : null}
      </div>
    </Card>
  ) : null;

  const controlOfflineLine = control && !controlAvailable ? (
    <div className="ncm-muted" style={{ lineHeight: 1.7 }}>
      控制通道：离线 · {controlReasonText}{controlReason ? '（' + controlReason + '）' : ''}。当前仅显示只读快照，重载主页面与启用/停用插件不可用。
    </div>
  ) : null;

  const stats = (
    <div className="ncm-oo-stats">
      <Card>
        <div className="ncm-muted">适配器版本</div>
        <div className="ncm-stat" style={{ marginTop: 4 }}>{str(adapter.version) || '—'}</div>
        <div className="ncm-muted" style={{ marginTop: 4 }}>{str(adapter.name) || 'ExtraNCM OpenOrpheus'} · {adapter.installed ? '已安装' : '未安装'}</div>
      </Card>
      <Card>
        <div className="ncm-muted">环境守卫</div>
        <div style={{ marginTop: 6 }}><Tag color={guardColor}>{guardText}</Tag></div>
        <div className="ncm-muted" style={{ marginTop: 8 }}>宿主 {str(environment.hostVersion) || '—'} · Electron {str(environment.electronVersion) || '—'}</div>
        <div className="ncm-muted">客户端 {str(environment.clientVersion) || '—'}</div>
      </Card>
      <Card>
        <div className="ncm-muted">最近注入时间</div>
        <div className="ncm-stat" style={{ marginTop: 4, fontSize: 16 }}>{injection.at ? fmtTime(injection.at) : '尚未注入'}</div>
        <div className="ncm-muted" style={{ marginTop: 4 }}>结果文件时间：{fmtTime(injection.resultMtime)}</div>
      </Card>
      <Card>
        <div className="ncm-muted">已加载插件</div>
        <div className="ncm-stat" style={{ marginTop: 4 }}>{loadedCount} <span style={{ fontSize: 14, color: '#9aa0a6' }}>/ {pluginCount}</span></div>
        <div className="ncm-muted" style={{ marginTop: 4 }}>已加载 / 快照内插件总数</div>
        {disabledCount > 0 ? <div className="ncm-muted">已禁用 {disabledCount}</div> : null}
      </Card>
      <Card>
        <div className="ncm-muted">错误数</div>
        <div className="ncm-stat" style={{ marginTop: 4, color: errorCount > 0 ? '#f53f3f' : undefined }}>{errorCount}</div>
        <div className="ncm-muted" style={{ marginTop: 4 }}>{errorCount > 0 ? '详见下方错误详情' : '未报告错误'}</div>
      </Card>
    </div>
  );

  const adapterEnvironmentCard = (
    <Card title="适配器与环境守卫">
      <div className="ncm-detail-grid">
        <KeyValue label="适配器">
          <span>{str(adapter.name) || 'ExtraNCM OpenOrpheus'}</span>
          <span className="ncm-muted"> · {str(adapter.id) || 'com.wmrasw.extrancm-openorpheus'}</span>
          <Tag color={adapter.installed ? 'green' : 'orange'} style={{ marginLeft: 8 }}>{adapter.installed ? '已安装' : '未安装'}</Tag>
        </KeyValue>
        <KeyValue label="适配器版本">{str(adapter.version) || '—'}</KeyValue>
        <KeyValue label="环境守卫">
          <Tag color={guardColor}>{guardText}</Tag>
          {guardErrors.length ? (
            <ul style={{ margin: '6px 0 0', paddingLeft: 18, lineHeight: 1.7, color: '#f59e0b' }}>
              {guardErrors.map((item, idx) => <li key={idx}>{errorMessage(item)}</li>)}
            </ul>
          ) : null}
        </KeyValue>
        <KeyValue label="宿主版本">{str(environment.hostVersion) || '—'}</KeyValue>
        <KeyValue label="Electron 版本">{str(environment.electronVersion) || '—'}</KeyValue>
        <KeyValue label="客户端版本">{str(environment.clientVersion) || '—'}</KeyValue>
      </div>
    </Card>
  );

  const injectionCard = (
    <Card title="最近注入快照">
      <div className="ncm-detail-grid">
        <KeyValue label="最近注入时间">{injection.at ? fmtTime(injection.at) : '尚未注入'}</KeyValue>
        <KeyValue label="结果文件时间">{fmtTime(injection.resultMtime)}</KeyValue>
        <KeyValue label="已加载插件">{loadedCount} / {pluginCount}</KeyValue>
        <KeyValue label="已加载列表">
          {loaded.length ? (
            <Space size={[6, 6]} wrap>{loaded.map((slug, idx) => <Tag key={String(slug) + ':' + idx} color="green">{String(slug)}</Tag>)}</Space>
          ) : <span className="ncm-muted">无</span>}
        </KeyValue>
        <KeyValue label="已禁用列表">
          {disabledList.length ? (
            <Space size={[6, 6]} wrap>{disabledList.map((slug, idx) => <Tag key={String(slug) + ':' + idx} color="orange">{String(slug)}</Tag>)}</Space>
          ) : <span className="ncm-muted">无</span>}
        </KeyValue>
        <KeyValue label="加载顺序">
          {loadOrder.length ? loadOrder.join(' → ') : <span className="ncm-muted">无</span>}
        </KeyValue>
        <KeyValue label="快照生成时间">{fmtTime(data && data.generatedAt)}</KeyValue>
      </div>
    </Card>
  );

  const pluginsCard = (
    <Card title={'插件（已加载 ' + loadedCount + ' / 共 ' + pluginCount + (disabledCount > 0 ? ' · 已禁用 ' + disabledCount : '') + '）'}>
      {plugins.length ? (
        <Table
          rowKey={(record, index) => (str(record && record.slug) || 'plugin') + ':' + index}
          columns={pluginColumns}
          data={plugins}
          pagination={false}
          scroll={{ x: 820 }}
        />
      ) : (
        <div className="ncm-muted" style={{ padding: '12px 0' }}>快照中没有插件记录。</div>
      )}
    </Card>
  );

  const errorsCard = errorCount > 0 || errors.length ? (
    <Card title={'错误详情（' + errors.length + '）'}>
      {errors.length ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {errors.map((entry, idx) => (
            <div className="ncm-oo-err" key={idx}>
              <Space size={6} wrap>
                <Tag color="red">{SCOPE_LABEL[entry.scope] || entry.scope || '错误'}</Tag>
                {entry.slug ? <Tag color="orange">{entry.slug}</Tag> : null}
              </Space>
              <div style={{ marginTop: 6, color: '#f59e0b', fontSize: 13, lineHeight: 1.6, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{entry.message}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="ncm-muted">快照报告了 {errorCount} 条错误，但没有提供错误明细。</div>
      )}
    </Card>
  ) : null;

  const pluginFilesCard = pluginFiles.length ? (
    <Card title={'插件文件（' + pluginFiles.length + '）'}>
      <Space wrap size={[8, 8]}>
        {pluginFiles.map((file, idx) => <Tag key={String(file) + ':' + idx} color="arcoblue">{String(file)}</Tag>)}
      </Space>
    </Card>
  ) : available ? (
    <Card title="插件文件（0）"><span className="ncm-muted">用户插件目录中没有 .plugin 文件。</span></Card>
  ) : null;

  const pathsCard = pathKeys.length ? (
    <Card title="路径">
      <div className="ncm-detail-grid">
        {pathKeys.map((key) => (
          <KeyValue key={key} label={PATH_LABEL[key] || key}>
            <span style={{ fontFamily: 'Consolas, "Cascadia Mono", monospace' }}>{str(paths[key])}</span>
          </KeyValue>
        ))}
      </div>
    </Card>
  ) : null;

  const logTailCard = logTail.length ? (
    <Card title="日志尾部">
      <details>
        <summary style={{ cursor: 'pointer', color: '#9aa0a6', fontSize: 12 }}>展开最近 {logTail.length} 行日志</summary>
        <pre className="ncm-oo-pre" style={{ marginTop: 10 }}>{logTail.join('\n')}</pre>
      </details>
    </Card>
  ) : available ? (
    <Card title="日志尾部"><span className="ncm-muted">暂无日志尾部（日志文件不存在或为空）。</span></Card>
  ) : null;

  const availableContent = (
    <>
      {stats}
      {adapterEnvironmentCard}
      {injectionCard}
      {pluginsCard}
      {errorsCard}
      {pluginFilesCard}
      {pathsCard}
      {logTailCard}
    </>
  );

  const unavailableContent = (
    <>
      <Card>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 16, fontWeight: 600, color: '#e8e8ea' }}>尚未接入 Open Orpheus 宿主</span>
          <Tag color="orange">未就绪</Tag>
          {reason ? <span className="ncm-muted">原因：{reason}</span> : null}
        </div>
        <div style={{ marginTop: 10, lineHeight: 1.7, color: '#e8e8ea' }}>{unavailableMessage}</div>
        {message && reasonHint ? <div className="ncm-muted" style={{ marginTop: 4, lineHeight: 1.7 }}>{reasonHint}</div> : null}
        <div className="ncm-detail-grid" style={{ marginTop: 14 }}>
          <KeyValue label="适配器">
            <span>{str(adapter.name) || 'ExtraNCM OpenOrpheus'}</span>
            <span className="ncm-muted"> · {str(adapter.id) || 'com.wmrasw.extrancm-openorpheus'}</span>
            <Tag color={adapter.installed ? 'green' : 'orange'} style={{ marginLeft: 8 }}>{adapter.installed ? '已安装' : '未安装'}</Tag>
          </KeyValue>
          <KeyValue label="适配器版本">{str(adapter.version) || '—'}</KeyValue>
          <KeyValue label="快照生成时间">{fmtTime(data && data.generatedAt)}</KeyValue>
        </div>
        <div style={{ marginTop: 16 }}>
          <div style={{ color: '#e8e8ea', fontSize: 14, fontWeight: 600, marginBottom: 2 }}>如何接入 Open Orpheus 宿主</div>
          <ol className="ncm-oo-usage">
            <li>按 ExtraNCM-OpenOrpheus Release 的安装说明把 zip 解压到 Open Orpheus 插件目录，完整退出并重启 Open Orpheus；在 <b>Plugin Manager</b>（托盘菜单「管理 Open Orpheus」→「插件管理器」）启用 <b>ExtraNCM OpenOrpheus</b> 适配器。</li>
            <li>进入适配器配置页（Plugin Manager 中 ExtraNCM OpenOrpheus 的「插件详情与配置」→「配置」），查看环境守卫与六插件注入快照是否正常。</li>
            <li>完整退出并重启 Open Orpheus，等待适配器注入主页面并写出 alpha-results.json。</li>
            <li>回到本页，点击上方的「刷新」查看最新快照；适配器在 Open Orpheus 中运行后，控制通道会自动上线。</li>
          </ol>
          <div className="ncm-muted" style={{ marginTop: 6 }}>控制通道（重载主页面、启用/停用 v1 插件）由适配器在 Open Orpheus 中运行时自动提供；未连接时仍可查看只读快照。本页不会安装插件，也不会修改配置。</div>
        </div>
      </Card>
      {pluginFilesCard}
      {pathsCard}
      {logTailCard}
    </>
  );

  const confirmBusy = !!confirmState && (confirmState.kind === 'reload' ? reloading : !!toggleBusy[confirmState.slug]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {banner}
      {error && data ? (
        <Alert
          type="warning"
          content={(
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <span>刷新失败：{error}（当前显示的是上次成功读取的快照，每 5 秒会自动重试）</span>
              <Button size="mini" onClick={() => load(true)} loading={refreshing}>重试</Button>
            </div>
          )}
        />
      ) : null}
      {!data && error ? (
        <Card>
          <Alert
            type="error"
            content={(
              <div>
                <div style={{ fontSize: 14, fontWeight: 600 }}>读取 Open Orpheus 宿主状态失败</div>
                <div style={{ marginTop: 4, lineHeight: 1.7 }}>{error}</div>
                <div style={{ marginTop: 4 }}>请确认 ExtraNCM 管理器 host 正在运行；若接口不存在，请更新到包含 Open Orpheus 宿主接入的管理器版本。</div>
              </div>
            )}
          />
          <div style={{ marginTop: 12 }}>
            <Button type="primary" onClick={() => load(true)} loading={refreshing}>重试</Button>
          </div>
        </Card>
      ) : null}
      {!data && !error && loading ? (
        <Card>
          <div style={{ padding: '28px 0', textAlign: 'center' }}>
            <Spin />
            <div className="ncm-muted" style={{ marginTop: 10 }}>正在读取 Open Orpheus 宿主状态…</div>
          </div>
        </Card>
      ) : null}
      {data ? (
        <>
          {readOnlyNotice}
          {controlCard}
          {available ? controlOfflineLine : null}
          {available ? availableContent : unavailableContent}
        </>
      ) : null}
      <Modal
        title={confirmState ? (confirmState.kind === 'reload' ? '重载 Open Orpheus 主页面' : (confirmState.enabled ? '启用插件' : '禁用插件')) : ''}
        visible={!!confirmState}
        onOk={handleConfirmOk}
        onCancel={() => { if (!confirmBusy) setConfirmState(null); }}
        okText={confirmState ? (confirmState.kind === 'reload' ? '重载' : (confirmState.enabled ? '启用' : '禁用')) : '确定'}
        cancelText="取消"
        confirmLoading={confirmBusy}
        escToExit={!confirmBusy}
        maskClosable={!confirmBusy}
      >
        {confirmState ? (
          <div style={{ lineHeight: 1.8 }}>
            {confirmState.kind === 'reload'
              ? '将重载 Open Orpheus 主页面并重新注入已启用的 v1 插件，页面会短暂刷新。继续？'
              : '将' + (confirmState.enabled ? '启用 ' : '禁用 ') + confirmState.name + ' 并重载 Open Orpheus 主页面。继续？'}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
