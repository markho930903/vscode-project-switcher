import fs from 'node:fs/promises';
import path from 'node:path';
import { parse, type ParseError } from 'jsonc-parser';
import * as vscode from 'vscode';
import type { FocusIntentStore } from '../core/focus.js';
import { isRemotePath, makeProjectId, toStoredPath } from '../core/paths.js';
import type { ProjectStore } from '../core/store.js';
import type { ActiveEntry, ResolvedProject } from '../core/types.js';
import type { ProjectSwitcherConfig } from './config.js';

export function getPrimaryWorkspaceRawUri(): string | undefined {
  const wsFile = vscode.workspace.workspaceFile;
  if (wsFile && wsFile.scheme !== 'untitled') {
    return wsFile.toString();
  }
  const firstFolder = vscode.workspace.workspaceFolders?.[0];
  return firstFolder ? firstFolder.uri.toString() : undefined;
}

export function getActiveWorkspaceEntries(): ActiveEntry[] {
  const entries: ActiveEntry[] = [];
  const wsFile = vscode.workspace.workspaceFile;
  const hasSavedWorkspaceFile = Boolean(wsFile && wsFile.scheme !== 'untitled');

  if (hasSavedWorkspaceFile && wsFile) {
    entries.push({ rawPathOrUri: wsFile.toString(), isPrimary: true });
  }

  const folders = vscode.workspace.workspaceFolders ?? [];
  for (let i = 0; i < folders.length; i++) {
    entries.push({
      rawPathOrUri: folders[i].uri.toString(),
      isPrimary: !hasSavedWorkspaceFile && i === 0,
    });
  }

  return entries;
}

export function toVsCodeUri(project: Pick<ResolvedProject, 'storedPath' | 'resolvedPath'>): vscode.Uri {
  if (isRemotePath(project.storedPath)) {
    return vscode.Uri.parse(project.storedPath);
  }
  return vscode.Uri.file(project.resolvedPath);
}

/**
 * Switches focus to the Explorer view and selects the target directory when possible.
 */
export async function focusDirectoryInExplorer(targetUri?: vscode.Uri): Promise<void> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  let uri = targetUri ?? folders[0]?.uri;

  if (uri && uri.path.toLowerCase().endsWith('.code-workspace')) {
    uri = folders[0]?.uri;
  }

  try {
    await vscode.commands.executeCommand('workbench.view.explorer');
    if (uri) {
      await vscode.commands.executeCommand('revealInExplorer', uri);
    }
  } catch {
    // Explorer or revealInExplorer may be unavailable for disconnected remote URIs
  }
}

async function ensureLocalExists(project: ResolvedProject, store: ProjectStore): Promise<boolean> {
  if (project.kind === 'remote') {
    return true;
  }

  try {
    await fs.access(project.resolvedPath);
    return true;
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== 'ENOENT' && code !== 'ENOTDIR') {
      void vscode.window.showErrorMessage(error instanceof Error ? error.message : String(error));
      return false;
    }
    const removeLabel = vscode.l10n.t('Remove from List');
    const cancelLabel = vscode.l10n.t('Cancel');
    const choice = await vscode.window.showWarningMessage(
      vscode.l10n.t('Project folder does not exist: {0}', project.shortPath),
      removeLabel,
      cancelLabel
    );
    if (choice === removeLabel) {
      await store.removeProject(project.id);
    }
    return false;
  }
}

export async function switchInCurrentWindow(
  project: ResolvedProject,
  store: ProjectStore,
  focusStore?: FocusIntentStore,
  config?: ProjectSwitcherConfig
): Promise<boolean> {
  const foldersCount = vscode.workspace.workspaceFolders?.length ?? 0;
  if (project.isCurrent && foldersCount <= 1) {
    if (config?.autoFocusOnChange !== false) {
      await focusDirectoryInExplorer(toVsCodeUri(project));
    }
    return true;
  }

  if (!(await ensureLocalExists(project, store))) {
    return false;
  }

  // Record before triggering folder reload so previousId is persisted immediately
  await store.recordOpened(project.storedPath);
  if (focusStore && config?.autoFocusOnChange !== false) {
    await focusStore.setIntent({
      projectId: project.id,
      storedPath: project.storedPath,
      action: 'switch',
    });
  }
  const uri = toVsCodeUri(project);
  await vscode.commands.executeCommand('vscode.openFolder', uri, { forceNewWindow: false });
  return true;
}

export async function openInNewWindow(
  project: ResolvedProject,
  store: ProjectStore,
  focusStore?: FocusIntentStore,
  config?: ProjectSwitcherConfig
): Promise<boolean> {
  if (!(await ensureLocalExists(project, store))) {
    return false;
  }

  await store.recordOpened(project.storedPath);
  if (focusStore && config?.autoFocusOnChange !== false) {
    await focusStore.setIntent({
      projectId: project.id,
      storedPath: project.storedPath,
      action: 'newWindow',
    });
  }
  const uri = toVsCodeUri(project);
  await vscode.commands.executeCommand('vscode.openFolder', uri, { forceNewWindow: true });
  return true;
}

export async function openEmptyNewWindow(): Promise<void> {
  await vscode.commands.executeCommand('workbench.action.newWindow');
}

interface WorkspaceFileJson {
  folders?: Array<{ path?: string; uri?: string; name?: string }>;
}

async function resolveFoldersFromWorkspaceFile(
  workspaceFilePath: string
): Promise<Array<{ uri: vscode.Uri; name?: string }>> {
  try {
    const raw = await fs.readFile(workspaceFilePath, 'utf8');
    const errors: ParseError[] = [];
    const parsed = parse(raw.replace(/^\uFEFF/, ''), errors, {
      allowTrailingComma: true,
    }) as WorkspaceFileJson;
    if (errors.length || !Array.isArray(parsed?.folders)) {
      return [];
    }

    const baseDir = path.dirname(workspaceFilePath);
    const resolved: Array<{ uri: vscode.Uri; name?: string }> = [];
    for (const folder of parsed.folders) {
      if (typeof folder.uri === 'string' && folder.uri.trim()) {
        resolved.push({ uri: vscode.Uri.parse(folder.uri.trim()), name: folder.name });
      } else if (typeof folder.path === 'string' && folder.path.trim()) {
        const abs = path.isAbsolute(folder.path)
          ? folder.path
          : path.resolve(baseDir, folder.path);
        resolved.push({ uri: vscode.Uri.file(abs), name: folder.name });
      }
    }
    return resolved;
  } catch {
    return [];
  }
}

export async function resolveWorkspacePrimaryLocalFolder(
  workspaceFilePath: string
): Promise<string | undefined> {
  const folders = await resolveFoldersFromWorkspaceFile(workspaceFilePath);
  const firstLocal = folders.find((f) => f.uri.scheme === 'file');
  return firstLocal ? (firstLocal.uri.fsPath ?? firstLocal.uri.path) : undefined;
}

export async function resolveProjectGitDir(
  project: Pick<ResolvedProject, 'kind' | 'resolvedPath' | 'isCurrent'>
): Promise<string | undefined> {
  if (project.kind === 'folder') {
    return project.resolvedPath;
  }
  if (project.kind === 'workspace') {
    if (project.isCurrent) {
      const firstLocal = vscode.workspace.workspaceFolders?.find((f) => f.uri.scheme === 'file');
      if (firstLocal) {
        return firstLocal.uri.fsPath ?? firstLocal.uri.path;
      }
    }
    return resolveWorkspacePrimaryLocalFolder(project.resolvedPath);
  }
  return undefined;
}

export async function attachToWorkspace(
  project: ResolvedProject,
  store: ProjectStore,
  homeDir: string,
  config?: ProjectSwitcherConfig
): Promise<boolean> {
  if (!(await ensureLocalExists(project, store))) {
    return false;
  }

  const existingIds = new Set(
    (vscode.workspace.workspaceFolders ?? []).map((f) =>
      makeProjectId(toStoredPath(f.uri.toString(), homeDir))
    )
  );

  let foldersToAdd: Array<{ uri: vscode.Uri; name?: string }>;
  if (project.kind === 'workspace') {
    const wsFolders = await resolveFoldersFromWorkspaceFile(project.resolvedPath);
    if (wsFolders.length === 0) {
      void vscode.window.showWarningMessage(
        vscode.l10n.t('Could not find any folders inside workspace file: {0}', project.shortPath)
      );
      return false;
    }
    foldersToAdd = wsFolders;
  } else {
    foldersToAdd = [{ uri: toVsCodeUri(project), name: project.displayName }];
  }

  const nonDuplicate = foldersToAdd.filter((f) => {
    const id = makeProjectId(toStoredPath(f.uri.toString(), homeDir));
    if (existingIds.has(id)) return false;
    existingIds.add(id);
    return true;
  });

  if (nonDuplicate.length === 0) {
    if (config?.autoFocusOnChange !== false && foldersToAdd[0]?.uri) {
      await focusDirectoryInExplorer(foldersToAdd[0].uri);
    } else {
      void vscode.window.showInformationMessage(
        vscode.l10n.t('"{0}" is already in the current workspace.', project.displayName)
      );
    }
    return false;
  }

  const start = vscode.workspace.workspaceFolders?.length ?? 0;
  const updated = vscode.workspace.updateWorkspaceFolders(start, 0, ...nonDuplicate);
  if (updated && config?.autoFocusOnChange !== false && nonDuplicate[0]?.uri) {
    await new Promise((resolve) => setTimeout(resolve, 150));
    await focusDirectoryInExplorer(nonDuplicate[0].uri);
  }
  return updated;
}

export async function detachFromWorkspace(
  project: ResolvedProject,
  homeDir: string
): Promise<boolean> {
  const folders = vscode.workspace.workspaceFolders ?? [];
  if (folders.length <= 1) {
    void vscode.window.showInformationMessage(
      vscode.l10n.t('Cannot detach the only folder in the workspace.')
    );
    return false;
  }

  const index = folders.findIndex(
    (f) => makeProjectId(toStoredPath(f.uri.toString(), homeDir)) === project.id
  );
  if (index === -1) {
    return false;
  }

  return vscode.workspace.updateWorkspaceFolders(index, 1);
}
