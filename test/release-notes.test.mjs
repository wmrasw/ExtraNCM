import test from 'node:test';
import assert from 'node:assert/strict';
import { extractChangelogSection, buildReleaseNotes } from '../scripts/release-notes.mjs';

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
