import fs from 'node:fs/promises';
import path from 'node:path';
import { fromStoredPath, makeProjectId, parseLocalPathInput, toStoredPath } from './paths.js';
import type { ResolvedProject } from './types.js';

interface ExistenceCacheEntry {
  exists: boolean | undefined;
  expiresAt: number;
}

/**
 * Concurrent-bounded TTL cache for checking whether local project paths exist on disk.
 * Returns `true` when accessible, `false` only on ENOENT/ENOTDIR, and `undefined` for
 * permission or transient I/O errors so inaccessible paths are never misreported as missing.
 */
export class PathExistenceCache {
  private readonly cache = new Map<string, ExistenceCacheEntry>();
  private readonly inflight = new Map<string, Promise<boolean | undefined>>();
  private active = 0;
  private readonly waiting = new Set<() => void>();

  constructor(private readonly ttlMs = 20_000) {}

  peek(resolvedPath: string): boolean | undefined {
    const cached = this.cache.get(resolvedPath);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.exists;
    }
    return undefined;
  }

  hasFresh(resolvedPath: string): boolean {
    const cached = this.cache.get(resolvedPath);
    return Boolean(cached && cached.expiresAt > Date.now());
  }

  async check(resolvedPath: string): Promise<boolean | undefined> {
    if (!resolvedPath) {
      return undefined;
    }
    const now = Date.now();
    const cached = this.cache.get(resolvedPath);
    if (cached && cached.expiresAt > now) {
      return cached.exists;
    }

    const pending = this.inflight.get(resolvedPath);
    if (pending) {
      return pending;
    }

    const promise: Promise<boolean | undefined> = this.checkWhenReady(
      resolvedPath,
      () => this.inflight.get(resolvedPath) === promise
    ).then((exists) => {
      if (this.inflight.get(resolvedPath) !== promise) {
        return undefined;
      }
      this.inflight.delete(resolvedPath);
      this.cache.set(resolvedPath, { exists, expiresAt: Date.now() + this.ttlMs });
      return exists;
    });

    this.inflight.set(resolvedPath, promise);
    return promise;
  }

  private async checkWhenReady(
    resolvedPath: string,
    isCurrent: () => boolean
  ): Promise<boolean | undefined> {
    const queued = this.active >= 8;
    if (!queued) {
      this.active++;
    } else {
      await new Promise<void>((resume) => this.waiting.add(resume));
    }
    try {
      if (queued && !isCurrent()) {
        return undefined;
      }
      await fs.access(resolvedPath);
      return true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT' || code === 'ENOTDIR') {
        return false;
      }
      return undefined;
    } finally {
      const resume = this.waiting.values().next().value;
      if (resume) {
        this.waiting.delete(resume);
        resume();
      } else {
        this.active--;
      }
    }
  }

  invalidate(resolvedPath?: string): void {
    if (resolvedPath) {
      this.inflight.delete(resolvedPath);
      this.cache.delete(resolvedPath);
      return;
    }
    this.inflight.clear();
    this.cache.clear();
  }
}

/**
 * Validates whether a user-typed local path points to an existing folder or `.code-workspace` file,
 * returning a synthetic `ResolvedProject` ready to open or attach immediately.
 */
export async function resolveLocalProjectCandidate(
  rawInput: string,
  homeDir: string
): Promise<ResolvedProject | undefined> {
  const parsed = parseLocalPathInput(rawInput, homeDir);
  if (!parsed) {
    return undefined;
  }

  try {
    const stat = await fs.stat(parsed.resolvedPath);
    if (stat.isDirectory()) {
      return {
        id: parsed.id,
        storedPath: parsed.storedPath,
        resolvedPath: parsed.resolvedPath,
        shortPath: parsed.shortPath,
        name: parsed.name,
        displayName: parsed.name,
        kind: 'folder',
        pinned: false,
        saved: false,
        source: 'recent',
        isCurrent: false,
        isAttached: false,
      };
    }
    if (stat.isFile() && parsed.kind === 'workspace') {
      return {
        id: parsed.id,
        storedPath: parsed.storedPath,
        resolvedPath: parsed.resolvedPath,
        shortPath: parsed.shortPath,
        name: parsed.name,
        displayName: parsed.name,
        kind: 'workspace',
        pinned: false,
        saved: false,
        source: 'recent',
        isCurrent: false,
        isAttached: false,
      };
    }
  } catch {
    return undefined;
  }

  return undefined;
}

const COMMON_SCAN_DIR_NAMES = [
  'projects',
  'code',
  'workspace',
  'workspaces',
  'dev',
  'developer',
  'src',
  'repos',
  'github',
  'git',
  'work',
];

const COMMON_SCAN_PRIORITY = new Map(COMMON_SCAN_DIR_NAMES.map((name, idx) => [name, idx]));

/**
 * Probes the user's home directory once and returns existing common code parent folders
 * (in `~/...` stored format) that are not already configured in `existingRoots`.
 */
export async function detectSuggestedScanRoots(
  homeDir: string,
  existingRoots: readonly string[]
): Promise<string[]> {
  if (!homeDir) {
    return [];
  }

  const configuredIds = new Set<string>();
  for (const root of existingRoots) {
    const stored = toStoredPath(fromStoredPath(root, homeDir), homeDir);
    if (stored) {
      configuredIds.add(makeProjectId(stored).toLowerCase());
    }
  }

  let entries;
  try {
    entries = await fs.readdir(homeDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const candidates: Array<{ stored: string; priority: number }> = [];
  for (const entry of entries) {
    const priority = COMMON_SCAN_PRIORITY.get(entry.name.toLowerCase());
    if (priority === undefined) {
      continue;
    }
    const fullPath = path.join(homeDir, entry.name);
    let isDir = entry.isDirectory();
    if (!isDir && entry.isSymbolicLink()) {
      try {
        isDir = (await fs.stat(fullPath)).isDirectory();
      } catch {
        isDir = false;
      }
    }
    if (!isDir) {
      continue;
    }

    const stored = toStoredPath(fullPath, homeDir);
    const id = makeProjectId(stored).toLowerCase();
    if (stored && !configuredIds.has(id)) {
      configuredIds.add(id);
      candidates.push({ stored, priority });
    }
  }

  return candidates
    .sort((a, b) => a.priority - b.priority || a.stored.localeCompare(b.stored))
    .map((item) => item.stored);
}
