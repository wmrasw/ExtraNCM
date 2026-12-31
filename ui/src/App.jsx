import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Button, Card, Checkbox, DatePicker, Drawer, Grid, Input, InputNumber, Layout, Menu, Message, Modal, Notification, Progress, Select, Slider, Space, Spin, Switch, Table, Tabs, Tag, Typography } from '@arco-design/web-react';
import { apiGet, apiPost, apiPostBinary } from './api.js';
import { configFieldKind, validateConfigFields, isConfigDirty, isConfigNoticeField, isConfigSecretField, isConfigFieldVisible, toColorPickerValue } from './config-validate.js';
import { BOOT_MASK_DEFAULTS, normalizeBootMaskSettings, bootMaskImageCss, isLocalBootMaskImagePath } from './boot-mask-settings.js';
import { parseSnapshotMessage, normalizeSnapshot, createSnapshotGate, applyPendingPluginToggles } from './state-sync.js';
import FontFamilySelect from './FontFamilySelect.jsx';
import { describeOrpheusStatus } from './orpheus-status.js';
import { compareVersions as compareSemverVersions } from '../../src/shared/semver.mjs';

const { Row, Col } = Grid;
const { Text } = Typography;
const Sider = Layout.Sider;
const TabPane = Tabs.TabPane;

const TYPE_LABEL = { extension: '扩展', theme: '主题', dependency: '依赖', library: '库' };
const VIEW_TITLE = { plugins: '插件', config: '配置', market: '市场', updates: '更新', diagnostics: '诊断', orpheus: '兼容层', settings: '设置', about: '关于' };
const ORPHEUS_ADAPTER_RESTART_HINT = '请完全退出并重新启动 Open Orpheus；首次安装还需在 Manage Open Orpheus → Plugin Manager 中启用 ExtraNCM OpenOrpheus。';
const ORPHEUS_LATEST_AUTO_CHECK_MS = 10 * 60 * 1000;
const ABOUT_UPDATE_AUTO_CHECK_MS = 10 * 60 * 1000;
const PERM_INFO = {
  'files': { title: '读写插件数据目录', scope: '仅允许访问 plugin-data/<slug>/' },
  'net.fetch': { title: '访问外网 API', scope: '仅允许 HTTPS 公网请求，受大小与超时限制' },
  'local.net': { title: '访问本机 / 局域网服务', scope: '声明后可用 ctx.local.fetch 访问 localhost、局域网 IP 与本机域名（HTTP/HTTPS）；不做逐主机白名单，请确认插件可信' },
  'secrets': { title: '读写密钥存储', scope: '只允许读写本插件的密钥命名空间' },
  'helper.overlay': { title: '使用伴生助手', scope: '桌面悬浮窗等客户端伴生能力' },
  'client.launch': { title: '申请客户端启动参数', scope: '仅白名单参数，由宿主启动客户端时应用；不接触进程/快捷方式' },
  'market.sources': { title: '添加插件源', scope: '只允许添加 HTTPS 源，带 owner 标记；禁用/卸载时自动移除' },
  'audio.fft': { title: '获取音频频谱', scope: '通过可选伴生助手捕获音频并返回 FFT bins；不读取客户端内部实现' },
  'audio.stream': { title: '获取处理后的音频流', scope: '通过可选伴生助手捕获处理后的 PCM 音频流（含原始音频，可被插件录音/转存用于自定义分析）；仅 ctx.audio.openStream 使用，授予前请确认插件可信' },
  'process.spawn': { title: '运行插件声明的外部程序', scope: '仅限 manifest.binaries 声明的包内文件；由宿主代启并负责生命周期清理' },
  'exec': { title: '执行任意系统命令', scope: '极高风险；运行时 API 待实现，安装时必须明确确认' },
  'client.hijack': { title: '修改客户端内部代码（Hijack）', scope: '极高风险：按客户端版本改写内部脚本；客户端更新后可能失效，安装前请确认来源可信' },
};
const declaredPermissions = (p) => ((p && p.permissions) || []).filter((x) => x !== 'storage');

function PermissionList({ permissions, added }) {
  const list = (permissions || []).filter((x) => x !== 'storage');
  if (!list.length) return null;
  const add = added || [];
  return (
    <div className="ncm-perm-prompt-list">
      {list.map((perm) => {
        const info = PERM_INFO[perm] || { title: perm, scope: '未识别的权限' };
        return (
          <div className="ncm-perm-prompt-row" key={perm}>
            <div className="ncm-perm-prompt-title">{info.title}{add.indexOf(perm) >= 0 ? <span className="ncm-perm-new">新增</span> : null}</div>
            <div className="ncm-muted">{perm} · {info.scope}</div>
          </div>
        );
      })}
    </div>
  );
}

function compatTag(p, runtime) {
  if (!p) return null;
  if (!p.ok) return <Tag color="red">包无效</Tag>;
  if (p.engineError) return <Tag color="orange">版本不满足</Tag>;
  if (p.nativePlugin) return <Tag color="orange">不支持（原生插件）</Tag>;
  if (p.ncm3Compatible === false) return <Tag color="orange">非 3.x</Tag>;
  if (p.ooCompat && p.ooCompat.ok === false) return <Tag color="orange">需更新兼容层</Tag>;
  if (p.disabled) return <Tag color="gray">已禁用</Tag>;
  const loaded = !!(runtime && (runtime.loaded || []).includes(p.slug));
  const st = runtime && runtime.statuses ? runtime.statuses[p.slug] : null;
  if (st && st.state === 'error') return <Tag color="red">加载失败</Tag>;
  if (loaded) return <Tag color="arcoblue">已加载</Tag>;
  return <Tag color="gray">未加载</Tag>;
}

function marketCompatibility(entry) {
  if (!entry) return { level: 'unknown', text: '未知' };
  if (entry.native) return { level: 'blocked', text: '原生插件（不支持）' };
  if (entry.ncm3Compatible === false) return { level: 'blocked', text: '非 3.x（不兼容）' };
  if (entry.ncm3Compatible !== true) return { level: 'legacy', text: '索引未声明 3.x' };
  return { level: 'ok', text: '3.x 兼容' };
}

function isV2MarketEntry(entry) {
  if (!entry) return false;
  return Number(entry.manifestVersion) === 2 || Number(entry.apiVersion) === 2 || Number(entry.manifest_version) === 2;
}

function formatDateTimeValue(v) {
  if (!v) return '-';
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString();
}

function announcementLevelColor(level) { return level === 'critical' ? 'red' : level === 'warning' ? 'orange' : 'arcoblue'; }
function announcementLevelLabel(level) { return level === 'critical' ? '重要' : level === 'warning' ? '提醒' : '公告'; }
function announcementInactiveLabel(reason) { return reason === 'scheduled' ? '尚未生效' : reason === 'version' ? '不适用当前版本' : '已过期'; }
function announcementUnseenActive(list) { return (Array.isArray(list) ? list : []).filter((a) => a && a.active && !a.seen); }
const ANNOUNCEMENT_HINT_ID = 'announcements-unread-hint';

function Placeholder({ title, desc }) {
  return (
    <Card style={{ marginTop: 16 }}>
      <div style={{ padding: '32px 8px', textAlign: 'center' }}>
        <div style={{ fontSize: 16, color: '#e8e8ea', marginBottom: 8 }}>{title}</div>
        <div className="ncm-muted">{desc}</div>
        <div style={{ marginTop: 16 }}><Tag color="gray">骨架</Tag></div>
      </div>
    </Card>
  );
}


function NativeDiagnosticsView({ notify, onOpenFolder }) {
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');
  const [loading, setLoading] = useState(false);
  const [logsState, setLogsState] = useState({ loading: false, text: '', error: '' });

  const openClientDevTools = async () => {
    try {
      const r = await apiPost('/api/app/show-console', { show: true });
      if (r && r.ok !== false) notify && notify.success('已请求打开客户端 DevTools');
      else notify && notify.error('打开失败：' + ((r && r.error) || '未知错误'));
    } catch (e) { notify && notify.error('打开失败：' + e.message); }
  };
  const exportDiagnostics = async () => {
    try {
      const r = await apiPost('/api/diagnostics/export', {});
      if (!r || !r.ok) throw new Error((r && r.error) || '导出失败');
      notify && notify.success('诊断已导出：' + ((r.result && r.result.path) || ''));
    } catch (e) { notify && notify.error('导出失败：' + e.message); }
  };
  const loadLogs = async () => {
    setLogsState({ loading: true, text: '', error: '' });
    try {
      const r = await apiGet('/api/logs/tail?lines=300');
      if (!r || !r.ok) throw new Error((r && r.error) || '读取失败');
      const lines = (r.result && r.result.lines) || [];
      setLogsState({ loading: false, text: lines.join('\n'), error: '' });
    } catch (e) { setLogsState({ loading: false, text: '', error: String((e && e.message) || e) }); }
  };
  const openLogsFolder = async () => {
    try {
      const r = await apiPost('/api/app/open-folder', { kind: 'logs' });
      if (!r || !r.ok) throw new Error((r && r.error) || '打开失败');
      notify && notify.success('已打开日志目录');
    } catch (e) { notify && notify.error('打开日志目录失败：' + e.message); }
  };

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const d = await apiGet('/api/diagnostics');
      setData(d);
      setErr('');
    } catch (e) {
      setErr(String((e && e.message) || e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const Info = ({ label, value }) => (
    <div className="ncm-row">
      <span className="ncm-k">{label}</span>
      <span className="ncm-v" style={{ wordBreak: 'break-all' }}>{value === null || value === undefined || value === '' ? '-' : value}</span>
    </div>
  );
  const Pre = ({ value }) => (
    <pre style={{ margin: 0, padding: 8, background: 'rgba(255,255,255,0.04)', borderRadius: 6, fontSize: 12, maxHeight: 160, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
      {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
    </pre>
  );

  if (err) return <Card title="诊断"><Alert type="error" content={err} /><div style={{ marginTop: 12 }}><Button onClick={load} loading={loading}>重试</Button></div></Card>;
  if (!data) return <Card title="诊断"><div className="ncm-muted">正在读取诊断信息…</div></Card>;

  const runtime = data.runtime || {};
  const client = data.client || {};
  const hijacks = data.hijacks || {};
  const plugins = data.plugins || {};
  const helper = data.helper || {};
  const clientMatrix = data.clientMatrix || {};
  const manager = data.manager || {};
  const hotkey = data.hotkey || {};
  const tags = (list) => (list && list.length ? list.map((x) => <Tag key={typeof x === 'string' ? x : JSON.stringify(x)} color="orange">{typeof x === 'string' ? x : (x.slug || JSON.stringify(x))}</Tag>) : <span className="ncm-muted">无</span>);

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card title="运行时" extra={<Space><span className="ncm-muted">每 5 秒自动刷新</span><Button onClick={openClientDevTools}>打开客户端 DevTools</Button><Button onClick={exportDiagnostics}>导出诊断</Button><Button onClick={load} loading={loading}>刷新</Button></Space>}>
        <Info label="框架版本" value={runtime.version} />
        <Info label="启动 ID" value={runtime.bootId} />
        <Info label="已运行" value={runtime.uptimeSeconds + ' 秒'} />
        <Info label="Host 端口" value={runtime.hostPort} />
        <Info label="Node / 平台" value={(runtime.node || '-') + ' / ' + (runtime.platform || '-')} />
        <Info label="安全模式" value={runtime.safeMode ? '开启' : '关闭'} />
        <Info label="上次睡眠唤醒" value={runtime.lastResumeAt ? new Date(runtime.lastResumeAt).toLocaleString() : '-'} />
      </Card>
      <Card title="运行日志" extra={<Space><Button onClick={openLogsFolder}>打开日志目录</Button><Button onClick={loadLogs} loading={logsState.loading}>查看最近日志</Button></Space>}>
        {logsState.error ? <Alert type="error" content={logsState.error} /> : null}
        {logsState.text ? <Pre value={logsState.text} /> : <span className="ncm-muted">点击“查看最近日志”读取最后 300 行。</span>}
      </Card>
      <Card title="客户端 / 注入器">
        <Info label="客户端运行" value={client.running ? '是' : '否'} />
        <Info label="客户端版本" value={client.version || '-'} />
        <Info label="兼容状态" value={clientMatrix.status === 'verified' ? '已验证' : (clientMatrix.status === 'partial' ? '部分验证（完整功能矩阵可能未覆盖）' : (client.version ? '未验证（客户端不在兼容矩阵）' : '-'))} />
        <Info label="客户端路径" value={client.path} />
        <Info label="CDP 端口" value={client.cdpPort} />
        <Info label="注入状态" value={client.attached ? '已注入' : '未注入'} />
        <Info label="页面 target" value={client.target} />
        <Info label="崩溃记录" value={client.crashed ? ('是，最近 ' + (client.lastCrashAt || '-')) : '无'} />
        {client.lastLaunchError ? <Info label="最近启动错误" value={client.lastLaunchError} /> : null}
      </Card>
      <Card title="Hijack">
        <Info label="启用" value={hijacks.enabled ? '是' : '否'} />
        <Info label="规则 / 脚本" value={(hijacks.rules || 0) + ' / ' + (hijacks.scripts || 0)} />
        <div className="ncm-row"><span className="ncm-k">已应用</span><span className="ncm-v">{tags(hijacks.applied)}</span></div>
        <div className="ncm-row"><span className="ncm-k">错误</span><span className="ncm-v">{hijacks.errors && hijacks.errors.length ? <Pre value={hijacks.errors} /> : <span className="ncm-muted">无</span>}</span></div>
      </Card>
      <Card title="插件">
        <Info label="磁盘 / 有效" value={(plugins.count || 0) + ' / ' + (plugins.ok || 0)} />
        <Info label="已禁用" value={tags(plugins.disabled)} />
        <Info label="原生插件（不支持）" value={tags(plugins.native)} />
        <div className="ncm-row"><span className="ncm-k">无效插件</span><span className="ncm-v">{plugins.invalid && plugins.invalid.length ? <Pre value={plugins.invalid} /> : <span className="ncm-muted">无</span>}</span></div>
      </Card>
      <Card title="路径" extra={<Space>
        <Button onClick={() => onOpenFolder && onOpenFolder('plugins')}>打开插件目录</Button>
        <Button onClick={() => onOpenFolder && onOpenFolder('data')}>打开数据目录</Button>
      </Space>}>
        <Info label="数据目录" value={runtime.dataDir} />
        <Info label="插件目录" value={runtime.pluginsDir} />
      </Card>
      <Card title="助手 / 管理器 / 热键">
        <Info label="助手可用" value={helper.available ? '是' : '否'} />
        <Info label="助手运行" value={helper.running ? '是' : '否'} />
        <Info label="助手能力" value={helper.capabilities ? JSON.stringify(helper.capabilities) : '-'} />
        <Info label="管理器宿主" value={manager.hostBuilt ? manager.hostExe : '未构建'} />
        <Info label="全局热键" value={(hotkey.accelerator || '-') + '（' + (hotkey.mode || '-') + '）'} />
      </Card>
    </Space>
  );
}


function OpenOrpheusDiagnosticsView({ ctx, loading, onRefresh, onOpenFolder }) {
  const oo = ctx && ctx.openOrpheus && typeof ctx.openOrpheus === 'object' ? ctx.openOrpheus : null;
  const Info = ({ label, value }) => (
    <div className="ncm-row">
      <span className="ncm-k">{label}</span>
      <span className="ncm-v" style={{ wordBreak: 'break-all' }}>{value === null || value === undefined || value === '' ? '-' : value}</span>
    </div>
  );
  const Pre = ({ value }) => (
    <pre style={{ margin: 0, padding: 8, background: 'rgba(255,255,255,0.04)', borderRadius: 6, fontSize: 12, maxHeight: 240, overflow: 'auto', whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>
      {typeof value === 'string' ? value : JSON.stringify(value, null, 2)}
    </pre>
  );
  const fmtTime = (v) => {
    if (!v) return '-';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? String(v) : d.toLocaleString();
  };
  const tagList = (list, color) => (list && list.length
    ? list.map((x, i) => <Tag key={typeof x === 'string' ? x : (x && x.slug) || i} color={color || 'orange'}>{typeof x === 'string' ? x : JSON.stringify(x)}</Tag>)
    : <span className="ncm-muted">无</span>);

  if (!oo) return <Card title="诊断"><div className="ncm-muted">正在读取 Open Orpheus 诊断信息…</div></Card>;

  const env = oo.environment || {};
  const adapter = oo.adapter || {};
  const control = oo.control || {};
  const state = control.state || null;
  const injection = oo.injection || {};
  const paths = oo.paths || {};
  const host = oo.host || {};
  const hostCaps = host.capabilities || {};
  const guardErrors = Array.isArray(env.guardErrors) ? env.guardErrors : [];
  const errors = Array.isArray(injection.errors) ? injection.errors : [];
  const loaded = Array.isArray(injection.loaded) ? injection.loaded : [];
  const disabled = Array.isArray(injection.disabled) ? injection.disabled : [];
  const loadOrder = Array.isArray(injection.loadOrder) ? injection.loadOrder : [];
  const pluginFiles = Array.isArray(oo.pluginFiles) ? oo.pluginFiles : [];
  const logTail = Array.isArray(oo.logTail) ? oo.logTail : [];
  const enabledCaps = Object.keys(hostCaps).filter((k) => hostCaps[k]);
  const guardText = env.guardOk === true ? '通过' : (env.guardOk === false ? '未通过' : '无守卫记录');
  const hostModeText = host.mode === 'controlled' ? '基础控制（实验）' : (host.mode === 'read-only' ? '只读' : (host.mode || '-'));

  return (
    <Space direction="vertical" size={16} style={{ width: '100%' }}>
      <Card title="运行时" extra={<Space><span className="ncm-muted">每 5 秒自动刷新</span><Button onClick={onRefresh} loading={loading}>刷新</Button></Space>}>
        <Info label="Open Orpheus 版本" value={env.hostVersion || '-'} />
        <Info label="控制模式" value={hostModeText} />
        <Info label="Electron" value={env.electronVersion} />
        <Info label="兼容层插件" value={(adapter.name || 'ExtraNCM OpenOrpheus') + (adapter.version ? ' ' + adapter.version : '')} />
        <Info label="兼容层插件 ID" value={adapter.id || '-'} />
        <Info label="兼容层插件已安装" value={adapter.installed ? '是' : '否'} />
        <Info label="版本守卫" value={guardText} />
        <Info label="最近快照时间" value={fmtTime(oo.generatedAt)} />
        {oo.available === false ? <Info label="不可用原因" value={oo.reason || '-'} /> : null}
        <Info label="兼容层能力" value={enabledCaps.length ? enabledCaps.join('、') : '无'} />
        {guardErrors.length ? <div className="ncm-row"><span className="ncm-k">守卫错误</span><span className="ncm-v"><Pre value={guardErrors} /></span></div> : null}
      </Card>
      <Card title="运行日志" extra={<Space><Button onClick={() => onOpenFolder && onOpenFolder('logs')}>打开日志目录</Button></Space>}>
        {logTail.length ? <Pre value={logTail.join('\n')} /> : <span className="ncm-muted">当前快照没有日志尾巴；等待下一次刷新，或打开日志文件查看。</span>}
      </Card>
      <Card title="客户端 / 注入器">
        <Info label="客户端运行" value={control.available ? (state ? (state.active ? '是' : '否') : '-') : '-'} />
        <Info label="客户端版本" value={env.clientVersion} />
        <Info label="注入状态" value={state ? (state.injected ? '已注入' : '未注入') : '-'} />
        <Info label="控制通道" value={control.available ? '在线' : ('不可用' + (control.reason ? '：' + control.reason : ''))} />
        <Info label="兼容层插件 ID" value={control.adapterId || adapter.id} />
        <Info label="PID" value={control.pid} />
        <Info label="启动时间" value={fmtTime(control.startedAt)} />
        <Info label="页面 target" value={state && state.mainPageUrl} />
        <Info label="已激活" value={state ? (state.active ? '是' : '否') : '-'} />
        <Info label="注入计数" value={state && state.tickCount != null ? state.tickCount : '-'} />
        <Info label="激活时间" value={fmtTime(state && state.activatedAt)} />
        <Info label="页面加载中" value={state ? (state.mainPageLoading ? '是' : '否') : '-'} />
      </Card>
      <Card title="插件">
        <Info label="插件加载 / 总数" value={(injection.loadedCount == null ? '-' : injection.loadedCount) + ' / ' + (injection.pluginCount == null ? '-' : injection.pluginCount)} />
        <div className="ncm-row"><span className="ncm-k">已加载</span><span className="ncm-v">{tagList(loaded, 'green')}</span></div>
        <div className="ncm-row"><span className="ncm-k">已禁用</span><span className="ncm-v">{tagList(disabled)}</span></div>
        <Info label="错误数" value={injection.errorCount == null ? '-' : injection.errorCount} />
        {errors.length ? <div className="ncm-row"><span className="ncm-k">错误详情</span><span className="ncm-v"><Pre value={errors} /></span></div> : null}
        <Info label="加载顺序" value={loadOrder.length ? loadOrder.join(' → ') : '-'} />
        <Info label="插件文件数" value={pluginFiles.length} />
        {pluginFiles.length ? <Info label="插件文件" value={pluginFiles.join('、')} /> : null}
        <Info label="有结果文件" value={injection.hasResults ? '是' : '否'} />
        <Info label="最近注入时间" value={fmtTime(injection.at)} />
        <Info label="结果文件修改时间" value={fmtTime(injection.resultMtime)} />
      </Card>
      <Card title="路径" extra={<Space>
        <Button onClick={() => onOpenFolder && onOpenFolder('plugins')}>打开插件目录</Button>
        <Button onClick={() => onOpenFolder && onOpenFolder('logs')}>打开日志目录</Button>
        <Button onClick={() => onOpenFolder && onOpenFolder('adapter')}>打开兼容层插件目录</Button>
      </Space>}>
        <Info label="数据目录" value={paths.dataDir} />
        <Info label="兼容层插件目录" value={paths.adapterDir} />
        <Info label="插件目录" value={paths.userPluginsDir} />
        <Info label="日志文件" value={paths.logFile} />
        <Info label="快照结果文件" value={paths.resultsFile} />
        <Info label="版本守卫文件" value={paths.guardFile} />
        <Info label="兼容层插件元数据" value={paths.metadataFile} />
      </Card>
    </Space>
  );
}

function DiagnosticsView({ notify, hostMode, ctx, loading, onRefresh, onOpenFolder }) {
  if (hostMode === 'open-orpheus') return <OpenOrpheusDiagnosticsView ctx={ctx} loading={loading} onRefresh={onRefresh} onOpenFolder={onOpenFolder} />;
  return <NativeDiagnosticsView notify={notify} onOpenFolder={onOpenFolder} />;
}

export default function App() {
  const [ctx, setCtx] = useState(null);
  const [plugins, setPlugins] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [view, setView] = useState('plugins');
  const [hostMode, setHostMode] = useState(null);
  const [hostModeSwitch, setHostModeSwitch] = useState('');
  const [tab, setTab] = useState('all');
  const [q, setQ] = useState('');
  const [detail, setDetail] = useState(null);
  const [cfgGroupOpen, setCfgGroupOpen] = useState({});
  const [cfgValues, setCfgValues] = useState({});
  const [cfgBaseline, setCfgBaseline] = useState({});
  const [cfgTouched, setCfgTouched] = useState({});
  const [cfgShowErrors, setCfgShowErrors] = useState(false);
  const [cfgFormError, setCfgFormError] = useState('');
  const [cfgLeaveOpen, setCfgLeaveOpen] = useState(false);
  const [cfgFilePicking, setCfgFilePicking] = useState('');
  const cfgLeaveActionRef = useRef(null);
  const [cfgSaving, setCfgSaving] = useState(false);
  const [secretKeys, setSecretKeys] = useState([]);
  const [marketSources, setMarketSources] = useState([]);
  const [marketEntries, setMarketEntries] = useState([]);
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState('');
  const [marketSourceInput, setMarketSourceInput] = useState('');
  const [marketSourceId, setMarketSourceId] = useState('');
  const [marketSourceAdding, setMarketSourceAdding] = useState(false);
  const [marketSourcesExpanded, setMarketSourcesExpanded] = useState(false);
  const [marketBusy, setMarketBusy] = useState('');
  const [busy, setBusy] = useState(null);
  const [busyTick, setBusyTick] = useState(0);
  const busyRef = useRef(false);
  const marketReqRef = useRef(0);
  const [previewEntry, setPreviewEntry] = useState(null);
  const [previewImage, setPreviewImage] = useState({ loading: false, dataUrl: '', error: '' });
  const [marketTab, setMarketTab] = useState('all');
  const [marketType, setMarketType] = useState('all');
  const [marketCompat, setMarketCompat] = useState('available');
  const [marketSort, setMarketSort] = useState('default');
  const [marketQ, setMarketQ] = useState('');
  const [installConfirmEntry, setInstallConfirmEntry] = useState(null);
  const [installPlanState, setInstallPlanState] = useState(null);
  const [uninstallTarget, setUninstallTarget] = useState(null);
  const [keepUninstallBackup, setKeepUninstallBackup] = useState(false);
  const [uninstallKeepData, setUninstallKeepData] = useState(false);
  const [storageResidue, setStorageResidue] = useState(null);
  const [localInstalling, setLocalInstalling] = useState(false);
  const [localInstallPending, setLocalInstallPending] = useState(null);
  const [orpheusAdapter, setOrpheusAdapter] = useState(null);
  const [orpheusLoading, setOrpheusLoading] = useState(false);
  const [orpheusLoadError, setOrpheusLoadError] = useState('');
  const [orpheusLatest, setOrpheusLatest] = useState(null);
  const [orpheusLatestLoading, setOrpheusLatestLoading] = useState(false);
  const [orpheusLatestError, setOrpheusLatestError] = useState('');
  const [orpheusInstallConfirm, setOrpheusInstallConfirm] = useState(null);
  const [orpheusUninstallOpen, setOrpheusUninstallOpen] = useState(false);
  const [changelogState, setChangelogState] = useState({ open: false, loading: false, slug: '', text: '', filename: '', available: false, truncated: false, error: '' });
  const [appInfo, setAppInfo] = useState(null);
  const [webview2Version] = useState(() => { try { return new URLSearchParams(window.location.search).get('wv2') || ''; } catch (e) { return ''; } });
  const [appLicenses, setAppLicenses] = useState([]);
  const [aboutLoading, setAboutLoading] = useState(false);
  const [updateState, setUpdateState] = useState({ loading: false, checked: false, result: null, error: '' });
  const [downloadState, setDownloadState] = useState({ status: 'idle', kind: null, downloaded: 0, total: 0, percent: 0, error: '', verified: false });
  const [applyingUpdate, setApplyingUpdate] = useState(false);
  const snapshotGateRef = useRef(null);
  if (!snapshotGateRef.current) snapshotGateRef.current = createSnapshotGate();
  const ooTogglePendingRef = useRef(new Map());
  const hostModeSwitchRef = useRef('');
  const hostActionTimersRef = useRef([]);
  const [updateMeta, setRollbackState] = useState(null);
  const applyWatchdogRef = useRef(null);
  const downloadPollRef = useRef(null);
  const [licenseState, setLicenseState] = useState({ open: false, id: '', name: '', license: '', text: '', loading: false, error: '' });
  const localPluginInput = useRef(null);
  const orpheusAdapterInput = useRef(null);
  const orpheusReqRef = useRef(0);
  const orpheusLatestCheckedAtRef = useRef(0);
  const aboutUpdateCheckedAtRef = useRef(0);
  const announcementNotifiedRef = useRef(false);
  const [announcements, setAnnouncements] = useState([]);
  const [announcementMeta, setAnnouncementMeta] = useState({ stale: false, fetchedAt: null });
  const [announcementOpen, setAnnouncementOpen] = useState(false);
  const [announcementLoading, setAnnouncementLoading] = useState(false);
  const [announcementDetailId, setAnnouncementDetailId] = useState(null);
  const selectedAnnouncement = announcementDetailId ? announcements.find((a) => a && a.id === announcementDetailId) : null;
  const announcementUnreadCount = announcements.filter((a) => a && a.active && !a.seen).length;
  const configFrameRef = useRef(null);
  const [settingsHotkey, setSettingsHotkey] = useState('Ctrl+Alt+Shift+M');
  const [settingsClientPath, setSettingsClientPath] = useState('');
  const [clientPathSaving, setClientPathSaving] = useState(false);
  const [clientPathPicking, setClientPathPicking] = useState(false);
  const [firstRunPath, setFirstRunPath] = useState({ open: false, path: '', detecting: false, saving: false });
  const firstRunInit = useRef(false);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [shortcutRecreating, setShortcutRecreating] = useState(false);
  const [showClientPanel, setShowClientPanel] = useState(false);
  const [bootMaskPage, setBootMaskPage] = useState(false);
  const [bootMaskDraft, setBootMaskDraft] = useState(null);
  const [bootMaskBaseline, setBootMaskBaseline] = useState(null);
  const [bootMaskLeaveOpen, setBootMaskLeaveOpen] = useState(false);
  const [bootMaskPicking, setBootMaskPicking] = useState('');
  const [bootMaskSaving, setBootMaskSaving] = useState(false);
  const [bootMaskPreviewImages, setBootMaskPreviewImages] = useState({ backgroundImage: '', spinnerImage: '' });
  const [bootMaskImageError, setBootMaskImageError] = useState('');
  const [restartConfirmOpen, setRestartConfirmOpen] = useState(false);
  const [hijackRestartPromptOpen, setHijackRestartPromptOpen] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [clientBusy, setClientBusy] = useState(false);
  const [configSlug, setConfigSlug] = useState(null);
  const [configFrameNonce, setConfigFrameNonce] = useState(0);
  const [configFrameStatus, setConfigFrameStatus] = useState({ state: 'idle', error: '' });
  const configFrameTimer = useRef(null);
  const configReadyTimer = useRef(null);
  const configReadyReceived = useRef(false);
  const [runtimeStatus, setRuntimeStatus] = useState({ loaded: [], statuses: {} });
  const [hijackStatus, setHijackStatus] = useState({ applied: [], errors: [] });
  const [messageApi, messageContextHolder] = Message.useMessage({ maxCount: 4 });
  const [notificationApi, notificationContextHolder] = Notification.useNotification({ maxCount: 3 });
  const messageApiRef = useRef(messageApi);
  const notificationApiRef = useRef(notificationApi);
  messageApiRef.current = messageApi;
  notificationApiRef.current = notificationApi;
  const notifyQueueRef = useRef([]);
  const notifyTimerRef = useRef(null);

  const notify = useMemo(function () {
    function text(m) { return String(m === undefined || m === null ? '' : m); }
    function splitTitle(value, fallback) {
      const raw = text(value);
      const idx = raw.indexOf('：');
      if (idx > 0 && idx <= 32) return { title: raw.slice(0, idx), content: raw.slice(idx + 1) };
      return { title: fallback, content: raw };
    }
    function push(item) {
      notifyQueueRef.current.push(item);
      if (notifyTimerRef.current !== null) return;
      const flush = function () {
        notifyTimerRef.current = null;
        const next = notifyQueueRef.current.shift();
        if (!next) return;
        try {
          if (next.kind === 'notification') {
            const options = { title: next.title, content: next.content, duration: next.duration, closable: true };
            if (next.level === 'error') notificationApiRef.current.error(options);
            else notificationApiRef.current.info(options);
          } else {
            messageApiRef.current[next.level](next.content);
          }
        } catch (e) {}
        if (notifyQueueRef.current.length) notifyTimerRef.current = setTimeout(flush, 120);
      };
      notifyTimerRef.current = setTimeout(flush, 0);
    }
    function enqueue(level, value) {
      const raw = text(value);
      if ((level === 'error' || level === 'info') && (raw.length > 96 || raw.indexOf('\n') >= 0)) {
        const parts = splitTitle(raw, level === 'error' ? '操作失败' : '提示');
        push({ kind: 'notification', level: level, title: parts.title, content: parts.content, duration: level === 'error' ? 8000 : 6000 });
        return;
      }
      push({ kind: 'message', level: level, content: raw });
    }
    return {
      success: function (m) { enqueue('success', m); },
      error: function (m) { enqueue('error', m); },
      info: function (m) { enqueue('info', m); }
    };
  }, [messageApi, notificationApi]);
  const isOpenOrpheusMode = hostMode === 'open-orpheus';
  const hijackRestartPending = useMemo(() => (isOpenOrpheusMode ? (plugins || []).filter((p) => p && p.hijackRestartRequired) : []), [isOpenOrpheusMode, plugins]);
  const hijackRestartNames = hijackRestartPending.map((p) => p.name || p.slug).join('、');
  const hijackRestartKey = hijackRestartPending.map((p) => p.slug || '').join(',');
  const notifyOOModePlaceholder = (label) => notify.info('Open Orpheus 暂未接入' + (label ? '「' + label + '」' : '') + '，先占位');
  useEffect(function () { return function () { if (notifyTimerRef.current !== null) { clearTimeout(notifyTimerRef.current); notifyTimerRef.current = null; } }; }, []);
  useEffect(() => {
    apiGet('/api/update/state').then((r) => {
      const st = r && r.ok ? r.result : null;
      if (st && st.lastError) {
        setRollbackState(st);
        notify.error('上次更新失败：' + String(st.lastError).split('\n')[0]);
      }
    }).catch(() => {});
  }, []);

  const beginBusy = (label, detail, slowHint) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusyTick(0);
    setBusy({ label: String(label || '正在处理…'), detail: String(detail || ''), slowHint: String(slowHint || ''), startedAt: Date.now() });
    return true;
  };
  const endBusy = () => {
    busyRef.current = false;
    setBusy(null);
  };
  const timeoutSuffix = (e) => e && e.message === '请求超时' ? '；操作可能仍在后台进行，请刷新插件列表确认。' : '';

  const conflictNamesFor = (slugs) => {
    const out = [];
    (Array.isArray(slugs) ? slugs : []).forEach((slug) => {
      const p = (plugins || []).find((x) => x.slug === slug);
      if (p) out.push((p.name || p.slug) + ' (' + slug + ')');
    });
    return out;
  };
  const reverseConflictNames = (newSlugs) => {
    const wanted = new Set(Array.isArray(newSlugs) ? newSlugs : []);
    const out = [];
    (plugins || []).forEach((p) => {
      if ((p.incompatibleWith || []).some((slug) => wanted.has(slug))) out.push((p.name || p.slug) + ' (' + p.slug + ')');
    });
    return out;
  };
  const planConflictMessages = (plan) => {
    const installed = new Map((plugins || []).map((p) => [p.slug, p]));
    const entries = (plan && plan.entries) || [];
    const bySlug = new Map(entries.map((e) => [e.slug, e]));
    const lines = [];
    entries.forEach((e) => {
      (e.incompatibleWith || []).forEach((slug) => {
        if (!slug || slug === e.slug) return;
        const ins = installed.get(slug);
        const planned = bySlug.get(slug);
        if (ins) lines.push((e.name || e.slug) + ' 声明与已安装的 ' + (ins.name || slug) + ' 可能不兼容');
        else if (planned) lines.push((e.name || e.slug) + ' 声明与同批安装的 ' + (planned.name || slug) + ' 可能不兼容');
      });
    });
    (plugins || []).forEach((p) => {
      (p.incompatibleWith || []).forEach((slug) => {
        const e = bySlug.get(slug);
        if (e) lines.push('已安装的 ' + (p.name || p.slug) + ' 声明与 ' + (e.name || e.slug) + ' 可能不兼容');
      });
    });
    return Array.from(new Set(lines));
  };

  const openFolder = async (kind) => {
    try {
      const r = await apiPost('/api/app/open-folder', { kind });
      if (!r.ok) throw new Error(r.error || '打开失败');
      notify.success('已打开目录：' + ((r.result && r.result.path) || kind));
    } catch (e) { notify.error(e.message); }
  };
  const safeHttpUrl = (value) => {
    try { const u = new URL(String(value || '')); return (u.protocol === 'http:' || u.protocol === 'https:') ? u.toString() : ''; } catch (e) { return ''; }
  };
  const openUrl = async (url) => {
    const safe = safeHttpUrl(url);
    if (!safe) { notify.error('链接格式无效'); return; }
    try { const r = await apiPost('/api/app/open-url', { url: safe }); if (!r.ok) throw new Error(r.error || '打开失败'); }
    catch (e) { notify.error(e.message); }
  };

  // 只读公告：管理器打开时拉取，有未读且当前有效的公告则自动弹窗；标题栏「… → 公告」走同一弹窗。
  const loadAnnouncements = useCallback(async (opts) => {
    const force = !!(opts && opts.refresh);
    setAnnouncementLoading(true);
    try {
      const r = await apiGet('/api/app/announcements' + (force ? '?refresh=1' : ''));
      const result = (r && r.result) || {};
      const list = Array.isArray(result.announcements) ? result.announcements : [];
      setAnnouncements(list);
      setAnnouncementMeta({ stale: !!result.stale, fetchedAt: result.fetchedAt || null });
      return list;
    } catch (e) {
      // 公告失败静默：不打断管理器启动/使用。
      return null;
    } finally {
      setAnnouncementLoading(false);
    }
  }, []);
  const openAnnouncements = useCallback(async () => {
    announcementNotifiedRef.current = true;
    try { notificationApiRef.current.remove(ANNOUNCEMENT_HINT_ID); } catch (e) {}
    setAnnouncementDetailId(null);
    setAnnouncementOpen(true);
    await loadAnnouncements();
  }, [loadAnnouncements]);
  const markAnnouncementIdsSeen = useCallback((ids) => {
    const wanted = Array.isArray(ids) ? ids.filter(Boolean) : [];
    if (!wanted.length) return;
    setAnnouncements((prev) => prev.map((a) => (a && wanted.indexOf(a.id) >= 0 ? Object.assign({}, a, { seen: true }) : a)));
    try { apiPost('/api/app/announcements/seen', { ids: wanted }).catch(() => {}); } catch (e) {}
  }, []);
  const markActiveAnnouncementsSeen = useCallback(() => {
    const ids = announcementUnseenActive(announcements).map((a) => a.id);
    if (ids.length) markAnnouncementIdsSeen(ids);
  }, [announcements, markAnnouncementIdsSeen]);
  const ignoreAnnouncementHint = useCallback(() => {
    try { notificationApiRef.current.remove(ANNOUNCEMENT_HINT_ID); } catch (e) {}
    markActiveAnnouncementsSeen();
  }, [markActiveAnnouncementsSeen]);
  const showAnnouncementHint = useCallback((count) => {
    const n = Number(count) || 0;
    if (n <= 0) return;
    try {
      notificationApiRef.current.info({
        id: ANNOUNCEMENT_HINT_ID,
        title: '公告',
        content: '有 ' + n + ' 条新公告',
        btn: (
          <Space size={8}>
            <Button size="small" onClick={() => ignoreAnnouncementHint()}>忽略</Button>
            <Button size="small" type="primary" onClick={() => openAnnouncements()}>查看公告</Button>
          </Space>
        ),
        duration: 8000,
        closable: true
      });
    } catch (e) {}
  }, [ignoreAnnouncementHint, openAnnouncements]);
  const closeAnnouncements = useCallback(() => {
    const shown = selectedAnnouncement;
    setAnnouncementDetailId(null);
    setAnnouncementOpen(false);
    if (shown) {
      // 详情只确认当前这一条；其余未读转为「有 N 条新公告」提示，不再被静默吞掉。
      const seenIds = shown.active && !shown.seen ? [shown.id] : [];
      if (seenIds.length) markAnnouncementIdsSeen(seenIds);
      const remaining = announcementUnseenActive(announcements).filter((a) => seenIds.indexOf(a.id) < 0);
      if (remaining.length) showAnnouncementHint(remaining.length);
      return;
    }
    markActiveAnnouncementsSeen();
  }, [announcements, markActiveAnnouncementsSeen, markAnnouncementIdsSeen, selectedAnnouncement, showAnnouncementHint]);
  useEffect(() => {
    const timer = setTimeout(() => { loadAnnouncements(); }, 800);
    return () => clearTimeout(timer);
  }, [loadAnnouncements]);
  // 打开管理器后的首次提醒：有未读「重要」公告才直接弹窗；只有提醒/公告时只弹「有 N 条新公告」提示。
  // 首次启动的客户端路径弹窗尚未关闭时先让位，避免重叠；每次页面加载最多提醒一次。
  useEffect(() => {
    if (announcementNotifiedRef.current || firstRunPath.open) return;
    const unseen = announcementUnseenActive(announcements);
    if (!unseen.length) return;
    announcementNotifiedRef.current = true;
    if (unseen.some((a) => a.level === 'critical')) {
      const important = unseen.find((a) => a.level === 'critical');
      setAnnouncementDetailId(important ? important.id : null);
      setAnnouncementOpen(true);
      return;
    }
    showAnnouncementHint(unseen.length);
  }, [announcements, firstRunPath.open, showAnnouncementHint]);
  useEffect(() => {
    const webview = window.chrome && window.chrome.webview;
    if (!webview || typeof webview.addEventListener !== 'function') return undefined;
    const onAnnouncementMessage = function (event) {
      if (event && event.data === 'open-announcements') openAnnouncements();
    };
    webview.addEventListener('message', onAnnouncementMessage);
    return function () { webview.removeEventListener('message', onAnnouncementMessage); };
  }, [openAnnouncements]);

  const applySnapshotState = useCallback((snap) => {
    if (!snap) return;
    if (snap.context) setCtx(snap.context);
    if (snap.plugins) setPlugins(applyPendingPluginToggles(snap.plugins, ooTogglePendingRef.current));
    if (snap.runtime) setRuntimeStatus(snap.runtime);
    if (snap.hijacks) setHijackStatus(snap.hijacks);
  }, []);

  // 主状态按全局 hostMode 走对应主机的 snapshot：ExtraNCM 用 /api/snapshot，Open Orpheus 用兼容形状的
  // /api/open-orpheus/snapshot。首次加载、手动刷新与宿主推送共享同一 payload 与 revision 去重。
  // 每次 load 在 gate 里领一个递增令牌（先发后至的并发响应不再应用）；快照先后用
  // context.bootId + eventLoop.samples/at 比较（revision 是内容 hash，只用于去重，不能比较先后）。
  const load = useCallback(async () => {
    if (!hostMode) return;
    const gate = snapshotGateRef.current;
    const loadToken = gate.beginLoad();
    const revisionAtStart = gate.revision;
    setLoading(true); setError('');
    try {
      const raw = await apiGet(hostMode === 'open-orpheus' ? '/api/open-orpheus/snapshot' : '/api/snapshot');
      if (snapshotGateRef.current !== gate) return;
      if (!gate.isLatestLoad(loadToken)) return;
      const snap = normalizeSnapshot(raw);
      if (!snap) throw new Error((raw && raw.error) || '加载状态失败');
      if (gate.shouldApply(snap)) applySnapshotState(snap);
    } catch (e) {
      if (snapshotGateRef.current !== gate) return;
      if (gate.isLatestLoad(loadToken) && gate.revision === revisionAtStart) setError(String((e && e.message) || e));
    } finally { if (snapshotGateRef.current === gate && gate.isLatestLoad(loadToken)) setLoading(false); }
  }, [applySnapshotState, hostMode]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    // Closing on an empty pending set is important after a reload/restart: the last modal must not
    // survive with an empty plugin list when hijackRestartRequired clears.
    setHijackRestartPromptOpen(Boolean(hijackRestartKey));
  }, [hijackRestartKey]);
  // 管理模式保存在 app config；读取完成前 hostMode 为 null，不加载任何主机的 snapshot。
  useEffect(() => {
    let cancelled = false;
    apiPost('/api/app/config', { op: 'read', key: 'app.managerHostMode', def: 'extrancm' })
      .then((r) => {
        if (cancelled) return;
        const value = r && r.ok ? String(r.result || '') : '';
        setHostMode(value === 'open-orpheus' ? 'open-orpheus' : 'extrancm');
      })
      .catch(() => { if (!cancelled) setHostMode('extrancm'); });
    return () => { cancelled = true; };
  }, []);

  // Open Orpheus 模式没有 WebView2 推送，每 5 秒主动拉一次兼容快照。
  useEffect(() => {
    if (hostMode !== 'open-orpheus') return undefined;
    const timer = setInterval(() => { load(); }, 5000);
    return () => clearInterval(timer);
  }, [hostMode, load]);

  // 告诉 ManagerHost 当前管理模式：OO 模式下暂停它的官方 /api/snapshot 4 秒轮询（改由本页 5 秒轮询负责），
  // 切回官方模式时恢复。没有 WebView2（浏览器/开发预览）时无动作。
  useEffect(() => {
    if (!hostMode) return;
    try {
      const webview = window.chrome && window.chrome.webview;
      if (webview && typeof webview.postMessage === 'function') webview.postMessage('hostmode:' + hostMode);
    } catch (e) {}
  }, [hostMode]);

  const scheduleHostReload = (delays) => {
    (delays || [1000, 3000]).forEach((ms) => {
      const timer = setTimeout(() => {
        hostActionTimersRef.current = hostActionTimersRef.current.filter((x) => x !== timer);
        load();
      }, ms);
      hostActionTimersRef.current.push(timer);
    });
  };

  // 安装/卸载 OO 本地插件后，通过控制通道请求重载客户端页面；失败不阻断后续快照刷新。
  // Open Orpheus 未运行/未注入时，插件文件已写入/删除，只是无法自动重载：明确告知下次启动后生效，不再把这种情况报成失败。
  const reloadOpenOrpheusAfterPluginChange = async (label) => {
    try {
      const r = await apiPost('/api/open-orpheus/action', { action: 'reload' });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '重载失败');
      if (r.result && r.result.ok === false) throw new Error(r.result.error || r.result.message || '重载失败');
      notify.success('已请求重载客户端页面');
      return 'reloaded';
    } catch (e) {
      const msg = String((e && e.message) || e);
      const controlDown = /^HTTP 503/.test(msg) || !!(ctx && ctx.openOrpheus && ctx.openOrpheus.controlAvailable === false);
      if (controlDown) {
        notify.info('Open Orpheus 未运行或兼容层尚未完成注入；' + label + '，将在启动 Open Orpheus 并完成注入后生效。');
        return 'pending';
      }
      notify.error(label + '，但自动重载客户端页面失败：' + msg.replace(/[。；;\s]+$/, '') + '；请点击「重载客户端页面」或重启 Open Orpheus 后重试。');
      return 'failed';
    }
  };

  useEffect(() => {
    const webview = window.chrome && window.chrome.webview;
    if (!webview || typeof webview.addEventListener !== 'function') return undefined;
    const onSnapshot = function (event) {
      // WebView2 的 snapshot: 推送永远来自 ExtraNCM host；Open Orpheus 模式必须忽略。
      if (hostMode !== 'extrancm') return;
      const snap = parseSnapshotMessage(event.data);
      if (!snap || !snapshotGateRef.current.shouldApply(snap)) return;
      applySnapshotState(snap);
      setError('');
    };
    webview.addEventListener('message', onSnapshot);
    return function () { webview.removeEventListener('message', onSnapshot); };
  }, [applySnapshotState, hostMode]);


  useEffect(() => {
    if (!busy) return undefined;
    const t = setInterval(() => setBusyTick((x) => x + 1), 500);
    return () => clearInterval(t);
  }, [busy]);

  // presence 心跳只由 ManagerHost 独立发送，页面不再重复 POST /api/manager/presence。

  useEffect(() => {
    if (!previewEntry || !previewEntry.preview) { setPreviewImage({ loading: false, dataUrl: '', error: '' }); return; }
    let cancelled = false;
    setPreviewImage({ loading: true, dataUrl: '', error: '' });
    apiGet('/api/market/preview?source=' + encodeURIComponent(marketSource()) + '&path=' + encodeURIComponent(previewEntry.preview || ''))
      .then((res) => { const r = res && res.result; if (!cancelled) setPreviewImage({ loading: false, dataUrl: r && r.base64 ? ('data:' + (r.mime || 'image/png') + ';base64,' + r.base64) : '', error: r && r.base64 ? '' : ((res && res.error) || '预览图加载失败') }); })
      .catch((e) => { if (!cancelled) setPreviewImage({ loading: false, dataUrl: '', error: String((e && e.message) || e) }); });
    return () => { cancelled = true; };
  }, [previewEntry]);

  useEffect(() => { if (view === 'market') loadMarket(); }, [view, isOpenOrpheusMode]);


  useEffect(() => {
    apiPost('/api/app/config', { op: 'read', key: 'app.keepUninstallBackup', def: false })
      .then((r) => { if (r && r.ok) setKeepUninstallBackup(!!r.result); })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!ctx || firstRunInit.current) return;
    firstRunInit.current = true;
    if (ctx.clientPathConfigured) return;
    setFirstRunPath({ open: true, path: ctx.clientPathFound ? String(ctx.clientPath || '') : '', detecting: false, saving: false });
    apiGet('/api/client/detect').then((r) => {
      const p = r && r.result && r.result.path;
      if (p) setFirstRunPath((prev) => prev.open ? Object.assign({}, prev, { path: String(p) }) : prev);
    }).catch(() => {});
  }, [ctx]);

  useEffect(() => {
    if (view !== 'settings') return;
    setSettingsClientPath(ctx ? String(ctx.clientPath || '') : '');
    apiPost('/api/app/config', { op: 'read', key: 'app.managerHotkey', def: 'Ctrl+Alt+Shift+M' })
      .then((r) => { if (r && r.ok && typeof r.result === 'string' && r.result) setSettingsHotkey(r.result); })
      .catch(() => {});
    apiPost('/api/app/config', { op: 'read', key: 'app.keepUninstallBackup', def: false })
      .then((r) => { if (r && r.ok) setKeepUninstallBackup(!!r.result); })
      .catch(() => {});
    apiPost('/api/app/config', { op: 'read', key: 'app.showClientPanel', def: false })
      .then((r) => { if (r && r.ok) setShowClientPanel(!!r.result); })
      .catch(() => {});
  }, [view]);

  const loadAbout = async (showToast) => {
    setAboutLoading(true);
    try {
      const [info, lic, stateRes] = await Promise.all([apiGet('/api/app/info'), apiGet('/api/app/licenses'), apiGet('/api/update/state')]);
      if (info && info.ok) setAppInfo(info.info || null);
      if (lic && lic.ok) setAppLicenses(Array.isArray(lic.result) ? lic.result : []);
      if (stateRes && stateRes.ok) setRollbackState(stateRes.result || null);
      if (showToast) notify.success('关于信息已刷新');
    } catch (e) {
      if (showToast) notify.error('刷新失败：' + ((e && e.message) || e));
    } finally { setAboutLoading(false); }
  };

  useEffect(() => {
    if (view !== 'about') return;
    loadAbout(false);
  }, [view]);

  useEffect(() => () => stopDownloadPoll(), []);
  useEffect(() => () => { hostActionTimersRef.current.forEach((id) => clearTimeout(id)); hostActionTimersRef.current = []; }, []);
  useEffect(() => () => { if (applyWatchdogRef.current) clearTimeout(applyWatchdogRef.current); }, []);

  const checkForUpdates = async (force) => {
    aboutUpdateCheckedAtRef.current = Date.now();
    setUpdateState((prev) => Object.assign({}, prev, { loading: true, error: '' }));
    try {
      const r = await apiGet('/api/update/check' + (force ? '?refresh=1' : ''), { timeoutMs: 20000 });
      if (!r.ok) throw new Error(r.error || '检查更新失败');
      setUpdateState({ loading: false, checked: true, result: r.result || null, error: '' });
    } catch (e) {
      setUpdateState((prev) => Object.assign({}, prev, { loading: false, checked: true, error: String((e && e.message) || e) }));
    }
  };

  // 进入关于页时最多每 10 分钟自动检查一次（宿主 update checker 自带 5 分钟缓存）；手动「检查更新」强制刷新。
  useEffect(() => {
    if (view !== 'about') return undefined;
    const now = Date.now();
    if (aboutUpdateCheckedAtRef.current && now - aboutUpdateCheckedAtRef.current < ABOUT_UPDATE_AUTO_CHECK_MS) return undefined;
    checkForUpdates(false);
    return undefined;
  }, [view]);

  const stopDownloadPoll = () => {
    if (downloadPollRef.current) { clearTimeout(downloadPollRef.current); downloadPollRef.current = null; }
  };
  const pollDownload = async () => {
    try {
      const r = await apiGet('/api/update/download/status');
      if (r && r.ok) {
        const next = r.result || {};
        setDownloadState(next);
        if (next.status === 'downloading' || next.status === 'cancelling') downloadPollRef.current = setTimeout(pollDownload, 500);
        else stopDownloadPoll();
      }
    } catch (e) {
      downloadPollRef.current = setTimeout(pollDownload, 800);
    }
  };
  const startUpdateDownload = async () => {
    const kind = appInfo && appInfo.installMode === 'installer' ? 'installer' : 'portable';
    stopDownloadPoll();
    setDownloadState({ status: 'starting', kind: kind, downloaded: 0, total: 0, percent: 0, error: '', verified: false });
    try {
      const r = await apiPost('/api/update/download', { kind: kind }, { timeoutMs: 20000 });
      if (!r.ok) throw new Error(r.error || '开始下载失败');
      setDownloadState(r.result || { status: 'downloading' });
      pollDownload();
    } catch (e) {
      setDownloadState({ status: 'error', kind: kind, downloaded: 0, total: 0, percent: 0, error: String((e && e.message) || e), verified: false });
    }
  };
  const runApplyUpdate = async () => {
    if (!beginBusy('正在应用更新', '管理器将自动重启，请稍候…', '正在解压/运行安装器并重启管理器，可能需要几十秒，请勿重复操作。')) return;
    setApplyingUpdate(true);
    try {
      const r = await apiPost('/api/update/apply', { kind: downloadState.kind }, { timeoutMs: 30000 });
      if (!r.ok) throw new Error(r.error || '应用更新失败');
      if (r.result && r.result.restarting === false) {
        setApplyingUpdate(false);
        endBusy();
        notify.info(String(r.result.message || '新版本已切换，请重新打开 ExtraNCM 管理器。'));
        return;
      }
      notify.success('更新已开始，管理器即将重启');
      if (applyWatchdogRef.current) clearTimeout(applyWatchdogRef.current);
      applyWatchdogRef.current = setTimeout(() => {
        setApplyingUpdate(false);
        endBusy();
        notify.error('更新未完成：管理器没有在预期时间内重启，请查看更新日志。');
      }, 60000);
    } catch (e) {
      if (applyWatchdogRef.current) clearTimeout(applyWatchdogRef.current);
      setApplyingUpdate(false);
      endBusy();
      notify.error('应用更新失败：' + ((e && e.message) || e));
    }
  };

  const applyUpdate = runApplyUpdate;

  const clearUpdateError = async () => {
    try { await apiPost('/api/update/clear-error', {}); } catch (e) {}
    setRollbackState((prev) => { if (!prev) return prev; const next = Object.assign({}, prev); delete next.lastError; return next; });
  };
  const cancelUpdateDownload = async () => {
    try { await apiPost('/api/update/download/cancel', {}); } catch (e) {}
    pollDownload();
  };

  const openLicense = async (entry) => {
    const item = entry || appLicenses[0] || { id: 'project', name: 'ExtraNCM', license: 'Apache-2.0' };
    setLicenseState({ open: true, id: item.id, name: item.name, license: item.license, text: '', loading: true, error: '' });
    try {
      const r = await apiGet('/api/app/license?id=' + encodeURIComponent(item.id));
      if (!r.ok) throw new Error(r.error || '读取许可证失败');
      const result = r.result || {};
      setLicenseState((prev) => prev.id !== item.id ? prev : { open: true, id: item.id, name: result.name || item.name, license: result.license || item.license, text: String(result.text || ''), loading: false, error: '' });
    } catch (e) {
      setLicenseState((prev) => prev.id === item.id ? Object.assign({}, prev, { loading: false, error: String((e && e.message) || e) }) : prev);
    }
  };

  const toggleKeepUninstallBackup = async (on) => {
    setKeepUninstallBackup(on);
    try {
      const r = await apiPost('/api/app/config', { op: 'write', key: 'app.keepUninstallBackup', value: !!on });
      if (!r.ok) throw new Error(r.error || '保存失败');
      notify.success(on ? (isOpenOrpheusMode ? '已开启：卸载时把插件文件备份到 Open Orpheus 的 extrancm-openorheus/_uninstalled' : '已开启：卸载时保留插件文件备份') : '已关闭：卸载会永久删除插件文件');
    } catch (e) { setKeepUninstallBackup(!on); notify.error('保存失败：' + e.message); }
  };

  const toggleShowClientPanel = async (on) => {
    setShowClientPanel(on);
    try {
      const r = await apiPost('/api/app/config', { op: 'write', key: 'app.showClientPanel', value: on });
      if (!r.ok) throw new Error(r.error || '保存失败');
      notify.success(on ? '已开启客户端内悬浮面板；请重载客户端页面后生效' : '已关闭客户端内悬浮面板；重载后生效');
    } catch (e) { setShowClientPanel(!on); notify.error('保存失败：' + e.message); }
  };

  const autoDetectClientPath = async (setter) => {
    if (isOpenOrpheusMode) { notifyOOModePlaceholder('客户端路径'); return ''; }
    try {
      const r = await apiGet('/api/client/detect');
      if (!r.ok) throw new Error(r.error || '自动检测失败');
      const p = r.result && r.result.path ? String(r.result.path) : '';
      setter(p);
      if (!p) notify.info('没有自动找到网易云音乐，请手动填写 cloudmusic.exe 路径');
      else notify.success('已检测到客户端路径');
      return p;
    } catch (e) { notify.error('自动检测失败：' + e.message); return ''; }
  };
  const browseClientPath = async (setter) => {
    if (isOpenOrpheusMode) { notifyOOModePlaceholder('客户端路径'); return ''; }
    setClientPathPicking(true);
    try {
      const r = await apiPost('/api/client/pick-path', {}, { timeoutMs: 120000 });
      if (!r.ok) throw new Error(r.error || '选择文件失败');
      const p = r.result && r.result.path ? String(r.result.path) : '';
      if (p) { setter(p); notify.success('已选择客户端路径'); }
      return p;
    } catch (e) { notify.error('选择文件失败：' + e.message); return ''; }
    finally { setClientPathPicking(false); }
  };
  const persistClientPath = async (path, source) => {
    if (isOpenOrpheusMode) { notifyOOModePlaceholder('客户端路径'); return false; }
    const value = String(path || '').trim();
    if (!value) { notify.error('请先选择 cloudmusic.exe'); return false; }
    setClientPathSaving(true);
    try {
      const r = await apiPost('/api/client/path', { path: value }, { timeoutMs: 30000 });
      if (!r.ok) throw new Error(r.error || '保存失败');
      const saved = r.result && r.result.path ? String(r.result.path) : value;
      setSettingsClientPath(saved);
      setFirstRunPath((prev) => Object.assign({}, prev, { open: false, saving: false }));
      notify.success('客户端路径已保存');
      await load();
      if (source === 'first-run') notify.info('路径已保存，可以重新打开 ExtraNCM 启动客户端');
      return true;
    } catch (e) { notify.error('保存客户端路径失败：' + e.message); return false; }
    finally { setClientPathSaving(false); setFirstRunPath((prev) => Object.assign({}, prev, { saving: false })); }
  };

  const saveSettings = async () => {
    setSettingsSaving(true);
    try {
      const r = await apiPost('/api/app/config', { op: 'write', key: 'app.managerHotkey', value: settingsHotkey.trim() });
      if (!r.ok) throw new Error(r.error || '保存失败');
      notify.success(isOpenOrpheusMode ? '已保存；管理器快捷键立即生效' : '已保存；客户端内 5 秒内生效');
    } catch (e) { notify.error('保存失败：' + e.message); }
    finally { setSettingsSaving(false); }
  };

  const recreateShortcuts = async () => {
    if (shortcutRecreating) return;
    setShortcutRecreating(true);
    try {
      const r = await apiPost('/api/shortcuts/recreate', {});
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '重建快捷方式失败');
      notify.success(isOpenOrpheusMode ? '已按 Open Orpheus 模式重建快捷方式' : '已重建快捷方式');
    } catch (e) { notify.error('重建快捷方式失败：' + ((e && e.message) || e)); }
    finally { setShortcutRecreating(false); }
  };

  const switchHostMode = async (next) => {
    if (hostModeSwitchRef.current || !hostMode || next === hostMode) return;
    if (next !== 'extrancm' && next !== 'open-orpheus') return;
    hostModeSwitchRef.current = next;
    setHostModeSwitch(next);
    try {
      const r = await apiPost('/api/app/config', { op: 'write', key: 'app.managerHostMode', value: next });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '保存失败');
      hostActionTimersRef.current.forEach((id) => clearTimeout(id));
      hostActionTimersRef.current = [];
      snapshotGateRef.current = createSnapshotGate();
      ooTogglePendingRef.current.clear();
      firstRunInit.current = false;
      setView('plugins');
      setConfigSlug(null);
      setBootMaskPage(false);
      setDetail(null);
      setTab('all');
      setQ('');
      setError('');
      setCtx(null);
      setPlugins([]);
      setRuntimeStatus({ loaded: [], statuses: {} });
      setHijackStatus({ applied: [], errors: [] });
      setFirstRunPath((prev) => Object.assign({}, prev, { open: false }));
      setRestartConfirmOpen(false);
      setHostMode(next);
      notify.success(next === 'open-orpheus' ? '已切换到 Open Orpheus' : '已切换到官方客户端');
    } catch (e) {
      notify.error('切换管理模式失败：' + ((e && e.message) || e));
    } finally {
      hostModeSwitchRef.current = '';
      setHostModeSwitch('');
    }
  };

  const slotsOf = (p) => (Array.isArray(p && p.slots) ? p.slots : []);
  const hasSlot = (p, slot) => slotsOf(p).indexOf(slot) >= 0;
  const isLibrary = (p) => !!p && (p.type === 'library' || p.type === 'dependency' || p.userVisible === false);
  const enabledThemes = plugins.filter((p) => hasSlot(p, 'theme') && !p.disabled);
  const launchArgKey = (arg) => String(arg || '').split('=')[0];
  const launchArgConflicts = (p) => {
    const args = Array.isArray(p && p.launchArgs) ? p.launchArgs : [];
    if (!args.length) return [];
    const out = [];
    plugins.forEach((other) => {
      if (!other || other.slug === p.slug || other.disabled) return;
      if (!(other.permissions || []).includes('client.launch')) return;
      const otherArgs = Array.isArray(other.launchArgs) ? other.launchArgs : [];
      args.forEach((arg) => {
        otherArgs.forEach((otherArg) => {
          if (launchArgKey(arg) === launchArgKey(otherArg) && arg !== otherArg) out.push({ plugin: other, arg, otherArg });
        });
      });
    });
    return out;
  };

  const filtered = useMemo(() => {
    return plugins.filter((p) => {
      const themes = hasSlot(p, 'theme');
      const players = hasSlot(p, 'player');
      if (tab === 'theme' && !(themes && !players)) return false;
      if (tab === 'player' && !(players && !themes)) return false;
      if (tab === 'combo' && !(themes && players)) return false;
      if (tab === 'extension' && (themes || players || isLibrary(p))) return false;
      if (tab === 'library' && !isLibrary(p)) return false;
      if (tab === 'disabled' && !p.disabled) return false;
      if (!q) return true;
      const s = (p.name || '') + ' ' + (p.slug || '') + ' ' + (p.author || '');
      return s.toLowerCase().indexOf(q.toLowerCase()) >= 0;
    });
  }, [plugins, tab, q]);

  const toggle = async (p) => {
    const next = !p.disabled;
    if (isOpenOrpheusMode) {
      try {
        const r = await apiPost('/api/open-orpheus/action', { action: 'set-plugin-enabled', slug: p.slug, enabled: !!p.disabled });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '操作失败');
        if (r.result && r.result.ok === false) throw new Error(r.result.error || r.result.message || '操作失败');
        // OO 的禁用状态在 Open Orpheus 页面 localStorage 里，adapter 会 reload 再回写 snapshot；
        // 成功返回后先本地乐观更新开关，并挡住 reload 期间旧 snapshot 的回退，直到快照确认。
        ooTogglePendingRef.current.set(p.slug, { disabled: next, at: Date.now() });
        setPlugins((prev) => prev.map((x) => (x.slug === p.slug ? Object.assign({}, x, { disabled: next }) : x)));
        notify.success((next ? '已禁用 ' : '已启用 ') + (p.name || p.slug) + '；客户端页面将重载');
        scheduleHostReload([1000, 3000]);
      } catch (e) {
        const msg = String((e && e.message) || e);
        if (msg.indexOf('HTTP 503') === 0) notify.error('无法切换插件：Open Orpheus 未运行或尚未完成注入。请先启动 Open Orpheus 后再试。');
        else notify.error('操作失败：' + msg);
      }
      return;
    }
    try {
      const r = await apiPost('/api/plugins/toggle', { slug: p.slug, disabled: next });
      const disabledPlugins = (r && r.state && (r.state.disabledPlugins || r.state.disabledThemes)) || [];
      notify.success((next ? '已禁用 ' : '已启用 ') + (p.name || p.slug) + (disabledPlugins.length ? '；已自动禁用槽位冲突插件: ' + disabledPlugins.join(', ') : '') + (ctx && ctx.attached ? '，客户端内将自动生效' : '，重载客户端页面后生效'));
      load();
    } catch (e) { notify.error('操作失败：' + e.message); }
  };

  const verCmp = (a, b) => {
    const pa = String(a || '').replace(/^v/i, '').split(/[.\-+]/);
    const pb = String(b || '').replace(/^v/i, '').split(/[.\-+]/);
    const n = Math.max(pa.length, pb.length);
    for (let i = 0; i < n; i++) {
      const x = pa[i] === undefined ? 0 : pa[i];
      const y = pb[i] === undefined ? 0 : pb[i];
      if (String(x) !== String(y)) return String(x) < String(y) ? -1 : 1;
    }
    return 0;
  };

  const marketSource = () => {
    const chosen = marketSources.find((s) => s.id === marketSourceId) || marketSources[0];
    return chosen ? chosen.baseUrl : '';
  };

  const persistMarketSource = (id) => {
    try { localStorage.setItem('extrancm.manager.marketSourceId', id || ''); } catch (e) {}
  };

  const loadMarketFor = async (preferredId) => {
    const token = ++marketReqRef.current;
    setMarketLoading(true); setMarketError('');
    try {
      const s = await apiGet('/api/market/sources');
      if (token !== marketReqRef.current) return;
      const sources = (s.result && s.result.sources) || [];
      setMarketSources(sources);
      if (!sources.length) { setMarketEntries([]); return; }
      let preferred = preferredId || marketSourceId;
      if (!preferred) { try { preferred = localStorage.getItem('extrancm.manager.marketSourceId') || localStorage.getItem('ncm.manager.marketSourceId') || ''; } catch (e) {} }
      if (!preferred || !sources.some((x) => x.id === preferred)) {
        const current = (s.result && s.result.current) || '';
        preferred = sources.some((x) => x.id === current) ? current : sources[0].id;
      }
      setMarketSourceId(preferred);
      persistMarketSource(preferred);
      const chosen = sources.find((x) => x.id === preferred) || sources[0];
      const idx = await apiGet('/api/market/index?source=' + encodeURIComponent(chosen.baseUrl));
      if (token !== marketReqRef.current) return;
      if (!idx.ok) throw new Error(idx.error || '索引加载失败');
      setMarketEntries((idx.result && idx.result.entries) || []);
    } catch (e) { if (token === marketReqRef.current) setMarketError(String((e && e.message) || e)); }
    finally { if (token === marketReqRef.current) setMarketLoading(false); }
  };

  const loadMarket = () => loadMarketFor(marketSourceId);

  const loadOrpheusAdapter = useCallback(async (silent) => {
    const token = ++orpheusReqRef.current;
    if (!silent) setOrpheusLoading(true);
    try {
      const r = await apiGet('/api/open-orpheus/overview');
      if (token !== orpheusReqRef.current) return;
      if (!r || r.ok === false) throw new Error((r && (r.error || r.message)) || '读取 Open Orpheus 兼容层状态失败');
      setOrpheusAdapter(r);
      setOrpheusLoadError('');
    } catch (e) {
      if (token !== orpheusReqRef.current) return;
      setOrpheusLoadError(String((e && e.message) || e));
    } finally {
      if (token === orpheusReqRef.current) setOrpheusLoading(false);
    }
  }, []);

  useEffect(() => {
    if (view !== 'orpheus') return undefined;
    loadOrpheusAdapter(false);
    const timer = setInterval(() => loadOrpheusAdapter(true), 5000);
    return () => clearInterval(timer);
  }, [view, loadOrpheusAdapter]);

  const openOrpheusFolder = async (kind) => {
    try {
      const r = await apiPost('/api/open-orpheus/open-folder', { kind });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '打开失败');
      notify.success('已打开目录：' + ((r.result && r.result.path) || kind));
    } catch (e) { notify.error('打开目录失败：' + ((e && e.message) || e)); }
  };

  const checkOrpheusAdapterLatest = async (silent, force) => {
    setOrpheusLatestLoading(true); setOrpheusLatestError('');
    try {
      const r = await apiGet('/api/open-orpheus/adapter/latest' + (force ? '?refresh=1' : ''), { timeoutMs: 30000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '检查兼容层更新失败');
      if (!r.result) throw new Error('未返回最新版本信息');
      setOrpheusLatest(r.result);
      orpheusLatestCheckedAtRef.current = Date.now();
    } catch (e) {
      const msg = String((e && e.message) || e);
      setOrpheusLatestError(msg);
      if (!silent) notify.error('检查兼容层更新失败：' + msg);
    } finally { setOrpheusLatestLoading(false); }
  };

  // 进入兼容层页时最多每 10 分钟自动检查一次最新版本；宿主同样有 10 分钟缓存，手动「检查更新」才强制请求 GitHub。
  useEffect(() => {
    if (view !== 'orpheus') return undefined;
    const now = Date.now();
    if (orpheusLatestCheckedAtRef.current && now - orpheusLatestCheckedAtRef.current < ORPHEUS_LATEST_AUTO_CHECK_MS) return undefined;
    orpheusLatestCheckedAtRef.current = now;
    checkOrpheusAdapterLatest(true, false);
    return undefined;
  }, [view]);

  const inspectOrpheusAdapterFile = async (file) => {
    if (!file) return;
    if (!beginBusy('正在检查兼容层插件', '正在读取并校验 ZIP 兼容层插件包…')) {
      notify.info('已有操作正在进行');
      if (orpheusAdapterInput.current) orpheusAdapterInput.current.value = '';
      return;
    }
    let pending = null;
    try {
      const r = await apiPostBinary('/api/open-orpheus/adapter/inspect-local-binary?filename=' + encodeURIComponent(file.name), file, { timeoutMs: 120000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '检查失败');
      pending = { kind: 'local', filename: file.name, file: file, info: r.result || {} };
    } catch (e) {
      notify.error('兼容层插件包检查失败：' + ((e && e.message) || e) + timeoutSuffix(e));
    } finally {
      endBusy();
      if (orpheusAdapterInput.current) orpheusAdapterInput.current.value = '';
    }
    if (pending) setOrpheusInstallConfirm(pending);
  };

  const doInstallOrpheusAdapter = async (pending) => {
    if (!pending) return;
    const isRelease = pending.kind === 'release';
    if (!beginBusy('正在安装兼容层插件', isRelease ? '正在下载并安装兼容层插件…' : '正在写入兼容层插件文件…')) { notify.info('已有操作正在进行'); return; }
    try {
      const r = isRelease
        ? await apiPost('/api/open-orpheus/adapter/install-release', { tagName: pending.release && pending.release.tagName }, { timeoutMs: 300000 })
        : await apiPostBinary('/api/open-orpheus/adapter/install-local-binary?filename=' + encodeURIComponent(pending.filename), pending.file, { timeoutMs: 300000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '安装失败');
      const res = r.result || {};
      if (res.ok === false) throw new Error(res.error || '安装失败');
      const ver = res.version || (pending.release && pending.release.version) || (pending.info && pending.info.version) || '';
      const prev = res.previousVersion || '';
      notify.success('兼容层插件 ' + (res.name || 'ExtraNCM OpenOrpheus') + (ver ? ' ' + ver : '') + (prev ? ' 已更新（原版本 ' + prev + '）' : ' 已安装'));
      notify.info(ORPHEUS_ADAPTER_RESTART_HINT);
      await loadOrpheusAdapter(false);
      if (isOpenOrpheusMode) await load();
      await checkOrpheusAdapterLatest(true);
    } catch (e) {
      notify.error('兼容层插件安装失败：' + ((e && e.message) || e) + timeoutSuffix(e));
    } finally { endBusy(); }
  };

  const doUninstallOrpheusAdapter = async () => {
    if (!beginBusy('正在卸载兼容层插件', '正在删除 ExtraNCM OpenOrpheus 兼容层插件目录…')) { notify.info('已有操作正在进行'); return; }
    try {
      const r = await apiPost('/api/open-orpheus/adapter/uninstall', {}, { timeoutMs: 60000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '卸载失败');
      const res = r.result || {};
      if (res.ok === false) throw new Error(res.error || '卸载失败');
      notify.success('已卸载兼容层插件' + (res.preservedUserPlugins ? '；ExtraNCM 插件已保留' : ''));
      notify.info('请完全退出并重新启动 Open Orpheus。');
      await loadOrpheusAdapter(false);
      if (isOpenOrpheusMode) await load();
    } catch (e) { notify.error('兼容层插件卸载失败：' + ((e && e.message) || e) + timeoutSuffix(e)); }
    finally { endBusy(); }
  };

  const changeMarketSource = (id) => {
    setMarketSourceId(id);
    persistMarketSource(id);
    loadMarketFor(id);
  };
  const addMarketSource = async () => {
    if (!marketSourceInput.trim() || marketSourceAdding) return;
    setMarketSourceAdding(true);
    try {
      const r = await apiPost('/api/market/sources', { action: 'add', baseUrl: marketSourceInput.trim() });
      if (!r.ok) throw new Error(r.error || '添加失败');
      const count = r.result && r.result.entryCount;
      setMarketSourceInput('');
      notify.success('插件源已添加' + (Number.isFinite(count) ? '（' + count + ' 个插件）' : ''));
      loadMarket();
    } catch (e) { notify.error('添加失败：' + e.message); }
    finally { setMarketSourceAdding(false); }
  };

  const removeMarketSource = async (id) => {
    try {
      const r = await apiPost('/api/market/sources', { action: 'remove', id });
      if (!r.ok) throw new Error(r.error || '删除失败');
      notify.success('已移除插件源');
      loadMarket();
    } catch (e) { notify.error('删除失败：' + e.message); }
  };

  const runInstall = async (entry) => {
    if (!beginBusy('正在安装 ' + (entry.name || entry.slug), '正在下载插件和依赖，请保持网络连接…')) { notify.info('已有操作正在进行'); return; }
    setMarketBusy(entry.slug);
    try {
      if (isOpenOrpheusMode) {
        const r = await apiPost('/api/open-orpheus/market/install', { slug: entry.slug, source: marketSource() }, { timeoutMs: 300000 });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '安装失败');
        const res = r.result || {};
        if (res.ok === false) throw new Error(res.error || '安装失败');
        const ins = Array.isArray(res.installed) ? res.installed : [];
        const count = ins.length;
        const extra = count > 1 ? '，含 ' + (count - 1) + ' 个依赖' : '';
        notify.success('已安装 ' + (entry.name || entry.slug) + ' ' + (res.version || (ins[0] && ins[0].version) || entry.version) + (count ? '（共 ' + count + ' 个插件' + extra + '）' : ''));
        await reloadOpenOrpheusAfterPluginChange('插件已安装');
        scheduleHostReload([1000, 3000, 6000]);
        await load();
        await loadMarket();
        return;
      }
      const r = await apiPost('/api/market/install', { slug: entry.slug, source: marketSource() }, { timeoutMs: 180000 });
      if (!r.ok) throw new Error(r.error || '安装失败');
      const ins = (r.result && r.result.installed) || [];
      const extra = ins.length > 1 ? '（含 ' + (ins.length - 1) + ' 个依赖）' : '';
      const disabledPlugins = (r.result && (r.result.pluginsDisabled || r.result.themesDisabled)) || [];
      notify.success('已安装 ' + entry.name + ' ' + ((r.result && r.result.version) || entry.version) + extra + (disabledPlugins.length ? '；已停用槽位冲突插件: ' + disabledPlugins.join(', ') : ''));
      await load();
      await loadMarket();
      const freshPlugins = await apiGet('/api/plugins').catch(() => null);
      const installedRec = freshPlugins && (freshPlugins.plugins || []).find((p) => p.slug === entry.slug);
      if (installedRec && installedRec.requireRestart) notify.info('该插件要求重启客户端后生效');
    } catch (e) { notify.error('安装失败：' + e.message + timeoutSuffix(e)); }
    finally { setMarketBusy(''); endBusy(); }
  };

  const installMarketPlugin = async (entry, confirmed) => {
    const compat = marketCompatibility(entry);
    if (compat.level === 'blocked') { notify.error('不支持安装：' + compat.text); return; }
    if (compat.level === 'legacy' && !confirmed) { setInstallConfirmEntry(entry); return; }
    if (!beginBusy('正在解析安装计划', '正在读取依赖、权限和插件包信息…')) { notify.info('已有操作正在进行'); return; }
    let plan = null;
    try {
      const planPath = isOpenOrpheusMode ? '/api/open-orpheus/market/plan' : '/api/market/plan';
      const p = await apiGet(planPath + '?slug=' + encodeURIComponent(entry.slug) + '&source=' + encodeURIComponent(marketSource()), { timeoutMs: 90000 });
      if (!p.ok) throw new Error(p.error || '依赖解析失败');
      plan = p.result || {};
      const permissionError = (plan.entries || []).find((x) => x.permissionError);
      if (permissionError) throw new Error('无法读取 ' + permissionError.slug + ' 的权限声明：' + permissionError.permissionError);
    } catch (e) { notify.error('安装失败：' + e.message + timeoutSuffix(e)); return; }
    finally { endBusy(); }
    const deps = (plan.entries || []).filter((x) => x.slug !== entry.slug);
    const conflicts = plan.conflicts || [];
    const hasPermissions = (plan.entries || []).some((x) => declaredPermissions(x).length);
    const hasExecutables = (plan.entries || []).some((x) => x.hasExecutables);
    const hasDeclaredConflicts = planConflictMessages(plan).length > 0;
    const hasOoCompatIssues = (plan.entries || []).some((x) => x && x.ooCompat && x.ooCompat.ok === false);
    if (deps.length || conflicts.length || (plan.pluginsToDisable || plan.themesToDisable || []).length || hasPermissions || hasExecutables || hasDeclaredConflicts || plan.blocked || hasOoCompatIssues) { setInstallPlanState({ entry: entry, plan: plan }); return; }
    await runInstall(entry);
  };
  const reportUninstallOutcome = (slug, result, keepData) => {
    const res = result || {};
    const kept = !!keepData || res.dataCleaned === false;
    const fileAction = res.fileAction || (res.deleted ? 'deleted' : ((res.moved || (Array.isArray(res.backedUp) && res.backedUp.length)) ? 'backed-up' : 'deleted'));
    const fileTail = fileAction === 'backed-up' ? '（插件文件已备份到 _uninstalled）' : '（插件文件已删除）';
    const cleanupFailed = !kept && ((res.cleanup && res.cleanup.ok === false) || res.runtimeCleanup === false);
    const dataTail = kept ? '（配置和插件数据已保留）' : (cleanupFailed ? '（配置和插件数据清理未完成）' : '（配置和插件数据已清理）');
    notify.success('已卸载 ' + slug + fileTail + dataTail);
    if (cleanupFailed) notify.info('插件已卸载，但状态清理未完成：' + ((res.cleanup && res.cleanup.error) || '客户端未注入或控制通道不可用'));
    const residue = res.storageResidue;
    if (!kept && residue && residue.ok && Array.isArray(residue.keys) && residue.keys.length) setStorageResidue({ slug, keys: residue.keys });
  };
  const uninstallMarketPlugin = async (slug, keepData) => {
    if (!beginBusy('正在卸载 ' + slug, '正在清理插件文件和运行状态…')) { notify.info('已有操作正在进行'); return; }
    setMarketBusy(slug);
    try {
      const r = await apiPost('/api/market/uninstall', { slug, keepData: !!keepData }, { timeoutMs: 60000 });
      if (!r.ok) throw new Error(r.error || '卸载失败');
      reportUninstallOutcome(slug, r.result || {}, keepData);
      await load();
      await loadMarket();
    } catch (e) { notify.error('卸载失败：' + e.message + timeoutSuffix(e)); }
    finally { setMarketBusy(''); setUninstallKeepData(false); endBusy(); }
  };
  const uninstallOpenOrpheusPlugin = async (slug, keepData) => {
    if (!beginBusy('正在卸载 ' + slug, '正在清理插件文件和运行状态…')) { notify.info('已有操作正在进行'); return; }
    setMarketBusy(slug);
    try {
      const r = await apiPost('/api/open-orpheus/plugins/uninstall', { slug, keepData: !!keepData }, { timeoutMs: 60000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '卸载失败');
      const res = r.result || {};
      if (res.ok === false) throw new Error(res.error || '卸载失败');
      reportUninstallOutcome(res.slug || slug, res, keepData);
      await reloadOpenOrpheusAfterPluginChange('插件已卸载');
      scheduleHostReload([1000, 3000, 6000]);
      await load();
      try { await loadMarket(); } catch (e) {}
    } catch (e) { notify.error('卸载失败：' + ((e && e.message) || e)); }
    finally { setMarketBusy(''); setUninstallKeepData(false); endBusy(); }
  };
  const cleanupStorageResidue = async () => {
    if (!storageResidue) return;
    try {
      const r = await apiPost('/api/plugin-storage/cleanup', { slug: storageResidue.slug });
      if (!r.ok) throw new Error(r.error || '清理失败');
      const removed = (r.removed || []).length;
      notify.success('已清理 ' + removed + ' 个残留 localStorage key');
      setStorageResidue(null);
    } catch (e) { notify.error('清理失败：' + e.message); }
  };

  const openDetail = (r) => {
    setDetail(r);
    setCfgValues(Object.assign({}, (r && r.config) || {}));
    setSecretKeys([]);
    const slug = r && r.slug ? String(r.slug) : '';
    const skipExtraLookups = isOpenOrpheusMode;
    setChangelogState({ open: false, loading: !skipExtraLookups && !!slug, slug: slug, text: '', filename: '', available: false, truncated: false, error: '' });
    if (slug && !skipExtraLookups) {
      apiGet('/api/secrets/list?prefix=' + encodeURIComponent('plugin.' + slug + '.')).then((res) => setSecretKeys((res && res.keys) || [])).catch(() => {});
      apiGet('/api/plugins/changelog?slug=' + encodeURIComponent(slug)).then((res) => {
        const result = res && res.result;
        setChangelogState((prev) => prev.slug !== slug ? prev : ({ open: false, loading: false, slug: slug, text: String((result && result.text) || ''), filename: String((result && result.filename) || ''), available: !!(result && result.text), truncated: !!(result && result.truncated), error: res && res.ok === false ? String(res.error || '读取失败') : '' }));
      }).catch((e) => { setChangelogState((prev) => prev.slug === slug ? Object.assign({}, prev, { loading: false, error: String((e && e.message) || e) }) : prev); });
    }
  };

  const schemaDefaults = (plugin) => {
    const out = {};
    const props = (plugin && plugin.configSchema && plugin.configSchema.properties) || {};
    Object.keys(props).forEach((name) => {
      const schema = props[name] || {};
      if (!isConfigNoticeField(schema) && schema.default !== undefined) out[name] = schema.default;
    });
    return out;
  };

  const focusConfigField = (name) => {
    try {
      const el = document.getElementById('cfg-field-' + name);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const target = el.querySelector('input:not([type="hidden"]), textarea, button, [tabindex]');
      if (target && typeof target.focus === 'function') target.focus();
    } catch (e) {}
  };

  const isOoV2ConfigPlugin = (plugin) => isOpenOrpheusMode && Number(plugin && plugin.apiVersion) === 2;
  const fetchSecretKeysFor = async (plugin) => {
    if (isOoV2ConfigPlugin(plugin)) {
      if (!Array.isArray(plugin.permissions) || plugin.permissions.indexOf('secrets') < 0) return [];
      const r = await apiPost('/api/open-orpheus/action', { action: 'list-plugin-secrets', slug: plugin.slug });
      const data = r && r.result && r.result.result;
      if (!r || !r.ok || !data || data.ok !== true) throw new Error((r && r.error) || (r && r.result && r.result.error) || (data && data.error) || '读取密钥失败');
      return (Array.isArray(data.keys) ? data.keys : []).map((n) => 'plugin.' + plugin.slug + '.' + n);
    }
    const fresh = await apiGet('/api/secrets/list?prefix=' + encodeURIComponent('plugin.' + plugin.slug + '.'));
    return (fresh && fresh.keys) || [];
  };
  const saveConfigFor = async (plugin) => {
    if (!plugin) return false;
    if (isOpenOrpheusMode && !(Number(plugin.apiVersion) === 2 && plugin.configSchema && plugin.configSchema.properties)) { notifyOOModePlaceholder('配置保存'); return false; }
    const props = (plugin.configSchema && plugin.configSchema.properties) || {};
    const normal = Object.assign({}, schemaDefaults(plugin), cfgValues);
    Object.keys(props).forEach((name) => { if (isConfigNoticeField(props[name])) delete normal[name]; });
    const fieldErrors = validateConfigFields(props, normal);
    const errorNames = Object.keys(fieldErrors);
    if (errorNames.length) {
      const touched = {};
      Object.keys(props).forEach((name) => { touched[name] = true; });
      setCfgTouched(touched);
      setCfgShowErrors(true);
      setCfgFormError('有 ' + errorNames.length + ' 个字段需要修正：' + (props[errorNames[0]].title || errorNames[0]) + '：' + fieldErrors[errorNames[0]]);
      notify.error('请先修正 ' + errorNames.length + ' 个字段');
      const firstSchema = props[errorNames[0]] || {};
      const firstGroup = String(firstSchema.group || firstSchema.section || '常规');
      const groupMeta = plugin.configSchema && plugin.configSchema.groups && plugin.configSchema.groups[firstGroup];
      if (groupMeta && groupMeta.collapsible === true) {
        setCfgGroupOpen((prev) => Object.assign({}, prev, { [String(plugin.slug || '') + '::' + firstGroup]: true }));
      }
      window.setTimeout(() => focusConfigField(errorNames[0]), 60);
      return false;
    }
    setCfgSaving(true);
    setCfgFormError('');
    try {
      const pendingSecrets = [];
      for (const name of Object.keys(props)) {
        if (!isConfigSecretField(props[name])) continue;
        const v = cfgValues[name];
        delete normal[name];
        if (v !== undefined && v !== null && String(v).length > 0) pendingSecrets.push([name, String(v)]);
      }
      for (const [name, value] of pendingSecrets) {
        if (isOoV2ConfigPlugin(plugin)) {
          const r = await apiPost('/api/open-orpheus/action', { action: 'set-plugin-secret', slug: plugin.slug, name, value });
          const data = r && r.result && r.result.result;
          if (!r || !r.ok || !data || data.ok !== true) throw new Error('密钥保存失败：' + name + (r && r.error ? '：' + r.error : ''));
        } else {
          const r = await apiPost('/api/secrets/set', { key: 'plugin.' + plugin.slug + '.' + name, value });
          if (!r.ok) throw new Error('密钥保存失败：' + name);
        }
      }
      const r2 = await apiPost('/api/plugin-config', { slug: plugin.slug, config: normal, notify: true });
      if (!r2.ok) throw new Error(r2.error || '保存失败');
      let freshKeys = secretKeys;
      try { freshKeys = await fetchSecretKeysFor(plugin); } catch (e) {}
      setSecretKeys(freshKeys);
      const saved = Object.assign({}, normal);
      setCfgValues(saved);
      setCfgBaseline(saved);
      setCfgTouched({});
      setCfgShowErrors(false);
      setCfgFormError('');
      notify.success(pendingSecrets.length ? '配置与密钥已保存' : '配置已保存');
      await load();
      return true;
    } catch (e) {
      setCfgFormError('保存失败：' + e.message);
      notify.error('保存失败：' + e.message);
      return false;
    } finally { setCfgSaving(false); }
  };

  const pickSchemaFileFor = async (plugin, name, schema, onChange) => {
    if (cfgFilePicking || isOpenOrpheusMode) return;
    setCfgFilePicking(name);
    try {
      const accept = Array.isArray(schema.accept) && schema.accept.length ? schema.accept : ['*/*'];
      const r = await apiPost('/api/plugin-data/pick-file', {
        slug: plugin.slug,
        accept: accept,
        maxBytes: typeof schema.maxBytes === 'number' ? schema.maxBytes : undefined
      }, { timeoutMs: 180000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '选择文件失败');
      const result = r.result || {};
      if (!result.path) throw new Error('没有返回文件路径');
      onChange(result.path);
      notify.success('已选择文件：' + (result.name || result.path));
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (!/未选择文件/.test(msg)) notify.error('选择文件失败：' + msg);
    } finally { setCfgFilePicking(''); }
  };

  const renderSchemaFieldFor = (plugin, name, schema, error) => {
    const val = cfgValues[name] !== undefined ? cfgValues[name] : schema.default;
    const onChange = (v) => {
      setCfgValues((prev) => Object.assign({}, prev, { [name]: v }));
      setCfgTouched((prev) => Object.assign({}, prev, { [name]: true }));
      if (cfgFormError) setCfgFormError('');
    };
    const kind = configFieldKind(schema);
    const errProp = error ? 'error' : undefined;
    if (kind === 'boolean') return <Switch checked={!!val} onChange={onChange} />;
    if (kind === 'color') {
      return (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="color" value={toColorPickerValue(val)} onChange={(e) => onChange(e.target.value)} style={{ width: 42, height: 32, padding: 0, border: '1px solid #3a3c44', borderRadius: 6, background: 'transparent', cursor: 'pointer' }} />
          <Input allowClear value={val || ''} status={errProp} placeholder="#RRGGBB" onChange={onChange} />
        </div>
      );
    }
    if (kind === 'slider') {
      const min = typeof schema.minimum === 'number' ? schema.minimum : 0;
      const max = typeof schema.maximum === 'number' ? schema.maximum : 100;
      const step = typeof schema.multipleOf === 'number' && schema.multipleOf > 0 ? schema.multipleOf : 1;
      const n = Number(val);
      const safeVal = val !== undefined && val !== null && val !== '' && Number.isFinite(n) ? n : min;
      const numProps = { min, max, step };
      if (schema.type === 'integer') numProps.precision = 0;
      return (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, minWidth: 0 }}><Slider min={min} max={max} step={step} value={safeVal} onChange={onChange} /></div>
          <InputNumber {...numProps} style={{ width: 100, flexShrink: 0 }} value={safeVal} error={!!error} onChange={onChange} />
        </div>
      );
    }
    if (kind === 'number') {
      const numProps = {};
      if (typeof schema.minimum === 'number') numProps.min = schema.minimum;
      if (typeof schema.maximum === 'number') numProps.max = schema.maximum;
      if (typeof schema.multipleOf === 'number') numProps.step = schema.multipleOf;
      if (schema.type === 'integer') numProps.precision = 0;
      return <InputNumber style={{ width: '100%' }} value={val} error={!!error} onChange={onChange} {...numProps} />;
    }
    if (kind === 'date') {
      return <DatePicker allowClear style={{ width: 240 }} value={val || undefined} placeholder="YYYY-MM-DD" onChange={(v) => onChange(v || '')} />;
    }
    if (kind === 'file') {
      return (
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <Input allowClear value={val || ''} status={errProp} placeholder={schema.placeholder || '选择文件后自动填入路径'} onChange={onChange} />
          <Button loading={cfgFilePicking === name} onClick={() => pickSchemaFileFor(plugin, name, schema, onChange)}>{schema.buttonText || '选择文件…'}</Button>
        </div>
      );
    }
    if (kind === 'font') return <FontFamilySelect value={val || ''} onChange={onChange} placeholder={schema.placeholder || '默认字体'} error={!!error} />;
    if (kind === 'select') return <Select allowClear style={{ width: '100%' }} value={val} options={schema.enum.map((x) => ({ label: String(x), value: x }))} onChange={onChange} />;
    if (kind === 'secret') {
      const isSet = secretKeys.some((k) => k === 'plugin.' + plugin.slug + '.' + name);
      return <Input.Password allowClear value={val || ''} status={errProp} placeholder={isSet ? '已设置（留空保持不变）' : '未设置'} onChange={onChange} />;
    }
    if (kind === 'textarea') return <Input.TextArea autoSize={{ minRows: 3, maxRows: 8 }} status={errProp} value={val || ''} placeholder={schema.placeholder || ''} onChange={onChange} />;
    return <Input allowClear value={val || ''} status={errProp} placeholder={schema.placeholder || ''} onChange={onChange} />;
  };
  const postClientFocusMessage = () => {
    try {
      if (window.chrome && window.chrome.webview) {
        const message = isOpenOrpheusMode ? 'focus-client:open-orpheus' : 'focus-client';
        window.chrome.webview.postMessage(message);
        setTimeout(function () { try { window.chrome.webview.postMessage(message); } catch (e) {} }, 600);
      }
    } catch (e) {}
  };
  const openConfigPageFor = async (plugin) => {
    if (!plugin) return;
    if (isOpenOrpheusMode) { await openOpenOrpheusConfig(plugin); return; }
    try {
      const r = await apiPost('/api/runtime/config-page', { slug: plugin.slug });
      postClientFocusMessage();
      if (r.ok) notify.success('已请求在客户端内打开设置页');
      else notify.error('失败：' + (r.error || '未知'));
    } catch (e) { notify.error('失败：' + e.message); }
  };

  const openOpenOrpheusConfig = async (plugin) => {
    if (!plugin || !plugin.slug) return;
    try {
      const r = await apiPost('/api/open-orpheus/action', { action: 'open-config', slug: plugin.slug });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '打开配置失败');
      if (r.result && r.result.ok === false) throw new Error(r.result.error || r.result.message || '打开配置失败');
      postClientFocusMessage();
      notify.success('已在 Open Orpheus 中打开「' + (plugin.name || plugin.slug) + '」的配置页');
    } catch (e) {
      notify.error('打开配置失败：' + ((e && e.message) || e));
    }
  };

  const openConfigFor = async (plugin) => {
    if (!plugin) return;
    const initial = Object.assign({}, schemaDefaults(plugin), plugin.config || {});
    setConfigSlug(plugin.slug);
    setCfgValues(initial);
    setCfgBaseline(Object.assign({}, initial));
    setCfgGroupOpen({});
    setCfgTouched({});
    setCfgShowErrors(false);
    setCfgFormError('');
    setCfgLeaveOpen(false);
    cfgLeaveActionRef.current = null;
    setSecretKeys([]);
    setView('config');
    fetchSecretKeysFor(plugin).then((keys) => setSecretKeys(keys)).catch(() => setSecretKeys([]));
  };
  const toggleSafeMode = async (on) => {
    if (isOpenOrpheusMode) { notifyOOModePlaceholder('安全模式'); return; }
    try {
      await apiPost('/api/safety/mode', { safeMode: on });
      notify.success(on ? '已开启安全模式（插件不会加载）' : '已关闭安全模式（插件将自动加载）');
      load();
    } catch (e) { notify.error('操作失败：' + e.message); }
  };

  const restartClient = () => {
    if (clientBusy) return;
    if (isOpenOrpheusMode) {
      const oo = ctx && ctx.openOrpheus;
      const caps = oo && oo.host && oo.host.capabilities;
      if (!oo) { notify.info('Open Orpheus 状态尚未加载，请稍后重试。'); return; }
      if (oo.available === false) { notify.info(oo.message || 'Open Orpheus 兼容层插件未安装或不可用；请先在 Orpheus 页检查兼容层插件。'); return; }
      if (oo.controlAvailable === false) {
        if (oo.controlReason === 'no-control-file') notify.info('Open Orpheus 未运行，或兼容层插件已停用/尚未完成注入；请先启动 Open Orpheus 后重试。');
        else notify.info('Open Orpheus 控制通道不可用（' + (oo.controlReason || '未知原因') + '）；请确认 Open Orpheus 正在运行后重试。');
        return;
      }
      if (!caps || caps.restart !== true) { notify.info('当前兼容层插件不支持重启（需要 alpha.6 或更新）；请先在 Orpheus 页更新兼容层插件'); return; }
    }
    setRestartConfirmOpen(true);
  };

  const confirmRestartClient = async () => {
    if (clientBusy) return;
    setRestarting(true);
    setClientBusy(true);
    try {
      if (isOpenOrpheusMode) {
        const r = await apiPost('/api/open-orpheus/action', { action: 'restart' });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '重启失败');
        if (r.result && r.result.ok === false) throw new Error(r.result.error || r.result.message || '重启失败');
        setRestartConfirmOpen(false);
        notify.success('已请求重启 Open Orpheus，等待重新注入…');
        scheduleHostReload([800, 1800, 3500, 6000, 10000, 16000, 24000, 35000]);
        return;
      }
      const r = await apiPost('/api/client/start', {});
      if (!r.ok) throw new Error(r.error || '启动失败');
      notify.success('客户端已重启并等待注入（端口 ' + r.port + '）');
      setRestartConfirmOpen(false);
      load();
    } catch (e) { notify.error('重启失败：' + ((e && e.message) || e)); }
    finally { setRestarting(false); setClientBusy(false); }
  };

  const reloadPage = async () => {
    if (clientBusy) return;
    setClientBusy(true);
    try {
      if (isOpenOrpheusMode) {
        const r = await apiPost('/api/open-orpheus/action', { action: 'reload' });
        if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '重载失败');
        if (r.result && r.result.ok === false) throw new Error(r.result.error || r.result.message || '重载失败');
        notify.success('已请求重载客户端页面');
        scheduleHostReload([1000, 3000]);
      } else {
        const r = await apiPost('/api/runtime/reload', {});
        if (r && r.reloaded) notify.success('已请求重载客户端页面'); else notify.error('重载失败：客户端未注入');
      }
    }
    catch (e) {
      const msg = String((e && e.message) || e);
      if (isOpenOrpheusMode && /^HTTP 503/.test(msg)) notify.error('重载失败：Open Orpheus 未运行或兼容层尚未完成注入；请先启动 Open Orpheus。');
      else notify.error('重载失败：' + msg);
    }
    finally { setClientBusy(false); }
  };

  const columns = [
    {
      title: '插件', dataIndex: 'name',
      render: (v, r) => (
        <div>
          <div style={{ color: '#e8e8ea', fontWeight: 600 }}>{v || r.slug} {compatTag(r, runtimeStatus)} {r.hasExecutables ? <Tag color="orange">含外部程序</Tag> : null} {r.hijackCount ? <Tag color="orange">Hijack {r.hijackCount}</Tag> : null}</div>
          <div className="ncm-muted">{r.slug} · {TYPE_LABEL[r.type] || r.type || '扩展'} · {r.source === 'dev' ? '开发目录' : '插件包'}</div>
        </div>
      )
    },
    { title: '版本', dataIndex: 'version', width: 110 },
    { title: '作者', dataIndex: 'author', width: 170 },
    {
      title: '启用', dataIndex: 'disabled', width: 100,
      render: (v, r) => <Switch checked={!v} disabled={!r.ok || !!r.nativePlugin} onChange={() => toggle(r)} />
    },
    {
      title: '操作', width: 140,
      render: (_, r) => <Space><Button size="mini" onClick={() => openDetail(r)}>详情</Button></Space>
    }
  ];

  const okCount = plugins.filter((p) => p.ok).length;
  const disabledCount = plugins.filter((p) => p.disabled).length;

  const doInstallLocal = async (file, filename) => {
    if (!beginBusy('正在安装本地插件', '正在写入插件文件并检查槽位…')) { notify.info('已有操作正在进行'); return; }
    setLocalInstalling(true);
    try {
      if (isOpenOrpheusMode) {
        const r = await apiPostBinary('/api/open-orpheus/plugins/install-local-binary?filename=' + encodeURIComponent(filename), file, { timeoutMs: 300000 });
        if (!r || !r.ok) throw new Error((r && r.error) || '安装失败');
        const res = r.result || {};
        if (res.ok === false) throw new Error(res.error || '安装失败');
        notify.success('已安装本地插件 ' + (res.slug || filename) + (res.replaced ? '（已替换旧文件：' + res.replaced + '）' : ''));
        await reloadOpenOrpheusAfterPluginChange('插件已安装');
        scheduleHostReload([1000, 3000, 6000]);
        await load();
        return;
      }
      const r = await apiPostBinary('/api/plugins/install-local-binary?filename=' + encodeURIComponent(filename), file, { timeoutMs: 300000 });
      if (!r || !r.ok) throw new Error((r && r.error) || '安装失败');
      const res = r.result || {};
      notify.success('已安装本地插件 ' + (res.slug || filename) + (res.pluginsDisabled && res.pluginsDisabled.length ? '；已停用槽位冲突插件: ' + res.pluginsDisabled.join(', ') : (res.themesDisabled && res.themesDisabled.length ? '；已停用旧主题: ' + res.themesDisabled.join(', ') : '')));
      await load();
      if (view === 'market') await loadMarket();
    } catch (e) { notify.error('本地安装失败：' + e.message + timeoutSuffix(e)); }
    finally { setLocalInstalling(false); endBusy(); if (localPluginInput.current) localPluginInput.current.value = ''; }
  };

  const installLocalPlugin = async (file) => {
    if (!file) return;
    if (!beginBusy('正在检查本地插件', '正在读取并校验插件包…')) { notify.info('已有操作正在进行'); if (localPluginInput.current) localPluginInput.current.value = ''; return; }
    setLocalInstalling(true);
    let pending = null;
    try {
      const inspectPath = isOpenOrpheusMode ? '/api/open-orpheus/plugins/inspect-local-binary' : '/api/plugins/inspect-local-binary';
      const insp = await apiPostBinary(inspectPath + '?filename=' + encodeURIComponent(file.name), file, { timeoutMs: 120000 });
      if (!insp || !insp.ok) throw new Error((insp && insp.error) || '插件包检查失败');
      const info = insp.result || {};
      pending = { filename: file.name, file: file, manifest: info };
    } catch (e) { notify.error('本地安装失败：' + e.message + timeoutSuffix(e)); }
    finally { setLocalInstalling(false); endBusy(); if (localPluginInput.current) localPluginInput.current.value = ''; }
    if (pending) setLocalInstallPending(pending);
  };

  const pluginsView = (
    <>
      {hijackRestartPending.length ? (
        <Alert
          type="warning"
          style={{ marginBottom: 12 }}
          content={(
            <Space>
              <span>Hijack 规则尚未生效：{hijackRestartNames}。Open Orpheus 只在兼容层激活时读取 Hijack 规则，重载页面不够；请完整重启 Open Orpheus。</span>
              <Button size="mini" status="warning" onClick={restartClient} disabled={clientBusy}>重启 Open Orpheus</Button>
            </Space>
          )}
        />
      ) : null}
      {enabledThemes.length > 1 ? <Alert type="warning" style={{ marginBottom: 12 }} content={'检测到多个主题同时启用：' + enabledThemes.map((p) => p.name || p.slug).join('、') + '。一次只能启用一个主题，请禁用多余主题。'} /> : null}
      <Row gutter={16}>
        <Col span={6}><Card><Text className="ncm-muted">客户端版本</Text><div className="ncm-stat">{ctx ? ctx.clientVersion || '未知' : '-'}</div></Card></Col>
        <Col span={6}><Card><Text className="ncm-muted">注入状态</Text><div className="ncm-stat">{ctx ? (ctx.attached ? '已注入' : (ctx.clientRunning ? '运行中（未注入）' : '未运行')) : '-'}</div></Card></Col>
        <Col span={6}><Card><Text className="ncm-muted">插件（有效/总数）</Text><div className="ncm-stat">{plugins.length ? okCount + ' / ' + plugins.length : '-'}</div></Card></Col>
        <Col span={6}><Card><Text className="ncm-muted">已禁用</Text><div className="ncm-stat">{disabledCount}</div></Card></Col>
      </Row>
      <Card style={{ marginTop: 16 }}>
        <Tabs
          activeTab={tab}
          onChange={(k) => setTab(k)}
          extra={(
            <>
              <input ref={localPluginInput} type="file" accept=".plugin" style={{ display: 'none' }} onChange={(e) => installLocalPlugin(e.target.files && e.target.files[0])} />
              <Button loading={localInstalling} onClick={() => localPluginInput.current && localPluginInput.current.click()}>安装本地插件</Button>
            </>
          )}
        >
          <TabPane key="all" title="全部" />
          <TabPane key="theme" title="主题" />
          <TabPane key="player" title="播放页" />
          <TabPane key="combo" title="主题+播放页" />
          <TabPane key="extension" title="扩展" />
          <TabPane key="library" title="依赖/库" />
          <TabPane key="disabled" title="已禁用" />
        </Tabs>
        <Table rowKey={(r) => r.slug || r.file} columns={columns} data={filtered} pagination={false} />
      </Card>
      <div className="ncm-footer ncm-muted">独立管理器 · 插件目录：{ctx ? ctx.pluginsDir : '-'} · <Button size="mini" onClick={() => openFolder('plugins')}>打开目录</Button></div>
    </>
  );

  const marketInstalled = (r) => plugins.some((p) => p.slug === r.slug);
  const marketUpdateBlocked = (r, inst) => {
    if (!inst) return false;
    if (verCmp(inst.version, r.version) >= 0) return false;
    return !!(inst.ncm3Compatible === true && marketCompatibility(r).level !== 'ok');
  };
  const marketUpdatable = (r) => {
    const inst = plugins.find((p) => p.slug === r.slug);
    return !!(inst && verCmp(inst.version, r.version) < 0 && !marketUpdateBlocked(r, inst));
  };
  const marketQuery = String(marketQ || '').trim().toLowerCase();
  const marketTabMatch = (r) => {
    if (marketTab === 'updatable') return marketUpdatable(r);
    if (marketTab === 'installed') return marketInstalled(r);
    return true;
  };
  const marketMatches = (r, skipType, skipCompat) => {
    const type = String(r.type || 'extension').toLowerCase();
    if (!skipType && marketType !== 'all' && type !== marketType) return false;
    const compat = marketCompatibility(r).level;
    if (!skipCompat) {
      if (marketCompat === 'v2') { if (!isV2MarketEntry(r)) return false; }
      else if (marketCompat === 'available') { if (compat === 'blocked') return false; }
      else if (marketCompat === 'blocked') { if (compat !== 'blocked') return false; }
      else if (compat !== marketCompat) return false;
    }
    if (marketQuery) {
      const hay = [r.name, r.slug, r.author, r.description].map((x) => String(x || '')).join(' ').toLowerCase();
      if (hay.indexOf(marketQuery) < 0) return false;
    }
    return true;
  };
  const marketFacetRows = marketEntries.filter((r) => marketMatches(r));
  const marketScoped = marketFacetRows.filter((r) => marketTabMatch(r));
  const marketTypeRows = marketEntries.filter((r) => marketMatches(r, true, false));
  const marketCompatRows = marketEntries.filter((r) => marketMatches(r, false, true));
  const marketTabCounts = {
    all: marketFacetRows.length,
    updatable: marketFacetRows.filter((r) => marketUpdatable(r)).length,
    installed: marketFacetRows.filter((r) => marketInstalled(r)).length
  };
  const marketTypeCounts = { all: marketTypeRows.length, extension: 0, theme: 0, dependency: 0, library: 0 };
  marketTypeRows.forEach((r) => { const k = String(r.type || 'extension').toLowerCase(); if (Object.prototype.hasOwnProperty.call(marketTypeCounts, k)) marketTypeCounts[k]++; });
  const marketCompatCounts = { available: 0, ok: 0, legacy: 0, blocked: 0, v2: 0 };
  marketCompatRows.forEach((r) => { const k = marketCompatibility(r).level; if (isV2MarketEntry(r)) marketCompatCounts.v2++; if (k === 'ok' || k === 'legacy') { marketCompatCounts.available++; marketCompatCounts[k]++; } else if (k === 'blocked') marketCompatCounts.blocked++; });
  const marketTypeOptions = [
    { label: '全部 (' + marketTypeCounts.all + ')', value: 'all' },
    { label: '扩展 (' + marketTypeCounts.extension + ')', value: 'extension' },
    { label: '主题 (' + marketTypeCounts.theme + ')', value: 'theme' },
    { label: '依赖 (' + marketTypeCounts.dependency + ')', value: 'dependency' },
    { label: '库 (' + marketTypeCounts.library + ')', value: 'library' }
  ];
  const marketCompatOptions = [
    { label: '全部可用 (' + marketCompatCounts.available + ')', value: 'available' },
    { label: '3.x 兼容 (' + marketCompatCounts.ok + ')', value: 'ok' },
    { label: '索引未声明 (' + marketCompatCounts.legacy + ')', value: 'legacy' },
    { label: 'v2 插件 (' + marketCompatCounts.v2 + ')', value: 'v2' },
    { label: '不支持 (' + marketCompatCounts.blocked + ')', value: 'blocked' }
  ];
  const marketFiltered = (() => {
    const rows = marketScoped.slice();
    if (marketSort === 'name') rows.sort((a, b) => String(a.name || a.slug || '').localeCompare(String(b.name || b.slug || ''), 'zh-Hans-CN'));
    else if (marketSort === 'version') rows.sort((a, b) => verCmp(b.version, a.version));
    else if (marketSort === 'installed') rows.sort((a, b) => {
      const ai = marketInstalled(a) ? 0 : 1;
      const bi = marketInstalled(b) ? 0 : 1;
      if (ai !== bi) return ai - bi;
      return String(a.name || a.slug || '').localeCompare(String(b.name || b.slug || ''), 'zh-Hans-CN');
    });
    return rows;
  })();
  const resetMarketFilters = () => { setMarketTab('all'); setMarketType('all'); setMarketCompat('available'); setMarketSort('default'); setMarketQ(''); };

  const marketView = (
    <>
      {marketError ? <Alert type="error" style={{ marginBottom: 12 }} content={'市场：' + marketError} /> : null}
      <Card style={{ marginTop: 16 }} title="插件源" extra={<Button size="mini" onClick={() => setMarketSourcesExpanded((v) => !v)}>{marketSourcesExpanded ? '收起' : '管理插件源 (' + marketSources.length + ')'}</Button>}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
          <span className="ncm-muted">当前插件源</span>
          <Select
            style={{ width: 340, maxWidth: '100%' }}
            value={marketSourceId || undefined}
            placeholder="选择插件源"
            options={marketSources.map((s) => ({ label: s.name, value: s.id }))}
            onChange={changeMarketSource}
          />
        </div>
        <div className="ncm-muted" style={{ marginBottom: 10 }}>市场列表、安装、更新和依赖解析都使用当前插件源。</div>
        {marketSourcesExpanded ? (
          <>
            <div className="ncm-muted" style={{ marginBottom: 8 }}>内置源不可移除；人工添加的源添加前会校验 plugins.json，名称自动取自地址。</div>
            {marketSources.map((s) => (
              <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8, flexWrap: 'wrap' }}>
                <Tag color="arcoblue">{s.name}</Tag>
                {s.builtIn ? <Tag color="gray">内置</Tag> : null}
                {s.ownerSlug ? <Tag color="purple">插件 {s.ownerSlug}</Tag> : null}
                <span className="ncm-muted" style={{ flex: 1, wordBreak: 'break-all' }}>{s.baseUrl}</span>
                {s.builtIn ? null : <Button size="mini" onClick={() => removeMarketSource(s.id)}>移除</Button>}
              </div>
            ))}
          </>
        ) : null}
        <Space style={{ marginTop: 8 }}>
          {marketSourcesExpanded ? <Input style={{ width: 'min(420px, 100%)' }} placeholder="https://.../（插件源根目录，需有 plugins.json）" value={marketSourceInput} onChange={setMarketSourceInput} /> : null}
          {marketSourcesExpanded ? <Button loading={marketSourceAdding} onClick={addMarketSource}>添加源</Button> : null}
          <Button type="primary" loading={marketLoading} onClick={loadMarket}>刷新索引</Button>
        </Space>
      </Card>
      <Card style={{ marginTop: 16 }} title={'市场插件（' + marketFiltered.length + ' / ' + marketEntries.length + '）'}>
        <Tabs activeTab={marketTab} onChange={setMarketTab} type="line">
          <TabPane key="all" title={'全部 ' + marketTabCounts.all} />
          <TabPane key="updatable" title={'可更新 ' + marketTabCounts.updatable} />
          <TabPane key="installed" title={'已安装 ' + marketTabCounts.installed} />
        </Tabs>
        <div className="ncm-market-filters">
          <span className="ncm-filter-label">类型</span>
          <Select style={{ width: 140 }} value={marketType} onChange={setMarketType} options={marketTypeOptions} />
          <span className="ncm-filter-label">兼容性</span>
          <Select style={{ width: 176 }} value={marketCompat} onChange={setMarketCompat} options={marketCompatOptions} />
          <span className="ncm-filter-label">排序</span>
          <Select
            style={{ width: 132 }}
            value={marketSort}
            onChange={setMarketSort}
            options={[
              { label: '默认', value: 'default' },
              { label: '名称 A-Z', value: 'name' },
              { label: '版本从新到旧', value: 'version' },
              { label: '已安装优先', value: 'installed' }
            ]}
          />
          <div style={{ flex: '0 0 180px', width: 180, maxWidth: '100%' }}>
            <Input.Search
              allowClear
              placeholder="搜索插件"
              style={{ width: '100%' }}
              value={marketQ}
              onChange={setMarketQ}
            />
          </div>
          {(marketTab !== 'all' || marketType !== 'all' || marketCompat !== 'available' || marketSort !== 'default' || marketQuery) ? <Button size="mini" onClick={resetMarketFilters}>重置筛选</Button> : null}
        </div>
        <div className="ncm-muted" style={{ marginBottom: 10 }}>
          类型与兼容性可以组合筛选；默认显示全部可用插件（含索引未声明），只有选择「不支持」时才显示原生/不兼容条目。
        </div>
        {marketFiltered.length ? <Table
          rowKey="slug"
          className="ncm-market-table"
          tableLayoutFixed
          pagination={false}
          data={marketFiltered}
          columns={[
            { title: '预览', width: 72, align: 'left', render: (_, r) => (r.preview || r.description) ? <Button size="mini" onClick={() => setPreviewEntry(r)}>预览</Button> : <Button size="mini" disabled title="没有预览图和描述">预览</Button> },
            { title: '插件', dataIndex: 'name', width: 292, align: 'left', render: (v, r) => {
  const compat = marketCompatibility(r);
  return (
    <div>
      <div style={{ color: '#e8e8ea', fontWeight: 600 }}>{v}</div>
      <div className="ncm-muted" style={{ fontSize: 11, marginTop: 2, wordBreak: 'break-all' }}>{r.slug}</div>
      <div style={{ margin: '6px 0 4px', display: 'flex', gap: 6, flexWrap: 'wrap' }}><Tag color="arcoblue">{TYPE_LABEL[String(r.type || 'extension')] || r.type || '扩展'}</Tag>{isV2MarketEntry(r) ? <Tag color="purple">v2</Tag> : null}<Tag color={compat.level === 'ok' ? 'green' : (compat.level === 'blocked' ? 'orange' : 'gray')}>{compat.text}</Tag></div>
      {r.description ? <div className="ncm-muted ncm-market-desc" title={r.description}>{r.description}</div> : null}
    </div>
  );
} },
            { title: '版本', dataIndex: 'version', width: 70, align: 'left' },
            { title: '作者', dataIndex: 'author', width: 90, align: 'left', render: (v) => <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={String(v || '')}>{v}</div> },
            { title: '状态', width: 100, align: 'left', render: (_, r) => {
              const inst = plugins.find((p) => p.slug === r.slug);
              if (!inst) return <Tag color="gray">未安装</Tag>;
              if (verCmp(inst.version, r.version) < 0) {
                return marketUpdateBlocked(r, inst) ? <Tag color="orange">更新受限</Tag> : <Tag color="arcoblue">可更新</Tag>;
              }
              return <Tag color="green">已安装</Tag>;
            } },
            { title: '操作', width: 140, align: 'left', render: (_, r) => {
              const inst = plugins.find((p) => p.slug === r.slug);
              const hasUpdate = !!(inst && verCmp(inst.version, r.version) < 0);
              const blockedUpdate = !!(inst && hasUpdate && marketUpdateBlocked(r, inst));
              return (
                <Space size={6}>
                  {!inst ? <Button size="mini" type="primary" disabled={marketCompatibility(r).level === 'blocked'} loading={marketBusy === r.slug} onClick={() => installMarketPlugin(r)}>安装</Button> : null}
                  {inst && hasUpdate ? <Button size="mini" status={blockedUpdate ? 'warning' : undefined} type={blockedUpdate ? undefined : 'primary'} loading={marketBusy === r.slug} onClick={() => installMarketPlugin(r)}>更新</Button> : null}
                  {inst ? <Button size="mini" onClick={() => { setUninstallKeepData(false); setUninstallTarget(inst); }}>卸载</Button> : null}
                </Space>
              );
            } }
          ]}
        /> : (
          <div className="ncm-market-empty">
            <div>{marketEntries.length ? '没有符合当前筛选条件的插件。' : '当前插件源没有可用索引。'}</div>
            <Space style={{ marginTop: 12 }}>
              {marketEntries.length ? <Button size="small" onClick={resetMarketFilters}>重置筛选</Button> : <Button size="small" onClick={loadMarket}>刷新索引</Button>}
            </Space>
          </div>
        )}
      </Card>
    </>
  );

  const orpheusAdapterMeta = (orpheusAdapter && orpheusAdapter.adapter) || {};
  const orpheusAdapterPaths = (orpheusAdapter && orpheusAdapter.paths) || {};
  const orpheusAdapterInstalled = !!orpheusAdapterMeta.installed;
  const orpheusAdapterVersion = String(orpheusAdapterMeta.version || '');
  const orpheusLatestVersion = orpheusLatest ? String(orpheusLatest.version || String(orpheusLatest.tagName || '').replace(/^v/i, '')) : '';
  const orpheusLatestIsLatest = !!orpheusLatest && !!orpheusLatestVersion && !!orpheusAdapterVersion && compareSemverVersions(orpheusLatestVersion, orpheusAdapterVersion) <= 0;

  const orpheusView = (() => {
    const ov = orpheusAdapter || null;
    const env = (ov && ov.environment) || {};
    const ctrl = (ov && ov.control) || {};
    const ctrlState = ctrl.state || null;
    const inj = (ov && ov.injection) || {};
    const status = describeOrpheusStatus(ov);
    const hasInjection = !!inj.hasResults;
    const injectionSummary = hasInjection
      ? Number(inj.loadedCount || 0) + ' / ' + Number(inj.pluginCount || 0) + ' 个已加载' + (inj.errorCount ? '，' + inj.errorCount + ' 个错误' : '')
      : '尚无注入结果';
    const injectionAt = hasInjection && inj.at ? formatDateTimeValue(inj.at) : '';
    const hasLatest = !!orpheusLatest && !!orpheusLatestVersion;
    const updateAvailable = hasLatest && orpheusAdapterInstalled && !orpheusLatestIsLatest;
    const installLatest = hasLatest && !orpheusAdapterInstalled;
    const installOrUpdateLabel = installLatest ? '安装最新版本 v' + orpheusLatestVersion : (updateAvailable ? '更新到 v' + orpheusLatestVersion : '');
    const installOrUpdate = () => { if (orpheusLatest) setOrpheusInstallConfirm({ kind: 'release', release: orpheusLatest }); };
    const localZip = () => orpheusAdapterInput.current && orpheusAdapterInput.current.click();
    return (
      <>
        {orpheusLoadError ? <Alert type="error" style={{ marginBottom: 12 }} content={'读取 Open Orpheus 兼容层状态失败：' + orpheusLoadError} /> : null}
        <Card title="兼容层插件">
          <div style={{ fontSize: 16, fontWeight: 600, color: '#e8e8ea', marginBottom: 6 }}>{status.title}</div>
          {status.detail ? <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 14 }}>{status.detail}</div> : null}
          <Space wrap>
            {installOrUpdateLabel ? <Button type="primary" onClick={installOrUpdate}>{installOrUpdateLabel}</Button> : null}
            <Button onClick={() => checkOrpheusAdapterLatest(false, true)} loading={orpheusLatestLoading}>{hasLatest ? '检查更新' : '检查最新版本'}</Button>
            <input ref={orpheusAdapterInput} type="file" accept=".zip" style={{ display: 'none' }} onChange={(e) => inspectOrpheusAdapterFile(e.target.files && e.target.files[0])} />
            <Button onClick={localZip}>从本地 ZIP 安装…</Button>
          </Space>
          {orpheusLatestError ? (
            <div style={{ marginTop: 10, color: '#ff7a7a', fontSize: 13 }}>
              检查更新失败：{orpheusLatestError}
              <Button size="mini" style={{ marginLeft: 8 }} onClick={() => checkOrpheusAdapterLatest(false, true)}>重试</Button>
            </div>
          ) : null}
          <div className="ncm-muted" style={{ marginTop: 10 }}>安装、更新或卸载后需完全退出并重新打开 Open Orpheus；管理器不修改 Open Orpheus 的设置数据库。</div>
          <div style={{ marginTop: 16, wordBreak: 'break-all' }}>
            <div className="ncm-row"><span className="ncm-k">当前版本</span><span className="ncm-v">{orpheusAdapterVersion || '未安装'}</span></div>
            <div className="ncm-row"><span className="ncm-k">Open Orpheus 版本</span><span className="ncm-v">{env.hostVersion || '-'}</span></div>
            <div className="ncm-row"><span className="ncm-k">最近注入结果</span><span className="ncm-v">{injectionSummary}{injectionAt ? <span className="ncm-muted"> · {injectionAt}</span> : null}</span></div>
          </div>
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', color: '#c9cdd4', userSelect: 'none' }}>详细状态与目录</summary>
            <div style={{ marginTop: 8, wordBreak: 'break-all' }}>
              <div className="ncm-row"><span className="ncm-k">兼容层插件名称</span><span className="ncm-v">{orpheusAdapterMeta.name || '-'}</span></div>
              <div className="ncm-row"><span className="ncm-k">兼容层插件 ID</span><span className="ncm-v">{orpheusAdapterMeta.id || '-'}</span></div>
              <div className="ncm-row"><span className="ncm-k">版本守卫</span><span className="ncm-v">{env.guardOk === true ? '通过' : env.guardOk === false ? '未通过' : '未知'}</span></div>
              <div className="ncm-row"><span className="ncm-k">控制通道</span><span className="ncm-v">{ctrl.available ? <Tag color="green">在线</Tag> : <Tag color="gray">未连接</Tag>}{!ctrl.available && ctrl.reason ? <span className="ncm-muted">（{ctrl.reason}）</span> : null}</span></div>
              <div className="ncm-row"><span className="ncm-k">实时注入状态</span><span className="ncm-v">{ctrlState ? (ctrlState.injected ? <Tag color="green">已注入</Tag> : <Tag color="gray">未注入</Tag>) : <span className="ncm-muted">{ctrl.available ? '等待状态' : '未连接；上方为最近一次结果'}</span>}</span></div>
              <div className="ncm-row"><span className="ncm-k">兼容层插件目录</span><span className="ncm-v">{orpheusAdapterPaths.adapterDir || '-'}</span></div>
              <div className="ncm-row"><span className="ncm-k">插件目录</span><span className="ncm-v">{orpheusAdapterPaths.userPluginsDir || '-'}</span></div>
            </div>
            <Space wrap style={{ marginTop: 10 }}>
              <Button size="small" onClick={() => openOrpheusFolder('adapter')}>打开兼容层插件目录</Button>
              <Button size="small" onClick={() => openOrpheusFolder('plugins')}>打开插件目录</Button>
              <Button size="small" onClick={() => openOrpheusFolder('logs')}>打开日志目录</Button>
            </Space>
          </details>
          {orpheusAdapterInstalled ? (
            <div style={{ marginTop: 16, paddingTop: 14, borderTop: '1px solid #2a2b31', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <Button status="danger" onClick={() => setOrpheusUninstallOpen(true)}>卸载兼容层插件</Button>
              <span className="ncm-muted">只移除兼容层插件；ExtraNCM插件会保留。</span>
            </div>
          ) : null}
        </Card>
        {orpheusLatest ? (
          <Card style={{ marginTop: 16 }} title="兼容层更新">
            <div style={{ marginBottom: 12, wordBreak: 'break-all' }}>
              <div className="ncm-row"><span className="ncm-k">最新版本</span><span className="ncm-v">{orpheusLatestVersion || '-'}{orpheusLatest.prerelease ? <Tag color="orange" style={{ marginLeft: 8 }}>预发布</Tag> : null}{orpheusLatestIsLatest ? <Tag color="green" style={{ marginLeft: 8 }}>已是最新</Tag> : (orpheusAdapterInstalled ? <Tag color="orange" style={{ marginLeft: 8 }}>有可用更新</Tag> : null)}</span></div>
              <div className="ncm-row"><span className="ncm-k">发布时间</span><span className="ncm-v">{formatDateTimeValue(orpheusLatest.publishedAt)}</span></div>
              <div className="ncm-row"><span className="ncm-k">当前版本</span><span className="ncm-v">{orpheusAdapterVersion || '未安装'}</span></div>
              {orpheusLatest.name ? <div className="ncm-row"><span className="ncm-k">发布</span><span className="ncm-v">{orpheusLatest.name}{orpheusLatest.tagName ? '（' + orpheusLatest.tagName + '）' : ''}</span></div> : null}
              {orpheusLatest.zip ? <div className="ncm-row"><span className="ncm-k">更新包</span><span className="ncm-v">{orpheusLatest.zip.name || '-'}{(orpheusLatest.zip.size || 0) > 0 ? ' · ' + Math.round(orpheusLatest.zip.size / 1024) + ' KB' : ''}</span></div> : null}
            </div>
            {orpheusLatest.notes ? (
              <details style={{ marginBottom: 12 }}>
                <summary style={{ cursor: 'pointer', color: '#c9cdd4', userSelect: 'none' }}>更新说明</summary>
                <pre style={{ margin: '8px 0 0', padding: 10, background: 'rgba(255,255,255,0.04)', borderRadius: 6, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 260, overflow: 'auto' }}>{orpheusLatest.notes}</pre>
              </details>
            ) : <div className="ncm-muted" style={{ marginBottom: 12 }}>该版本没有更新说明。</div>}
          </Card>
        ) : null}
      </>
    );
  })();

  const setBootMaskField = (key, value) => setBootMaskDraft((prev) => {
    if (!prev) return prev;
    const next = Object.assign({}, prev, { [key]: value });
    if (key === 'backgroundImage' && !String(value || '').trim()) { next.backgroundBlur = false; next.backgroundDim = false; }
    return next;
  });

  const openBootMaskSettings = async () => {
    try {
      const r = await apiPost('/api/app/config', { op: 'read', key: 'app.bootMask', def: null });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '读取失败');
      const initial = normalizeBootMaskSettings(r.result);
      setBootMaskDraft(initial);
      setBootMaskBaseline(initial);
      setBootMaskPreviewImages({ backgroundImage: '', spinnerImage: '' });
      setBootMaskImageError('');
      setBootMaskLeaveOpen(false);
      setBootMaskPage(true);
    } catch (e) { notify.error('读取启动遮罩设置失败：' + ((e && e.message) || e)); }
  };

  const saveBootMaskSettings = async () => {
    if (!bootMaskDraft) return false;
    setBootMaskSaving(true);
    try {
      const value = normalizeBootMaskSettings(bootMaskDraft);
      const r = await apiPost('/api/app/config', { op: 'write', key: 'app.bootMask', value });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '保存失败');
      setBootMaskDraft(value);
      setBootMaskBaseline(value);
      notify.success('启动遮罩设置已保存；下次启动或重载客户端后生效');
      setBootMaskPage(false);
      return true;
    } catch (e) { notify.error('保存启动遮罩设置失败：' + ((e && e.message) || e)); return false; }
    finally { setBootMaskSaving(false); }
  };

  const pickBootMaskImage = async (field) => {
    if (!bootMaskDraft || bootMaskPicking) return;
    if (field !== 'backgroundImage' && field !== 'spinnerImage') return;
    setBootMaskPicking(field);
    try {
      const r = await apiPost('/api/app/pick-bootmask-image', {}, { timeoutMs: 180000 });
      if (!r || !r.ok) throw new Error((r && (r.error || r.message)) || '选择文件失败');
      const result = r.result || {};
      if (!result.path) throw new Error('没有返回文件路径');
      setBootMaskField(field, String(result.path));
      notify.success((field === 'backgroundImage' ? '已选择背景图片：' : '已选择进度圈动图：') + (result.name || result.path));
    } catch (e) {
      const msg = String((e && e.message) || e);
      if (!/未选择文件/.test(msg)) notify.error('选择文件失败：' + msg);
    } finally { setBootMaskPicking(''); }
  };

  const bootMaskBgInput = bootMaskDraft ? String(bootMaskDraft.backgroundImage || '') : '';
  const bootMaskSpinnerInput = bootMaskDraft ? String(bootMaskDraft.spinnerImage || '') : '';
  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(async () => {
      const next = { backgroundImage: bootMaskBgInput, spinnerImage: bootMaskSpinnerInput };
      const errors = [];
      for (const key of ['backgroundImage', 'spinnerImage']) {
        const value = String(next[key] || '');
        if (!value) continue;
        if (!isLocalBootMaskImagePath(value)) {
          if (!/^(?:https?:|data:)/i.test(value)) next[key] = '';
          continue;
        }
        try {
          const r = await apiPost('/api/app/bootmask-image', { path: value });
          if (cancelled) return;
          if (r && r.ok && r.result && r.result.dataUrl) next[key] = r.result.dataUrl;
          else throw new Error((r && (r.error || r.message)) || '读取失败');
        } catch (e) { errors.push(key === 'backgroundImage' ? '背景图片' : '动图'); }
      }
      if (cancelled) return;
      setBootMaskPreviewImages(next);
      setBootMaskImageError(errors.length ? ('无法读取本地图片：' + errors.join('、') + '（请确认路径存在且为图片文件）') : '');
    }, 200);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [bootMaskBgInput, bootMaskSpinnerInput]);

  const bootMaskPreviewBg = bootMaskDraft ? (isLocalBootMaskImagePath(bootMaskDraft.backgroundImage) ? bootMaskPreviewImages.backgroundImage : bootMaskDraft.backgroundImage) : '';
  const bootMaskPreviewSpinner = bootMaskDraft ? (isLocalBootMaskImagePath(bootMaskDraft.spinnerImage) ? bootMaskPreviewImages.spinnerImage : bootMaskDraft.spinnerImage) : '';
  const bootMaskPreviewCorner = !!bootMaskDraft && bootMaskDraft.position === 'bottom-right';
  const bootMaskHasBackground = !!(bootMaskDraft && String(bootMaskDraft.backgroundImage || '').trim());
  const bootMaskPreviewScale = bootMaskDraft ? Math.max(0.5, Math.min(2, (Number(bootMaskDraft.scalePercent) || 100) / 100)) : 1;
  const bootMaskPreviewText = '正在加载插件 1/5…';

  const bootMaskSettingsView = !bootMaskDraft ? (
    <Card title="启动遮罩"><div style={{ padding: 30, textAlign: 'center' }}><Spin /></div></Card>
  ) : (
    <>
      <Card title="遮罩预览">
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
          <div style={{ width: 360, height: 200, borderRadius: 10, border: '1px solid #2a2b31', overflow: 'hidden', position: 'relative', backgroundColor: bootMaskDraft.backgroundColor, display: 'flex', alignItems: bootMaskPreviewCorner ? 'flex-end' : 'center', justifyContent: bootMaskPreviewCorner ? 'flex-end' : 'center', padding: bootMaskPreviewCorner ? '0 18px 16px' : undefined, textAlign: bootMaskPreviewCorner ? 'right' : undefined, gap: (bootMaskPreviewCorner ? 8 : 14) * bootMaskPreviewScale, color: bootMaskDraft.textColor, fontSize: 13 * bootMaskPreviewScale, lineHeight: 1.6, fontFamily: bootMaskDraft.fontFamily || undefined, opacity: bootMaskDraft.enabled ? 1 : 0.45 }}>
            {bootMaskPreviewBg ? (
              <div style={{ position: 'absolute', inset: 0, backgroundImage: bootMaskImageCss(bootMaskPreviewBg), backgroundSize: 'cover', backgroundPosition: 'center', filter: bootMaskDraft.backgroundBlur ? 'blur(14px)' : undefined, transform: bootMaskDraft.backgroundBlur ? 'scale(1.08)' : undefined }} />
            ) : null}
            {bootMaskHasBackground && bootMaskDraft.backgroundDim ? <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.35)' }} /> : null}
            <div style={{ display: 'flex', alignItems: 'center', position: 'relative', zIndex: 1, gap: (bootMaskPreviewCorner ? 8 : 14) * bootMaskPreviewScale, flexDirection: bootMaskPreviewCorner ? 'row-reverse' : 'column' }}>
              {bootMaskDraft.showSpinner !== false ? (bootMaskPreviewSpinner ? (
                <img src={bootMaskPreviewSpinner} alt="" style={{ width: 32 * bootMaskPreviewScale, height: 32 * bootMaskPreviewScale, objectFit: 'contain', display: 'block' }} />
              ) : (
                <div style={{ width: 28 * bootMaskPreviewScale, height: 28 * bootMaskPreviewScale, borderRadius: '50%', border: '3px solid #2c2d33', borderTopColor: bootMaskDraft.spinnerColor, animation: 'ncm-boot-mask-spin .9s linear infinite' }} />
              )) : null}
              <div>{bootMaskPreviewText}</div>
            </div>
          </div>
          {bootMaskImageError ? <div style={{ color: '#ff7a7a' }}>{bootMaskImageError}</div> : null}
        </div>
      </Card>
      <Card style={{ marginTop: 16 }} title="外观设置">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Switch checked={!!bootMaskDraft.enabled} onChange={(value) => setBootMaskField('enabled', value)} />
          <span>显示启动遮罩</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <Switch checked={bootMaskDraft.showSpinner !== false} onChange={(value) => setBootMaskField('showSpinner', value)} />
          <span>加载动画</span>
          <span className="ncm-muted">关闭后不显示转圈或动图</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <span>提示位置</span>
          <Select value={bootMaskDraft.position} onChange={(value) => setBootMaskField('position', value)} style={{ width: 160 }} options={[{ label: '居中', value: 'center' }, { label: '右下角', value: 'bottom-right' }]} />
          <span className="ncm-muted">修改加载动画与提示文字的显示位置</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14 }}>
          <span>缩放比例</span>
          <InputNumber value={bootMaskDraft.scalePercent} onChange={(value) => setBootMaskField('scalePercent', value === '' ? 100 : Number(value))} min={50} max={200} step={5} precision={0} style={{ width: 110 }} />
          <span>%</span>
          <span className="ncm-muted">按百分比同时放大 / 缩小加载动画与提示文字（50–200%）</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 24, marginTop: 14 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Switch disabled={!bootMaskHasBackground} checked={bootMaskHasBackground && !!bootMaskDraft.backgroundBlur} onChange={(value) => setBootMaskField('backgroundBlur', value)} />
            <span>背景模糊</span>
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <Switch disabled={!bootMaskHasBackground} checked={bootMaskHasBackground && !!bootMaskDraft.backgroundDim} onChange={(value) => setBootMaskField('backgroundDim', value)} />
            <span>背景压暗</span>
          </span>
          <span className="ncm-muted">仅在已设置背景图片时可用</span>
        </div>
        <div style={{ marginTop: 18, display: 'grid', gridTemplateColumns: 'repeat(3, minmax(160px, 1fr))', gap: 16, maxWidth: 760 }}>
          {[['backgroundColor', '背景颜色'], ['textColor', '文字颜色'], ['spinnerColor', '转圈颜色']].map(([key, label]) => (
            <div key={key}>
              <div className="ncm-muted" style={{ marginBottom: 6 }}>{label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input type="color" aria-label={label} value={bootMaskDraft[key]} onChange={(e) => setBootMaskField(key, e.target.value)} style={{ width: 44, height: 32, padding: 0, border: '1px solid #2a2b31', borderRadius: 4, background: 'transparent', cursor: 'pointer' }} />
                <Input size="small" allowClear aria-label={label + ' hex'} value={bootMaskDraft[key]} onChange={(value) => setBootMaskField(key, value)} style={{ width: 104 }} />
              </div>
            </div>
          ))}
        </div>
        <div style={{ marginTop: 18, display: 'grid', gridTemplateColumns: '150px 1fr', gap: '12px 16px', maxWidth: 760, alignItems: 'center' }}>
          <span className="ncm-muted">背景图片（可选）</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Input allowClear value={bootMaskDraft.backgroundImage} onChange={(value) => setBootMaskField('backgroundImage', value)} placeholder="C:/Images/bg.png、https://… 或 data:image/…" />
            <Button loading={bootMaskPicking === 'backgroundImage'} disabled={!!bootMaskPicking} onClick={() => pickBootMaskImage('backgroundImage')}>选择文件…</Button>
          </div>
          <span className="ncm-muted">动图（可选，替代进度圈）</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Input allowClear value={bootMaskDraft.spinnerImage} onChange={(value) => setBootMaskField('spinnerImage', value)} placeholder="C:/Images/loading.gif 或 https://…" />
            <Button loading={bootMaskPicking === 'spinnerImage'} disabled={!!bootMaskPicking} onClick={() => pickBootMaskImage('spinnerImage')}>选择文件…</Button>
          </div>
          <span className="ncm-muted">文本字体（可选）</span>
          <FontFamilySelect value={bootMaskDraft.fontFamily} onChange={(value) => setBootMaskField('fontFamily', value)} placeholder="例如 'Microsoft YaHei', sans-serif" />
        </div>
        <div className="ncm-muted" style={{ marginTop: 12 }}>背景图片与动图（进度圈）支持 http(s) URL、data:image 或本地绝对路径（如 C:/Images/bg.png），也可以点「选择文件…」；本地文件最大 8MB，动图留空时使用转圈颜色。文本字体可从系统字体中选择，也可手动输入 CSS font-family，留空使用默认字体。保存后，下次启动或重载客户端生效；无效或越界值将回退为默认。</div>
      </Card>
    </>
  );

  const settingsView = (
    <>
      <Card title="管理模式">
        <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 12 }}>
          选择 ExtraNCM 管理器要管理哪个客户端；切换后页面会重新载入该模式的数据。
        </div>
        <Space wrap>
          <Button
            type={hostMode === 'extrancm' ? 'primary' : undefined}
            loading={hostModeSwitch === 'extrancm'}
            disabled={!hostMode || !!hostModeSwitch || hostMode === 'extrancm'}
            onClick={() => switchHostMode('extrancm')}
          >
            官方客户端{hostMode === 'extrancm' ? ' · 当前' : ''}
          </Button>
          <Button
            type={hostMode === 'open-orpheus' ? 'primary' : undefined}
            loading={hostModeSwitch === 'open-orpheus'}
            disabled={!hostMode || !!hostModeSwitch || hostMode === 'open-orpheus'}
            onClick={() => switchHostMode('open-orpheus')}
          >
            Open Orpheus{hostMode === 'open-orpheus' ? ' · 当前' : ''}
          </Button>
        </Space>
        <div className="ncm-muted" style={{ marginTop: 10 }}>
          当前模式：{hostMode === 'open-orpheus' ? 'Open Orpheus' : (hostMode === 'extrancm' ? '官方客户端' : '读取中…')}
        </div>
      </Card>
      <Card style={{ marginTop: 16 }} title="启动遮罩">
        <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 12 }}>
          对客户端启动 / 重载时显示的遮罩进行自定义；官方客户端与 Open Orpheus 共用此设置。
        </div>
        <Button type="primary" onClick={openBootMaskSettings}>自定义启动遮罩…</Button>
      </Card>
      <Card style={{ marginTop: 16 }} title="快捷方式">
        <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 12 }}>
          {isOpenOrpheusMode
            ? '重建开始菜单和桌面的 ExtraNCM 管理器快捷方式；将不会创建网易云音乐（ExtraNCM）入口。'
            : '重建开始菜单和桌面的 ExtraNCM 管理器与网易云音乐（ExtraNCM）快捷方式。'}
        </div>
        <Button loading={shortcutRecreating} onClick={recreateShortcuts}>重新创建快捷方式</Button>
      </Card>
      <Card style={{ marginTop: 16 }} title="文件位置">
        <div className="ncm-muted" style={{ marginBottom: 10 }}>
          {isOpenOrpheusMode ? 'Open Orpheus 的插件、数据目录和日志。' : '插件、数据目录和导出的诊断文件。'}
        </div>
        <Space>
          <Button onClick={() => openFolder('plugins')}>打开插件目录</Button>
          <Button onClick={() => openFolder('data')}>打开数据目录</Button>
          {isOpenOrpheusMode ? <Button onClick={() => openFolder('logs')}>打开日志目录</Button> : null}
          <Button onClick={() => openFolder('manager')}>打开管理器目录</Button>
        </Space>
      </Card>
      <Card style={{ marginTop: 16 }} title="管理器快捷键">
        <div className="ncm-muted" style={{ marginBottom: 10 }}>在客户端运行时按快捷键打开独立管理器窗口（格式如 Ctrl+Alt+Shift+M）。</div>
        <Space>
          <Input style={{ width: 260 }} value={settingsHotkey} onChange={setSettingsHotkey} placeholder="Ctrl+Alt+Shift+M" />
          <Button type="primary" loading={settingsSaving} onClick={saveSettings}>保存</Button>
        </Space>
        <div className="ncm-muted" style={{ marginTop: 8 }}>{isOpenOrpheusMode ? '保存后立即生效（无需重载）。' : '保存后客户端内 5 秒内生效（无需重载）。'}</div>
      </Card>
      <Card style={{ marginTop: 16 }} title="开发者选项">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <Switch checked={keepUninstallBackup} onChange={toggleKeepUninstallBackup} />
          <span>卸载插件时保留文件备份到 _uninstalled</span>
        </div>
        <div className="ncm-muted" style={{ marginTop: 8 }}>
          默认关闭：卸载会永久删除插件文件。仅插件开发者需要留档时开启。
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
          <Switch checked={showClientPanel} onChange={toggleShowClientPanel} />
          <span>显示客户端内悬浮面板（排查用）</span>
        </div>
        <div className="ncm-muted" style={{ marginTop: 8 }}>默认关闭，框架不修改客户端界面；开启后需要重载客户端页面以生效</div>
      </Card>
      {!isOpenOrpheusMode ? (
      <Card style={{ marginTop: 16 }} title="网易云客户端路径">
        <div className="ncm-muted" style={{ marginBottom: 10 }}>
          {ctx && ctx.clientPathFound ? '已找到客户端：' + ctx.clientPath : '尚未找到 cloudmusic.exe，请自动检测或手动选择。'}
          {ctx && !ctx.clientPathConfigured ? '（当前路径未保存）' : ''}
        </div>
        <Space wrap>
          <Input style={{ width: 460 }} value={settingsClientPath} onChange={setSettingsClientPath} placeholder="C:\Program Files\Netease\CloudMusic\cloudmusic.exe" />
          <Button onClick={() => autoDetectClientPath(setSettingsClientPath)}>自动检测</Button>
          <Button loading={clientPathPicking} onClick={() => browseClientPath(setSettingsClientPath)}>浏览…</Button>
          <Button type="primary" loading={clientPathSaving} onClick={() => persistClientPath(settingsClientPath, 'settings')}>保存路径</Button>
        </Space>
        <div className="ncm-muted" style={{ marginTop: 8 }}>保存后，管理器、热键和启动器都会使用这个路径。</div>
        <div className="ncm-muted" style={{ marginTop: 12 }}>管理器通过「以注入模式重启」启动客户端时自动注入；未注入时插件不会运行。</div>
        <Space style={{ marginTop: 8 }}>
          <Button status="warning" onClick={restartClient} disabled={clientBusy}>以注入模式重启客户端</Button>
          <Button onClick={reloadPage} disabled={clientBusy}>重载客户端页面</Button>
        </Space>
      </Card>
      ) : null}
    </>
  );

  const buildCommitRaw = appInfo && appInfo.buildCommit ? String(appInfo.buildCommit) : '';
  const buildCommitUrl = /^[0-9a-f]{7,40}$/i.test(buildCommitRaw) ? 'https://github.com/wmrasw/ExtraNCM/commit/' + buildCommitRaw : '';
  const buildCommitNode = buildCommitRaw ? (
    buildCommitUrl
      ? <a href={buildCommitUrl} onClick={(e) => { e.preventDefault(); openUrl(buildCommitUrl); }} title={'查看提交 ' + buildCommitRaw} style={{ color: '#6ea8fe', textDecoration: 'underline', cursor: 'pointer' }}>{buildCommitRaw.slice(0, 7)}</a>
      : <span title={buildCommitRaw}>{buildCommitRaw.slice(0, 7)}</span>
  ) : '-';

  const aboutView = (
    <>
      <Card title="ExtraNCM">
        <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 14 }}>
          Windows 网易云音乐 3.1.x 插件框架 / 注入器 / 管理器。Clean-room 实现，不修改客户端文件。
        </div>
        <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 14 }}>
          © 2026 wmrasw · Apache License 2.0
        </div>
        <div style={{ wordBreak: 'break-all' }}>
          {[
            ['版本', (appInfo && appInfo.runtimeVersion) || (ctx && ctx.runtimeVersion) || '-'],
            ['构建提交', buildCommitNode],
            ['客户端版本', (appInfo && appInfo.clientVersion) || (ctx && ctx.clientVersion) || '未知'],
            ['Node.js 版本', (appInfo && appInfo.node) || '-'],
            ['WebView2 版本', webview2Version || '-'],
            ['数据目录', (appInfo && appInfo.dataPath) || (ctx && ctx.dataPath) || '-']
          ].map(([k, v]) => <div className="ncm-row" key={k}><span className="ncm-k">{k}</span><span className="ncm-v">{v === null || v === undefined || v === '' ? '-' : v}</span></div>)}
        </div>
        <Space style={{ marginTop: 16 }} wrap>
          <Button type="primary" onClick={() => openUrl('https://github.com/wmrasw/ExtraNCM')}>GitHub 仓库</Button>
          <Button onClick={() => openUrl('https://github.com/wmrasw/ExtraNCM/releases')}>Releases</Button>
          <Button onClick={() => openFolder('data')}>打开数据目录</Button>
          <Button onClick={() => openUrl('https://space.bilibili.com/384790552')}>开发者B站主页</Button>
        </Space>
      </Card>
      <Card style={{ marginTop: 16 }} title="软件更新">
        {updateMeta && updateMeta.lastError ? (
          <Alert
            type="error"
            style={{ marginBottom: 12 }}
            content={<div><div style={{ whiteSpace: 'pre-wrap' }}>{updateMeta.lastError}</div><Button size="mini" style={{ marginTop: 6 }} onClick={clearUpdateError}>清除提示</Button></div>}
          />
        ) : null}
        {updateState.result ? (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 16, color: '#e8e8ea', marginBottom: 4 }}>
              {updateState.result.updateAvailable ? '发现新版本 v' + updateState.result.latestVersion : '当前已是最新版本'}
            </div>
            <div className="ncm-muted">
              当前版本 {updateState.result.currentVersion}
              {updateState.result.latestVersion ? ' · 最新版本 ' + updateState.result.latestVersion : ''}
              {updateState.result.channel ? ' · 通道 ' + updateState.result.channel : ''}
              {updateState.result.checkedAt ? ' · 检查于 ' + formatDateTimeValue(updateState.result.checkedAt) : ''}
            </div>
          </div>
        ) : (
          <div className="ncm-muted" style={{ marginBottom: 12 }}>{updateState.loading ? '正在检查最新版本…' : (updateState.error ? '暂时无法检查更新。' : '尚未检查更新。')}</div>
        )}
        {updateState.result && updateState.result.notes ? (
          <details style={{ marginTop: 12 }}>
            <summary style={{ cursor: 'pointer', color: '#c9cdd4', userSelect: 'none' }}>更新说明</summary>
            <pre className="ncm-changelog" style={{ marginTop: 8 }}>{updateState.result.notes}</pre>
          </details>
        ) : null}
        {updateState.error ? <Alert type="error" style={{ marginTop: 10 }} content={updateState.error} /> : null}
        <Space style={{ marginTop: 12 }}>
          <Button type={updateState.result && updateState.result.updateAvailable ? undefined : 'primary'} loading={updateState.loading} onClick={() => checkForUpdates(true)}>检查更新</Button>
        </Space>
        {updateState.result && updateState.result.updateAvailable ? (
          <div style={{ marginTop: 14 }}>
            {downloadState.status === 'downloading' || downloadState.status === 'cancelling' || downloadState.status === 'starting' ? (
              <div>
                <Progress percent={downloadState.percent || 0} showText={false} />
                <div className="ncm-muted" style={{ marginTop: 6 }}>
                  {downloadState.status === 'starting' ? '正在准备下载…' : (Math.round((downloadState.downloaded || 0) / 1048576 * 10) / 10) + ' / ' + (Math.round((downloadState.total || 0) / 1048576 * 10) / 10) + ' MB · ' + (downloadState.percent || 0) + '%'}
                  　<Button size="mini" onClick={cancelUpdateDownload}>取消下载</Button>
                </div>
              </div>
            ) : downloadState.status === 'done' ? (
              <div>
                <Alert type="success" content={'下载完成，SHA256 校验通过：' + (downloadState.file || '')} />
                {ctx && ctx.clientRunning ? <Alert type="warning" style={{ marginTop: 10 }} content="网易云正在运行：更新会短暂停止 host，插件注入会断开；更新完成后管理器会尝试重新附加。若未恢复，请点右上角「以注入模式重启」。" /> : null}
                <Button type="primary" style={{ marginTop: 10 }} loading={applyingUpdate} onClick={applyUpdate}>安装更新</Button>
              </div>
            ) : downloadState.status === 'error' ? (
              <Alert type="error" content={'下载失败：' + (downloadState.error || '未知错误')} />
            ) : (
              <Button type="primary" onClick={startUpdateDownload}>{appInfo && appInfo.installMode === 'installer' ? '下载安装包' : '下载便携包'}</Button>
            )}
          </div>
        ) : null}
      </Card>
      <Card style={{ marginTop: 16 }} title="开源许可">
        <div className="ncm-muted" style={{ lineHeight: 1.8, marginBottom: 12 }}>
          代码 Apache-2.0，文档 CC BY 4.0；完整第三方许可见下方声明。
        </div>
        <Space wrap>
          <Button type="primary" onClick={() => openLicense({ id: 'project', name: 'ExtraNCM（本项目）', license: 'Apache-2.0' })}>查看开源许可声明</Button>
        </Space>
      </Card>
    </>
  );

  const configCandidates = plugins.filter((p) => p.ok && !p.nativePlugin && (p.configSchema || p.configPage || (p.apiVersion !== 2 && p.hasConfigPage)));
  const selectedConfig = configCandidates.find((p) => p.slug === configSlug) || null;
  const configGate = view === 'config' && !!ctx && !ctx.attached;
  const configGateMessage = isOpenOrpheusMode
    ? 'Open Orpheus 未运行，或兼容层尚未完成注入。请先打开客户端并等待插件加载，然后再配置插件。'
    : (ctx && ctx.clientRunning
      ? '客户端正在运行，但尚未完成插件注入。请点右上角「以注入模式重启」后再配置插件。'
      : '打开客户端后才能配置插件。请先启动客户端并等待插件加载，配置页会自动恢复。');
  const configSchemaFormActive = view === 'config' && !!(selectedConfig && selectedConfig.configSchema && selectedConfig.configSchema.properties);
  const configDirty = configSchemaFormActive ? isConfigDirty(selectedConfig.configSchema.properties, cfgBaseline, cfgValues) : false;
  const bootMaskDirty = !!(bootMaskPage && bootMaskDraft && bootMaskBaseline && JSON.stringify(bootMaskDraft) !== JSON.stringify(bootMaskBaseline));
  const requestGuardedNavigation = (action) => {
    if (typeof action !== 'function') return;
    if (bootMaskDirty) {
      cfgLeaveActionRef.current = action;
      setBootMaskLeaveOpen(true);
      return;
    }
    if (configSchemaFormActive && isConfigDirty(selectedConfig.configSchema.properties, cfgBaseline, cfgValues)) {
      cfgLeaveActionRef.current = action;
      setCfgLeaveOpen(true);
      return;
    }
    action();
  };
  const stayOnConfig = () => { cfgLeaveActionRef.current = null; setCfgLeaveOpen(false); };
  const discardCfgAndLeave = () => { const action = cfgLeaveActionRef.current; cfgLeaveActionRef.current = null; setCfgLeaveOpen(false); if (action) action(); };
  const saveCfgAndLeave = async () => {
    if (cfgSaving) return;
    const action = cfgLeaveActionRef.current;
    setCfgLeaveOpen(false);
    const ok = await saveConfigFor(selectedConfig);
    if (ok) { cfgLeaveActionRef.current = null; if (action) action(); }
  };
  const stayOnBootMask = () => { cfgLeaveActionRef.current = null; setBootMaskLeaveOpen(false); };
  const discardBootMaskAndLeave = () => { const action = cfgLeaveActionRef.current; cfgLeaveActionRef.current = null; setBootMaskLeaveOpen(false); if (action) action(); };
  const saveBootMaskAndLeave = async () => {
    if (bootMaskSaving) return;
    const action = cfgLeaveActionRef.current;
    setBootMaskLeaveOpen(false);
    const ok = await saveBootMaskSettings();
    if (ok) { cfgLeaveActionRef.current = null; if (action) action(); }
  };

  const fullConfigPage = view === 'config' && !configGate && !!(selectedConfig && selectedConfig.configPage && !(selectedConfig.configSchema && selectedConfig.configSchema.properties));
  useEffect(() => {
    function onMessage(e) {
      const frame = configFrameRef.current;
      if (!frame || e.source !== frame.contentWindow) return;
      const d = e.data || {};
      const type = String(d.type || '');
      if (type === 'extrancm:ready') {
        configReadyReceived.current = true;
        if (configReadyTimer.current) { clearTimeout(configReadyTimer.current); configReadyTimer.current = null; }
        setConfigFrameStatus({ state: 'ready', error: '' });
        return;
      }
      if (type === 'extrancm:save' && selectedConfig) {
        const next = d.payload && d.payload.config ? d.payload.config : d.config;
        if (!next || typeof next !== 'object' || Array.isArray(next)) return;
        let size = 0;
        try { size = JSON.stringify(next).length; } catch (e) { return; }
        if (size > 256 * 1024) { notify.error('配置过大，未保存'); return; }
        setCfgValues(next);
        apiPost('/api/plugin-config', { slug: selectedConfig.slug, config: next, notify: true })
          .then((r) => { if (!r.ok) throw new Error(r.error || '保存失败'); notify.success('配置已保存'); load(); })
          .catch((err) => notify.error('配置保存失败：' + err.message));
      } else if (type === 'extrancm:notify' && d.payload) {
        const level = d.payload.level === 'error' ? 'error' : (d.payload.level === 'warning' ? 'info' : 'success');
        notify[level](String(d.payload.text || '').slice(0, 1000));
      }
    }
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [selectedConfig, notify, load]);

  const configPageSrc = selectedConfig && selectedConfig.configPage ? (String(selectedConfig.configPageUrl || '') || (isOpenOrpheusMode ? '' : (window.location.origin + '/local/plugins/' + encodeURIComponent(selectedConfig.slug) + '/' + String(selectedConfig.configPage).split('/').map(encodeURIComponent).join('/')))) : '';
  useEffect(() => {
    if (!fullConfigPage || !configPageSrc) { setConfigFrameStatus({ state: 'idle', error: '' }); return; }
    let cancelled = false;
    configReadyReceived.current = false;
    if (configReadyTimer.current) { clearTimeout(configReadyTimer.current); configReadyTimer.current = null; }
    setConfigFrameStatus({ state: 'loading', error: '' });
    const timer = setTimeout(function () { if (!cancelled) setConfigFrameStatus({ state: 'error', error: '配置页加载超时' }); }, 12000);
    configFrameTimer.current = timer;
    fetch(configPageSrc, { method: 'HEAD', cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
    }).catch(function (e) {
      if (!cancelled) setConfigFrameStatus({ state: 'error', error: '配置页无法加载：' + String((e && e.message) || e) });
    });
    return function () {
      cancelled = true;
      clearTimeout(timer);
      if (configFrameTimer.current === timer) configFrameTimer.current = null;
      if (configReadyTimer.current) { clearTimeout(configReadyTimer.current); configReadyTimer.current = null; }
    };
  }, [configPageSrc, fullConfigPage, configFrameNonce]);
  const handleConfigPageLoad = () => {
    if (configFrameTimer.current) { clearTimeout(configFrameTimer.current); configFrameTimer.current = null; }
    sendConfigPageInit();
    if (configReadyReceived.current) { setConfigFrameStatus({ state: 'ready', error: '' }); return; }
    setConfigFrameStatus({ state: 'loading', error: '' });
    if (configReadyTimer.current) clearTimeout(configReadyTimer.current);
    configReadyTimer.current = setTimeout(function () {
      setConfigFrameStatus({ state: 'error', error: '配置页未发送 extrancm:ready 握手' });
    }, 5000);
  };

  const sendConfigPageInit = () => {
    try {
      const frame = configFrameRef.current;
      if (!frame || !selectedConfig) return;
      frame.contentWindow.postMessage({ type: 'extrancm:init', payload: { plugin: { slug: selectedConfig.slug, name: selectedConfig.name, version: selectedConfig.version }, config: selectedConfig.config || cfgValues || {}, locale: 'zh-CN', theme: 'dark', colorScheme: 'dark' } }, '*');
      try { frame.contentWindow.focus(); } catch (e) {}
    } catch (e) {}
  };

  const configRows = configCandidates.filter((p) => !q || ((p.name || '') + ' ' + (p.slug || '') + ' ' + (p.author || '')).toLowerCase().includes(String(q).toLowerCase()));
  const renderConfigPageFrame = (style) => (
    <iframe
      key={configFrameNonce}
      ref={configFrameRef}
      src={configPageSrc}
      sandbox="allow-scripts allow-forms allow-modals"
      referrerPolicy="no-referrer"
      onLoad={handleConfigPageLoad}
      title={(selectedConfig.name || selectedConfig.slug) + ' 配置'}
      style={Object.assign({ colorScheme: 'dark' }, style || {})}
    />
  );

  const configPageError = (style) => (
    <div style={Object.assign({ padding: 24, border: '1px solid #4a3a2a', borderRadius: 8, background: '#221d18' }, style || {})}>
      <div style={{ color: '#e8b27a', fontWeight: 600, marginBottom: 6 }}>配置页加载失败</div>
      <div className="ncm-muted" style={{ marginBottom: 12, wordBreak: 'break-all' }}>{configFrameStatus.error}</div>
      <Button size="mini" onClick={() => setConfigFrameNonce((n) => n + 1)}>重试</Button>
    </div>
  );

  const configGateView = (
    <Card>
      <div style={{ padding: '72px 24px', textAlign: 'center' }}>
        <div style={{ fontSize: 18, fontWeight: 600, color: '#e8e8ea', marginBottom: 10 }}>请先打开客户端</div>
        <div className="ncm-muted" style={{ fontSize: 13, lineHeight: 1.8, maxWidth: 560, margin: '0 auto' }}>{configGateMessage}</div>
        <Space style={{ marginTop: 18 }}>
          <Button type="primary" onClick={restartClient} disabled={clientBusy}>{isOpenOrpheusMode ? '重启客户端' : '以注入模式重启'}</Button>
          <Button onClick={load} loading={loading}>刷新状态</Button>
        </Space>
      </div>
    </Card>
  );

  const configView = configGate ? configGateView : selectedConfig ? (
    <Card>
      {selectedConfig.configSchema && selectedConfig.configSchema.properties ? (() => {
        const props = selectedConfig.configSchema.properties;
        const schemaGroups = selectedConfig.configSchema.groups && typeof selectedConfig.configSchema.groups === 'object' ? selectedConfig.configSchema.groups : {};
        const groups = {};
        Object.keys(props).forEach((name) => {
          const schema = props[name] || {};
          if (!isConfigFieldVisible(schema, cfgValues, props)) return;
          const group = String(schema.group || schema.section || '常规');
          if (!groups[group]) groups[group] = [];
          groups[group].push(name);
        });
        const errors = validateConfigFields(props, cfgValues);
        const errorCount = Object.keys(errors).length;
        const dirty = isConfigDirty(props, cfgBaseline, cfgValues);
        const resetDefaults = () => {
          setCfgValues((prev) => {
            const next = Object.assign({}, prev);
            Object.keys(props).forEach((name) => {
              const schema = props[name] || {};
              if (!isConfigNoticeField(schema) && schema.default !== undefined) next[name] = schema.default;
              else delete next[name];
            });
            return next;
          });
          setCfgTouched({});
          setCfgShowErrors(false);
          setCfgFormError('');
        };
        const discardChanges = () => {
          setCfgValues(Object.assign({}, cfgBaseline));
          setCfgTouched({});
          setCfgShowErrors(false);
          setCfgFormError('');
        };
        const noticeAlertType = (schema) => {
          const level = String(schema.level || schema.status || 'info');
          return ['success', 'warning', 'error', 'info'].indexOf(level) >= 0 ? level : 'info';
        };
        return (
          <div>
            {cfgFormError ? <Alert type="error" style={{ marginBottom: 14 }} content={cfgFormError} /> : null}
            {Object.keys(groups).map((group) => {
              const groupMeta = schemaGroups[group] || {};
              const collapsible = groupMeta.collapsible === true;
              const groupKey = String(selectedConfig.slug || '') + '::' + group;
              const defaultOpen = groupMeta.defaultOpen !== false;
              const isOpen = !collapsible || (Object.prototype.hasOwnProperty.call(cfgGroupOpen, groupKey) ? !!cfgGroupOpen[groupKey] : defaultOpen);
              const toggleGroup = () => setCfgGroupOpen((prev) => {
                const current = Object.prototype.hasOwnProperty.call(prev, groupKey) ? !!prev[groupKey] : defaultOpen;
                return Object.assign({}, prev, { [groupKey]: !current });
              });
              const fields = groups[group].map((name) => {
                  const schema = props[name] || {};
                  if (isConfigNoticeField(schema)) {
                    return (
                      <div key={name} style={{ marginBottom: 14, maxWidth: 980 }}>
                        <Alert type={noticeAlertType(schema)} content={
                          <div>
                            <div style={{ fontWeight: 600 }}>{schema.title || '提示'}</div>
                            {schema.description ? <div style={{ marginTop: 3, lineHeight: 1.65 }}>{schema.description}</div> : null}
                          </div>
                        } />
                      </div>
                    );
                  }
                  const fieldError = errors[name] || '';
                  const visibleError = fieldError && (cfgShowErrors || cfgTouched[name]) ? fieldError : '';
                  return (
                    <div key={name} id={'cfg-field-' + name} data-cfg-field={name} style={{ display: 'flex', alignItems: 'flex-start', gap: 16, marginBottom: 16, maxWidth: 980 }}>
                      <div style={{ width: 180, color: '#9aa0a6', fontSize: 13, flexShrink: 0, paddingTop: 5 }}>
                        <div>{schema.title || name}{schema.required ? <span style={{ color: '#f53f3f', marginLeft: 3 }} aria-hidden="true">*</span> : null}</div>
                        {schema.description ? <div style={{ color: '#7f858e', fontSize: 12, lineHeight: 1.55, marginTop: 4 }}>{schema.description}</div> : null}
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        {renderSchemaFieldFor(selectedConfig, name, schema, visibleError)}
                        {visibleError ? <div role="alert" style={{ color: '#f53f3f', fontSize: 12, marginTop: 4, lineHeight: 1.5 }}>{visibleError}</div> : null}
                      </div>
                    </div>
                  );
              });
              if (!collapsible) {
                return (
                  <div key={group} style={{ marginBottom: 18 }}>
                    {group !== '常规' ? <div style={{ color: '#e8e8ea', fontWeight: 600, marginBottom: 10 }}>{group}</div> : null}
                    {fields}
                  </div>
                );
              }
              return (
                <details key={group} open={isOpen} style={{ marginBottom: 18 }}>
                  <summary onClick={(e) => { e.preventDefault(); toggleGroup(); }} style={{ cursor: 'pointer', color: '#e8e8ea', fontWeight: 600, marginBottom: 10, userSelect: 'none' }}>
                    {group}<span className="ncm-muted" style={{ marginLeft: 8, fontWeight: 400 }}>{isOpen ? '点击收起' : '已折叠 ' + groups[group].length + ' 项，点击展开'}</span>
                  </summary>
                  {groupMeta.description ? <div className="ncm-muted" style={{ marginBottom: 10 }}>{String(groupMeta.description)}</div> : null}
                  {isOpen ? <div>{fields}</div> : null}
                </details>
              );
            })}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <Button type="primary" loading={cfgSaving} disabled={(!dirty && !errorCount) || cfgSaving} onClick={() => saveConfigFor(selectedConfig)}>保存配置</Button>
              <Button onClick={resetDefaults} disabled={cfgSaving}>重置默认值</Button>
              <Button onClick={discardChanges} disabled={!dirty || cfgSaving}>放弃更改</Button>
              <Tag color={dirty ? 'orange' : 'green'}>{dirty ? '有未保存的更改' : '已保存'}</Tag>
              {cfgShowErrors && errorCount ? <span style={{ color: '#f53f3f', fontSize: 12 }}>还有 {errorCount} 个字段需要修正</span> : null}
            </div>
          </div>
        );
      })() : selectedConfig.configPage ? (
                configFrameStatus.state === 'error' ? configPageError() : renderConfigPageFrame({ width: '100%', height: 'calc(100vh - 260px)', minHeight: 420, border: '1px solid #2a2b31', borderRadius: 8, background: '#17181b' })
      ) : selectedConfig.apiVersion === 2 ? (
        <div>
          <div style={{ color: '#e8e8ea', fontWeight: 600, marginBottom: 8 }}>该 v2 插件未提供管理器可渲染的配置</div>
          <div className="ncm-muted" style={{ marginBottom: 16, lineHeight: 1.7, maxWidth: 720 }}>
            v2 插件必须使用 config.schema 或 config.page；旧版内置设置页不再作为 v2 的兼容配置方式。
          </div>
        </div>
      ) : (
        <div>
          <div style={{ color: '#e8e8ea', fontWeight: 600, marginBottom: 8 }}>该插件使用旧版应用内设置页</div>
          <div className="ncm-muted" style={{ marginBottom: 16, lineHeight: 1.7, maxWidth: 720 }}>
            它没有声明管理器可渲染的标准配置，所以这里无法直接编辑。可以打开客户端内的旧版设置窗口进行修改。
          </div>
          <Button type="primary" onClick={() => openConfigPageFor(selectedConfig)}>打开应用旧配置窗口</Button>
        </div>
      )}
    </Card>
  ) : (
    <>
      <Table
        rowKey="slug"
        pagination={false}
        data={configRows}
        columns={[
          { title: '插件', dataIndex: 'name', render: (v, r) => (
            <div>
              <div style={{ color: '#e8e8ea', fontWeight: 600 }}>{v || r.slug} {compatTag(r, runtimeStatus)}</div>
              <div className="ncm-muted">{r.slug} · {TYPE_LABEL[r.type] || r.type || '扩展'}</div>
            </div>
          ) },
          { title: '配置方式', width: 150, render: (_, r) => r.configSchema ? <Tag color="arcoblue">标准配置</Tag> : (r.configPage ? <Tag color="purple">自定义页</Tag> : (r.apiVersion === 2 ? <Tag color="orange">v2 未声明</Tag> : <Tag color="gray">旧版应用内</Tag>)) },
          { title: '运行状态', width: 120, render: (_, r) => ((runtimeStatus.loaded || []).includes(r.slug) ? <Tag color="green">已加载</Tag> : <Tag color="gray">未加载</Tag>) },
          { title: '操作', width: 120, render: (_, r) => <Button size="mini" type="primary" onClick={() => openConfigFor(r)}>配置</Button> }
        ]}
      />
      {!configCandidates.length ? <div className="ncm-muted" style={{ padding: '24px 8px', textAlign: 'center' }}>没有可配置的插件。</div> : null}
      <div className="ncm-footer ncm-muted">部分插件没有提供配置界面，因此不会显示在这里；可在「插件」页查看全部插件。</div>
    </>
  );
  const otherView = () => {
    if (view === 'orpheus' && !isOpenOrpheusMode) return pluginsView;
    if (view === 'config') return configView;
    if (view === 'market') return marketView;
    if (view === 'diagnostics') return <DiagnosticsView notify={notify} hostMode={hostMode} ctx={ctx} loading={loading} onRefresh={load} onOpenFolder={openFolder} />;
    if (view === 'orpheus') return orpheusView;
    if (view === 'about') return aboutView;
    if (view === 'settings' && bootMaskPage) return bootMaskSettingsView;
    return settingsView;
  };

  const busyElapsed = busy ? Math.max(0, Math.floor((Date.now() - busy.startedAt) / 1000)) : 0;

  return (
    <Layout className="ncm-shell">
      <Sider className="ncm-sider" width={200}>
        <Menu selectedKeys={view === 'about' ? [] : [view]} onClickMenuItem={(k) => requestGuardedNavigation(() => { if (k === 'config') setConfigSlug(null); if (k === 'settings') setBootMaskPage(false); setView(k); setCfgTouched({}); setCfgShowErrors(false); setCfgFormError(''); })}>
          <Menu.Item key="plugins">插件</Menu.Item>
          <Menu.Item key="config">配置</Menu.Item>
          <Menu.Item key="market">市场</Menu.Item>
          {isOpenOrpheusMode ? <Menu.Item key="orpheus">兼容层</Menu.Item> : null}
          <Menu.Item key="diagnostics">诊断</Menu.Item>
          <Menu.Item key="settings">设置</Menu.Item>
        </Menu>
        <div className="ncm-sider-footer">
          <Menu selectedKeys={view === 'about' ? ['about'] : []} onClickMenuItem={() => requestGuardedNavigation(() => setView('about'))}>
            <Menu.Item key="about">关于</Menu.Item>
          </Menu>
        </div>
      </Sider>
      <Layout>
        <div className="ncm-header">
          {view === 'settings' && bootMaskPage ? (
            <>
              <Space>
                <Button key="back-bootmask" onClick={() => requestGuardedNavigation(() => setBootMaskPage(false))}>← 返回</Button>
                <span key="bootmask-title" style={{ color: '#e8e8ea', fontSize: 16, fontWeight: 600 }}>启动遮罩</span>
                {bootMaskDirty ? <Tag key="bootmask-dirty" color="orange">有未保存的更改</Tag> : null}
              </Space>
              <Space>
                <Button key="reset-bootmask" onClick={() => setBootMaskDraft(Object.assign({}, BOOT_MASK_DEFAULTS))}>恢复默认</Button>
                <Button key="save-bootmask" type="primary" loading={bootMaskSaving} disabled={!bootMaskDirty || bootMaskSaving} onClick={saveBootMaskSettings}>保存</Button>
              </Space>
            </>
          ) : view === 'config' && selectedConfig ? (
            <>
              <Space>
                <Button key="back-config" onClick={() => requestGuardedNavigation(() => { if (configSlug) setConfigSlug(null); else setView('plugins'); setCfgTouched({}); setCfgShowErrors(false); setCfgFormError(''); })}>← 返回</Button>
                <span key="config-title" style={{ color: '#e8e8ea', fontSize: 16, fontWeight: 600 }}>{selectedConfig ? (selectedConfig.name || selectedConfig.slug) : '配置'}</span>
                {configDirty ? <Tag key="config-dirty" color="orange">有未保存的更改</Tag> : null}
              </Space>
            </>
          ) : view === 'about' ? (
            <>
              <div className="ncm-title">{VIEW_TITLE[view]}{isOpenOrpheusMode ? <Tag color="arcoblue" style={{ marginLeft: 8 }}>Open Orpheus</Tag> : null}</div>
              <Button key="refresh-about" onClick={() => { loadAbout(true); checkForUpdates(false); }} loading={aboutLoading}>刷新</Button>
            </>
          ) : view === 'orpheus' ? (
            <>
              <div className="ncm-title">{VIEW_TITLE[view]}</div>
              <Space>
                <Button key="refresh-orpheus" onClick={() => loadOrpheusAdapter(false)} loading={orpheusLoading}>刷新</Button>
                <Button key="restart-orpheus" status="warning" onClick={restartClient} disabled={clientBusy}>重启客户端</Button>
              </Space>
            </>
          ) : (
            <>
              <div className="ncm-title">{VIEW_TITLE[view]}{isOpenOrpheusMode ? <Tag color="arcoblue" style={{ marginLeft: 8 }}>Open Orpheus</Tag> : null}</div>
              <Space>
                {(view === 'plugins' || (view === 'config' && !configGate)) ? <Input.Search key="plugin-search" allowClear placeholder="搜索插件 / 作者 / slug" style={{ width: 240 }} value={q} onChange={(v) => setQ(v)} /> : null}
                <Button key="refresh-plugins" onClick={load} loading={loading} style={{ width: 84 }}>刷新</Button>
                {!isOpenOrpheusMode ? <span key="safe-label" className="ncm-muted ncm-safe-label">安全模式</span> : null}
                {!isOpenOrpheusMode ? <Switch key="safe-mode" checked={!!(ctx && ctx.safeMode)} onChange={toggleSafeMode} /> : null}
                <Button key="restart-client" status="warning" onClick={restartClient} disabled={clientBusy} style={{ width: 136 }}>{isOpenOrpheusMode ? '重启客户端' : '以注入模式重启'}</Button>
                <Button key="reload-client-page" type="primary" onClick={reloadPage} disabled={clientBusy} style={{ width: 136 }}>重载客户端页面</Button>
              </Space>
            </>
          )}
        </div>
        <div className={'ncm-main' + (fullConfigPage ? ' ncm-main-full' : '')}>
          {fullConfigPage ? (
            <div className="ncm-config-page">{configFrameStatus.state === 'error' ? configPageError({ height: '100%' }) : renderConfigPageFrame({ width: '100%', height: '100%', border: 0, display: 'block', background: '#17181b' })}</div>
          ) : (
            <div className="ncm-content">
            {error && view !== 'orpheus' ? <Card style={{ marginBottom: 16 }}><Text type="danger">连接失败：{error}</Text></Card> : null}
            {!isOpenOrpheusMode && view !== 'orpheus' ? (
              <>
                {ctx && ctx.safeMode ? <Alert type="info" style={{ marginBottom: 12 }} content="安全模式已开启：插件不会加载。关闭后自动恢复。" /> : null}
                {ctx && ctx.crashed ? <Alert type="error" style={{ marginBottom: 12 }} content="检测到渲染进程崩溃（最近一次）。建议开启安全模式排查，或导出诊断。" /> : null}
                {ctx && ctx.lastLaunchError ? <Alert type="warning" style={{ marginBottom: 12 }} content={'最近一次客户端启动失败：' + ctx.lastLaunchError} /> : null}
                {ctx && !ctx.attached ? <Alert type="warning" style={{ marginBottom: 16 }} content={(ctx.clientRunning ? '客户端正在运行，但没有以调试端口启动：插件不会运行。点右上角「以注入模式重启」即可。' : '客户端未运行：点右上角「以注入模式重启」启动并注入，或先手动打开客户端。') + (ctx.attachError ? ' 附加错误：' + ctx.attachError : '')} /> : null}
              </>
            ) : null}
            {isOpenOrpheusMode && view !== 'orpheus' && ctx && ctx.openOrpheus && (ctx.openOrpheus.available === false || ctx.openOrpheus.controlAvailable === false) ? (
              <Alert
                type="warning"
                style={{ marginBottom: 16 }}
                content={ctx.openOrpheus.available === false
                  ? (ctx.openOrpheus.message || 'Open Orpheus 暂不可用：未检测到兼容层插件或注入快照。')
                  : (ctx.openOrpheus.controlReason === 'no-control-file'
                    ? 'Open Orpheus 未运行，或兼容层插件已停用/尚未完成注入。插件状态按未加载显示；启动 Open Orpheus 并等待重新注入后会自动恢复。'
                    : 'Open Orpheus 控制通道不可用（' + (ctx.openOrpheus.controlReason || '未知原因') + '）。插件状态按未加载显示；确认 Open Orpheus 正在运行并等待重新注入后会自动恢复。')}
              />
            ) : null}
            {view === 'plugins' ? pluginsView : otherView()}
            </div>
          )}
        </div>
      </Layout>
      <Drawer width={560} title={detail ? (detail.name || detail.slug) : ''} visible={!!detail} autoFocus={false} onCancel={() => setDetail(null)} footer={null}>
        {detail ? (
          <div>
            <div style={{ marginBottom: 16 }}><Text>{detail.description || '（无简介）'}</Text></div>
            {detail.ooCompat && detail.ooCompat.ok === false ? (
              <Alert
                type="warning"
                style={{ marginBottom: 12 }}
                content={'当前兼容层 ' + (detail.ooCompat.adapterVersion || '') + ' 无法加载该插件：' + (detail.ooCompat.messages || []).join('；') + '。请先在「兼容层」页更新兼容层插件并重启 Open Orpheus。'}
              />
            ) : null}
            {detail.hijackCount ? <Alert type="warning" style={{ marginBottom: 12 }} content={detail.apiVersion === 2 ? ('该 v2 插件声明 ' + detail.hijackCount + ' 条 Hijack 规则，会修改客户端内部代码；客户端更新后可能失效。') : ('该 v1 插件声明 ' + detail.hijackCount + ' 条 Hijack 规则，会修改客户端内部代码。v1 权限仅作提示，不限制调用，请确认来源可信。')} /> : null}
            {isOpenOrpheusMode && hijackRestartPending.some((p) => p.slug === detail.slug) ? (
              <Alert
                type="warning"
                style={{ marginBottom: 12 }}
                content={<Space><span>该插件的 Hijack 规则尚未进入本轮 Open Orpheus 注入。Hijack 规则在兼容层激活时读取，重载客户端页面不够；请完整重启 Open Orpheus。</span><Button size="mini" status="warning" onClick={restartClient} disabled={clientBusy}>重启 Open Orpheus</Button></Space>}
              />
            ) : null}
            <div className="ncm-detail-grid" style={{ marginBottom: 16 }}>
              {(() => {
                const loaded = (runtimeStatus.loaded || []).includes(detail.slug);
                const st = (runtimeStatus.statuses || {})[detail.slug];
                const runText = !detail.ok ? ('包无效' + (detail.error ? '：' + detail.error : '')) : (detail.nativePlugin ? '不支持（原生插件）' : (detail.ncm3Compatible === false ? '非 3.x' : (detail.disabled ? '已禁用' : (!ctx || !ctx.attached ? '未注入' : (st && st.state === 'error' ? '加载失败' : (loaded ? '已加载' : '未加载'))))));
                const applied = (hijackStatus.applied || []).filter((k) => String(k).indexOf(detail.slug + '::') === 0);
                return (
                  <>
                    <div className="ncm-detail-row"><span className="ncm-detail-label">运行状态</span><span className="ncm-detail-value">{runText}</span></div>
                    {st && st.error ? <div className="ncm-detail-row"><span className="ncm-detail-label">加载错误</span><span className="ncm-detail-value" style={{ color: '#f59e0b' }}>{st.error}</span></div> : null}
                    <div className="ncm-detail-row"><span className="ncm-detail-label">Hijack</span><span className="ncm-detail-value">{applied.length ? applied.join(', ') : '未应用'}</span></div>
                    {detail.hijackCount ? <div className="ncm-detail-row"><span className="ncm-detail-label">声明 Hijack</span><span className="ncm-detail-value">{detail.hijackCount} 条规则{Array.isArray(detail.hijackRanges) && detail.hijackRanges.length ? '（' + detail.hijackRanges.join(', ') + '）' : ''} · {detail.apiVersion === 2 ? '已申请 client.hijack' : 'v1 无强制权限限制'}</span></div> : null}
                    {Array.isArray(detail.launchArgs) && detail.launchArgs.length ? (
                      <div className="ncm-detail-row">
                        <span className="ncm-detail-label">启动参数</span>
                        <span className="ncm-detail-value">
                          {detail.launchArgs.map((arg) => <Tag key={arg} color="purple">{arg}</Tag>)}
                          {launchArgConflicts(detail).map((c) => (
                            <div key={c.plugin.slug + c.arg} className="ncm-muted" style={{ marginTop: 6, color: '#f59e0b' }}>
                              与 {c.plugin.name || c.plugin.slug} 的 {c.otherArg} 冲突；客户端启动时只应用先声明的值。
                            </div>
                          ))}
                        </span>
                      </div>
                    ) : null}
                    {Array.isArray(detail.incompatibleWith) && detail.incompatibleWith.length ? (
                      <div className="ncm-detail-row">
                        <span className="ncm-detail-label">不兼容声明</span>
                        <span className="ncm-detail-value">
                          {detail.incompatibleWith.map((slug) => {
                            const p = (plugins || []).find((x) => x.slug === slug);
                            return <Tag key={slug} color={p ? 'orange' : 'gray'}>{slug}{p ? '（已安装）' : ''}</Tag>;
                          })}
                        </span>
                      </div>
                    ) : null}
                    {declaredPermissions(detail).length ? (
                      <div className="ncm-detail-row">
                        <span className="ncm-detail-label">权限</span>
                        <span className="ncm-detail-value">
                          {declaredPermissions(detail).map((perm, idx) => {
                            const info = PERM_INFO[perm] || { title: perm, scope: '未识别的权限' };
                            return (
                              <div key={perm} style={{ marginTop: idx ? 8 : 0 }}>
                                <div>{info.title} <span className="ncm-muted">{perm}</span></div>
                                <div className="ncm-muted">{info.scope}</div>
                              </div>
                            );
                          })}
                          {detail.apiVersion !== 2 ? <div className="ncm-muted" style={{ marginTop: 6 }}>v1 插件：权限仅作提示，不限制调用。</div> : null}
                        </span>
                      </div>
                    ) : null}
                  </>
                );
              })()}
            </div>
            {(() => {
              const deps = (detail.requirements && detail.requirements.length) ? detail.requirements : ((detail.marketSource && detail.marketSource.dependencies) || []);
              const dependents = plugins.filter((p) => (Array.isArray(p.requirements) && p.requirements.includes(detail.slug)) || (p.marketSource && Array.isArray(p.marketSource.dependencies) && p.marketSource.dependencies.includes(detail.slug)));
              if (!deps.length && !dependents.length) return null;
              return (
                <div style={{ marginBottom: 16 }}>
                  <div className="ncm-detail-grid">
                    {deps.length ? (
                      <div className="ncm-detail-row">
                        <span className="ncm-detail-label">依赖</span>
                        <span className="ncm-detail-value">
                          {deps.map((slug) => {
                            const dep = plugins.find((p) => p.slug === slug);
                            return <Tag key={slug} color={!dep ? 'red' : (dep.disabled ? 'gray' : 'green')}>{slug}{!dep ? '（缺失）' : (dep.disabled ? '（已禁用）' : '')}</Tag>;
                          })}
                        </span>
                      </div>
                    ) : null}
                    {dependents.length ? (
                      <div className="ncm-detail-row">
                        <span className="ncm-detail-label">被依赖</span>
                        <span className="ncm-detail-value">{dependents.map((p) => <Tag key={p.slug} color="arcoblue">{p.slug}</Tag>)}</span>
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })()}

            <div className="ncm-detail-grid">
              {[
                ['API 版本', detail.apiVersion === 2 ? 'v2' : 'v1'],
                ['类型', TYPE_LABEL[detail.type] || detail.type || '扩展'],
                ['slug', detail.slug || '-'],

                ['版本', detail.version || '-'],
                ['作者', detail.author || '-'],
                ...(detail.forkOf ? [['Fork 自', detail.forkOf]] : []),
                ...(detail.requireRestart ? [['需要重启', '是']] : []),
                ['来源', detail.source === 'dev' ? '开发目录' : '插件包'],
                ...(detail.marketSource ? [['市场源', detail.marketSource.name + '（' + detail.marketSource.baseUrl + '）']] : []),
                ['入口', detail.entry || '-'],
                ['文件', detail.file || '-'],
                ['文件大小', detail.fileSize ? Math.round(detail.fileSize / 1024) + ' KB' : '-'],
                ['状态', detail.ok ? (detail.disabled ? '已禁用' : '已启用') : ('包无效：' + (detail.error || ''))],
                ...(detail.engineError ? [['版本要求', detail.engineError]] : [])
              ].map(([k, v]) => (
                <div className="ncm-detail-row" key={k}>
                  <span className="ncm-detail-label">{k}</span>
                  <span className="ncm-detail-value">
                    {k === '版本' ? (
                      <Space size={6}>
                        <span>{String(v)}</span>
                        {changelogState.slug === detail.slug && changelogState.available ? (
                          <Button size="mini" onClick={() => setChangelogState((prev) => Object.assign({}, prev, { open: true }))}>更新日志</Button>
                        ) : null}
                      </Space>
                    ) : String(v)}
                  </span>
                </div>
              ))}
              {detail.authorLink ? (
                <div className="ncm-detail-row">
                  <span className="ncm-detail-label">作者链接</span>
                  <span className="ncm-detail-value"><a href="#" onClick={(e) => { e.preventDefault(); openUrl(detail.authorLink); }}>{detail.authorLink}</a></span>
                </div>
              ) : null}
              {detail.nativePlugin ? <div className="ncm-detail-row"><span className="ncm-detail-label">原生插件</span><span className="ncm-detail-value">{detail.nativePlugin}（不支持）</span></div> : null}
            </div>
            {(() => {
              const marketEntry = (marketEntries || []).find((m) => m.slug === detail.slug);
              const items = [];
              const homepage = safeHttpUrl(detail.homepage);
              const repository = safeHttpUrl(detail.repository) || (marketEntry ? safeHttpUrl(marketEntry.repo) : '');
              if (homepage) items.push(['主页', homepage]);
              if (repository) items.push(['源码', repository]);
              if (!items.length) return null;
              return (
                <div className="ncm-detail-row">
                  <span className="ncm-detail-label">链接</span>
                  <span className="ncm-detail-value">
                    <Space size={8}>
                      {items.map(([label, url]) => <a key={label} href="#" onClick={(e) => { e.preventDefault(); openUrl(url); }}>{label}</a>)}
                    </Space>
                  </span>
                </div>
              );
            })()}
            <Space style={{ marginTop: 20 }}>
              <Button type="primary" disabled={!detail.ok || !!detail.nativePlugin} onClick={() => { toggle(detail); setDetail(null); }}>{detail.disabled ? '启用' : '禁用'}</Button>
              {(detail.configSchema || detail.configPage || (detail.apiVersion !== 2 && detail.hasConfigPage)) ? <Button onClick={() => { openConfigFor(detail); setDetail(null); }}>打开配置</Button> : null}
              <Button onClick={reloadPage} disabled={clientBusy}>重载客户端页面</Button>
              <Button onClick={() => openFolder('plugins')}>打开插件目录</Button>
              {detail.requireRestart ? <Button status="warning" onClick={restartClient} disabled={clientBusy}>重启客户端</Button> : null}
              {detail.source !== 'dev' ? <Button status="danger" onClick={() => { setUninstallKeepData(false); setUninstallTarget(detail); }}>卸载插件</Button> : null}
            </Space>
          </div>
        ) : null}
      </Drawer>
      <Modal
        title={'更新日志' + (detail ? ' · ' + (detail.name || detail.slug) : '')}
        visible={!!changelogState.open}
        footer={null}
        style={{ width: 'min(760px, calc(100vw - 80px))' }}
        onCancel={() => setChangelogState((prev) => Object.assign({}, prev, { open: false }))}
      >
        {changelogState.loading ? <div className="ncm-muted">正在读取更新日志…</div> : null}
        {changelogState.error ? <Alert type="error" content={changelogState.error} /> : null}
        {!changelogState.loading && !changelogState.error && changelogState.text ? (
          <div>
            <pre className="ncm-changelog">{changelogState.text}</pre>
            {changelogState.truncated ? <div className="ncm-muted" style={{ marginTop: 8 }}>日志过长，仅显示前 64 KB。</div> : null}
          </div>
        ) : null}
      </Modal>
      <Modal
        title="配置网易云音乐位置"
        visible={firstRunPath.open}
        onOk={() => persistClientPath(firstRunPath.path, 'first-run')}
        onCancel={() => setFirstRunPath((prev) => Object.assign({}, prev, { open: false }))}
        okText="保存"
        cancelText="稍后"
        confirmLoading={clientPathSaving}
      >
        <Alert type="info" content="尚未设置网易云音乐客户端路径。请选择 cloudmusic.exe 而不是桌面快捷方式；如暂时没有安装，可以先点「稍后」，安装后到「设置 → 网易云客户端路径」再配置。" />
        <Input
          style={{ width: '100%', marginTop: 14 }}
          value={firstRunPath.path}
          onChange={(v) => setFirstRunPath((prev) => Object.assign({}, prev, { path: v }))}
          placeholder="C:\Program Files\Netease\CloudMusic\cloudmusic.exe"
        />
        <Space style={{ marginTop: 10 }}>
          <Button onClick={() => autoDetectClientPath((p) => setFirstRunPath((prev) => Object.assign({}, prev, { path: p })))}>自动检测</Button>
          <Button loading={clientPathPicking} onClick={() => browseClientPath((p) => setFirstRunPath((prev) => Object.assign({}, prev, { path: p })))}>浏览…</Button>
        </Space>
        <div className="ncm-muted" style={{ marginTop: 10 }}>保存后可在「设置 → 网易云客户端路径」中随时修改。</div>
      </Modal>
      <Modal
        title="开源许可声明"
        visible={licenseState.open}
        footer={null}
        style={{ width: 'min(860px, calc(100vw - 80px))' }}
        onCancel={() => setLicenseState((prev) => Object.assign({}, prev, { open: false }))}
      >
        <div className="ncm-license-layout">
          <div className="ncm-license-list">
            {(appLicenses.length ? appLicenses : [{ id: 'project', name: 'ExtraNCM（本项目）', license: 'Apache-2.0' }]).map((item) => (
              <div
                key={item.id}
                className={'ncm-license-item' + (licenseState.id === item.id ? ' active' : '')}
                onClick={() => openLicense(item)}
              >
                <div>{item.name}</div>
                <div className="ncm-muted">{item.license}</div>
              </div>
            ))}
          </div>
          <div className="ncm-license-body">
            {licenseState.loading ? <div className="ncm-muted">正在读取许可证…</div> : null}
            {licenseState.error ? <Alert type="error" content={licenseState.error} /> : null}
            {!licenseState.loading && !licenseState.error ? <pre className="ncm-license-text">{licenseState.text}</pre> : null}
          </div>
        </div>
      </Modal>
      <Modal
        title="确认安装本地插件"
        visible={!!localInstallPending}
        onOk={async () => {
          const p = localInstallPending;
          if (p && p.manifest && p.manifest.ooCompat && p.manifest.ooCompat.ok === false) return;
          setLocalInstallPending(null);
          if (p) await doInstallLocal(p.file, p.filename);
        }}
        onCancel={() => { setLocalInstallPending(null); if (localPluginInput.current) localPluginInput.current.value = ''; }}
        okText="安装"
        cancelText="取消"
        okButtonProps={{ disabled: !!(localInstallPending && localInstallPending.manifest && localInstallPending.manifest.ooCompat && localInstallPending.manifest.ooCompat.ok === false) }}
      >
        {localInstallPending ? (() => {
          const m = localInstallPending.manifest || {};
          const perms = Array.isArray(m.permissions) ? m.permissions : [];
          const declaredDeps = Array.isArray(m.requirements) ? m.requirements.filter(Boolean).map(String) : [];
          const missingDeps = declaredDeps.filter(function (dep) { return !(plugins || []).some(function (p) { return p.slug === dep; }); });
          return (
            <div>
              {isOpenOrpheusMode && m.ooCompat && m.ooCompat.ok === false ? (
                <Alert
                  type="error"
                  style={{ marginBottom: 12 }}
                  content={'当前兼容层 ' + (m.ooCompat.adapterVersion || '') + ' 无法加载该插件：' + (m.ooCompat.messages || []).join('；') + '。请先在「兼容层」页更新兼容层插件并重启 Open Orpheus 后再安装。'}
                />
              ) : null}
              {isOpenOrpheusMode && m.existing ? (
                <Alert
                  type="warning"
                  style={{ marginBottom: 12 }}
                  content={'已安装同名 slug 插件（' + (m.existing.file || '未知文件') + ' / ' + (m.existing.version || '未声明') + '），安装后会替换其插件文件。'}
                />
              ) : null}
              <div className="ncm-detail-grid" style={{ marginBottom: 12 }}>
                {[
                  ['名称', m.name || m.slug || '-'],
                  ['作者', m.author || '未声明'],
                  ['版本', m.version || '-'],
                  ['slug', m.slug || '-'],
                  ['文件', localInstallPending.filename || m.fileName || '-'],
                  ['文件大小', m.fileSize ? Math.round(m.fileSize / 1024) + ' KB' : '-']
                ].map(([k, v]) => <div className="ncm-detail-row" key={k}><span className="ncm-detail-label">{k}</span><span className="ncm-detail-value">{String(v)}</span></div>)}
              </div>
              <div style={{ marginBottom: 6 }}>权限声明：</div>
              {perms.length ? <PermissionList permissions={perms} /> : <div className="ncm-muted">无声明权限</div>}
              {perms.length && m.apiVersion !== 2 ? <div className="ncm-muted" style={{ marginTop: 6 }}>v1 插件权限仅作提示，不限制调用。</div> : null}
              {m.hasExecutables ? <Alert type="warning" style={{ marginTop: 10 }} content={'该包包含外部可执行文件：' + (m.executables || []).join(', ') + '；请确认来源可信。'} /> : null}
              {m.hijackCount ? <Alert type="warning" style={{ marginTop: 10 }} content={'该包声明 ' + m.hijackCount + ' 条 Hijack 规则，会修改客户端内部代码；' + (m.apiVersion === 2 ? '已申请 client.hijack 权限。' : 'v1 插件无强制权限限制，请确认来源可信。')} /> : null}
              {missingDeps.length ? <Alert type="warning" style={{ marginTop: 10 }} content={'依赖未安装：' + missingDeps.join('、') + '；插件可能无法正常工作，请先安装对应依赖。'} /> : null}
              {(() => {
                const forward = conflictNamesFor(m.incompatibleWith);
                const reverse = reverseConflictNames([m.slug]);
                const lines = [];
                if (forward.length) lines.push('该插件声明与已安装的 ' + forward.join('、') + ' 可能不兼容');
                if (reverse.length) lines.push('已安装的 ' + reverse.join('、') + ' 声明与本插件可能不兼容');
                return lines.length ? <Alert type="warning" style={{ marginTop: 10 }} content={'插件作者声明：' + lines.join('；') + '。'} /> : null;
              })()}
              <div className="ncm-muted" style={{ marginTop: 10 }}>本地插件文件未经市场来源校验，请只安装可信来源的插件包。</div>
              {isOpenOrpheusMode ? <div className="ncm-muted" style={{ marginTop: 6 }}>Open Orpheus 正在运行并完成注入时会自动重载客户端页面；否则将在启动 Open Orpheus 后生效。</div> : null}
            </div>
          );
        })() : null}
      </Modal>
      <Modal
        title="卸载插件？"
        visible={!!uninstallTarget}
        onOk={async () => {
          const p = uninstallTarget;
          setUninstallTarget(null);
          if (!p) return;
          if (isOpenOrpheusMode) await uninstallOpenOrpheusPlugin(p.slug, uninstallKeepData);
          else await uninstallMarketPlugin(p.slug, uninstallKeepData);
          setDetail(null);
        }}
        onCancel={() => setUninstallTarget(null)}
        okText="卸载"
        cancelText="取消"
        okButtonProps={{ status: 'danger' }}
      >
        {uninstallTarget ? (
          <div>
            <div>确定卸载 <b>{uninstallTarget.name || uninstallTarget.slug}</b>？</div>
            <div className="ncm-muted" style={{ marginTop: 8 }}>
              {keepUninstallBackup
                ? '插件文件会移动到 ' + (isOpenOrpheusMode ? 'Open Orpheus 的 extrancm-openorheus/_uninstalled' : 'ExtraNCM/_uninstalled') + '，可手动恢复。'
                : '插件文件将被永久删除，不可恢复。'}被其他插件依赖时卸载会被拒绝。
            </div>
            <div style={{ marginTop: 12 }}>
              <Checkbox checked={uninstallKeepData} onChange={setUninstallKeepData}>保留配置和插件数据（重装后恢复）</Checkbox>
            </div>
            <div className="ncm-muted" style={{ marginTop: 8 }}>默认不保留：会先调用插件 onUninstall，再清理框架管理的插件配置、状态与存储。插件自定义外部文件需由插件 onUninstall 自行清理。</div>
          </div>
        ) : null}
      </Modal>

      <Modal
        title="发现可能的 localStorage 残留（实验性）"
        visible={!!storageResidue}
        onCancel={() => setStorageResidue(null)}
        footer={[
          <Button key="keep" onClick={() => setStorageResidue(null)}>保留</Button>,
          <Button key="clean" status="danger" onClick={cleanupStorageResidue}>清理残留</Button>
        ]}
        style={{ width: 'min(640px, calc(100vw - 80px))' }}
      >
        {storageResidue ? (
          <div>
            <Alert type="warning" style={{ marginBottom: 10 }} content="实验性功能：只按安装前快照做差异对比，无法证明这些 key 一定属于该插件。多插件安装、非逆序卸载或插件改写其他插件数据时可能误判；清理前请确认其他插件没有使用这些 key。不确定时请选择「保留」。" />
            <div>卸载 <b>{storageResidue.slug}</b> 后，检测到以下 key 是安装前不存在、卸载后仍存在的：</div>
            <div className="ncm-residue-list">
              {storageResidue.keys.map((k) => <div key={k} className="ncm-residue-key">{k}</div>)}
            </div>
            <div className="ncm-muted" style={{ marginTop: 10 }}>清理只删除本次对比新增的 key，但仍建议先确认归属；尤其当前还安装多个插件时，不要盲目清理。</div>
          </div>
        ) : null}
      </Modal>
      <Modal
        title="需要重启 Open Orpheus 以应用 Hijack"
        visible={hijackRestartPromptOpen && hijackRestartPending.length > 0}
        onCancel={() => setHijackRestartPromptOpen(false)}
        footer={[
          <Button key="later" onClick={() => setHijackRestartPromptOpen(false)}>稍后</Button>,
          <Button key="restart" status="warning" disabled={clientBusy} onClick={() => { setHijackRestartPromptOpen(false); restartClient(); }}>重启 Open Orpheus</Button>
        ]}
        style={{ width: 'min(600px, calc(100vw - 80px))' }}
      >
        <div>以下插件声明了 Hijack 规则，但本轮 Open Orpheus 注入没有载入它们的规则：</div>
        <div style={{ marginTop: 8, fontWeight: 600 }}>{hijackRestartNames}</div>
        <div style={{ marginTop: 12 }}>Open Orpheus 的 Hijack 规则只在兼容层激活时读取，安装或启用 Hijack 插件后仅重载页面不会生效；需要完整重启 Open Orpheus。</div>
        <div className="ncm-muted" style={{ marginTop: 8 }}>若重启后仍提示，请检查该插件与当前客户端版本是否匹配，以及 Hijack 日志中的错误。</div>
      </Modal>
      <Modal
        title={isOpenOrpheusMode ? '重启 Open Orpheus？' : '以注入模式重启客户端？'}
        visible={restartConfirmOpen}
        onOk={confirmRestartClient}
        onCancel={() => setRestartConfirmOpen(false)}
        confirmLoading={restarting}
        okText="确定"
        cancelText="取消"
        okButtonProps={{ status: 'danger' }}
      >
        <div>{isOpenOrpheusMode ? '会重启 Open Orpheus 并等待兼容层重新注入；期间连接会短暂断开，未保存的播放状态可能会丢失。' : '会关闭当前网易云音乐，并以调试端口重新启动；未保存的播放状态会丢失。'}</div>
      </Modal>
      <Modal
        title={previewEntry ? (previewEntry.name + ' · 预览') : '预览'}
        visible={!!previewEntry}
        footer={null}
        onCancel={() => setPreviewEntry(null)}
        style={{ width: 'min(760px, calc(100vw - 80px))' }}
      >
        {previewEntry ? (
          <div>
            {previewImage.loading ? <div className="ncm-muted">正在加载预览图…</div> : null}
            {!previewImage.loading && previewImage.dataUrl ? (
              <img
                src={previewImage.dataUrl}
                alt={previewEntry.name}
                style={{ display: 'block', maxWidth: '100%', maxHeight: '60vh', margin: '0 auto', borderRadius: 8, background: 'rgba(255,255,255,0.04)' }}
              />
            ) : null}
            {!previewImage.loading && !previewImage.dataUrl && !previewEntry.description ? <div className="ncm-muted">{previewImage.error || '该插件没有预览图和描述。'}</div> : null}
            {previewEntry.description ? <div className="ncm-muted" style={{ marginTop: 12, lineHeight: 1.8, whiteSpace: 'pre-wrap' }}>{previewEntry.description}</div> : null}
          </div>
        ) : null}
      </Modal>
      <Modal
        title={installPlanState && installPlanState.entry.installed ? '确认更新' : '确认安装'}
        visible={!!installPlanState}
        onOk={() => {
          const st = installPlanState;
          if (!st || (st.plan.conflicts || []).length || st.plan.blocked) return;
          if ((st.plan.entries || []).some((e) => e && e.ooCompat && e.ooCompat.ok === false)) return;
          setInstallPlanState(null);
          runInstall(st.entry);
        }}
        onCancel={() => setInstallPlanState(null)}
        okText={installPlanState && installPlanState.entry.installed ? '更新' : '安装'}
        cancelText="取消"
        okButtonProps={{ disabled: !!(installPlanState && ((installPlanState.plan.conflicts || []).length || installPlanState.plan.blocked || (installPlanState.plan.entries || []).some((e) => e && e.ooCompat && e.ooCompat.ok === false))) }}
      >
        {installPlanState ? (
          <div>
            {(installPlanState.plan.entries || []).some((e) => e.slug !== installPlanState.entry.slug) ? (
              <>
                <div style={{ marginBottom: 10 }}>
                  安装 <b>{installPlanState.entry.name}</b> 时会一并处理以下依赖：
                </div>
                <div className="ncm-detail-grid" style={{ marginBottom: 12 }}>
                  {(installPlanState.plan.entries || []).map((e) => (
                    <div className="ncm-detail-row" key={e.slug}>
                      <span className="ncm-detail-label">{e.slug === installPlanState.entry.slug ? '插件' : '依赖'}</span>
                      <span className="ncm-detail-value">
                        {e.name || e.slug} · {e.version}
                        {' '}<Tag color={e.slug === installPlanState.entry.slug ? 'arcoblue' : (e.installed ? 'green' : 'gray')}>{e.slug === installPlanState.entry.slug ? '目标' : (e.installed ? '已安装 ' + (e.installedVersion || '') : '将安装')}</Tag>
                        {e.native ? <Tag color="red">原生插件</Tag> : null}
                        {e.ncm3Compatible ? <Tag color="green">3.x</Tag> : <Tag color="orange">索引未声明</Tag>}
                      </span>
                    </div>
                  ))}
                </div>
              </>
            ) : null}
            {(installPlanState.plan.entries || []).some((e) => e.hasExecutables) ? (
              <Alert
                type="warning"
                style={{ marginBottom: 12 }}
                content={'该安装包含外部可执行文件：' + (installPlanState.plan.entries || []).filter((e) => e.hasExecutables).map((e) => (e.name || e.slug) + ' [' + (e.executables || []).join(', ') + ']').join('；') + '。请确认来源可信。'}
              />
            ) : null}
            {(() => {
              const lines = planConflictMessages(installPlanState.plan);
              return lines.length ? <Alert type="warning" style={{ marginBottom: 12 }} content={'插件作者声明：' + lines.join('；') + '。'} /> : null;
            })()}
            {(installPlanState.plan.entries || []).some((e) => declaredPermissions(e).length) ? (
              <div style={{ marginBottom: 12 }}>
                <div style={{ color: '#e8e8ea', fontWeight: 600, marginBottom: 6 }}>权限声明</div>
                {(installPlanState.plan.entries || []).map((e) => {
                  const perms = declaredPermissions(e);
                  if (!perms.length) return null;
                  const removed = (e.installedPermissions || []).filter((x) => perms.indexOf(x) < 0);
                  return (
                    <div key={e.slug} style={{ marginBottom: 8 }}>
                      <div className="ncm-muted">{e.name || e.slug} {e.version}</div>
                      <PermissionList permissions={perms} added={e.addedPermissions} />
                      {removed.length ? <div className="ncm-muted">更新后将移除权限：{removed.join('、')}</div> : null}
                    </div>
                  );
                })}
                <div className="ncm-muted">v1 插件权限仅作提示，不限制调用；v2 插件未声明的调用会被拒绝。</div>
              </div>
            ) : null}
            {(installPlanState.plan.pluginsToDisable || installPlanState.plan.themesToDisable || []).length ? (
              <Alert
                type="warning"
                style={{ marginBottom: 12 }}
                content={'安装后会与现有插件发生独占槽位冲突，以下插件将被禁用并移出插件目录：' + (installPlanState.plan.pluginsToDisable || installPlanState.plan.themesToDisable).map((x) => x.name || x.slug).join('、')}
              />
            ) : null}
            {installPlanState.plan.blocked ? (
              <Alert
                type="error"
                style={{ marginBottom: 12 }}
                content={installPlanState.plan.blockedReason || '安装计划包含原生插件，ExtraNCM 不支持原生插件。'}
              />
            ) : null}
            {(installPlanState.plan.entries || []).some((e) => e && e.ooCompat && e.ooCompat.ok === false) ? (
              <Alert
                type="error"
                style={{ marginBottom: 12 }}
                content={'当前兼容层无法加载该安装计划：' + (installPlanState.plan.entries || []).filter((e) => e && e.ooCompat && e.ooCompat.ok === false).map((e) => (e.name || e.slug) + '（' + (e.ooCompat.messages || []).join('；') + '）').join('；') + '。请先在「兼容层」页更新兼容层插件并重启 Open Orpheus 后再安装。'}
              />
            ) : null}
            {(installPlanState.plan.conflicts || []).length ? (
              <Alert
                type="error"
                content={'源冲突：' + installPlanState.plan.conflicts.map((c) => c.slug + '（来自 ' + c.source + '）').join(', ') + '。请先卸载这些插件，再切换来源安装。'}
              />
            ) : (
              <div className="ncm-muted">依赖来自当前插件源：{installPlanState.plan.sourceName || installPlanState.plan.source}</div>
            )}
          </div>
        ) : null}
      </Modal>
      <Modal
        title="索引未声明 3.x 兼容"
        visible={!!installConfirmEntry}
        onOk={() => { const entry = installConfirmEntry; setInstallConfirmEntry(null); if (entry) installMarketPlugin(entry, true); }}
        onCancel={() => setInstallConfirmEntry(null)}
        okText="仍然安装"
        cancelText="取消"
        okButtonProps={{ status: 'warning' }}
      >
        <div>该插件在市场索引中未声明网易云 3.x 兼容，可能无法正常工作，甚至导致客户端页面异常。</div>
        {installConfirmEntry ? <div className="ncm-muted" style={{ marginTop: 8 }}>{installConfirmEntry.name} · {installConfirmEntry.version}</div> : null}
        <div style={{ marginTop: 12 }}>确定要继续安装吗？</div>
      </Modal>
      <Modal
        title={orpheusInstallConfirm && ((orpheusInstallConfirm.kind === 'release' && orpheusAdapterVersion) || (orpheusInstallConfirm.kind === 'local' && orpheusInstallConfirm.info && orpheusInstallConfirm.info.isUpdate)) ? '确认更新兼容层插件' : '确认安装兼容层插件'}
        visible={!!orpheusInstallConfirm}
        onOk={async () => {
          const p = orpheusInstallConfirm;
          setOrpheusInstallConfirm(null);
          if (p) await doInstallOrpheusAdapter(p);
        }}
        onCancel={() => setOrpheusInstallConfirm(null)}
        okText={orpheusInstallConfirm && ((orpheusInstallConfirm.kind === 'release' && orpheusAdapterVersion) || (orpheusInstallConfirm.kind === 'local' && orpheusInstallConfirm.info && orpheusInstallConfirm.info.isUpdate)) ? '更新' : '安装'}
        cancelText="取消"
      >
        {orpheusInstallConfirm ? (() => {
          if (orpheusInstallConfirm.kind === 'release') {
            const rl = orpheusInstallConfirm.release || {};
            const relVersion = String(rl.version || '');
            return (
              <div>
                <div style={{ marginBottom: 10 }}>将从最新发布安装/更新 Open Orpheus 兼容层插件：</div>
                <div className="ncm-detail-grid" style={{ marginBottom: 12 }}>
                  <div className="ncm-detail-row"><span className="ncm-detail-label">名称</span><span className="ncm-detail-value">{rl.name || 'ExtraNCM OpenOrpheus'}</span></div>
                  <div className="ncm-detail-row"><span className="ncm-detail-label">版本</span><span className="ncm-detail-value">v{relVersion || '-'}{rl.prerelease ? <Tag color="orange" style={{ marginLeft: 8 }}>预发布</Tag> : null}</span></div>
                  <div className="ncm-detail-row"><span className="ncm-detail-label">当前版本</span><span className="ncm-detail-value">{orpheusAdapterVersion || '未安装'}</span></div>
                  <div className="ncm-detail-row"><span className="ncm-detail-label">发布时间</span><span className="ncm-detail-value">{formatDateTimeValue(rl.publishedAt)}</span></div>
                  {rl.zip ? <div className="ncm-detail-row"><span className="ncm-detail-label">更新包</span><span className="ncm-detail-value">{rl.zip.name || '-'}{(rl.zip.size || 0) > 0 ? ' · ' + Math.round(rl.zip.size / 1024) + ' KB' : ''}</span></div> : null}
                </div>
                {rl.notes ? (
                  <div style={{ marginBottom: 12 }}>
                    <div className="ncm-muted" style={{ marginBottom: 6 }}>更新说明</div>
                    <pre style={{ margin: 0, padding: 8, background: 'rgba(255,255,255,0.04)', borderRadius: 6, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 180, overflow: 'auto' }}>{rl.notes}</pre>
                  </div>
                ) : null}
                <Alert type="info" content={ORPHEUS_ADAPTER_RESTART_HINT} />
              </div>
            );
          }
          const info = orpheusInstallConfirm.info || {};
          return (
            <div>
              <div className="ncm-detail-grid" style={{ marginBottom: 12 }}>
                {[
                  ['名称', info.name || '-'],
                  ['版本', info.version || '-'],
                  ['当前版本', info.currentVersion || '未安装'],
                  ['文件', orpheusInstallConfirm.filename || '-'],
                  ['文件大小', info.fileSize ? Math.round(info.fileSize / 1024) + ' KB' : '-'],
                  ['包含文件数', info.fileCount != null ? String(info.fileCount) : '-']
                ].map(([k, v]) => <div className="ncm-detail-row" key={k}><span className="ncm-detail-label">{k}</span><span className="ncm-detail-value">{String(v)}</span></div>)}
              </div>
              {info.description ? <div className="ncm-muted" style={{ marginBottom: 10 }}>{info.description}</div> : null}
              {info.isUpdate ? <Alert type="info" style={{ marginBottom: 10 }} content={'将把兼容层插件从 ' + (info.currentVersion || '当前版本') + ' 更新到 ' + info.version + '。'} /> : null}
              {info.isDowngrade ? <Alert type="warning" style={{ marginBottom: 10 }} content={'这是降级安装：将从 ' + (info.currentVersion || '当前版本') + ' 降到 ' + info.version + '。'} /> : null}
              {info.sameVersion ? <Alert type="warning" style={{ marginBottom: 10 }} content={'当前已安装相同版本 ' + info.version + '；继续安装会重新写入兼容层插件文件。'} /> : null}
              <Alert type="info" content={ORPHEUS_ADAPTER_RESTART_HINT} />
            </div>
          );
        })() : null}
      </Modal>
      <Modal
        title="卸载兼容层插件？"
        visible={orpheusUninstallOpen}
        onOk={async () => {
          setOrpheusUninstallOpen(false);
          await doUninstallOrpheusAdapter();
        }}
        onCancel={() => setOrpheusUninstallOpen(false)}
        okText="卸载"
        cancelText="取消"
        okButtonProps={{ status: 'danger' }}
      >
        <div>确定卸载 <b>{orpheusAdapterMeta.name || 'ExtraNCM OpenOrpheus'}</b> 兼容层插件？</div>
        <div style={{ marginTop: 8, wordBreak: 'break-all' }}>
          将删除兼容层插件目录 <b>{orpheusAdapterPaths.adapterDir || '（兼容层插件目录）'}</b>，并保留 extrancm-openorheus/plugins 插件目录中的 ExtraNCM 插件。
        </div>
        <div className="ncm-muted" style={{ marginTop: 8, wordBreak: 'break-all' }}>插件目录：{orpheusAdapterPaths.userPluginsDir || '（未知）'}</div>
        <div className="ncm-muted" style={{ marginTop: 8 }}>卸载后需要完全退出并重新启动 Open Orpheus。</div>
      </Modal>
      <Modal
        title="有未保存的修改"
        visible={cfgLeaveOpen}
        width={480}
        footer={
          <Space>
            <Button onClick={stayOnConfig}>留在此页</Button>
            <Button onClick={discardCfgAndLeave}>放弃并离开</Button>
            <Button type="primary" loading={cfgSaving} onClick={saveCfgAndLeave}>保存并离开</Button>
          </Space>
        }
        onCancel={stayOnConfig}
        maskClosable={false}
      >
        <div>「{selectedConfig ? (selectedConfig.name || selectedConfig.slug) : '当前插件'}」的配置有未保存的更改。</div>
        <div className="ncm-muted" style={{ marginTop: 8, lineHeight: 1.7 }}>保存成功后才会离开；放弃会丢弃本次修改。</div>
      </Modal>
      <Modal
        title="有未保存的修改"
        visible={bootMaskLeaveOpen}
        width={480}
        footer={
          <Space>
            <Button onClick={stayOnBootMask}>留在此页</Button>
            <Button onClick={discardBootMaskAndLeave}>放弃并离开</Button>
            <Button type="primary" loading={bootMaskSaving} onClick={saveBootMaskAndLeave}>保存并离开</Button>
          </Space>
        }
        onCancel={stayOnBootMask}
        maskClosable={false}
      >
        <div>「启动遮罩」设置有未保存的更改。</div>
        <div className="ncm-muted" style={{ marginTop: 8, lineHeight: 1.7 }}>保存成功后才会离开；放弃会丢弃本次修改。</div>
      </Modal>
      <Modal
        visible={!!busy}
        title="正在处理"
        footer={null}
        closable={false}
        maskClosable={false}
        escToExit={false}
        width={380}
        className="ncm-busy-modal"
      >
        {busy ? (
          <div className="ncm-busy-modal-content">
            <Spin size={36} />
            <div className="ncm-busy-title">{busy.label}</div>
            {busy.detail ? <div className="ncm-busy-detail">{busy.detail}</div> : null}
            <div className="ncm-busy-meta">已用 {busyElapsed} 秒</div>
            {busyElapsed >= 10 ? <div className="ncm-busy-hint">{busy.slowHint || '操作可能需要更久，请保持管理器打开，不要重复操作。'}</div> : null}
          </div>
        ) : null}
      </Modal>
      <Modal
        title={selectedAnnouncement ? '公告' : '收件箱'}
        visible={announcementOpen}
        onCancel={closeAnnouncements}
        className="ncm-announcement-modal"
        style={{ width: 'min(720px, calc(100vw - 80px))' }}
        footer={(
          <Space>
            <Button loading={announcementLoading} onClick={() => loadAnnouncements({ refresh: true })}>刷新公告</Button>
            <Button type="primary" onClick={closeAnnouncements}>知道了</Button>
          </Space>
        )}
      >
        {announcementLoading && !announcements.length ? <div className="ncm-muted">正在读取公告…</div> : null}
        {!announcementLoading && !announcements.length ? <div className="ncm-muted">收件箱里暂时没有公告</div> : null}
        {announcementMeta.stale && announcements.length ? <div className="ncm-muted" style={{ marginBottom: 10 }}>公告刷新失败，当前显示上次缓存的内容。</div> : null}
        {selectedAnnouncement ? (
          <div>
            <Button size="small" type="text" onClick={() => setAnnouncementDetailId(null)} style={{ paddingLeft: 0, marginBottom: 8 }}>← 返回收件箱</Button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <Tag color={announcementLevelColor(selectedAnnouncement.level)}>{announcementLevelLabel(selectedAnnouncement.level)}</Tag>
              {selectedAnnouncement.active && !selectedAnnouncement.seen ? <Tag color="green">未读</Tag> : null}
              {selectedAnnouncement.active && selectedAnnouncement.seen ? <Tag color="gray">已读</Tag> : null}
              {!selectedAnnouncement.active ? <Tag color="gray">{announcementInactiveLabel(selectedAnnouncement.inactiveReason)}</Tag> : null}
            </div>
            <div style={{ fontSize: 18, fontWeight: 600, marginTop: 8, lineHeight: 1.5 }}>{selectedAnnouncement.title}</div>
            <div style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word', marginTop: 12, lineHeight: 1.8 }}>{selectedAnnouncement.body}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 10, flexWrap: 'wrap' }}>
              {selectedAnnouncement.publishedAt ? <span className="ncm-muted">{formatDateTimeValue(selectedAnnouncement.publishedAt)}</span> : null}
              {selectedAnnouncement.link ? <Button size="small" type="text" onClick={() => openUrl(selectedAnnouncement.link.url)}>{selectedAnnouncement.link.label || '查看详情'}</Button> : null}
            </div>
          </div>
        ) : (
          <div>
            {announcements.length ? <div className="ncm-muted" style={{ marginBottom: 10 }}>共 {announcements.length} 条公告 · 未读 {announcementUnreadCount} 条</div> : null}
            {announcements.map((a) => (
              <div
                key={a.id}
                role="button"
                tabIndex={0}
                onClick={() => setAnnouncementDetailId(a.id)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setAnnouncementDetailId(a.id); } }}
                style={{ padding: '12px 14px', marginBottom: 10, borderRadius: 2, border: '1px solid rgba(255,255,255,0.08)', background: a.active && !a.seen ? 'rgba(255,255,255,0.04)' : 'transparent', cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Tag color={announcementLevelColor(a.level)}>{announcementLevelLabel(a.level)}</Tag>
                  {a.active && !a.seen ? <Tag color="green">未读</Tag> : null}
                  {a.active && a.seen ? <Tag color="gray">已读</Tag> : null}
                  {!a.active ? <Tag color="gray">{announcementInactiveLabel(a.inactiveReason)}</Tag> : null}
                  <span style={{ fontSize: 15, fontWeight: 600 }}>{a.title}</span>
                </div>
                <div style={{ marginTop: 8, color: '#c9cdd4', lineHeight: 1.65, whiteSpace: 'pre-wrap', wordBreak: 'break-word', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{a.body}</div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 8, flexWrap: 'wrap' }}>
                  <span className="ncm-muted">{a.publishedAt ? formatDateTimeValue(a.publishedAt) : '长期有效'}</span>
                  <span className="ncm-muted">查看详情 →</span>
                </div>
              </div>
            ))}
            {announcementLoading && announcements.length ? <div className="ncm-muted" style={{ marginTop: 4 }}>正在刷新公告…</div> : null}
          </div>
        )}
      </Modal>
      {messageContextHolder}
      {notificationContextHolder}
    </Layout>
  );
}
