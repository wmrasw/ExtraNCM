// 从已构建产物生成 update.json 和 SHA256SUMS；不创建 tag/Release。
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkRelease } from './check-release.mjs';
import { buildReleaseNotes, buildUpdateNotes } from './release-notes.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(HERE, '..');

function sha256(file) {
  return new Promise((resolveHash, reject) => {
    const h = createHash('sha256');
    createReadStream(file).on('data', (c) => h.update(c)).on('error', reject).on('end', () => resolveHash(h.digest('hex')));
  });
}

export async function prepareRelease(options = {}) {
  const rootDir = options.rootDir || DEFAULT_ROOT;
  const repo = options.repo || 'wmrasw/ExtraNCM';
  const pkg = JSON.parse(readFileSync(join(rootDir, 'package.json'), 'utf8'));
  const version = String(pkg.version || '');
  const expect = options.expectVersion ? String(options.expectVersion) : '';
  if (expect && expect !== version) throw new Error('期望版本不一致: ' + expect + ' != ' + version);
  const updatePath = options.outPath || join(rootDir, 'dist', 'update.json');
  const portableFile = join(rootDir, 'dist', 'ExtraNCM-' + version + '-win-x64.zip');
  const installerFile = join(rootDir, 'dist', 'installer', 'ExtraNCM-Setup-' + version + '.exe');
  for (const f of [portableFile, installerFile]) if (!existsSync(f)) throw new Error('缺少构建产物: ' + f);

  const changelog = readFileSync(join(rootDir, 'CHANGELOG.md'), 'utf8');
  const manifest = {
    version,
    channel: 'stable',
    releasedAt: new Date().toISOString().slice(0, 10),
    notes: buildUpdateNotes({ version, changelog }),
    installer: {
      url: 'https://github.com/' + repo + '/releases/download/v' + version + '/' + 'ExtraNCM-Setup-' + version + '.exe',
      sha256: await sha256(installerFile),
      size: statSync(installerFile).size
    },
    portable: {
      url: 'https://github.com/' + repo + '/releases/download/v' + version + '/' + 'ExtraNCM-' + version + '-win-x64.zip',
      sha256: await sha256(portableFile),
      size: statSync(portableFile).size
    }
  };
  writeFileSync(updatePath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const notesPath = join(dirname(updatePath), 'release-notes.md');
  writeFileSync(notesPath, buildReleaseNotes({ version, changelog }), 'utf8');
  const sums = [
    manifest.installer.sha256 + '  ' + 'ExtraNCM-Setup-' + version + '.exe',
    manifest.portable.sha256 + '  ' + 'ExtraNCM-' + version + '-win-x64.zip',
    ''
  ].join('\n');
  writeFileSync(join(dirname(updatePath), 'SHA256SUMS.txt'), sums, 'utf8');
  const check = checkRelease(rootDir, { mode: 'full', updatePath, expectVersion: version });
  if (!check.ok) throw new Error('生成的 update.json 校验失败: ' + check.errors.join('; '));
  return { manifest, updatePath, notesPath, check };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  let expectVersion = '', outPath = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--expect-version') expectVersion = String(args[++i] || '');
    else if (args[i] === '--out') outPath = String(args[++i] || '');
  }
  prepareRelease({ expectVersion, outPath: outPath || undefined }).then((r) => {
    console.log('update.json: ' + r.updatePath);
    console.log('release notes: ' + r.notesPath);
    console.log('installer: ' + r.manifest.installer.sha256 + ' ' + r.manifest.installer.size);
    console.log('portable: ' + r.manifest.portable.sha256 + ' ' + r.manifest.portable.size);
  }).catch((e) => { console.error(e.message); process.exit(1); });
}
