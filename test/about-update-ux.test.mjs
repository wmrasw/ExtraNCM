import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const app = readFileSync(join(root, 'ui', 'src', 'App.jsx'), 'utf8');
const aboutAt = app.indexOf('title="软件更新"');
const about = aboutAt >= 0 ? app.slice(aboutAt, aboutAt + 6500) : '';

test('About software update: auto check with 10-min throttle, state headline, force refresh and clearer CTA', () => {
  assert.ok(app.includes('const ABOUT_UPDATE_AUTO_CHECK_MS = 10 * 60 * 1000;'));
  assert.ok(app.includes('const aboutUpdateCheckedAtRef = useRef(0);'));
  assert.ok(app.includes("if (view !== 'about') return undefined;"));
  assert.ok(app.includes('checkForUpdates(false);'));
  assert.ok(app.includes("apiGet('/api/update/check' + (force ? '?refresh=1' : ''), { timeoutMs: 20000 })"));
  assert.ok(app.includes('aboutUpdateCheckedAtRef.current = Date.now();'));
  assert.ok(app.includes('onClick={() => checkForUpdates(true)}'));
  assert.ok(!app.includes('onClick={checkForUpdates}'));
  assert.ok(app.includes('正在检查最新版本…'));
  assert.ok(about.includes('发现新版本 v'));
  assert.ok(about.includes('当前已是最新版本'));
  assert.ok(about.includes('检查于 '));
  assert.ok(about.includes("fontSize: 16, color: '#e8e8ea', marginBottom: 4"));
  assert.ok(!about.includes('fontWeight: 600'));
  assert.ok(about.includes('<summary style={{ cursor: \'pointer\', color: \'#c9cdd4\', userSelect: \'none\' }}>更新说明</summary>'));
  assert.ok(about.includes('<pre className="ncm-changelog" style={{ marginTop: 8 }}>{updateState.result.notes}</pre>'));
  assert.ok(about.includes('{updateState.result && updateState.result.notes ? ('));
  assert.ok(!about.includes('updateState.result.updateAvailable && updateState.result.notes'));
  const aboutView = app.slice(app.indexOf('const aboutView = ('), app.indexOf('const configCandidates'));
  assert.ok(aboutView.includes('className="ncm-row"'));
  assert.ok(!aboutView.includes('ncm-detail-grid'));
  assert.ok(!aboutView.includes('ncm-detail-label'));
  assert.ok(about.includes('updateState.result.updateAvailable ? undefined : \'primary\''));
  assert.ok(about.includes('onClick={() => checkForUpdates(true)}'));
  assert.ok(app.includes("loadAbout(true); checkForUpdates(false);"));
});
