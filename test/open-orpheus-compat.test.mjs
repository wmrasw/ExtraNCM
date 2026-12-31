import test from 'node:test';
import assert from 'node:assert/strict';
import { describeOpenOrpheusPluginCompat, openOrpheusAdapterBaseline, normalizeOpenOrpheusEngineRange } from '../src/shared/open-orpheus-compat.mjs';

test('open-orpheus compat: adapter baselines and engine range normalization', () => {
  assert.equal(openOrpheusAdapterBaseline('0.2.0'), '1.1.34');
  assert.equal(openOrpheusAdapterBaseline('0.2.3'), '1.1.34');
  assert.equal(openOrpheusAdapterBaseline('0.2.4'), '1.1.44');
  assert.equal(openOrpheusAdapterBaseline('0.2.5'), '1.1.45');
  assert.equal(openOrpheusAdapterBaseline('0.3.0'), '1.1.45');
  assert.equal(openOrpheusAdapterBaseline('0.3.1'), null);
  assert.equal(openOrpheusAdapterBaseline('bogus'), null);
  assert.equal(normalizeOpenOrpheusEngineRange('>=1.1'), '>=1.1.0');
  assert.equal(normalizeOpenOrpheusEngineRange('>=1.1.45'), '>=1.1.45');
  assert.equal(normalizeOpenOrpheusEngineRange('>=1.1.45 <2.0'), '>=1.1.45 <2.0.0');
});

test('open-orpheus compat: v2 permissions require audio.* on adapter 0.2.5+, base permissions on 0.2.0+', () => {
  const old = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.3', manifestVersion: 2, permissions: ['audio.fft'] });
  assert.equal(old.checked, true);
  assert.equal(old.ok, false);
  assert.match(old.messages.join(';'), /audio\.fft.*0\.2\.5/);
  const oldStream = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.4', manifestVersion: 2, permissions: ['audio.stream'] });
  assert.equal(oldStream.ok, false);
  const newest = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.5', manifestVersion: 2, permissions: ['audio.fft', 'audio.stream', 'files', 'net.fetch', 'local.net', 'secrets', 'process.spawn', 'helper.overlay'] });
  assert.equal(newest.ok, true);
  assert.equal(newest.baseline, '1.1.45');
  const latest = describeOpenOrpheusPluginCompat({ adapterVersion: '0.3.0', manifestVersion: 2, permissions: ['audio.fft', 'audio.stream', 'files', 'net.fetch', 'local.net', 'secrets', 'process.spawn', 'helper.overlay'] });
  assert.equal(latest.ok, true);
  assert.equal(latest.baseline, '1.1.45');
  const baseOld = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.3', manifestVersion: 2, permissions: ['files', 'secrets'] });
  assert.equal(baseOld.ok, true);
  const unsupported = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.5', manifestVersion: 2, permissions: ['market.sources'] });
  assert.equal(unsupported.ok, false);
  assert.match(unsupported.messages.join(';'), /暂不被 Open Orpheus 兼容层支持/);
});

test('open-orpheus compat: v2 engines extrancm baseline and api 2.0', () => {
  const oldBaseline = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.3', manifestVersion: 2, permissions: [], engines: { extrancm: '>=1.1.44' } });
  assert.equal(oldBaseline.ok, false);
  assert.match(oldBaseline.messages.join(';'), /1\.1\.44.*0\.2\.3.*1\.1\.34/);
  const ok = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.5', manifestVersion: 2, permissions: [], engines: { extrancm: '>=1.1.45', api: '>=2.0' } });
  assert.equal(ok.ok, true);
  const ok030 = describeOpenOrpheusPluginCompat({ adapterVersion: '0.3.0', manifestVersion: 2, permissions: [], engines: { extrancm: '>=1.1.45', api: '>=2.0' } });
  assert.equal(ok030.ok, true);
  assert.equal(ok030.baseline, '1.1.45');
  const badApi = describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.5', manifestVersion: 2, permissions: [], engines: { api: '>=3.0' } });
  assert.equal(badApi.ok, false);
  assert.match(badApi.messages.join(';'), /v2 API/);
});

test('open-orpheus compat: v1/unknown adapter is not gated', () => {
  assert.equal(describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.3', manifestVersion: 1, permissions: ['audio.fft'] }).checked, false);
  assert.equal(describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.3', manifestVersion: 1, permissions: ['audio.fft'] }).ok, true);
  assert.equal(describeOpenOrpheusPluginCompat({ adapterVersion: '0.1.0-alpha.3', manifestVersion: 2, permissions: ['audio.fft'] }).checked, false);
  assert.equal(describeOpenOrpheusPluginCompat({ adapterVersion: '', manifestVersion: 2, permissions: ['audio.fft'] }).checked, false);
  assert.equal(describeOpenOrpheusPluginCompat({ adapterVersion: '0.2.5', manifest: { manifest_version: 2, permissions: ['audio.fft'], engines: { extrancm: '>=1.1.45' } } }).ok, true);
});
