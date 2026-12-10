import { parseVersion } from '../shared/semver.mjs';
import { SLOT_VALUES } from '../shared/plugin-slots.mjs';
import { validateLaunchArgs } from '../shared/plugin-launch.mjs';

const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const KNOWN_PERMISSIONS = new Set(['storage', 'files', 'net.fetch', 'secrets', 'helper.overlay', 'client.launch', 'market.sources', 'audio.fft']);

function safeRel(value, errors, label) {
  const rel = String(value == null ? '' : value).replace(/\\/g, '/');
  if (!rel) { errors.push(label + ' 不能为空'); return ''; }
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel) || rel.indexOf('..') >= 0 || rel.indexOf('://') >= 0) {
    errors.push(label + ' 必须是包内相对路径: ' + rel);
    return '';
  }
  return rel.replace(/^\.\/+/, '');
}

export function validateV2Manifest(manifest, fileExists) {
  const errors = [];
  const m = manifest || {};
  if (!m.slug || !SAFE_SLUG.test(String(m.slug))) errors.push('slug 必填且只能使用小写字母、数字、点、下划线、横杠');
  if (!m.version || !parseVersion(m.version)) errors.push('version 必须是严格 semver，例如 1.2.0');
  if (m.api_version != null && !/^2(\.|$)/.test(String(m.api_version))) errors.push('api_version 必须为 2.x');
  const entry = m.entry && m.entry.main ? m.entry.main : (m.injects && Array.isArray(m.injects.Main) && m.injects.Main[0] ? m.injects.Main[0].file : '');
  if (!entry) errors.push('必须声明 entry.main 或 injects.Main[0].file');
  const mainFile = safeRel(entry, errors, '入口');
  if (mainFile && !/\.(js|mjs)$/i.test(mainFile)) errors.push('入口必须是 .js/.mjs');
  if (mainFile && typeof fileExists === 'function' && !fileExists(mainFile)) errors.push('入口文件不存在: ' + mainFile);
  const startup = m.entry && m.entry.startup ? m.entry.startup : (m.startup_script === false ? '' : (m.startup_script || ''));
  if (startup) {
    const f = safeRel(startup, errors, 'startup');
    if (f && typeof fileExists === 'function' && !fileExists(f)) errors.push('startup 文件不存在: ' + f);
  }
  const injects = m.injects && typeof m.injects === 'object' ? m.injects : null;
  if (injects) {
    Object.keys(injects).forEach(function (page) {
      const list = Array.isArray(injects[page]) ? injects[page] : [injects[page]];
      list.forEach(function (item) {
        const f = safeRel(item && typeof item === 'object' ? item.file : item, errors, 'injects[' + page + ']');
        if (f && !/\.(js|mjs)$/i.test(f)) errors.push('injects 文件必须是 .js/.mjs: ' + f);
        if (f && typeof fileExists === 'function' && !fileExists(f)) errors.push('injects 文件不存在: ' + f);
      });
    });
  }
  if (m.slots != null) {
    if (!Array.isArray(m.slots)) errors.push('slots 必须是数组');
    else {
      const seen = new Set();
      m.slots.forEach(function (slot) {
        const s = String(slot);
        if (SLOT_VALUES.indexOf(s) < 0) errors.push('未知槽位: ' + s);
        else if (seen.has(s)) errors.push('slots 不能重复: ' + s);
        else seen.add(s);
      });
    }
  }
  if (m.userVisible != null && typeof m.userVisible !== 'boolean') errors.push('userVisible 必须是布尔值');
  const permissions = m.permissions == null ? [] : m.permissions;
  const clientCfg = m.client;
  if (clientCfg != null && (typeof clientCfg !== 'object' || Array.isArray(clientCfg))) errors.push('client 必须是对象');
  else if (clientCfg && clientCfg.launchArgs != null) validateLaunchArgs(clientCfg.launchArgs, permissions).forEach(function (e) { errors.push(e); });
  if (!Array.isArray(permissions)) errors.push('permissions 必须是数组');
  else permissions.forEach(function (p) { if (!KNOWN_PERMISSIONS.has(String(p))) errors.push('未知权限: ' + p); });
  const cfg = m.config;
  if (cfg != null) {
    if (typeof cfg !== 'object' || Array.isArray(cfg)) errors.push('config 必须是对象');
    else {
      const hasSchema = cfg.schema && typeof cfg.schema === 'object';
      const hasPage = cfg.page && typeof cfg.page === 'string';
      if (!hasSchema && !hasPage) errors.push('config 必须提供 schema 或 page');
      if (hasPage) {
        const f = safeRel(cfg.page, errors, 'config.page');
        if (f && typeof fileExists === 'function' && !fileExists(f)) errors.push('config.page 文件不存在: ' + f);
      }
      if (hasSchema && (!cfg.schema.properties || typeof cfg.schema.properties !== 'object')) errors.push('config.schema 必须包含 properties');
    }
  }
  const engines = m.engines;
  if (engines != null && (typeof engines !== 'object' || Array.isArray(engines))) errors.push('engines 必须是对象');
  else if (engines) {
    const known = ['ncm', 'extrancm', 'api'];
    Object.keys(engines).forEach(function (k) {
      if (known.indexOf(k) < 0) errors.push('未知 engines 字段: ' + k);
      if (typeof engines[k] !== 'string' || !engines[k].trim()) errors.push('engines.' + k + ' 必须是非空范围字符串');
    });
  }
  ['requirements', 'loadAfter', 'loadBefore'].forEach(function (key) {
    if (m[key] != null && (!Array.isArray(m[key]) || m[key].some(function (x) { return typeof x !== 'string' || !x; }))) errors.push(key + ' 必须是字符串数组');
  });
  return errors;
}
