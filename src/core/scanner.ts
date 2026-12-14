import fs from 'node:fs/promises';
import path from 'node:path';
import { fromStoredPath, inferProjectName, makeProjectId, toStoredPath } from './paths.js';
import type { DiscoveredEntry } from './types.js';

export interface ScanOptions {
  homeDir: string;
  maxDepth: number;
  ignore: string[];
  markers: string[];
  signal?: AbortSignal;
}

/**
 * Scans configured parent directories for projects (marker files/dirs and .code-workspace files).
 * Stops descending once a folder is identified as a project root to avoid nested monorepo noise.
 */
export async function scanProjectRoots(
  roots: string[],
  options: ScanOptions
): Promise<DiscoveredEntry[]> {
  const ignoreSet = new Set(options.ignore.map((item) => item.trim()).filter(Boolean));
  const markerSet = new Set(options.markers.map((item) => item.trim()).filter(Boolean));
  const maxDepth = Math.max(1, Math.min(5, options.maxDepth));

  const results = new Map<string, DiscoveredEntry>();

  const addEntry = (fsPath: string, kind: 'folder' | 'workspace') => {
    const storedPath = toStoredPath(fsPath, options.homeDir);
    const id = makeProjectId(storedPath);
    if (!results.has(id)) {
      results.set(id, {
        id,
        storedPath,
        name: inferProjectName(storedPath),
        kind,
      });
    }
  };

  const scanDirectory = async (dirPath: string, depth: number, next: string[]) => {
    let entries;
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    const hasMarker = depth > 0 && entries.some((entry) => markerSet.has(entry.name));
    for (const entry of entries) {
      const name = entry.name;
      if (entry.isFile() && name.toLowerCase().endsWith('.code-workspace')) {
        addEntry(path.join(dirPath, name), 'workspace');
      }

      if (
        !hasMarker &&
        depth < maxDepth &&
        entry.isDirectory() &&
        !ignoreSet.has(name) &&
        !name.startsWith('.')
      ) {
        next.push(path.join(dirPath, name));
      }
    }
    if (hasMarker) addEntry(dirPath, 'folder');
  };

  let level: string[] = [];
  for (const rawRoot of roots) {
    const trimmed = rawRoot.trim();
    if (!trimmed) {
      continue;
    }
    level.push(fromStoredPath(trimmed, options.homeDir));
  }

  // Share one concurrency limit across all roots, including wide directory trees.
  for (let depth = 0; level.length > 0; depth++) {
    const next: string[] = [];
    const dirs = new Set(level).values();
    const worker = async () => {
      while (!options.signal?.aborted) {
        const dir = dirs.next();
        if (dir.done) break;
        await scanDirectory(dir.value, depth, next);
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, level.length) }, worker));
    if (options.signal?.aborted) return [];
    level = next;
  }

  return Array.from(results.values()).sort((a, b) => a.name.localeCompare(b.name));
}
