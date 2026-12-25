import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateV2Manifest } from '../src/host/plugin-validate.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');

function jsonBlocks(markdown) {
  const out = [];
  const re = /(?:```|~~~)json\s*\n([\s\S]*?)\n(?:```|~~~)/g;
  let m;
  while ((m = re.exec(markdown))) {
    try { out.push(JSON.parse(m[1])); } catch (e) {}
  }
  return out;
}

test('docs: plugin 文档中的完整 v2 manifest 示例均可通过 validateV2Manifest', () => {
  const docs = [
    'docs/plugin/categories.md',
    'docs/plugin/spec-v2.md',
    'docs/plugin/development-guide.md',
    'docs/plugin/publishing.md',
    'docs/plugin/examples/v2-capabilities.md'
  ];
  for (const doc of docs) {
    // 只取完整 manifest 示例：排除市场索引条目（带 file 字段、无 injects/entry）与纯片段。
    const blocks = jsonBlocks(read(doc)).filter((b) => b && typeof b === 'object' && !Array.isArray(b) && Number(b.manifest_version) === 2 && (b.injects || b.entry) && !b.file);
    assert.ok(blocks.length > 0, doc + ' 应至少包含一个 manifest_version=2 的完整 JSON 示例');
    for (const manifest of blocks) {
      const errors = validateV2Manifest(manifest, () => true);
      assert.deepEqual(errors, [], doc + ' / ' + String(manifest.slug || '?') + ': ' + errors.join('; '));
    }
  }
  // 仓库内示例统一以 1.0 为基线，与 api-coverage/publishing/stability 承诺一致。
  const exampleNames = ['hello-v2', 'permission-demo', 'wooden-fish', 'wooden-fish-page', 'background-picker', 'theme-accent', 'player-takeover', 'schema-showcase'];
  for (const name of exampleNames) {
    const manifest = JSON.parse(read('docs/plugin/examples/' + name + '/manifest.json'));
    assert.deepEqual(manifest.engines, { ncm: '>=3.1.41', extrancm: name === 'schema-showcase' ? '>=1.1.18' : '>=1.0.0', api: '>=2.0' }, name + ' engines 基线');
  }
});

test('docs: 示例片段不再使用已废弃/不存在的 API 写法', () => {
  const caps = read('docs/plugin/examples/v2-capabilities.md');
  assert.match(caps, /const added = await ctx\.market\.addSource\(/);
  assert.match(caps, /ctx\.market\.removeSource\(added\.source\.id\)/);
  assert.doesNotMatch(caps, /removeSource\(id\)/);
  assert.match(caps, /if \(stream\.available\) await stream\.close\(\)/);
  // 完整 library manifest 示例必须带入口与 library.apiVersion；categories/spec-v2 均覆盖。
  const specLib = jsonBlocks(read('docs/plugin/spec-v2.md')).find((b) => b && b.type === 'library');
  const catLib = jsonBlocks(read('docs/plugin/categories.md')).find((b) => b && b.type === 'library');
  assert.ok(specLib && specLib.library && specLib.library.apiVersion && specLib.injects, 'spec-v2 library 示例缺字段');
  assert.ok(catLib && catLib.version && catLib.library && catLib.library.apiVersion && catLib.injects, 'categories library 示例缺字段');
});

test('types: 与运行时/文档对齐的关键类型契约', () => {
  const types = read('types/extrancm-plugin.d.ts');
  assert.match(types, /writeFile\(path: string, data: Blob \| ArrayBuffer \| ArrayBufferView\): Promise<boolean>;/);
  assert.match(types, /export interface ExtraNCMManifestSnapshot \{/);
  assert.match(types, /export interface ExtraNCMManifestSnapshot \{[\s\S]*?injects\?: Record<string, string\[\]>;/);
  assert.match(types, /library: \{ apiVersion: string \} \| null;/);
  assert.match(types, /engines: \{ ncm: string \| null; extrancm: string \| null; api: string \| null \} \| null;/);
  assert.match(types, /manifest: ExtraNCMManifestSnapshot;/);
  assert.match(types, /kill\(pid: number\): Promise<\{ killed: boolean \}>;/);
  assert.match(types, /removeSource\(id: string\): Promise<\{ sources: ExtraNCMMarketSource\[\] \}>;/);
  assert.match(types, /fetch\(url: string, options\?: \{[\s\S]*?\}\): Promise<ExtraNCMHttpResponse>;/);
  assert.match(types, /export interface ExtraNCMHttpResponse \{/);
  // 原始 manifest 类型不做字符串数组强制；快照类型才使用 Record<string, string[]>。
  assert.match(types, /injects\?: Record<string, ExtraNCMInjectEntry \| ExtraNCMInjectEntry\[\]>;/);
});

test('docs: 稳定性分级、secret 语义与脚手架校验描述保持一致', () => {
  const stability = read('docs/plugin/stability.md');
  const categories = read('docs/plugin/categories.md');
  const coverage = read('docs/plugin/api-coverage.md');
  const config = read('docs/plugin/config.md');
  const apiRef = read('docs/plugin/api-reference-v2.md');
  // slots 省略：type theme 的映射只有一种口径，不再写“省略等价 []”而不提 theme。
  assert.doesNotMatch(stability, /slots 可省略（等价 \[\]）/);
  assert.doesNotMatch(categories, /slots 可省略，省略等价于 \[\]/);
  assert.match(stability, /type: "theme"` 且未写 `slots` 时按兼容映射归一化为 `\["theme"\]`/);
  assert.match(categories, /type: "theme"` 且未写 `slots` 时按兼容映射归一化为 `\["theme"\]`/);
  assert.match(coverage, /type:"theme"` 且未写 `slots` 时按兼容映射归一化为 `\["theme"\]`/);
  // getPlaying / lyrics 分类与 stability §11、api-reference 一致。
  assert.match(coverage, /\| `ncm\.getPlaying` \| ✅ \| v1（高风险 \/ 不承诺） \|/);
  assert.match(coverage, /\| `ncm\.lyrics\.\*` \| ⚠️ \| 高风险 \/ 不承诺 \|/);
  assert.doesNotMatch(coverage, /\| `ncm\.getPlayingSong` \/ `getPlaying` \/ `getPlayingProgress`/);
  // secret 字段语义在 config.md 落地，并在 spec/api-ref 交叉引用。
  assert.match(config, /### 2\.1 密钥字段/);
  assert.match(config, /plugin\.<slug>\.<name>/);
  assert.match(config, /ctx\.secrets\.get\(name\)/);
  assert.match(config, /留空表示保持已有密钥不变/);
  assert.match(apiRef, /plugin\.<slug>\.<name>/);
  assert.match(read('docs/plugin/spec-v2.md'), /secret: true/);
  // 独立脚手架校验描述不得把基础校验夸大为完整校验。
  const scaffoldReadme = read('packages/create-extrancm-plugin/README.md');
  assert.match(scaffoldReadme, /只做基础校验/);
  assert.match(scaffoldReadme, /不校验权限白名单/);
  assert.doesNotMatch(scaffoldReadme, /独立 npm 包带基础校验（[^）]*权限白名单等/);
  assert.match(read('docs/plugin/publishing.md'), /只做基础校验/);
  assert.match(read('docs/plugin/development-guide.md'), /只做基础校验/);
});
