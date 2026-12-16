// 构建信息：GitHub Actions 注入 EXTRANCM_BUILD_COMMIT（github.sha）；本地构建回退 git HEAD。
// 写入 build/build-info.json，随便携版/安装包打包，供 /api/app/info 与关于页显示。
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const COMMIT_RE = /^[0-9a-f]{7,40}$/i;

export function resolveBuildCommit(env = process.env, cwd = process.cwd()) {
  const fromEnv = String((env && env.EXTRANCM_BUILD_COMMIT) || '').trim().toLowerCase();
  if (COMMIT_RE.test(fromEnv)) return fromEnv;
  try {
    const out = String(execFileSync('git', ['rev-parse', 'HEAD'], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) || '').trim().toLowerCase();
    return COMMIT_RE.test(out) ? out : '';
  } catch (e) { return ''; }
}

export function writeBuildInfo(options = {}) {
  const rootDir = options.rootDir || process.cwd();
  const commit = resolveBuildCommit(options.env || process.env, rootDir);
  const info = {
    commit,
    shortCommit: commit ? commit.slice(0, 7) : '',
    builtAt: (options.now || new Date()).toISOString()
  };
  const dir = join(rootDir, 'build');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'build-info.json'), JSON.stringify(info, null, 2) + '\n', 'utf8');
  return info;
}
