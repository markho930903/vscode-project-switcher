import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { scanProjectRoots } from '../src/core/scanner.js';

describe('scanner', () => {
  const tempDirs: string[] = [];

  after(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
  });

  it('discovers projects up to maxDepth, stops at markers, and respects ignore', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ps-scan-'));
    tempDirs.push(root);

    // Depth 1 project with .git and nested package that should NOT be descended into
    await fs.mkdir(path.join(root, 'alpha', '.git'), { recursive: true });
    await fs.mkdir(path.join(root, 'alpha', 'packages', 'subpkg'), { recursive: true });
    await fs.writeFile(path.join(root, 'alpha', 'packages', 'subpkg', 'package.json'), '{}');

    // Depth 2 nested project under org folder
    await fs.mkdir(path.join(root, 'org', 'beta'), { recursive: true });
    await fs.writeFile(path.join(root, 'org', 'beta', 'go.mod'), 'module beta\n');

    // Depth 3 project (beyond maxDepth=2)
    await fs.mkdir(path.join(root, 'org', 'deep', 'gamma'), { recursive: true });
    await fs.writeFile(path.join(root, 'org', 'deep', 'gamma', 'Cargo.toml'), '');

    // Ignored directory containing marker
    await fs.mkdir(path.join(root, 'node_modules', 'ignored-pkg'), { recursive: true });
    await fs.writeFile(path.join(root, 'node_modules', 'ignored-pkg', 'package.json'), '{}');

    // Workspace file
    await fs.writeFile(path.join(root, 'suite.code-workspace'), '{"folders":[]}');

    const found = await scanProjectRoots([root, path.join(root, 'non-existent')], {
      homeDir: root,
      maxDepth: 2,
      ignore: ['node_modules', '.git'],
      markers: ['.git', 'package.json', 'go.mod', 'Cargo.toml'],
    });

    const names = found.map((e) => `${e.kind}:${e.name}`).sort();
    assert.deepEqual(names, ['folder:alpha', 'folder:beta', 'workspace:suite']);
  });
});

it('bounds directory reads and stops scheduling work after cancellation', async (t) => {
  const controller = new AbortController();
  const readdir = t.mock.method(fs, 'readdir', async () => []);
  const pending = scanProjectRoots(Array.from({ length: 40 }, (_, i) => '/repo/' + i), {
    homeDir: '/home',
    maxDepth: 3,
    ignore: [],
    markers: ['.git'],
    signal: controller.signal,
  });
  controller.abort();
  assert.deepEqual(await pending, []);
  assert.equal(readdir.mock.callCount(), 8);
});
