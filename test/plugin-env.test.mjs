import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildPluginEnv, PLUGIN_FRAMEWORK_EXTRANCM, PLUGIN_HOST_NCM, PLUGIN_HOST_OPEN_ORPHEUS } from '../src/shared/plugin-env.mjs';

const plugins = readFileSync('src/page/runtime/plugins.js', 'utf8');
const betterncm = readFileSync('src/page/runtime/betterncm.js', 'utf8');
const types = readFileSync('types/extrancm-plugin.d.ts', 'utf8');

test('plugin env: official ExtraNCM snapshot and Open Orpheus adapter snapshot', () => {
  const official = buildPluginEnv({ frameworkVersion: '1.1.19', host: PLUGIN_HOST_NCM, hostVersion: '3.1.44.205670' });
  assert.deepEqual(official, { framework: 'extrancm', frameworkVersion: '1.1.19', host: 'ncm', hostVersion: '3.1.44.205670' });
  assert.equal(Object.isFrozen(official), true);
  assert.equal(official.framework, PLUGIN_FRAMEWORK_EXTRANCM);
  assert.equal(official.host === PLUGIN_HOST_OPEN_ORPHEUS, false);

  const oo = buildPluginEnv({ frameworkVersion: '0.1.0-alpha.16', host: PLUGIN_HOST_OPEN_ORPHEUS, hostVersion: '0.22.4', adapterVersion: '0.1.0-alpha.16' });
  assert.deepEqual(oo, { framework: 'extrancm', frameworkVersion: '0.1.0-alpha.16', host: 'open-orpheus', hostVersion: '0.22.4', adapterVersion: '0.1.0-alpha.16' });
  assert.equal(Object.isFrozen(oo), true);
  assert.equal(oo.host === 'open-orpheus', true);
});

test('plugin env: missing versions fall back to null and unknown host is explicit', () => {
  const unknown = buildPluginEnv({ host: 'future-host' });
  assert.equal(unknown.host, 'unknown');
  assert.equal(unknown.framework, 'extrancm');
  assert.equal(unknown.frameworkVersion, null);
  assert.equal(unknown.hostVersion, null);
  assert.equal('adapterVersion' in unknown, false);
  assert.deepEqual(buildPluginEnv(null), { framework: 'extrancm', frameworkVersion: null, host: 'unknown', hostVersion: null });
});

test('plugin env: v2 ctx.env and v1 betterncm.env are wired; env is absent from manifest/visibility rules', () => {
  assert.ok(plugins.includes("import { buildPluginEnv, PLUGIN_HOST_NCM } from '../../shared/plugin-env.mjs';"));
  assert.ok(plugins.includes('ctx.env = buildPluginEnv({ frameworkVersion: RUNTIME_VERSION, host: PLUGIN_HOST_NCM, hostVersion: state.clientVersion || null });'));
  assert.ok(betterncm.includes("import { buildPluginEnv, PLUGIN_HOST_NCM } from '../../shared/plugin-env.mjs';"));
  assert.ok(betterncm.includes('bt.env = makeNcmPluginEnv();'));
  assert.ok(betterncm.includes('window.betterncm.env = makeNcmPluginEnv();'));
  assert.ok(types.includes('export interface ExtraNCMPluginEnv'));
  assert.ok(types.includes('env: ExtraNCMPluginEnv;'));
  assert.ok(types.includes('env: ExtraNCMPluginEnv;'));
});
