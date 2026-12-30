import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPluginExecEnv, ensureWindowsPlatformEnv, buildV2ProcessEnv } from '../src/shared/plugin-exec-env.mjs';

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

test('plugin exec env: Windows 平台变量兜底补齐/纠正 SystemDrive 与 ProgramData', () => {
  const missing = { SYSTEMROOT: 'C:\\Windows', PATH: 'C:\\Windows\\System32' };
  ensureWindowsPlatformEnv(missing, 'win32');
  assert.equal(missing.SystemDrive, 'C:');
  assert.equal(missing.ProgramData, 'C:\\ProgramData');
  const invalid = { SystemDrive: '%SystemDrive%', SystemRoot: 'D:\\Windows' };
  ensureWindowsPlatformEnv(invalid, 'win32');
  assert.equal(invalid.SystemDrive, 'D:');
  assert.equal(invalid.ProgramData, 'D:\\ProgramData');
  const existing = { SystemDrive: 'E:', ProgramData: 'E:\\CustomData' };
  ensureWindowsPlatformEnv(existing, 'win32');
  assert.equal(existing.SystemDrive, 'E:');
  assert.equal(existing.ProgramData, 'E:\\CustomData');
  const other = { PATH: 'x' };
  ensureWindowsPlatformEnv(other, 'linux');
  assert.deepEqual(other, { PATH: 'x' });
});

test('plugin exec env: v2 process.spawn 环境白名单含 SystemDrive/ProgramData 且不泄漏其他变量', () => {
  const env = buildV2ProcessEnv({ SystemRoot: 'C:\\Windows', PATH: 'C:\\Windows\\System32', APPDATA: 'C:\\Users\\u\\AppData\\Roaming', SECRET_TOKEN: 'secret', BETTERNCM_PROFILE: 'C:\\betterncm' }, 'win32');
  assert.equal(env.SYSTEMROOT, 'C:\\Windows');
  assert.equal(env.SYSTEMDRIVE, 'C:');
  assert.equal(env.PROGRAMDATA, 'C:\\ProgramData');
  assert.equal(env.PATH, 'C:\\Windows\\System32');
  assert.equal(env.APPDATA, 'C:\\Users\\u\\AppData\\Roaming');
  assert.equal(Object.prototype.hasOwnProperty.call(env, 'SECRET_TOKEN'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(env, 'BETTERNCM_PROFILE'), false);
  const nonWin = buildV2ProcessEnv({ SYSTEMROOT: 'C:\\Windows', SYSTEMDRIVE: 'C:' }, 'linux');
  assert.equal(nonWin.SYSTEMDRIVE, 'C:');
  assert.equal(Object.prototype.hasOwnProperty.call(nonWin, 'PROGRAMDATA'), false);
});

test('plugin exec env: main.mjs 接线（v1 app.exec / 启动兜底 / v2 process.spawn）', () => {
  const src = readFileSync(join(root, 'src', 'main.mjs'), 'utf8');
  assert.match(src, /ensureWindowsPlatformEnv\(process\.env\)/);
  assert.match(src, /env:\s*buildPluginExecEnv\(process\.env,\s*DATA_DIR\)/);
  assert.match(src, /const env = buildV2ProcessEnv\(process\.env\)/);
});
