import { parseVersion } from '../shared/semver.mjs';
import { SLOT_VALUES } from '../shared/plugin-slots.mjs';
import { validateLaunchArgs } from '../shared/plugin-launch.mjs';

const SAFE_SLUG = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const CONFLICT_SLUG = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;
const EXECUTABLE_RE = /\.(exe|com|bat|cmd|ps1|vbs|scr|msi|dll|so|dylib)$/i;
const BINARY_ID_RE = /^[a-z0-9][a-z0-9._-]{0,31}$/;
const SHA256_RE = /^[a-f0-9]{64}$/i;

const KNOWN_PERMISSIONS = new Set(['storage', 'files', 'net.fetch', 'local.net', 'secrets', 'helper.overlay', 'client.launch', 'market.sources', 'audio.fft', 'audio.stream', 'process.spawn', 'exec', 'client.hijack']);

function safeRel(value, errors, label) {
  const rel = String(value == null ? '' : value).replace(/\\/g, '/');
  if (!rel) { errors.push(label + ' 不能为空'); return ''; }
  if (rel.startsWith('/') || /^[A-Za-z]:/.test(rel) || rel.indexOf('..') >= 0 || rel.indexOf('://') >= 0) {
    errors.push(label + ' 必须是包内相对路径: ' + rel);
    return '';
  }
  return rel.replace(/^\.\/+/, '');
}

function firstInjectFile(list) {
  if (!Array.isArray(list) || !list.length) return '';
  const first = list[0];
  if (typeof first === 'string') return first;
  return first && typeof first === 'object' && first.file != null ? String(first.file) : '';
}

export function validateV2Manifest(manifest, fileExists) {
  const errors = [];
  const m = manifest || {};
  if (Number(m.manifest_version) !== 2) errors.push('manifest_version 必须为 2');
  if (!m.slug || !SAFE_SLUG.test(String(m.slug))) errors.push('slug 必填且只能使用小写字母、数字、点、下划线、横杠');
  if (!m.version || !parseVersion(m.version)) errors.push('version 必须是严格 semver，例如 1.2.0');
  if (m.api_version != null && !/^2(\.|$)/.test(String(m.api_version))) errors.push('api_version 必须为 2.x');
  // 与 host/plugins.mjs 的 normalize() 保持一致：主页面入口支持 entry.main，
  // 或 injects.Main / injects['/pub/app.html'] 的第一项（对象 .file 或字符串）。
  const injectsRaw = m.injects && typeof m.injects === 'object' && !Array.isArray(m.injects) ? m.injects : null;
  const mainInjectList = injectsRaw ? (injectsRaw.Main || injectsRaw['/pub/app.html']) : null;
  const entry = m.entry && m.entry.main ? String(m.entry.main) : firstInjectFile(mainInjectList);
  if (!entry) errors.push('必须声明 entry.main 或 injects.Main[0].file（或 /pub/app.html 入口）');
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
  if (m.hijacks != null) {
    if (typeof m.hijacks !== 'object' || Array.isArray(m.hijacks)) errors.push('hijacks 必须是对象');
    else if (!Array.isArray(m.permissions) || m.permissions.indexOf('client.hijack') < 0) errors.push('v2 声明 hijacks 必须申请 client.hijack 权限');
  }
  const type = String(m.type || 'extension');
  if (m.library != null) {
    if (type !== 'library') errors.push('只有 type: library 可以使用 library 字段');
    else if (typeof m.library !== 'object' || Array.isArray(m.library)) errors.push('library 必须是对象');
    else if (typeof m.library.apiVersion !== 'string' || !/^\d+(\.\d+){0,2}$/.test(m.library.apiVersion)) errors.push('library.apiVersion 必须是数字 API 版本，例如 "1" 或 "1.0"');
  } else if (type === 'library') {
    errors.push('type: library 必须声明 library.apiVersion');
  }
  const incompatible = m.incompatibleWith == null ? [] : m.incompatibleWith;
  if (!Array.isArray(incompatible)) errors.push('incompatibleWith 必须是数组');
  else {
    if (incompatible.length > 16) errors.push('incompatibleWith 最多 16 项');
    const seen = new Set();
    incompatible.slice(0, 16).forEach(function (item, index) {
      const slug = String(item || '');
      if (!CONFLICT_SLUG.test(slug)) errors.push('incompatibleWith[' + index + '] 不是合法插件 slug: ' + slug);
      else if (slug === String(m.slug || '')) errors.push('incompatibleWith 不能包含自己');
      else if (seen.has(slug)) errors.push('incompatibleWith 重复: ' + slug);
      else seen.add(slug);
    });
  }
  const binaries = m.binaries == null ? [] : m.binaries;
  if (!Array.isArray(binaries)) errors.push('binaries 必须是数组');
  else {
    if (binaries.length > 32) errors.push('binaries 最多 32 项');
    const seenIds = new Set();
    const seenPaths = new Set();
    binaries.slice(0, 32).forEach(function (item, index) {
      const label = 'binaries[' + index + ']';
      if (!item || typeof item !== 'object' || Array.isArray(item)) { errors.push(label + ' 必须是对象'); return; }
      const id = String(item.id || '');
      if (!BINARY_ID_RE.test(id)) errors.push(label + '.id 必须是 1-32 位小写标识');
      else if (seenIds.has(id)) errors.push(label + '.id 重复: ' + id);
      else seenIds.add(id);
      const file = safeRel(item.path, errors, label + '.path');
      if (file) {
        if (!EXECUTABLE_RE.test(file)) errors.push(label + '.path 必须是可执行文件: ' + file);
        if (seenPaths.has(file)) errors.push(label + '.path 重复: ' + file);
        else seenPaths.add(file);
        if (typeof fileExists === 'function' && !fileExists(file)) errors.push(label + '.path 文件不存在: ' + file);
      }
      if (!SHA256_RE.test(String(item.sha256 || ''))) errors.push(label + '.sha256 必须是 64 位十六进制');
      if (item.platform != null && (typeof item.platform !== 'string' || !/^[a-z0-9]+(-[a-z0-9_]+)*$/.test(item.platform))) errors.push(label + '.platform 格式无效');
      if (item.purpose != null && (typeof item.purpose !== 'string' || item.purpose.length > 200)) errors.push(label + '.purpose 最多 200 字符');
    });
    if (binaries.length && permissions && Array.isArray(permissions) && permissions.indexOf('process.spawn') < 0) errors.push('binaries 需要声明 process.spawn 权限');
    if (permissions && Array.isArray(permissions) && permissions.indexOf('process.spawn') >= 0 && !binaries.length) errors.push('process.spawn 权限需要至少一项 binaries');
  }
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
