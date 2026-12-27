import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const app = readFileSync(new URL('../ui/src/App.jsx', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.mjs', import.meta.url), 'utf8');
const host = readFileSync(new URL('../src/host/open-orpheus-host.mjs', import.meta.url), 'utf8');
const server = readFileSync(new URL('../src/host/server.mjs', import.meta.url), 'utf8');

test('OO v2 config wiring: manager allows schema save only for v2, main routes to adapter action', () => {
  assert.match(app, /if \(isOpenOrpheusMode && !\(Number\(plugin\.apiVersion\) === 2 && plugin\.configSchema && plugin\.configSchema\.properties\)\) \{ notifyOOModePlaceholder\('配置保存'\)/);
  assert.match(main, /setPluginConfig: async \(slug, config, notify\)/);
  assert.match(main, /action: 'set-plugin-config'/);
  assert.match(main, /p\.apiVersion === 2/);
  assert.match(server, /const saved = await opts\.setPluginConfig/);
  assert.match(host, /action === 'set-plugin-config'/);
  assert.match(host, /\/v1\/actions\/plugin-config/);
  assert.match(host, /pluginConfigSave: probe\.available && caps\.pluginConfigSave === true/);
  assert.match(app, /action: 'list-plugin-secrets'/);
  assert.match(app, /if \(isOoV2ConfigPlugin\(plugin\)\) \{\n      if \(!Array\.isArray\(plugin\.permissions\) \|\| plugin\.permissions\.indexOf\('secrets'\) < 0\) return \[\];/);
  assert.match(app, /action: 'set-plugin-secret'/);
  assert.match(host, /action === 'list-plugin-secrets'/);
  assert.match(app, /selectedConfig\.configPageUrl/);
  assert.match(host, /configPageUrl: String\(p\.configPageUrl \|\| ''\)/);
  assert.match(host, /\/v1\/actions\/plugin-secrets/);
});
