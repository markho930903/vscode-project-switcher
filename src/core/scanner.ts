import fs from 'node:fs/promises';
import path from 'node:path';
import { fromStoredPath, inferProjectName, makeProjectId, toStoredPath } from './paths.js';
import type { DiscoveredEntry } from './types.js';

export interface ScanOptions {
  homeDir: string;
  maxDepth: number;
  ignore: string[];
  markers: string[];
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

  const walk = async (dirPath: string, depth: number): Promise<void> => {
    if (depth > maxDepth) {
      return;
    }

    let entries;
    try {
      entries = await fs.readdir(dirPath, { withFileTypes: true });
    } catch {
      return;
    }

    let hasMarker = false;
    const subDirs: string[] = [];

    for (const entry of entries) {
      const name = entry.name;
      if (entry.isFile() && name.toLowerCase().endsWith('.code-workspace')) {
        addEntry(path.join(dirPath, name), 'workspace');
      }

      if (depth > 0 && markerSet.has(name)) {
        hasMarker = true;
      }

      if (entry.isDirectory()) {
        if (ignoreSet.has(name) || name.startsWith('.')) {
          continue;
        }
        subDirs.push(path.join(dirPath, name));
      }
    }

    if (depth > 0 && hasMarker) {
      addEntry(dirPath, 'folder');
      return;
    }

    if (depth >= maxDepth) {
      return;
    }

    await Promise.all(subDirs.map((subDir) => walk(subDir, depth + 1)));
  };

  for (const rawRoot of roots) {
    const trimmed = rawRoot.trim();
    if (!trimmed) {
      continue;
    }
    const resolvedRoot = fromStoredPath(trimmed, options.homeDir);
    try {
      const stat = await fs.stat(resolvedRoot);
      if (!stat.isDirectory()) {
        continue;
      }
    } catch {
      continue;
    }

    await walk(resolvedRoot, 0);
  }

  return Array.from(results.values()).sort((a, b) => a.name.localeCompare(b.name));
}
