import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ProjectKind } from './types.js';

const URI_SCHEME_RE = /^([a-zA-Z][a-zA-Z0-9+.-]*):\/\//;
const WINDOWS_DRIVE_RE = /^[a-zA-Z]:/;

/**
 * Checks whether a path or URI string uses a non-file URI scheme (e.g. vscode-remote://).
 */
export function isRemotePath(raw: string): boolean {
  const match = URI_SCHEME_RE.exec(raw.trim());
  return Boolean(match && match[1].toLowerCase() !== 'file');
}

function normalizeFsPath(fsPath: string): string {
  const trimmed = fsPath.trim();
  const usePosix = !WINDOWS_DRIVE_RE.test(trimmed) && !trimmed.startsWith('\\\\');
  const normalized = usePosix ? path.posix.normalize(trimmed.replace(/\\/g, '/')) : path.win32.normalize(trimmed);

  // Strip trailing slash except filesystem root ('/' or 'C:\' / 'C:/')
  if (normalized.length > 1 && /[\\/]$/.test(normalized) && !/^[a-zA-Z]:[\\/]$/.test(normalized)) {
    return normalized.slice(0, -1);
  }
  return normalized;
}

function normalizeRemoteUri(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.length > 1 && trimmed.endsWith('/')) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.pathname !== '/' && parsed.pathname.endsWith('/')) {
        parsed.pathname = parsed.pathname.slice(0, -1);
        return parsed.toString();
      }
    } catch {
      return trimmed.slice(0, -1);
    }
  }
  return trimmed;
}

/**
 * Converts a raw filesystem path or URI into a portable stored string.
 * Paths inside homeDir are collapsed to `~/...`; remote URIs are preserved verbatim.
 */
export function toStoredPath(rawPathOrUri: string, homeDir: string): string {
  const trimmed = rawPathOrUri.trim();
  if (!trimmed) {
    return '';
  }

  if (isRemotePath(trimmed)) {
    return normalizeRemoteUri(trimmed);
  }

  let fsPath = trimmed;
  if (trimmed.toLowerCase().startsWith('file://')) {
    try {
      fsPath = fileURLToPath(trimmed);
    } catch {
      fsPath = trimmed.slice('file://'.length);
    }
  }

  const normalized = normalizeFsPath(fsPath);
  const normalizedHome = normalizeFsPath(homeDir);
  if (!normalizedHome) {
    return normalized;
  }

  const normalizedPosix = normalized.replace(/\\/g, '/');
  const homePosix = normalizedHome.replace(/\\/g, '/');
  const isWindows = WINDOWS_DRIVE_RE.test(normalizedPosix) || WINDOWS_DRIVE_RE.test(homePosix);
  const cmpPath = isWindows ? normalizedPosix.toLowerCase() : normalizedPosix;
  const cmpHome = isWindows ? homePosix.toLowerCase() : homePosix;

  if (cmpPath === cmpHome) {
    return '~';
  }
  if (cmpPath.startsWith(cmpHome + '/')) {
    return '~/' + normalizedPosix.slice(homePosix.length + 1);
  }
  return normalized;
}

/**
 * Expands a stored path (`~/...` or absolute path or remote URI) into an OS path or URI string.
 */
export function fromStoredPath(storedPath: string, homeDir: string): string {
  const trimmed = storedPath.trim();
  if (!trimmed || isRemotePath(trimmed)) {
    return trimmed;
  }

  const normalizedHome = normalizeFsPath(homeDir);
  if (trimmed === '~') {
    return normalizedHome;
  }
  if (trimmed.startsWith('~/') || trimmed.startsWith('~\\')) {
    const rest = trimmed.slice(2);
    if (!normalizedHome) {
      return trimmed;
    }
    const sep = WINDOWS_DRIVE_RE.test(normalizedHome) ? '\\' : '/';
    const joined = normalizedHome + (normalizedHome.endsWith(sep) ? '' : sep) + rest;
    return normalizeFsPath(joined);
  }
  return normalizeFsPath(trimmed);
}

/**
 * Produces a canonical, stable project ID from a storedPath.
 */
export function makeProjectId(storedPath: string): string {
  const trimmed = storedPath.trim();
  if (isRemotePath(trimmed)) {
    return normalizeRemoteUri(trimmed);
  }
  const posix = trimmed.replace(/\\/g, '/');
  if (WINDOWS_DRIVE_RE.test(posix)) {
    return posix[0].toLowerCase() + posix.slice(1);
  }
  return posix;
}

export function inferProjectKind(storedPath: string): ProjectKind {
  if (isRemotePath(storedPath)) {
    return 'remote';
  }
  if (storedPath.trim().toLowerCase().endsWith('.code-workspace')) {
    return 'workspace';
  }
  return 'folder';
}

export function inferProjectName(storedPath: string): string {
  const trimmed = storedPath.trim();
  if (!trimmed) {
    return 'Untitled';
  }

  if (isRemotePath(trimmed)) {
    try {
      const url = new URL(trimmed);
      const segments = decodeURIComponent(url.pathname).split('/').filter(Boolean);
      const last = segments.at(-1) ?? url.host;
      return last.replace(/\.code-workspace$/i, '') || trimmed;
    } catch {
      const clean = trimmed.replace(/\/+$/, '');
      const last = clean.split('/').pop() ?? clean;
      return last.replace(/\.code-workspace$/i, '') || clean;
    }
  }

  if (trimmed === '~') {
    return '~';
  }
  const posix = trimmed.replace(/\\/g, '/').replace(/\/+$/, '');
  const base = path.posix.basename(posix) || posix;
  return base.replace(/\.code-workspace$/i, '');
}

/**
 * Formats a concise human-readable path for list descriptions.
 */
export function formatShortPath(storedPath: string, homeDir: string): string {
  const trimmed = storedPath.trim();
  if (isRemotePath(trimmed)) {
    try {
      const url = new URL(trimmed);
      const protocolTag = url.protocol.replace(':', '');
      const authority = url.host ? decodeURIComponent(url.host) : protocolTag;
      return `[${authority}] ${decodeURIComponent(url.pathname) || '/'}`;
    } catch {
      return trimmed;
    }
  }
  // Ensure even already-expanded paths under homeDir get compacted to ~/
  return toStoredPath(fromStoredPath(trimmed, homeDir), homeDir);
}

function stripWrappingQuotes(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

/**
 * Checks whether a user-typed query looks like an explicit local filesystem path or file:// URI.
 */
export function looksLikeLocalPathInput(raw: string): boolean {
  const unquoted = stripWrappingQuotes(raw);
  if (!unquoted || isRemotePath(unquoted)) {
    return false;
  }
  if (
    unquoted === '~' ||
    unquoted.startsWith('~/') ||
    unquoted.startsWith('~\\') ||
    unquoted.startsWith('/') ||
    unquoted.startsWith('\\\\') ||
    unquoted.toLowerCase().startsWith('file://')
  ) {
    return true;
  }
  return /^[a-zA-Z]:[\\/]/.test(unquoted);
}

export interface ParsedLocalPathInput {
  id: string;
  storedPath: string;
  resolvedPath: string;
  shortPath: string;
  name: string;
  kind: 'folder' | 'workspace';
}

/**
 * Parses a path-like user input into normalized local project metadata without touching the filesystem.
 */
export function parseLocalPathInput(
  raw: string,
  homeDir: string
): ParsedLocalPathInput | undefined {
  if (!looksLikeLocalPathInput(raw)) {
    return undefined;
  }
  const unquoted = stripWrappingQuotes(raw);
  const storedPath = toStoredPath(unquoted, homeDir);
  if (!storedPath || isRemotePath(storedPath)) {
    return undefined;
  }
  const resolvedPath = fromStoredPath(storedPath, homeDir);
  if (!resolvedPath) {
    return undefined;
  }
  const kind = inferProjectKind(storedPath);
  if (kind === 'remote') {
    return undefined;
  }
  return {
    id: makeProjectId(storedPath),
    storedPath,
    resolvedPath,
    shortPath: formatShortPath(storedPath, homeDir),
    name: inferProjectName(storedPath),
    kind,
  };
}
