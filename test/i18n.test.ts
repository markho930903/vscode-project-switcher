import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { describe, it } from 'node:test';

const ROOT = path.resolve(__dirname, '..');

async function collectTsFiles(dir: string): Promise<string[]> {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await collectTsFiles(full)));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      files.push(full);
    }
  }
  return files;
}

describe('i18n bundles', () => {
  it('covers every %key% in package.json in both package.nls.json and package.nls.zh-cn.json', async () => {
    const pkgRaw = await fs.readFile(path.join(ROOT, 'package.json'), 'utf8');
    const nlsEn = JSON.parse(await fs.readFile(path.join(ROOT, 'package.nls.json'), 'utf8')) as Record<string, string>;
    const nlsZh = JSON.parse(await fs.readFile(path.join(ROOT, 'package.nls.zh-cn.json'), 'utf8')) as Record<string, string>;

    const matches = pkgRaw.matchAll(/%([a-zA-Z0-9_.]+)%/g);
    const keys = new Set(Array.from(matches, (m) => m[1]));
    assert.ok(keys.size > 0);

    for (const key of keys) {
      assert.ok(key in nlsEn, `Missing "${key}" in package.nls.json`);
      assert.ok(key in nlsZh, `Missing "${key}" in package.nls.zh-cn.json`);
    }
  });

  it('keeps l10n EN and ZH-CN bundles in sync and covers all vscode.l10n.t calls in src/', async () => {
    const l10nEn = JSON.parse(
      await fs.readFile(path.join(ROOT, 'l10n/bundle.l10n.json'), 'utf8')
    ) as Record<string, string>;
    const l10nZh = JSON.parse(
      await fs.readFile(path.join(ROOT, 'l10n/bundle.l10n.zh-cn.json'), 'utf8')
    ) as Record<string, string>;

    for (const key of Object.keys(l10nEn)) {
      assert.ok(key in l10nZh, `Missing "${key}" in bundle.l10n.zh-cn.json`);
    }
    for (const key of Object.keys(l10nZh)) {
      assert.ok(key in l10nEn, `Extra "${key}" in bundle.l10n.zh-cn.json not in bundle.l10n.json`);
    }

    const srcFiles = await collectTsFiles(path.join(ROOT, 'src'));
    const callRe = /vscode\.l10n\.t\(\s*'((?:\\'|[^'])*)'/g;
    for (const file of srcFiles) {
      const content = await fs.readFile(file, 'utf8');
      for (const match of content.matchAll(callRe)) {
        const key = match[1].replace(/\\'/g, "'").replace(/\\n/g, '\n');
        assert.ok(
          key in l10nEn,
          `Missing l10n key "${key}" used in ${path.relative(ROOT, file)}`
        );
      }
    }
  });
});
