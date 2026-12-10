// 创建 ExtraNCM v2 插件脚手架。
// 用法：
//   npm run create:plugin -- --slug my-plugin --name "My Plugin" --template extension --dir plugins_src/my-plugin
// 模板：extension | theme | player | combo | library
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SLUG_RE = /^[a-z][a-z0-9._-]{0,63}$/;
const TEMPLATES = ['extension', 'theme', 'player', 'combo', 'library'];

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 ? process.argv[i + 1] : def;
}
function has(name) { return process.argv.includes('--' + name); }

const slug = String(arg('slug', '')).trim();
const name = String(arg('name', slug || 'My Plugin')).trim();
const template = String(arg('template', 'extension')).trim();
const author = String(arg('author', 'you')).trim();
const description = String(arg('description', template === 'library' ? 'Shared library for ExtraNCM plugins.' : 'An ExtraNCM plugin.')).trim();
const dir = resolve(arg('dir', slug ? 'plugins_src/' + slug : ''));
if (!slug || !SLUG_RE.test(slug)) {
  console.error('用法: npm run create:plugin -- --slug my-plugin --name "My Plugin" --template extension --dir plugins_src/my-plugin');
  console.error('slug 必须小写字母开头，只包含 a-z0-9._-');
  process.exit(2);
}
if (!TEMPLATES.includes(template)) {
  console.error('模板必须是: ' + TEMPLATES.join(', '));
  process.exit(2);
}
if (existsSync(dir) && readdirSync(dir).length && !has('force')) {
  console.error('目录已存在且非空: ' + dir + '（使用 --force 覆盖）');
  process.exit(1);
}
mkdirSync(join(dir, 'types'), { recursive: true });

const slots = template === 'theme' ? ['theme'] : template === 'player' ? ['player'] : template === 'combo' ? ['theme', 'player'] : [];
const type = template === 'theme' ? 'theme' : template === 'library' ? 'library' : 'extension';
const manifest = {
  manifest_version: 2,
  api_version: '2.0',
  slug,
  name,
  version: '0.1.0',
  author,
  description,
  type,
  'ncm3-compatible': true,
  injects: { Main: [{ file: 'main.js' }] },
  engines: { ncm: '>=3.1.41', extrancm: '>=0.3.0', api: '>=2.0' }
};
if (slots.length) manifest.slots = slots;
if (template === 'library') manifest.userVisible = false;
if (template === 'extension') {
  manifest.config = {
    schema: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean', title: '启用', default: true },
        message: { type: 'string', title: '消息', default: 'Hello ExtraNCM' }
      }
    }
  };
}
writeFileSync(join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');

const commonHead = `plugin.onLoad(async function (ctx) {
  // ctx 是 ExtraNCM 插件上下文；类型见 types/extrancm-plugin.d.ts。
  ctx.logger.info('loaded on', ctx.target);
`;

const cleanup = `
  ctx.dispose(function () {
    // 清理事件监听、定时器、DOM、网络流等资源。
  });
});
`;

let main = '';
if (template === 'extension') {
  main = commonHead + `
  if (!ctx.getConfig('enabled', true)) return;
  const message = ctx.getConfig('message', 'Hello ExtraNCM');

  const el = document.createElement('div');
  el.textContent = message;
  el.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:2147483646;padding:6px 10px;border-radius:6px;background:rgba(0,0,0,.6);color:#fff;font:12px sans-serif;pointer-events:none;';
  (document.body || document.documentElement).appendChild(el);

  ctx.onConfigChange(function (next) {
    el.textContent = String(next.message || 'Hello ExtraNCM');
    el.style.display = next.enabled === false ? 'none' : 'block';
  });
` + `
  ctx.dispose(function () {
    if (el.parentNode) el.parentNode.removeChild(el);
  });
});

plugin.onAllPluginsLoaded(function (ctx) {
  ctx.logger.info('all plugins loaded');
});
`;
} else if (template === 'theme' || template === 'player' || template === 'combo') {
  main = commonHead + `
  const style = document.createElement('style');
  style.dataset.extrancmPlugin = ctx.slug;
  style.textContent = [
    '/* TODO: ' + (template === 'theme' ? '主题样式' : template === 'player' ? '播放页样式' : '主题 + 播放页样式') + ' */',
    '/* body { --my-accent: #6ea8fe; } */'
  ].join('\\n');
  (document.head || document.documentElement).appendChild(style);
` + `
  ctx.dispose(function () {
    if (style.parentNode) style.parentNode.removeChild(style);
  });
});
`;
} else {
  main = `
// 纯库插件：没有独立 UI，通过其他插件的 requirements 引入。
plugin.onLoad(function (ctx) {
  ctx.logger.info('library loaded');
});

// 示例：导出一个命名空间；库插件通常用 globalThis 或 window 暴露 API。
// globalThis.MyLibrary = { version: '0.0.1' };
`;
}

writeFileSync(join(dir, 'main.js'), main, 'utf8');
writeFileSync(join(dir, 'types', 'extrancm-plugin.d.ts'), readFileSync(join(ROOT, 'types', 'extrancm-plugin.d.ts'), 'utf8'), 'utf8');
writeFileSync(join(dir, 'jsconfig.json'), JSON.stringify({
  compilerOptions: { target: 'ES2022', module: 'ESNext', lib: ['DOM', 'ES2022'], checkJs: false, allowJs: true },
  include: ['main.js', 'types/**/*.d.ts']
}, null, 2) + '\n', 'utf8');
const readmeLines = [
  '# ' + name,
  '',
  'ExtraNCM v2 插件脚手架（' + template + '）。',
  '',
  '## 开发',
  '',
  '在 ExtraNCM 仓库根目录：',
  '',
  '    npm run create:plugin -- --slug ' + slug + ' --name "' + name + '" --template ' + template + ' --dir "' + dir + '"',
  '',
  '把插件目录放入 ExtraNCM 的 plugins_dev/，或在管理器安装打包后的 .plugin。',
  '',
  '## 配置',
  '',
  '编辑 manifest.json 的 config.schema，管理器会自动生成配置表单；main.js 用 ctx.getConfig() 读取。',
  '',
  '## 权限',
  '',
  '只声明实际使用的能力；v2 未声明的 host API 会被拒绝。详见 ExtraNCM 仓库的 docs/permissions.md。',
  '',
  '## 打包',
  '',
  '    npm run pack:plugin -- "' + dir + '"',
  '',
  '输出 .plugin 文件后可在管理器安装。',
  ''
];
writeFileSync(join(dir, 'README.md'), readmeLines.join('\n'), 'utf8');
writeFileSync(join(dir, '.gitignore'), 'node_modules/\ndist/\n*.plugin\n', 'utf8');
console.log('created ' + dir);
console.log('template: ' + template + ', slug: ' + slug);
