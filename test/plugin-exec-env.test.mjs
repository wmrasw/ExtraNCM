import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPluginExecEnv } from '../src/shared/plugin-exec-env.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

test('plugin exec env: 子进程继承环境并强制 BETTERNCM_PROFILE 为 ExtraNCM 数据目录', () => {
  const base = { PATH: 'C:\\Windows', FLAG: '1', BETTERNCM_PROFILE: 'C:\\betterncm' };
  const dataDir = 'C:\\Users\\su\\AppData\\Local\\ExtraNCM';
  const env = buildPluginExecEnv(base, dataDir);
  assert.equal(env.BETTERNCM_PROFILE, dataDir);
  assert.equal(env.PATH, base.PATH);
  assert.equal(env.FLAG, base.FLAG);
  assert.equal(base.BETTERNCM_PROFILE, 'C:\\betterncm', '不应修改传入的 base env');
  assert.equal(buildPluginExecEnv({}, dataDir).BETTERNCM_PROFILE, dataDir);
  assert.equal(Object.prototype.hasOwnProperty.call(buildPluginExecEnv({}, ''), 'BETTERNCM_PROFILE'), false);
});

test('plugin exec env: main.mjs 的 app.exec 使用 buildPluginExecEnv(process.env, DATA_DIR)', () => {
  const src = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
  assert.match(src, /env:\s*buildPluginExecEnv\(process\.env,\s*DATA_DIR\)/);
});
