import crypto from 'node:crypto';
import * as vscode from 'vscode';
import type { FocusIntentStore } from '../core/focus.js';
import type { GitBranchCache } from '../core/git.js';
import { PathExistenceCache, resolveLocalProjectCandidate } from '../core/localCheck.js';
import type { ProjectStore } from '../core/store.js';
import {
  buildPanelState,
  computeProjectAvatar,
  type PanelProjectItem,
  type SwitcherMode,
} from '../core/switcherModel.js';
import type { ProjectGroup, ResolvedProject } from '../core/types.js';
import type { ProjectSwitcherConfig } from './config.js';
import {
  attachToWorkspace,
  detachFromWorkspace,
  getActiveWorkspaceEntries,
  getPrimaryWorkspaceRawUri,
  openEmptyNewWindow,
  openInNewWindow,
  resolveProjectGitDir,
  switchInCurrentWindow,
} from './switcher.js';
import { buildSwitcherPanelHtml, type PanelI18n } from './switcherPanelHtml.js';

export interface SwitcherPanelCallbacks {
  onAddProject: (opts?: { groupId?: string; fromQuickPick?: boolean }) => Promise<string | undefined>;
  onAddWorkspaceFile: () => Promise<void>;
  onOpenFolderInCurrentWindow: () => Promise<void>;
  onOpenFolderInNewWindow: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onChanged: () => void;
  onRenameAlias: (project: ResolvedProject) => Promise<void>;
  onMoveProjectsToGroup: (projects: ResolvedProject[]) => Promise<void>;
  onRemoveProjects: (projects: ResolvedProject[]) => Promise<void>;
  onRevealInOS: (project: ResolvedProject) => Promise<void>;
  onOpenTerminal: (project: ResolvedProject) => Promise<void>;
  onCopyPath: (project: ResolvedProject) => Promise<void>;
  onCreateGroup: () => Promise<void>;
  onRenameGroup: (group: ProjectGroup) => Promise<void>;
  onDeleteGroup: (group: ProjectGroup) => Promise<void>;
  onManageScanRoots: () => Promise<void>;
  onRestoreHiddenDiscovered: () => Promise<void>;
  onPruneMissing: () => Promise<void>;
  onExportJson: () => Promise<void>;
  onImportJson: () => Promise<void>;
}

interface IncomingMessage {
  type?: string;
  query?: string;
  projectId?: string;
  projectIds?: string[];
  groupId?: string;
  sourceGroupId?: string;
  targetGroupId?: string;
  pinned?: boolean;
  mode?: SwitcherMode;
}

export class ProjectSwitcherPanel implements vscode.Disposable {
  private panel: vscode.WebviewPanel | undefined;
  private mode: SwitcherMode = 'currentWindow';
  private preferredFocusId: string | undefined;
  private webviewReady = false;
  private branchGeneration = 0;
  private pathCheckGeneration = 0;
  private projectIndex = new Map<string, ResolvedProject>();
  private directPathCandidate: ResolvedProject | undefined;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly store: ProjectStore,
    private readonly gitCache: GitBranchCache,
    private readonly existenceCache: PathExistenceCache,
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
      styleUri: panel.webview.asWebviewUri(vscode.Uri.joinPath(webviewRoot, 'switcherPanel.css')).toString(),
      cspSource: panel.webview.cspSource,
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
    const uncachedProjects = new Map<string, ResolvedProject>();
    const missingProjectIds = new Set<string>();
    const uncheckedLocalProjects = new Map<string, ResolvedProject>();

    const allResolved = [...snapshot.current, ...snapshot.allFlatRecent];
    for (const project of allResolved) {
      if (this.projectIndex.has(project.id)) continue;
      this.projectIndex.set(project.id, project);
      if (project.kind !== 'remote') {
        const exists = this.existenceCache.peek(project.resolvedPath);
        if (exists === false) {
          missingProjectIds.add(project.id);
        } else if (!this.existenceCache.hasFresh(project.resolvedPath)) {
          uncheckedLocalProjects.set(project.id, project);
        }
      }
      if (cfg.showGitBranch && (project.kind === 'folder' || project.kind === 'workspace')) {
        if (project.kind === 'folder') {
          const cached = this.gitCache.peekBranch(project.resolvedPath);
          if (cached) {
            cachedBranches.set(project.id, cached);
          }
          if (!this.gitCache.hasFresh(project.resolvedPath)) {
            uncachedProjects.set(project.id, project);
          }
        } else {
          uncachedProjects.set(project.id, project);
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
        hiddenDiscoveredCount: this.store.getHiddenDiscoveredCount(),
        scanRootsCount: cfg.scanRoots.length,
        missingProjectIds,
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

    if (delivered && generation === this.branchGeneration && uncheckedLocalProjects.size > 0) {
      void Promise.all(
        Array.from(uncheckedLocalProjects.entries()).map(async ([id, project]) => {
          const exists = await this.existenceCache.check(project.resolvedPath);
          return [id, exists] as const;
        })
      ).then(async (results) => {
        if (generation !== this.branchGeneration || this.panel !== panel || !this.webviewReady) {
          return;
        }
        const nextMissing = new Set(missingProjectIds);
        let changed = false;
        for (const [id, exists] of results) {
          if (exists === false && !nextMissing.has(id)) {
            nextMissing.add(id);
            changed = true;
          } else if (exists === true && nextMissing.delete(id)) {
            changed = true;
          }
        }
        if (changed) {
          await panel.webview.postMessage({
            type: 'existenceUpdated',
            missingIds: Array.from(nextMissing),
          });
        }
      });
    }

    if (delivered && generation === this.branchGeneration && uncachedProjects.size > 0) {
      const entries = Array.from(uncachedProjects.entries());
      const resolvedEntries = await Promise.all(
        entries.map(async ([id, project]) => {
          const gitDir =
            project.kind === 'folder'
              ? project.resolvedPath
              : await resolveProjectGitDir(project);
          const branch = gitDir ? await this.gitCache.getBranch(gitDir) : undefined;
          return [id, branch] as const;
        })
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
      case 'checkLocalPath': {
        const query = typeof msg.query === 'string' ? msg.query.trim() : '';
        const gen = ++this.pathCheckGeneration;
        const candidate = query ? await resolveLocalProjectCandidate(query, this.homeDir) : undefined;
        if (gen !== this.pathCheckGeneration || !this.panel || !this.webviewReady) {
          return;
        }
        this.directPathCandidate = candidate;
        const panelCandidate: PanelProjectItem | null = candidate
          ? {
              id: candidate.id,
              name: candidate.name,
              displayName: candidate.displayName,
              shortPath: candidate.shortPath,
              resolvedPath: candidate.resolvedPath,
              kind: candidate.kind,
              pinned: false,
              source: candidate.source,
              isCurrent: false,
              isAttached: false,
              avatar: computeProjectAvatar(candidate.id, candidate.displayName),
            }
          : null;
        await this.panel.webview.postMessage({
          type: 'localPathResolved',
          query,
          candidate: panelCandidate,
        });
        return;
      }
      case 'openFolderInCurrentWindow': {
        this.panel?.dispose();
        await this.callbacks.onOpenFolderInCurrentWindow();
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
      case 'reorderGroup': {
        if (!msg.sourceGroupId || !msg.targetGroupId) {
          return;
        }
        if (await this.store.reorderGroup(msg.sourceGroupId, msg.targetGroupId)) {
          this.callbacks.onChanged();
          await this.postState();
        }
        return;
      }
      case 'assignProjectsToGroup': {
        const projects = this.resolveProjectsFromIds(msg.projectIds);
        if (!projects.length) {
          return;
        }
        await this.store.updateProjects(projects, { groupId: msg.groupId || undefined });
        this.callbacks.onChanged();
        await this.postState();
        return;
      }
      case 'batchPin': {
        const projects = this.resolveProjectsFromIds(msg.projectIds);
        if (!projects.length) {
          return;
        }
        await this.store.updateProjects(projects, { pinned: Boolean(msg.pinned) });
        this.callbacks.onChanged();
        await this.postState();
        return;
      }
      case 'batchMoveToGroup': {
        const projects = this.resolveProjectsFromIds(msg.projectIds);
        if (!projects.length) {
          return;
        }
        await this.callbacks.onMoveProjectsToGroup(projects);
        await this.postState();
        return;
      }
      case 'batchRemove': {
        const projects = this.resolveProjectsFromIds(msg.projectIds);
        if (!projects.length) {
          return;
        }
        await this.callbacks.onRemoveProjects(projects);
        await this.postState();
        return;
      }
      case 'manageScanRoots': {
        await this.callbacks.onManageScanRoots();
        await this.postState();
        return;
      }
      case 'restoreHidden': {
        await this.callbacks.onRestoreHiddenDiscovered();
        await this.postState();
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

    const project = msg.projectId
      ? (this.projectIndex.get(msg.projectId) ??
        (this.directPathCandidate?.id === msg.projectId ? this.directPathCandidate : undefined))
      : undefined;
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
        await this.callbacks.onRemoveProjects([project]);
        await this.postState();
        return;
      }
      case 'renameAlias': {
        await this.callbacks.onRenameAlias(project);
        await this.postState({ preferredFocusId: project.id });
        return;
      }
      case 'moveToGroup': {
        await this.callbacks.onMoveProjectsToGroup([project]);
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

  private resolveProjectsFromIds(ids: unknown): ResolvedProject[] {
    if (!Array.isArray(ids)) {
      return [];
    }
    const seen = new Set<string>();
    const result: ResolvedProject[] = [];
    for (const rawId of ids) {
      if (typeof rawId !== 'string' || seen.has(rawId)) {
        continue;
      }
      const project = this.projectIndex.get(rawId);
      if (project) {
        seen.add(rawId);
        result.push(project);
      }
    }
    return result;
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
      manageScanRoots: vscode.l10n.t('Manage Scan Folders...'),
      restoreHidden: vscode.l10n.t('Restore Hidden'),
      openFolderInCurrentWindow: vscode.l10n.t('Open Folder in Current Window...'),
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
      missing: vscode.l10n.t('Missing'),
      missingProjectsBanner: vscode.l10n.t('{0} project path(s) not found on disk'),
      openLocalPath: vscode.l10n.t('Open Local Path'),
      directPathHint: vscode.l10n.t('Direct local path · Recorded in Recent'),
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
      selectProject: vscode.l10n.t('Select {0}'),
      selectAll: vscode.l10n.t('Select All'),
      clearSelection: vscode.l10n.t('Clear Selection'),
      selectedCount: vscode.l10n.t('{0} selected'),
      batchPin: vscode.l10n.t('Pin'),
      batchUnpin: vscode.l10n.t('Unpin'),
      batchMoveToGroup: vscode.l10n.t('Move'),
      batchRemove: vscode.l10n.t('Remove'),
      dragToGroupHint: vscode.l10n.t('Drag onto a sidebar group to organize'),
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
      toggleModeHint: vscode.l10n.t('Toggle Mode'),
      closeHint: vscode.l10n.t('Close'),
    };
  }

  dispose(): void {
    this.panel?.dispose();
    this.panel = undefined;
  }
}
