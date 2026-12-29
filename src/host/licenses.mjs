// 关于页许可证列表与读取：白名单 id，不拼接任意用户输入到路径。
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const MAX_LICENSE_BYTES = 512 * 1024;

const ENTRIES = [
  { id: 'project', name: 'ExtraNCM（本项目）', license: 'Apache-2.0', files: ['LICENSE'] },
  { id: 'notices', name: '第三方声明汇总', license: '多许可证', files: ['THIRD-PARTY-NOTICES.md'] },
  { id: 'node', name: 'Node.js', license: 'MIT', files: ['licenses/node-LICENSE', 'third_party/node/LICENSE'] },
  { id: 'fflate', name: 'fflate', license: 'MIT', files: ['licenses/fflate-LICENSE', 'third_party/fflate/LICENSE'] },
  { id: 'react', name: 'React', license: 'MIT', files: ['licenses/react-LICENSE', 'third_party/react/LICENSE'] },
  { id: 'react-dom', name: 'React DOM', license: 'MIT', files: ['licenses/react-dom-LICENSE', 'third_party/react-dom/LICENSE'] },
  { id: 'arco', name: 'Arco Design React', license: 'MIT', files: ['licenses/arco-LICENSE', 'third_party/arco/LICENSE'] },
  { id: 'webview2', name: 'Microsoft Edge WebView2 SDK', license: 'Microsoft', files: ['licenses/webview2-LICENSE.txt', 'licenses/webview2-NOTICE.txt', 'third_party/webview2/LICENSE.txt', 'third_party/webview2/NOTICE.txt'] },
  { id: 'antdui', name: 'AntdUI', license: 'Apache-2.0', files: ['licenses/antdui-LICENSE', 'third_party/antdui/LICENSE'] },
  { id: 'naudio', name: 'NAudio', license: 'MIT', files: ['licenses/naudio-LICENSE', 'third_party/naudio/LICENSE'] }
];

export function listLicenses() {
  return ENTRIES.map((e) => ({ id: e.id, name: e.name, license: e.license }));
}

export function readLicense(root, id) {
  const entry = ENTRIES.find((e) => e.id === String(id || ''));
  if (!entry) return null;
  const parts = [];
  for (const rel of entry.files) {
    const file = join(root, rel);
    try {
      if (!existsSync(file) || !statSync(file).isFile()) continue;
      let text = readFileSync(file, 'utf8');
      if (Buffer.byteLength(text, 'utf8') > MAX_LICENSE_BYTES) text = text.slice(0, MAX_LICENSE_BYTES) + '\n\n[内容过长，已截断]';
      parts.push(text);
    } catch (e) {}
  }
  return { id: entry.id, name: entry.name, license: entry.license, text: parts.join('\n\n' + '='.repeat(72) + '\n\n') || '许可证文件未找到。' };
}
