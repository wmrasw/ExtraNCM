// Open Orpheus 兼容层的用户可读状态：供 Orpheus 页顶部摘要使用，不改变任何后端判定。
export function describeOrpheusStatus(overview) {
  if (!overview) {
    return { tone: 'gray', label: '读取中', title: '正在读取兼容层状态…', detail: '' };
  }
  const adapter = overview.adapter || {};
  const env = overview.environment || {};
  const ctrl = overview.control || {};
  const state = ctrl.state || null;

  if (!adapter.installed) {
    return {
      tone: 'gray',
      label: '未安装',
      title: '还没有安装兼容层插件',
      detail: '安装后，ExtraNCM 才能把插件能力接入 Open Orpheus。可点「安装最新版本」从 Release 获取，或用「从本地 ZIP 安装…」选择已有包；首次安装后还需在 Manage Open Orpheus → Plugin Manager 中启用 ExtraNCM OpenOrpheus。'
    };
  }
  if (env.guardOk === false) {
    const errors = Array.isArray(env.guardErrors) ? env.guardErrors.filter(Boolean) : [];
    return {
      tone: 'red',
      label: '版本不匹配',
      title: '兼容层插件与当前 Open Orpheus 不兼容',
      detail: (errors.length ? errors.join('；') + '。' : '') + '请更新或重新安装与当前 Open Orpheus 匹配的兼容层插件。'
    };
  }
  if (overview.available === false) {
    if (overview.reason === 'data-dir-missing') {
      return {
        tone: 'orange',
        label: '未检测到 Open Orpheus',
        title: '还没有找到 Open Orpheus 的数据目录',
        detail: '请先安装并至少启动一次 Open Orpheus，然后回到本页点「刷新状态」。'
      };
    }
    if (overview.reason === 'adapter-results-missing') {
      return {
        tone: 'orange',
        label: '已安装，等待生效',
        title: '兼容层已安装，但还没有读到注入结果',
        detail: '请在 Open Orpheus 中启用 ExtraNCM OpenOrpheus（Manage Open Orpheus → Plugin Manager），然后完全退出并重新启动 Open Orpheus。'
      };
    }
    return {
      tone: 'orange',
      label: '尚未就绪',
      title: '兼容层状态还没有就绪',
      detail: overview.message || '请稍后点「刷新状态」重试。'
    };
  }

  if (ctrl.available && state && state.injected) {
    return {
      tone: 'green',
      label: '运行中',
      title: '兼容层已连接并完成注入',
      detail: 'Open Orpheus 正在运行，ExtraNCM 插件能力已注入。'
    };
  }
  if (ctrl.available) {
    return {
      tone: 'orange',
      label: '已连接，等待注入',
      title: '控制通道已连接，正在等待主页面注入',
      detail: '请稍候；如果一直停在这里，可在 Open Orpheus 中重新载入页面或重启客户端后再刷新。'
    };
  }

  const reason = ctrl.reason || '';
  let detail = 'Open Orpheus 可能还没启动，或兼容层插件尚未在 Open Orpheus 中启用。请启动 Open Orpheus；首次使用还需要在 Manage Open Orpheus → Plugin Manager 中启用 ExtraNCM OpenOrpheus。';
  if (reason === 'control-timeout') detail = 'Open Orpheus 控制通道无响应（超时）。请确认 Open Orpheus 正常运行后点「刷新状态」重试。';
  else if (reason === 'control-unreachable') detail = '连接不上 Open Orpheus 控制通道，Open Orpheus 可能已退出。请重新启动 Open Orpheus 后再试。';
  else if (reason === 'control-invalid-response') detail = 'Open Orpheus 控制通道返回了无效响应。请完全退出并重新启动 Open Orpheus 后再试。';
  return {
    tone: 'orange',
    label: '已安装，未连接',
    title: '兼容层已安装，但没有检测到运行中的 Open Orpheus',
    detail
  };
}
