import crypto from 'node:crypto';
import * as vscode from 'vscode';
import type { FocusIntentStore } from '../core/focus.js';
import type { GitBranchCache } from '../core/git.js';
import type { ProjectStore } from '../core/store.js';
import { buildPanelState, type SwitcherMode } from '../core/switcherModel.js';
import type { ProjectGroup, ResolvedProject } from '../core/types.js';
import type { ProjectSwitcherConfig } from './config.js';
import {
  attachToWorkspace,
  detachFromWorkspace,
  getActiveWorkspaceEntries,
  getPrimaryWorkspaceRawUri,
  openEmptyNewWindow,
  openInNewWindow,
  switchInCurrentWindow,
} from './switcher.js';
import { buildSwitcherPanelHtml, type PanelI18n } from './switcherPanelHtml.js';

export interface SwitcherPanelCallbacks {
  onAddProject: (opts?: { groupId?: string; fromQuickPick?: boolean }) => Promise<string | undefined>;
  onAddWorkspaceFile: () => Promise<void>;
  onOpenFolderInNewWindow: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onChanged: () => void;
  onRenameAlias: (project: ResolvedProject) => Promise<void>;
  onMoveToGroup: (project: ResolvedProject) => Promise<void>;
  onRevealInOS: (project: ResolvedProject) => Promise<void>;
  onOpenTerminal: (project: ResolvedProject) => Promise<void>;
  onCopyPath: (project: ResolvedProject) => Promise<void>;
  onCreateGroup: () => Promise<void>;
  onRenameGroup: (group: ProjectGroup) => Promise<void>;
  onDeleteGroup: (group: ProjectGroup) => Promise<void>;
  onPruneMissing: () => Promise<void>;
  onExportJson: () => Promise<void>;
  onImportJson: () => Promise<void>;
}

interface IncomingMessage {
  type?: string;
  projectId?: string;
  groupId?: string;
  mode?: SwitcherMode;
}

export class ProjectSwitcherPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private mode: SwitcherMode = 'currentWindow';
  private preferredFocusId: string | undefined;
  private webviewReady = false;
  private branchGeneration = 0;
  private projectIndex = new Map<string, ResolvedProject>();

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly store: ProjectStore,
    private readonly gitCache: GitBranchCache,
    private readonly getConfig: () => ProjectSwitcherConfig,
    private readonly homeDir: string,
    private readonly focusStore: FocusIntentStore,
    private readonly callbacks: SwitcherPanelCallbacks
  ) {}

  show(mode: SwitcherMode, options?: { focusProjectId?: string }): void {
    this.mode = mode;
    this.preferredFocusId = options?.focusProjectId;
    const title = this.getPanelTitle();

    if (this.panel) {
      this.panel.title = title;
      this.panel.reveal(vscode.ViewColumn.Active, false);
      if (this.webviewReady) {
        void this.postState({ focusSearch: true, preferredFocusId: this.preferredFocusId });
      }
      return;
    }

    const webviewRoot = vscode.Uri.joinPath(this.extensionUri, 'dist', 'webview');
    const panel = vscode.window.createWebviewPanel(
      'projectSwitcher.panel',
      title,
      { viewColumn: vscode.ViewColumn.Active, preserveFocus: false },
      {
        enableScripts: true,
        retainContextWhenHidden: false,
        localResourceRoots: [webviewRoot],
      }
    );

    panel.iconPath = vscode.Uri.joinPath(this.extensionUri, 'resources', 'marketplace-icon.png');
    const nonce = crypto.randomBytes(16).toString('base64');
    panel.webview.html = buildSwitcherPanelHtml({
      nonce,
      scriptUri: panel.webview.asWebviewUri(vscode.Uri.joinPath(webviewRoot, 'switcherPanelClient.js')).toString(),
      i18n: this.buildPanelI18n(),
      platform: process.platform,
    });

    this.panel = panel;
    this.webviewReady = false;

    panel.webview.onDidReceiveMessage((raw) => {
      if (raw && typeof raw === 'object') {
        void this.handleMessage(raw as IncomingMessage);
      }
    });

    panel.onDidDispose(() => {
      if (this.panel === panel) {
        this.panel = undefined;
        this.webviewReady = false;
        this.branchGeneration++;
      }
    });
  }

  refreshIfOpen(): void {
    if (!this.panel?.visible || !this.webviewReady) {
      return;
    }
    void this.postState();
  }

  private getPanelTitle(): string {
    return this.mode === 'newWindow'
      ? vscode.l10n.t('Open Project in New Window')
      : vscode.l10n.t('Switch Project');
  }

  private async postState(opts?: {
    focusSearch?: boolean;
    preferredFocusId?: string;
  }): Promise<void> {
    const panel = this.panel;
    if (!panel) {
      return;
    }

    const generation = ++this.branchGeneration;
    this.store.reloadFromAdapters();
    const cfg = this.getConfig();
    const snapshot = this.store.getSnapshot(getActiveWorkspaceEntries());
    const groups = this.store.getGroups();
    const previousProject = this.store.getPreviousProject(getPrimaryWorkspaceRawUri(), snapshot);

    this.projectIndex.clear();
    const cachedBranches = new Map<string, string>();
    const uncachedFolders = new Map<string, string>();

    const allResolved = [...snapshot.current, ...snapshot.allFlatRecent];
    for (const project of allResolved) {
      if (this.projectIndex.has(project.id)) continue;
      this.projectIndex.set(project.id, project);
      if (cfg.showGitBranch && project.kind === 'folder') {
        const cached = this.gitCache.peekBranch(project.resolvedPath);
        if (cached) {
          cachedBranches.set(project.id, cached);
        }
        if (!this.gitCache.hasFresh(project.resolvedPath)) {
          uncachedFolders.set(project.id, project.resolvedPath);
        }
      }
    }

    const state = buildPanelState(
      snapshot,
      groups,
      cachedBranches,
      {
        current: vscode.l10n.t('Current & Attached'),
        pinned: vscode.l10n.t('Pinned'),
        recent: vscode.l10n.t('Recent'),
        discovered: vscode.l10n.t('Discovered'),
      },
      {
        mode: this.mode,
        platform: process.platform,
        showGitBranch: cfg.showGitBranch,
        previousProjectId: previousProject?.id,
      }
    );

    const preferredFocusId = opts?.preferredFocusId ?? this.preferredFocusId;
    this.preferredFocusId = undefined;

    const delivered = await panel.webview.postMessage({
      type: 'state',
      state,
      focusSearch: Boolean(opts?.focusSearch),
      preferredFocusId,
    });

    if (delivered && generation === this.branchGeneration && uncachedFolders.size > 0) {
      const entries = Array.from(uncachedFolders.entries());
      const resolvedEntries = await Promise.all(
        entries.map(async ([id, dirPath]) => [id, await this.gitCache.getBranch(dirPath)] as const)
      );

      if (generation !== this.branchGeneration || this.panel !== panel || !this.webviewReady) {
        return;
      }

      const branches: Record<string, string> = {};
      let hasAny = false;
      for (const [id, branch] of resolvedEntries) {
        if (branch) {
          branches[id] = branch;
          hasAny = true;
        }
      }

      if (hasAny) {
        await panel.webview.postMessage({
          type: 'branchesUpdated',
          branches,
        });
      }
    }
  }

  private async handleMessage(msg: IncomingMessage): Promise<void> {
    switch (msg.type) {
      case 'ready': {
        this.webviewReady = true;
        await this.postState({ focusSearch: true, preferredFocusId: this.preferredFocusId });
        return;
      }
      case 'close': {
        this.panel?.dispose();
        return;
      }
      case 'setMode': {
        if (msg.mode === 'currentWindow' || msg.mode === 'newWindow') {
          this.mode = msg.mode;
          if (this.panel) {
            this.panel.title = this.getPanelTitle();
          }
        }
        return;
      }
      case 'refresh': {
        await this.panel?.webview.postMessage({ type: 'busy', busy: true });
        try {
          await this.callbacks.onRefresh();
          await this.postState();
        } finally {
          await this.panel?.webview.postMessage({ type: 'busy', busy: false });
        }
        return;
      }
      case 'addProject': {
        const addedId = await this.callbacks.onAddProject({ fromQuickPick: true });
        if (addedId) {
          this.preferredFocusId = addedId;
          await this.postState({ focusSearch: true, preferredFocusId: addedId });
        }
        return;
      }
      case 'addProjectToGroup': {
        if (!msg.groupId) {
          return;
        }
        const addedId = await this.callbacks.onAddProject({
          groupId: msg.groupId,
          fromQuickPick: true,
        });
        if (addedId) {
          this.preferredFocusId = addedId;
          await this.postState({ focusSearch: true, preferredFocusId: addedId });
        }
        return;
      }
      case 'addWorkspaceFile': {
        await this.callbacks.onAddWorkspaceFile();
        await this.postState();
        return;
      }
      case 'openFolderInNewWindow': {
        this.panel?.dispose();
        await this.callbacks.onOpenFolderInNewWindow();
        return;
      }
      case 'openEmptyNewWindow': {
        this.panel?.dispose();
        await openEmptyNewWindow();
        return;
      }
      case 'createGroup': {
        await this.callbacks.onCreateGroup();
        await this.postState();
        return;
      }
      case 'renameGroup': {
        if (!msg.groupId) {
          return;
        }
        const group = this.store.getGroups().find((g) => g.id === msg.groupId);
        if (group) {
          await this.callbacks.onRenameGroup(group);
          await this.postState();
        }
        return;
      }
      case 'deleteGroup': {
        if (!msg.groupId) {
          return;
        }
        const group = this.store.getGroups().find((g) => g.id === msg.groupId);
        if (group) {
          await this.callbacks.onDeleteGroup(group);
          await this.postState();
        }
        return;
      }
      case 'pruneMissing': {
        await this.callbacks.onPruneMissing();
        await this.postState();
        return;
      }
      case 'exportJson': {
        await this.callbacks.onExportJson();
        return;
      }
      case 'importJson': {
        await this.callbacks.onImportJson();
        await this.postState();
        return;
      }
      default:
        break;
    }

    const project = msg.projectId ? this.projectIndex.get(msg.projectId) : undefined;
    if (!project) {
      return;
    }

    const cfg = this.getConfig();
    switch (msg.type) {
      case 'switchCurrent': {
        this.panel?.dispose();
        await switchInCurrentWindow(project, this.store, this.focusStore, cfg);
        this.callbacks.onChanged();
        return;
      }
      case 'openNewWindow': {
        this.panel?.dispose();
        await openInNewWindow(project, this.store, this.focusStore, cfg);
        return;
      }
      case 'attach': {
        await attachToWorkspace(project, this.store, this.homeDir, cfg);
        this.callbacks.onChanged();
        await this.postState({ preferredFocusId: project.id });
        return;
      }
      case 'detach': {
        await detachFromWorkspace(project, this.homeDir);
        this.callbacks.onChanged();
        await this.postState({ preferredFocusId: project.id });
        return;
      }
      case 'togglePin': {
        await this.store.togglePin(project.id, project);
        this.callbacks.onChanged();
        await this.postState({ preferredFocusId: project.id });
        return;
      }
      case 'removeProject': {
        await this.store.removeProject(project.id);
        this.callbacks.onChanged();
        await this.postState();
        return;
      }
      case 'renameAlias': {
        await this.callbacks.onRenameAlias(project);
        await this.postState({ preferredFocusId: project.id });
        return;
      }
      case 'moveToGroup': {
        await this.callbacks.onMoveToGroup(project);
        await this.postState({ preferredFocusId: project.id });
        return;
      }
      case 'revealInOS': {
        await this.callbacks.onRevealInOS(project);
        return;
      }
      case 'openTerminal': {
        await this.callbacks.onOpenTerminal(project);
        return;
      }
      case 'copyPath': {
        await this.callbacks.onCopyPath(project);
        return;
      }
      default:
        return;
    }
  }

  private buildPanelI18n(): PanelI18n {
    return {
      title: vscode.l10n.t('Switch Project'),
      searchPlaceholder: vscode.l10n.t('Search by project name, group, branch, or path...'),
      clearSearch: vscode.l10n.t('Clear search'),
      thisWindow: vscode.l10n.t('This Window'),
      newWindow: vscode.l10n.t('New Window'),
      addProject: vscode.l10n.t('Add Project'),
      refresh: vscode.l10n.t('Refresh Projects'),
      allProjects: vscode.l10n.t('All Projects'),
      currentAndAttached: vscode.l10n.t('Current & Attached'),
      pinned: vscode.l10n.t('Pinned'),
      recent: vscode.l10n.t('Recent'),
      discovered: vscode.l10n.t('Discovered'),
      groups: vscode.l10n.t('Groups'),
      ungrouped: vscode.l10n.t('Ungrouped'),
      newGroup: vscode.l10n.t('New Group'),
      renameGroup: vscode.l10n.t('Rename Group'),
      deleteGroup: vscode.l10n.t('Delete Group'),
      addProjectToGroup: vscode.l10n.t('Add Project to Group'),
      openFolderInNewWindow: vscode.l10n.t('Open Folder in New Window...'),
      openEmptyNewWindow: vscode.l10n.t('Open Empty New Window'),
      addWorkspaceFile: vscode.l10n.t('Add Workspace File...'),
      pruneMissing: vscode.l10n.t('Prune Missing'),
      importJson: vscode.l10n.t('Import JSON'),
      exportJson: vscode.l10n.t('Export JSON'),
      sortRecent: vscode.l10n.t('Recent'),
      sortName: vscode.l10n.t('Name'),
      collapseAll: vscode.l10n.t('Collapse All'),
      expandAll: vscode.l10n.t('Expand All'),
      noOpenProject: vscode.l10n.t('No open project'),
      noOpenProjectHint: vscode.l10n.t('Choose a project from the list to open'),
      active: vscode.l10n.t('Active'),
      attached: vscode.l10n.t('Attached'),
      switchInCurrentWindow: vscode.l10n.t('Switch in Current Window'),
      openInNewWindow: vscode.l10n.t('Open in New Window'),
      attach: vscode.l10n.t('Attach to Current Workspace'),
      detach: vscode.l10n.t('Detach from Workspace'),
      pin: vscode.l10n.t('Pin Project'),
      unpin: vscode.l10n.t('Unpin Project'),
      moveToGroup: vscode.l10n.t('Move to Group...'),
      setAlias: vscode.l10n.t('Set Alias...'),
      openTerminal: vscode.l10n.t('Open in Integrated Terminal'),
      revealInOS: vscode.l10n.t('Reveal in File Explorer / Finder'),
      copyPath: vscode.l10n.t('Copy Project Path'),
      removeFromList: vscode.l10n.t('Remove from List'),
      moreActionsFor: vscode.l10n.t('Actions for {0}'),
      emptyTitle: vscode.l10n.t('No projects yet'),
      emptyHint: vscode.l10n.t('Add a project folder or configure scanRoots in settings.'),
      noMatchesTitle: vscode.l10n.t('No matching projects'),
      noMatchesHint: vscode.l10n.t('Try another search term or switch the category filter.'),
      resetFilters: vscode.l10n.t('Reset Filters'),
      projectsCount: vscode.l10n.t('{0} projects'),
      matchCount: vscode.l10n.t('{0} matched'),
      justNow: vscode.l10n.t('Just now'),
      minutesAgo: vscode.l10n.t('{0}m ago'),
      hoursAgo: vscode.l10n.t('{0}h ago'),
      daysAgo: vscode.l10n.t('{0}d ago'),
      navHint: vscode.l10n.t('Navigate'),
      openHint: vscode.l10n.t('Open'),
      oppositeHint: vscode.l10n.t('Opposite Window'),
      attachHint: vscode.l10n.t('Attach'),
      closeHint: vscode.l10n.t('Close'),
    };
  }

  dispose(): void {
    this.panel?.dispose();
    this.panel = undefined;
  }
}
