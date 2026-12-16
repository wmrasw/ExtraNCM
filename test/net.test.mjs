import test from 'node:test';
import assert from 'node:assert/strict';
import { validateTargetUrl, assertPublicHost } from '../src/host/net.mjs';

test('net: 只允许 https 公网目标', () => {
  assert.equal(validateTargetUrl('https://example.com/api').ok, true);
  assert.equal(validateTargetUrl('http://example.com').ok, false);
  assert.equal(validateTargetUrl('https://127.0.0.1/x').ok, false);
  assert.equal(validateTargetUrl('https://10.1.2.3/x').ok, false);
  assert.equal(validateTargetUrl('https://192.168.1.1/x').ok, false);
  assert.equal(validateTargetUrl('https://169.254.1.1/x').ok, false);
  assert.equal(validateTargetUrl('https://localhost/x').ok, false);
  assert.equal(validateTargetUrl('https://foo.local/x').ok, false);
  // fake-IP/TUN 代理（Clash 等）常把外网域名解析到 198.18.0.0/15，必须放行，不能当私网拦截。
  assert.equal(validateTargetUrl('https://198.18.2.190/x').ok, true);
  assert.equal(validateTargetUrl('ftp://example.com').ok, false);
  assert.equal(validateTargetUrl('not a url').ok, false);
});

test('net: IPv6 私网/回环/映射/保留地址被拒，公网 IPv6 仍允许', () => {
  const blocked = [
    'https://[::1]/',
    'https://[::]/',
    'https://[::ffff:127.0.0.1]/',
    'https://[::ffff:7f00:1]/',
    'https://[::ffff:10.0.0.1]/',
    'https://[::ffff:192.168.1.1]/',
    'https://[::ffff:169.254.169.254]/',
    'https://[::ffff:100.64.0.1]/',
    'https://[::ffff:172.16.0.1]/',
    'https://[fd00::1]/',
    'https://[fc00::1]/',
    'https://[fe80::1]/',
    'https://[fec0::1]/',
    'https://[ff02::1]/',
    'https://[::127.0.0.1]/',
    'https://[2002:7f00:1::]/',
    'https://[2002:0a00:0001::]/',
    'https://[2002:ac10:0001::]/',
    'https://[64:ff9b::7f00:1]/',
    'https://[2001:db8::1]/',
    'https://[2001::1]/'
  ];
  for (const u of blocked) assert.equal(validateTargetUrl(u).ok, false, u);

  const allowed = [
    'https://[2606:4700:4700::1111]/',
    'https://[2001:4860:4860::8888]/',
    'https://[2a00:1450:4001:81b::200e]/',
    'https://[::ffff:8.8.8.8]/',
    'https://[::ffff:808:404]/',
    'https://[2002:808:808::]/',
    'https://[64:ff9b::808:808]/'
  ];
  for (const u of allowed) assert.equal(validateTargetUrl(u).ok, true, u);

  assert.equal(validateTargetUrl('https://localhost./x').ok, false);
  assert.equal(validateTargetUrl('https://foo.local./x').ok, false);
});

test('net: assertPublicHost 对 IPv6 字面量同样拒绝私网并放行公网', async () => {
  for (const h of ['::1', '::', '::ffff:127.0.0.1', 'fd00::1', 'fe80::1', 'ff02::1', '2002:7f00:1::']) {
    await assert.rejects(() => assertPublicHost(h), /private address not allowed/, h);
  }
  assert.equal(await assertPublicHost('2606:4700:4700::1111'), undefined);
  assert.equal(await assertPublicHost('8.8.8.8'), undefined);
});

test('net: 198.18 fake-IP 代理地址可访问（1.0.5 回归）', async () => {
  assert.equal(await assertPublicHost('198.18.2.190'), undefined);
});
