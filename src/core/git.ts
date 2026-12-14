import fs from 'node:fs/promises';
import path from 'node:path';

const HEAD_REF_PREFIX = 'ref:';
const HEADS_PREFIX = 'refs/heads/';
const GITDIR_PREFIX = 'gitdir:';

function parseHeadContent(content: string): string | undefined {
  const line = content.trim();
  if (!line) {
    return undefined;
  }

  if (line.startsWith(HEAD_REF_PREFIX)) {
    const ref = line.slice(HEAD_REF_PREFIX.length).trim();
    if (ref.startsWith(HEADS_PREFIX)) {
      return ref.slice(HEADS_PREFIX.length);
    }
    return ref || undefined;
  }

  // Detached HEAD commit hash
  if (/^[0-9a-fA-F]{7,64}$/.test(line)) {
    return `@${line.slice(0, 7)}`;
  }

  return undefined;
}

/**
 * Reads the current Git branch (or short detached SHA) directly from `.git/HEAD`
 * without spawning any child processes. Returns undefined on non-git or unreadable paths.
 */
export async function readGitBranch(dirPath: string): Promise<string | undefined> {
  if (!dirPath) {
    return undefined;
  }

  const dotGitPath = path.join(dirPath, '.git');
  try {
    const stat = await fs.stat(dotGitPath);
    let gitDir = dotGitPath;

    if (stat.isFile()) {
      // Worktrees and submodules store a `gitdir: <path>` pointer in `.git`
      const pointerContent = await fs.readFile(dotGitPath, 'utf8');
      const firstLine = pointerContent.split(/\r?\n/, 1)[0]?.trim() ?? '';
      if (!firstLine.toLowerCase().startsWith(GITDIR_PREFIX)) {
        return undefined;
      }
      const target = firstLine.slice(GITDIR_PREFIX.length).trim();
      if (!target) {
        return undefined;
      }
      gitDir = path.isAbsolute(target) ? target : path.resolve(dirPath, target);
    } else if (!stat.isDirectory()) {
      return undefined;
    }

    const headContent = await fs.readFile(path.join(gitDir, 'HEAD'), 'utf8');
    return parseHeadContent(headContent);
  } catch {
    return undefined;
  }
}

interface CacheEntry {
  branch: string | undefined;
  expiresAt: number;
}

export class GitBranchCache {
  private readonly cache = new Map<string, CacheEntry>();
  private readonly inflight = new Map<string, Promise<string | undefined>>();

  constructor(private readonly ttlMs = 15_000) {}

  peekBranch(dirPath: string): string | undefined {
    const cached = this.cache.get(dirPath);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.branch;
    }
    return undefined;
  }

  hasFresh(dirPath: string): boolean {
    const cached = this.cache.get(dirPath);
    return Boolean(cached && cached.expiresAt > Date.now());
  }

  async getBranch(dirPath: string): Promise<string | undefined> {
    const now = Date.now();
    const cached = this.cache.get(dirPath);
    if (cached && cached.expiresAt > now) {
      return cached.branch;
    }

    const pending = this.inflight.get(dirPath);
    if (pending) {
      return pending;
    }

    const promise = readGitBranch(dirPath)
      .then((branch) => {
        this.cache.set(dirPath, { branch, expiresAt: Date.now() + this.ttlMs });
        this.inflight.delete(dirPath);
        return branch;
      })
      .catch(() => {
        this.inflight.delete(dirPath);
        return undefined;
      });

    this.inflight.set(dirPath, promise);
    return promise;
  }

  invalidate(dirPath?: string): void {
    if (dirPath) {
      this.cache.delete(dirPath);
      return;
    }
    this.cache.clear();
  }
}
