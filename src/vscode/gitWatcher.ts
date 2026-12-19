import path from 'node:path';
import * as vscode from 'vscode';
import { type GitBranchCache, resolveGitHeadPath } from '../core/git.js';
import type { ProjectSwitcherConfig } from './config.js';

/**
 * Watches the active local workspace folder's `.git/HEAD` (including worktree
 * `gitdir:` targets) and invalidates cached branch state on branch switches.
 */
export class ActiveGitHeadWatcher implements vscode.Disposable {
  private watcher: vscode.FileSystemWatcher | undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private generation = 0;

  constructor(
    private readonly gitCache: GitBranchCache,
    private readonly getConfig: () => ProjectSwitcherConfig,
    private readonly onBranchChanged: () => void
  ) {}

  async syncToWorkspace(): Promise<void> {
    const generation = ++this.generation;
    this.clearWatcher();

    if (!this.getConfig().showGitBranch) {
      return;
    }

    const firstLocal = vscode.workspace.workspaceFolders?.find((f) => f.uri.scheme === 'file');
    if (!firstLocal) {
      return;
    }

    const dirPath = firstLocal.uri.fsPath ?? firstLocal.uri.path;
    if (!dirPath) {
      return;
    }

    const headPath = await resolveGitHeadPath(dirPath);
    if (generation !== this.generation || !headPath) {
      return;
    }

    const pattern = new vscode.RelativePattern(
      vscode.Uri.file(path.dirname(headPath)),
      path.basename(headPath)
    );
    const watcher = vscode.workspace.createFileSystemWatcher(pattern);
    const triggerRefresh = () => {
      if (this.timer) {
        clearTimeout(this.timer);
      }
      this.timer = setTimeout(() => {
        this.timer = undefined;
        if (generation !== this.generation) {
          return;
        }
        this.gitCache.invalidate(dirPath);
        this.onBranchChanged();
      }, 150);
    };

    watcher.onDidChange(triggerRefresh);
    watcher.onDidCreate(triggerRefresh);
    watcher.onDidDelete(triggerRefresh);
    this.watcher = watcher;
  }

  private clearWatcher(): void {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
    this.watcher?.dispose();
    this.watcher = undefined;
  }

  dispose(): void {
    this.generation++;
    this.clearWatcher();
  }
}
