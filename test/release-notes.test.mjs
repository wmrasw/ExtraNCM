import test from 'node:test';
import assert from 'node:assert/strict';
import { extractChangelogSection, buildReleaseNotes, buildUpdateNotes } from '../scripts/release-notes.mjs';

test('release-notes: 从 CHANGELOG 提取版本段并生成说明', () => {
  const changelog = '## [0.2.0] - 2026-01-02\n\n### Added\n\n- two\n\n## [0.1.0] - 2026-01-01\n\n- one\n';
  const section = extractChangelogSection(changelog, '0.2.0');
  assert.match(section, /### Added/);
  assert.match(section, /- two/);
  assert.doesNotMatch(section, /- one/);
  const notes = buildReleaseNotes({ version: '0.2.0', changelog });
  assert.match(notes, /## ExtraNCM 0.2.0/);
  assert.match(notes, /安装说明/);
  assert.match(notes, /未签名/);
});

test('update notes: 取版本段摘要，优先 blockquote 并清理 markdown', () => {
  const changelog = '## [1.2.3] - 2026-01-02\n\n> 摘要：修复问题并统一流程；详见 [文档](https://example.com)。\n\n### Fixed\n\n- 细节一\n';
  const notes = buildUpdateNotes({ version: '1.2.3', changelog });
  assert.equal(notes, '摘要：修复问题并统一流程；详见 文档。');
});

test('update notes: 无摘要时取首条变更，缺失版本时回退版本号', () => {
  const changelog = '## [1.2.3] - 2026-01-02\n\n### Fixed\n\n- 修复 `Alt` 菜单循环\n- 其他\n';
  assert.equal(buildUpdateNotes({ version: '1.2.3', changelog }), '修复 Alt 菜单循环');
  assert.equal(buildUpdateNotes({ version: '9.9.9', changelog }), 'ExtraNCM 9.9.9');
});

test('update notes: 过长摘要截断到 360 字内', () => {
  const long = '长'.repeat(500);
  const notes = buildUpdateNotes({ version: '1.2.3', changelog: '## [1.2.3] - 2026-01-02\n\n> ' + long + '\n' });
  assert.ok(notes.length <= 360, String(notes.length));
  assert.ok(notes.endsWith('…'));
});
