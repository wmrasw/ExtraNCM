import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describeOrpheusStatus } from '../ui/src/orpheus-status.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');

function base(over = {}) {
  return Object.assign({
    adapter: { installed: true, version: '0.1.0-alpha.15', name: 'ExtraNCM OpenOrpheus' },
    environment: { guardOk: true, guardErrors: [], hostVersion: '0.22.3' },
    available: true,
    reason: 'ok',
    message: '',
    control: { available: false, reason: 'no-control-file', state: null },
    injection: { hasResults: true, loadedCount: 5, pluginCount: 5, errorCount: 0, at: '2026-12-22T12:39:33.803Z' }
  }, over);
}

test('orpheus-status: overview states become plain-language labels and next-step detail', () => {
  assert.equal(describeOrpheusStatus(null).label, '读取中');
  assert.equal(describeOrpheusStatus(base({ adapter: { installed: false } })).label, '未安装');
  assert.equal(describeOrpheusStatus(base({ adapter: { installed: false } })).detail.includes('Plugin Manager'), true);
  const guard = describeOrpheusStatus(base({ environment: { guardOk: false, guardErrors: ['版本太旧'] } }));
  assert.equal(guard.label, '版本不匹配');
  assert.equal(guard.tone, 'red');
  assert.match(guard.detail, /版本太旧/);
  const noDir = describeOrpheusStatus(base({ available: false, reason: 'data-dir-missing' }));
  assert.equal(noDir.label, '未检测到 Open Orpheus');
  assert.equal(describeOrpheusStatus(base({ available: false, reason: 'adapter-results-missing' })).label, '已安装，等待生效');
  assert.equal(describeOrpheusStatus(base({ available: false, reason: 'weird', message: '细节' })).detail, '细节');
  const running = describeOrpheusStatus(base({ control: { available: true, state: { injected: true } } }));
  assert.equal(running.label, '运行中');
  assert.equal(running.tone, 'green');
  assert.equal(describeOrpheusStatus(base({ control: { available: true, state: { injected: false } } })).label, '已连接，等待注入');
  const waiting = describeOrpheusStatus(base());
  assert.equal(waiting.label, '已安装，未连接');
  assert.match(waiting.detail, /Manage Open Orpheus → Plugin Manager/);
  assert.match(describeOrpheusStatus(base({ control: { available: false, reason: 'control-timeout' } })).detail, /超时/);
  assert.match(describeOrpheusStatus(base({ control: { available: false, reason: 'control-unreachable' } })).detail, /连接不上/);
});

test('orpheus UI: state summary, contextual action, auto update check, folded technical details and separated uninstall are wired', () => {
  const start = app.indexOf('const orpheusView = (() => {');
  const end = app.indexOf('const setBootMaskField', start);
  assert.ok(start >= 0 && end > start);
  const block = app.slice(start, end);
  assert.ok(app.includes("import { describeOrpheusStatus } from './orpheus-status.js';"));
  assert.ok(app.includes("orpheus: '兼容层', settings: '设置'"));
  assert.ok(app.includes('<Menu.Item key="orpheus">兼容层</Menu.Item>'));
  const marketAt = app.indexOf('<Menu.Item key="market">市场</Menu.Item>');
  const ooAt = app.indexOf('<Menu.Item key="orpheus">兼容层</Menu.Item>');
  const diagnosticsAt = app.indexOf('<Menu.Item key="diagnostics">诊断</Menu.Item>');
  assert.ok(marketAt >= 0 && marketAt < ooAt && ooAt < diagnosticsAt, '兼容层 must sit above 诊断 in the sidebar');
  assert.ok(app.includes("import { compareVersions as compareSemverVersions } from '../../src/shared/semver.mjs';"));
  assert.ok(app.includes('compareSemverVersions(orpheusLatestVersion, orpheusAdapterVersion) <= 0'));
  assert.ok(block.includes('describeOrpheusStatus(ov)'));
  assert.ok(!block.includes('{status.tone}'));
  assert.ok(!block.includes('{status.label}'));
  assert.ok(block.includes('{status.title}'));
  assert.ok(block.includes('{status.detail}'));
  assert.ok(block.includes('最近注入结果'));
  assert.ok(block.includes('详细状态与目录'));
  assert.ok(block.includes('未连接；上方为最近一次结果'));
  assert.ok(block.includes('卸载兼容层插件'));
  assert.ok(block.includes('只移除兼容层插件；ExtraNCM插件会保留。'));
  assert.ok(app.includes('保留 extrancm-openorheus/plugins 插件目录中的 ExtraNCM 插件'));
  assert.ok(app.includes('需更新兼容层'));
  assert.ok(app.includes('当前兼容层无法加载该安装计划'));
  assert.ok(app.includes("'Open Orpheus 未运行或兼容层尚未完成注入；' + label + '，将在启动 Open Orpheus 并完成注入后生效。'"));
  assert.ok(app.includes('重载失败：Open Orpheus 未运行或兼容层尚未完成注入；请先启动 Open Orpheus。'));
  assert.ok(!app.includes('；请稍后手动点击「重载客户端页面」。'));
  assert.ok(block.includes("hasLatest ? '检查更新' : '检查最新版本'"));
  assert.ok(block.includes("installLatest ? '安装最新版本 v' + orpheusLatestVersion : (updateAvailable ? '更新到 v' + orpheusLatestVersion : '')"));
  assert.ok(!block.includes('安装/更新到 v'));
  assert.ok(!block.includes('已安装 · 等待启用'));
  assert.ok(app.includes("if (!silent) notify.error('检查兼容层更新失败：' + msg);"));
  assert.ok(app.includes('ORPHEUS_LATEST_AUTO_CHECK_MS'));
  assert.ok(app.includes('orpheusLatestCheckedAtRef.current'));
  assert.ok(app.includes("checkOrpheusAdapterLatest(true, false);"));
  assert.ok(app.includes("checkOrpheusAdapterLatest(false, true)"));
  assert.ok(app.includes("'/api/open-orpheus/adapter/latest' + (force ? '?refresh=1' : '')"));
  assert.ok(app.includes('检查更新失败：{orpheusLatestError}'));
  assert.ok(block.includes('有可用更新'));
  assert.ok(block.includes('已是最新'));
});
