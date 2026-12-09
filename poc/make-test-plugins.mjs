import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';

const data = join(process.env.LOCALAPPDATA, 'ExtraNCM');
const plugins = join(data, 'plugins');
const dev = join(data, 'plugins_dev');
mkdirSync(plugins, { recursive: true });
mkdirSync(dev, { recursive: true });

const helloMain = [
  "plugin.onLoad(async function () {",
  "  var box = document.createElement('div');",
  "  box.id = 'hello-test-marker';",
  "  box.style.cssText = 'position:fixed;left:12px;top:120px;z-index:2147483647;background:#ff9800;color:#000;font:bold 12px sans-serif;padding:6px 10px;border-radius:6px;max-width:560px';",
  "  box.textContent = '正在调用 betterncm API...';",
  "  document.body.appendChild(box);",
  "  try {",
  "    var ver = await betterncm.ncm.getNCMVersion();",
  "    await betterncm.fs.writeFileText('hello-test.log', 'written at ' + Date.now());",
  "    var txt = await betterncm.fs.readFileText('hello-test.log');",
  "    var list = await betterncm.fs.readDir('.');",
  "    await betterncm.app.writeConfig('demo-key', 'demo-val');",
  "    var cfg = await betterncm.app.readConfig('demo-key', 'none');",
  "    var nativeVer = betterncm_native.app.version;",
  "    box.textContent = 'APIS OK | ver=' + ver + ' | cfg=' + cfg + ' | files=' + list.length + ' | native=' + nativeVer;",
  "    console.log('[hello-test] API OK ' + JSON.stringify({ ver: ver, cfg: cfg, files: list.length, txt: txt.slice(0, 24), nativeVer: nativeVer }));",
  "  } catch (e) {",
  "    box.textContent = 'API FAIL: ' + (e && e.message);",
  "    console.log('[hello-test] API FAIL ' + String((e && e.stack) || e));",
  "  }",
  "});",
  "plugin.onConfig(function () {",
  "  var d = document.createElement('div');",
  "  d.textContent = 'Hello 测试插件设置页（骨架占位）';",
  "  return d;",
  "});",
  "plugin.onAllPluginsLoaded(function () {",
  "  console.log('[hello-test] all plugins loaded');",
  "});",
  ""
].join('\n');

writeFileSync(join(plugins, 'HelloTest.plugin'), Buffer.from(zipSync({
  'manifest.json': strToU8(JSON.stringify({
    manifest_version: 1, name: 'Hello 测试插件', slug: 'hello-test', version: '0.3.0',
    author: 'skeleton-test', description: '骨架自检：betterncm API 调用',
    type: 'extension', 'ncm3-compatible': true,
    injects: { Main: [{ file: 'main.js' }] }
  }, null, 2)),
  'main.js': strToU8(helloMain)
})));
writeFileSync(join(plugins, 'BrokenPlugin.plugin'), Buffer.from('this is not a zip file', 'utf8'));

const devMain = [
  "plugin.onLoad(function () {",
  "  var box = document.createElement('div');",
  "  box.id = 'dev-hello-marker';",
  "  box.textContent = 'DEV HELLO (dev dir)';",
  "  box.style.cssText = 'position:fixed;left:12px;top:164px;z-index:2147483647;background:#2196f3;color:#fff;font:bold 12px sans-serif;padding:6px 10px;border-radius:6px';",
  "  document.body.appendChild(box);",
  "  console.log('[dev-hello] onLoad executed');",
  "});",
  ""
].join('\n');
const devDir = join(dev, 'DevHello');
mkdirSync(devDir, { recursive: true });
writeFileSync(join(devDir, 'manifest.json'), JSON.stringify({
  manifest_version: 1, name: 'Dev Hello', slug: 'dev-hello', version: '0.0.2', author: 'dev',
  description: '开发目录测试', injects: { Main: [{ file: 'main.js' }] }
}, null, 2));
writeFileSync(join(devDir, 'main.js'), devMain);
console.log('test plugins updated for API test');
