#!/usr/bin/env node
import { readFile, readdir, stat } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT_FILES = ['README.md', 'COMPATIBILITY.md', 'CONTRIBUTING.md', 'CHANGELOG.md', 'AGENTS.md', 'SECURITY.md', 'NOTICE'];
const files = [];

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === 'build' || entry.name === 'runtime') continue;
    const abs = join(dir, entry.name);
    if (entry.isDirectory()) await walk(abs);
    else if (entry.name.endsWith('.md')) files.push(relative(ROOT, abs).replaceAll('\\', '/'));
  }
}

for (const file of ROOT_FILES) {
  try { await stat(join(ROOT, file)); files.push(file); } catch {}
}
await walk(join(ROOT, 'docs'));

const broken = [];
const missingAnchors = [];
for (const file of files) {
  const text = await readFile(join(ROOT, file), 'utf8');
  const links = /\[([^\]]*)\]\(([^)]+)\)/g;
  let match;
  while ((match = links.exec(text))) {
    const raw = match[2].trim();
    if (/^(https?:|mailto:|#|data:)/.test(raw)) continue;
    const hash = raw.indexOf('#');
    const pathPart = hash >= 0 ? raw.slice(0, hash) : raw;
    const anchor = hash >= 0 ? raw.slice(hash + 1) : '';
    if (!pathPart) continue;
    const target = resolve(dirname(join(ROOT, file)), decodeURI(pathPart));
    try {
      await stat(target);
    } catch {
      broken.push({ file, target: match[2] });
      continue;
    }
    if (anchor && target.endsWith('.md')) {
      const targetText = await readFile(target, 'utf8');
      const headings = new Set([...targetText.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => m[1].trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '')));
      if (!headings.has(anchor.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, ''))) missingAnchors.push({ file, target: match[2] });
    }
  }
}

if (broken.length || missingAnchors.length) {
  if (broken.length) {
    console.error('Broken links:');
    for (const item of broken) console.error('  ' + item.file + ' -> ' + item.target);
  }
  if (missingAnchors.length) {
    console.error('Missing anchors:');
    for (const item of missingAnchors) console.error('  ' + item.file + ' -> ' + item.target);
  }
  process.exit(1);
}
console.log('docs links OK:', files.length, 'files');
