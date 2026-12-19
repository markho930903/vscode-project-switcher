import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';
import { GitBranchCache, readGitBranch, resolveGitHeadPath } from '../src/core/git.js';

describe('git', () => {
  const tempDirs: string[] = [];

  async function makeTempDir(): Promise<string> {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'ps-git-'));
    tempDirs.push(dir);
    return dir;
  }

  after(async () => {
    await Promise.all(tempDirs.map((d) => fs.rm(d, { recursive: true, force: true })));
  });

  it('reads normal and slash-containing branch names from .git/HEAD', async () => {
    const dir = await makeTempDir();
    await fs.mkdir(path.join(dir, '.git'), { recursive: true });
    await fs.writeFile(path.join(dir, '.git', 'HEAD'), 'ref: refs/heads/main\n');
    assert.equal(await readGitBranch(dir), 'main');

    await fs.writeFile(path.join(dir, '.git', 'HEAD'), 'ref: refs/heads/feat/idea-switcher\n');
    assert.equal(await readGitBranch(dir), 'feat/idea-switcher');
  });

  it('reads detached HEAD commit as short @hash', async () => {
    const dir = await makeTempDir();
    await fs.mkdir(path.join(dir, '.git'), { recursive: true });
    await fs.writeFile(
      path.join(dir, '.git', 'HEAD'),
      'a1b2c3d4e5f60718293a4b5c6d7e8f9012345678\n'
    );
    assert.equal(await readGitBranch(dir), '@a1b2c3d');
  });

  it('resolves gitdir pointer files for worktrees and submodules', async () => {
    const root = await makeTempDir();
    const realGit = path.join(root, 'actual-git');
    const worktree = path.join(root, 'wt');
    await fs.mkdir(realGit, { recursive: true });
    await fs.mkdir(worktree, { recursive: true });
    await fs.writeFile(path.join(realGit, 'HEAD'), 'ref: refs/heads/hotfix/v2\n');
    await fs.writeFile(path.join(worktree, '.git'), `gitdir: ../actual-git\n`);

    assert.equal(await readGitBranch(worktree), 'hotfix/v2');
    assert.equal(await resolveGitHeadPath(worktree), path.join(realGit, 'HEAD'));
  });

  it('resolves HEAD path for regular repos and returns undefined for non-git dirs', async () => {
    const repo = await makeTempDir();
    await fs.mkdir(path.join(repo, '.git'), { recursive: true });
    assert.equal(await resolveGitHeadPath(repo), path.join(repo, '.git', 'HEAD'));

    const plain = await makeTempDir();
    assert.equal(await resolveGitHeadPath(plain), undefined);
  });

  it('returns undefined for non-git directories and supports cache invalidation', async () => {
    const nonGit = await makeTempDir();
    assert.equal(await readGitBranch(nonGit), undefined);

    const repo = await makeTempDir();
    await fs.mkdir(path.join(repo, '.git'), { recursive: true });
    await fs.writeFile(path.join(repo, '.git', 'HEAD'), 'ref: refs/heads/dev\n');

    const cache = new GitBranchCache(60_000);
    assert.equal(cache.hasFresh(repo), false);
    assert.equal(cache.peekBranch(repo), undefined);

    assert.equal(await cache.getBranch(repo), 'dev');
    assert.equal(cache.hasFresh(repo), true);
    assert.equal(cache.peekBranch(repo), 'dev');

    await fs.writeFile(path.join(repo, '.git', 'HEAD'), 'ref: refs/heads/release\n');
    assert.equal(await cache.getBranch(repo), 'dev'); // cached

    cache.invalidate(repo);
    assert.equal(cache.hasFresh(repo), false);
    assert.equal(cache.peekBranch(repo), undefined);
    assert.equal(await cache.getBranch(repo), 'release');
  });
});

it('limits Git reads, coalesces duplicate requests and discards invalidated work', async (t) => {
  let reads = 0;
  const stat = fs.stat;
  t.mock.method(fs, 'stat', (...args: Parameters<typeof stat>) => {
    reads++;
    return stat(...args);
  });
  const cache = new GitBranchCache();
  const requests = Array.from({ length: 40 }, (_, i) => cache.getBranch('repo-' + i));
  requests.push(cache.getBranch('repo-0'));
  assert.equal(reads, 8);
  cache.invalidate();
  await Promise.all(requests);
  assert.equal(reads, 8);
  assert.equal(cache.hasFresh('repo-0'), false);
  await cache.getBranch('repo-0');
  assert.equal(cache.hasFresh('repo-0'), true);
});
