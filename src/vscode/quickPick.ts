import * as vscode from 'vscode';
import type { FocusIntentStore } from '../core/focus.js';
import type { GitBranchCache } from '../core/git.js';
import { PathExistenceCache, resolveLocalProjectCandidate } from '../core/localCheck.js';
import { looksLikeLocalPathInput } from '../core/paths.js';
import type { ProjectStore } from '../core/store.js';
import {
  collectSnapshotProjects,
  getRelativeTimeToken,
  matchesScope,
  matchText,
  type SwitcherScope,
} from '../core/switcherModel.js';
import type { ProjectSnapshot, ResolvedProject } from '../core/types.js';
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

export type QuickPickMode = 'currentWindow' | 'newWindow';

export const QUICK_PICK_CONTEXT_KEY = 'projectSwitcher.quickPickOpen';

interface ActiveQuickPickSession {
  openAlternate: () => Promise<void>;
  toggleAttach: () => Promise<void>;
  toggleMode: () => void;
  setMode: (nextMode: QuickPickMode) => void;
  dispose: () => void;
}

let activeQuickPickSession: ActiveQuickPickSession | undefined;

function setQuickPickContext(open: boolean): void {
  void vscode.commands?.executeCommand?.('setContext', QUICK_PICK_CONTEXT_KEY, open);
}

/**
 * Opens the currently highlighted QuickPick project in the opposite window
 * of the active QuickPick mode (new window in switch mode, or current window
 * in new-window mode).
 */
export async function triggerQuickPickAlternateOpen(): Promise<void> {
  await activeQuickPickSession?.openAlternate();
}

/**
 * Attaches or detaches the currently highlighted QuickPick project in the
 * current workspace.
 */
export async function triggerQuickPickToggleAttach(): Promise<void> {
  await activeQuickPickSession?.toggleAttach();
}

/**
 * Toggles the window mode of an open QuickPick session in place.
 * Returns false if no QuickPick session is currently active.
 */
export function toggleActiveQuickPickMode(): boolean {
  if (!activeQuickPickSession) {
    return false;
  }
  activeQuickPickSession.toggleMode();
  return true;
}

/**
 * Switches an open QuickPick session to the given window mode in place.
 * Returns false if no QuickPick session is currently active.
 */
export function setActiveQuickPickMode(nextMode: QuickPickMode): boolean {
  if (!activeQuickPickSession) {
    return false;
  }
  activeQuickPickSession.setMode(nextMode);
  return true;
}

/**
 * Disposes any active QuickPick session and resets its VS Code context key.
 */
export function disposeActiveQuickPickSession(): void {
  activeQuickPickSession?.dispose();
}

type QuickPickView = 'projects' | 'scopes' | 'projectActions';

type HeaderOrItemAction =
  | 'clearScope'
  | 'filterScope'
  | 'toggleMode'
  | 'openLocalFolder'
  | 'openFullPanel'
  | 'addProject'
  | 'refresh'
  | 'openNewWindow'
  | 'openCurrentWindow'
  | 'attach'
  | 'detach'
  | 'pin'
  | 'moreActions';

type QuickActionKind =
  | 'openScopes'
  | 'resetScope'
  | 'openFullPanel'
  | 'manageScanRoots'
  | 'openFolderCurrentWindow'
  | 'openFolderNewWindow'
  | 'addProject'
  | 'openEmptyNewWindow'
  | 'createGroup';

type ProjectMenuActionKind =
  | 'switchCurrent'
  | 'openNewWindow'
  | 'attach'
  | 'detach'
  | 'togglePin'
  | 'moveToGroup'
  | 'renameAlias'
  | 'openTerminal'
  | 'revealInOS'
  | 'copyPath'
  | 'remove';

interface TaggedButton extends vscode.QuickInputButton {
  action: HeaderOrItemAction;
}

interface ProjectQuickPickItem extends vscode.QuickPickItem {
  project?: ResolvedProject;
  isDirectPath?: boolean;
  quickAction?: QuickActionKind;
  scopeChoice?: SwitcherScope;
  projectMenuAction?: ProjectMenuActionKind;
}

export interface QuickPickCallbacks {
  onAddProject: (fromQuickPick?: boolean) => Promise<string | undefined>;
  onOpenFolderInCurrentWindow?: () => Promise<void>;
  onOpenFolderInNewWindow: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onChanged: () => void;
  onOpenFullPanel: (mode: QuickPickMode) => void;
  onRenameAlias: (project: ResolvedProject) => Promise<void>;
  onMoveToGroup: (project: ResolvedProject) => Promise<void>;
  onRemoveProject?: (project: ResolvedProject) => Promise<void>;
  onRevealInOS: (project: ResolvedProject) => Promise<void>;
  onOpenTerminal: (project: ResolvedProject) => Promise<void>;
  onCopyPath: (project: ResolvedProject) => Promise<void>;
  onCreateGroup: () => Promise<void>;
  onManageScanRoots: () => Promise<void>;
}

export interface QuickPickOptions {
  mode?: QuickPickMode;
  focusProjectId?: string;
  focusStore?: FocusIntentStore;
  initialScope?: SwitcherScope;
  existenceCache?: PathExistenceCache;
}

function getQuickPickIcon(project: ResolvedProject): string {
  if (project.isCurrent) {
    return '$(folder-active)';
  }
  if (project.isAttached || project.kind === 'workspace') {
    return '$(root-folder)';
  }
  if (project.pinned) {
    return '$(pinned)';
  }
  if (project.kind === 'remote') {
    return '$(remote)';
  }
  return '$(folder)';
}

function formatRelativeTime(timestamp: number | undefined): string | undefined {
  const token = getRelativeTimeToken(timestamp);
  if (!token) {
    return undefined;
  }
  if (token.kind === 'justNow') {
    return vscode.l10n.t('Just now');
  }
  if (token.kind === 'minutes') {
    return vscode.l10n.t('{0}m ago', token.value);
  }
  if (token.kind === 'hours') {
    return vscode.l10n.t('{0}h ago', token.value);
  }
  return vscode.l10n.t('{0}d ago', token.value);
}

function getScopeLabel(scope: SwitcherScope, store: ProjectStore): string {
  if (scope === 'all') {
    return vscode.l10n.t('All Projects');
  }
  if (scope === 'current') {
    return vscode.l10n.t('Current & Attached');
  }
  if (scope === 'pinned') {
    return vscode.l10n.t('Pinned');
  }
  if (scope === 'recent') {
    return vscode.l10n.t('Recent');
  }
  if (scope === 'discovered') {
    return vscode.l10n.t('Discovered');
  }
  if (scope === 'ungrouped') {
    return vscode.l10n.t('Ungrouped');
  }
  if (scope.startsWith('group:')) {
    const groupId = scope.slice('group:'.length);
    const group = store.getGroups().find((g) => g.id === groupId);
    if (group) {
      return group.name;
    }
  }
  return vscode.l10n.t('All Projects');
}

export async function showProjectQuickPick(
  store: ProjectStore,
  gitCache: GitBranchCache,
  config: ProjectSwitcherConfig,
  homeDir: string,
  callbacks: QuickPickCallbacks,
  options: QuickPickOptions = {}
): Promise<void> {
  store.reloadFromAdapters();

  let mode: QuickPickMode = options.mode ?? 'currentWindow';
  let view: QuickPickView = 'projects';
  let activeScope: SwitcherScope = options.initialScope ?? 'all';
  let actionProjectId: string | undefined;
  let directPathCandidate: ResolvedProject | undefined;
  let showingNoMatchFallback = false;
  let lastProjectItems: ProjectQuickPickItem[] = [];
  let pathLookupGeneration = 0;
  let disposed = false;
  const existenceCache = options.existenceCache ?? new PathExistenceCache();

  const qp = vscode.window.createQuickPick<ProjectQuickPickItem>();
  qp.matchOnDescription = true;
  qp.matchOnDetail = true;

  const clearScopeButton: TaggedButton = {
    action: 'clearScope',
    iconPath: new vscode.ThemeIcon('clear-all'),
    tooltip: vscode.l10n.t('Show All Projects'),
  };
  const filterScopeButton: TaggedButton = {
    action: 'filterScope',
    iconPath: new vscode.ThemeIcon('filter'),
    tooltip: vscode.l10n.t('Filter by Category or Group'),
  };
  const openFullPanelButton: TaggedButton = {
    action: 'openFullPanel',
    iconPath: new vscode.ThemeIcon('layout-panel'),
    tooltip: vscode.l10n.t('Open Full IDEA Manager Panel'),
  };
  const addButton: TaggedButton = {
    action: 'addProject',
    iconPath: new vscode.ThemeIcon('new-folder'),
    tooltip: vscode.l10n.t('Add Project Folder'),
  };
  const refreshButton: TaggedButton = {
    action: 'refresh',
    iconPath: new vscode.ThemeIcon('refresh'),
    tooltip: vscode.l10n.t('Refresh Projects'),
  };

  const branchByProjectId = new Map<string, string>();
  const resolvedGitDirByProjectId = new Map<string, string>();
  const missingByProjectId = new Map<string, boolean>();

  const resolveProjectById = (projectId: string | undefined): ResolvedProject | undefined => {
    if (!projectId) {
      return undefined;
    }
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    return collectSnapshotProjects(snapshot).find((p) => p.id === projectId);
  };

  const updateProjectsHeader = (hasProjects: boolean) => {
    const toggleModeButton: TaggedButton =
      mode === 'newWindow'
        ? {
            action: 'toggleMode',
            iconPath: new vscode.ThemeIcon('window'),
            tooltip: vscode.l10n.t('Switch to Current Window Mode'),
          }
        : {
            action: 'toggleMode',
            iconPath: new vscode.ThemeIcon('empty-window'),
            tooltip: vscode.l10n.t('Switch to New Window Mode'),
          };
    const openLocalFolderButton: TaggedButton = {
      action: 'openLocalFolder',
      iconPath: new vscode.ThemeIcon('folder-opened'),
      tooltip:
        mode === 'newWindow'
          ? vscode.l10n.t('Open Folder in New Window...')
          : vscode.l10n.t('Open Folder in Current Window...'),
    };

    const baseTitle =
      mode === 'newWindow'
        ? vscode.l10n.t('Open Project in New Window')
        : `${vscode.l10n.t('Switch Project')} · ${vscode.l10n.t('This Window')}`;

    qp.title =
      activeScope === 'all'
        ? baseTitle
        : `${baseTitle} · ${getScopeLabel(activeScope, store)}`;

    if (!hasProjects) {
      qp.placeholder =
        activeScope === 'all'
          ? vscode.l10n.t('No projects found. Paste a local path, open a folder, or configure scanRoots.')
          : vscode.l10n.t('No projects in "{0}". Clear filter or pick another category.', getScopeLabel(activeScope, store));
    } else {
      const modKey = process.platform === 'darwin' ? 'Cmd' : 'Ctrl';
      qp.placeholder =
        mode === 'newWindow'
          ? vscode.l10n.t('Search or paste path (Enter: New Window · {0}+Enter: This Window · Alt+Enter: Attach)', modKey)
          : vscode.l10n.t('Search or paste path (Enter: This Window · {0}+Enter: New Window · Alt+Enter: Attach)', modKey);
    }

    qp.buttons = [
      ...(activeScope === 'all' ? [] : [clearScopeButton]),
      filterScopeButton,
      toggleModeButton,
      openLocalFolderButton,
      openFullPanelButton,
      addButton,
      refreshButton,
    ];
  };

  const buildDirectPathRow = (candidate: ResolvedProject): ProjectQuickPickItem => {
    const labelText =
      mode === 'newWindow'
        ? vscode.l10n.t('Open "{0}" in New Window', candidate.displayName)
        : vscode.l10n.t('Open "{0}" in This Window', candidate.displayName);
    const kindLabel =
      candidate.kind === 'workspace' ? vscode.l10n.t('Workspace') : vscode.l10n.t('Folder');
    const itemButtons: TaggedButton[] = [
      {
        action: 'openCurrentWindow',
        iconPath: new vscode.ThemeIcon('window'),
        tooltip: vscode.l10n.t('Switch in Current Window'),
      },
      {
        action: 'openNewWindow',
        iconPath: new vscode.ThemeIcon('empty-window'),
        tooltip: vscode.l10n.t('Open in New Window'),
      },
      {
        action: 'attach',
        iconPath: new vscode.ThemeIcon('add'),
        tooltip: vscode.l10n.t('Attach to Current Workspace'),
      },
    ];
    return {
      label: `$(folder-opened) ${labelText}`,
      description: candidate.shortPath,
      detail: `    ${vscode.l10n.t('Direct local path · {0} · Recorded in Recent', kindLabel)}`,
      alwaysShow: true,
      buttons: itemButtons,
      project: candidate,
      isDirectPath: true,
    };
  };

  const buildProjectRow = (
    project: ResolvedProject,
    showGroupName: boolean,
    uncachedProjects: Map<string, ResolvedProject>,
    uncheckedLocalProjects: Map<string, ResolvedProject>
  ): ProjectQuickPickItem => {
    let branch: string | undefined;
    if (config.showGitBranch && (project.kind === 'folder' || project.kind === 'workspace')) {
      const gitDir =
        project.kind === 'folder'
          ? project.resolvedPath
          : resolvedGitDirByProjectId.get(project.id);
      if (gitDir) {
        branch = gitCache.peekBranch(gitDir) ?? branchByProjectId.get(project.id);
        if (!gitCache.hasFresh(gitDir)) {
          uncachedProjects.set(project.id, project);
        }
      } else {
        branch = branchByProjectId.get(project.id);
        uncachedProjects.set(project.id, project);
      }
    }

    let isMissing = false;
    if (project.kind !== 'remote') {
      const peeked = existenceCache.peek(project.resolvedPath);
      if (peeked !== undefined) {
        isMissing = !peeked;
        missingByProjectId.set(project.id, isMissing);
      } else {
        isMissing = missingByProjectId.get(project.id) ?? false;
        if (!existenceCache.hasFresh(project.resolvedPath)) {
          uncheckedLocalProjects.set(project.id, project);
        }
      }
    }

    const descParts: string[] = [];
    if (project.alias && project.alias !== project.name) {
      descParts.push(`(${project.name})`);
    }
    if (isMissing) {
      descParts.push(`$(warning) ${vscode.l10n.t('Missing')}`);
    }
    if (project.isCurrent) {
      descParts.push(`$(circle-filled) ${vscode.l10n.t('Active')}`);
    } else if (project.isAttached) {
      descParts.push(`$(root-folder) ${vscode.l10n.t('Attached')}`);
    }
    if (showGroupName && project.groupName) {
      descParts.push(`$(folder-library) ${project.groupName}`);
    }
    if (branch) {
      descParts.push(`$(git-branch) ${branch}`);
    }

    const detailParts: string[] = [project.shortPath];
    if (project.kind === 'workspace') {
      detailParts.push(vscode.l10n.t('Workspace'));
    } else if (project.kind === 'remote') {
      detailParts.push(vscode.l10n.t('Remote'));
    }
    const relTime = formatRelativeTime(
      project.lastOpenedAt ?? (project.source === 'saved' ? project.addedAt : undefined)
    );
    if (relTime) {
      detailParts.push(relTime);
    }

    const itemButtons: TaggedButton[] = [
      {
        action: 'openCurrentWindow',
        iconPath: new vscode.ThemeIcon('window'),
        tooltip: vscode.l10n.t('Switch in Current Window'),
      },
      {
        action: 'openNewWindow',
        iconPath: new vscode.ThemeIcon('empty-window'),
        tooltip: vscode.l10n.t('Open in New Window'),
      },
    ];

    if (!project.isCurrent && !project.isAttached) {
      itemButtons.push({
        action: 'attach',
        iconPath: new vscode.ThemeIcon('add'),
        tooltip: vscode.l10n.t('Attach to Current Workspace'),
      });
    } else if (project.isAttached) {
      itemButtons.push({
        action: 'detach',
        iconPath: new vscode.ThemeIcon('remove'),
        tooltip: vscode.l10n.t('Detach from Workspace'),
      });
    }

    itemButtons.push(
      {
        action: 'pin',
        iconPath: new vscode.ThemeIcon(project.pinned ? 'pinned' : 'pin'),
        tooltip: project.pinned
          ? vscode.l10n.t('Unpin Project')
          : vscode.l10n.t('Pin Project'),
      },
      {
        action: 'moreActions',
        iconPath: new vscode.ThemeIcon('ellipsis'),
        tooltip: vscode.l10n.t('More Actions...'),
      }
    );

    return {
      label: `${getQuickPickIcon(project)} ${project.displayName}`,
      description: descParts.join('  ·  '),
      detail: `    ${detailParts.join('  ·  ')}`,
      buttons: itemButtons,
      project,
    };
  };

  const queryMatchesAnyProject = (query: string, items: ProjectQuickPickItem[]): boolean => {
    const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    if (tokens.length === 0) {
      return true;
    }
    for (const item of items) {
      if (!item.project || item.isDirectPath) {
        continue;
      }
      const p = item.project;
      const branch = branchByProjectId.get(p.id);
      const matchedAll = tokens.every(
        (token) =>
          Boolean(matchText(p.displayName, token)) ||
          Boolean(p.alias && matchText(p.name, token)) ||
          Boolean(matchText(p.shortPath, token)) ||
          Boolean(p.groupName && matchText(p.groupName, token)) ||
          Boolean(branch && matchText(branch, token))
      );
      if (matchedAll) {
        return true;
      }
    }
    return false;
  };

  const buildItemsSync = (snapshot: ProjectSnapshot) => {
    const items: ProjectQuickPickItem[] = [];
    const uncachedProjects = new Map<string, ResolvedProject>();
    const uncheckedLocalProjects = new Map<string, ResolvedProject>();

    if (activeScope.startsWith('group:')) {
      const groupId = activeScope.slice('group:'.length);
      if (!snapshot.groups.some(({ group }) => group.id === groupId)) {
        activeScope = 'all';
      }
    }

    if (directPathCandidate) {
      items.push(
        {
          label: vscode.l10n.t('Open Local Path'),
          kind: vscode.QuickPickItemKind.Separator,
        },
        buildDirectPathRow(directPathCandidate)
      );
    }

    if (activeScope === 'all') {
      const currentIds = new Set(snapshot.current.map((p) => p.id));
      const allSections: Array<{ label: string; projects: ResolvedProject[]; showGroupName: boolean }> = [];
      if (snapshot.current.length > 0) {
        allSections.push({
          label: vscode.l10n.t('Current & Attached'),
          projects: snapshot.current,
          showGroupName: true,
        });
      }
      if (snapshot.pinned.length > 0) {
        allSections.push({
          label: vscode.l10n.t('Pinned'),
          projects: snapshot.pinned,
          showGroupName: true,
        });
      }
      for (const { group, projects } of snapshot.groups) {
        if (projects.length > 0) {
          allSections.push({ label: group.name, projects, showGroupName: false });
        }
      }
      const recentProjects = snapshot.recent.filter((p) => !currentIds.has(p.id));
      if (recentProjects.length > 0) {
        allSections.push({
          label: vscode.l10n.t('Recent'),
          projects: recentProjects,
          showGroupName: false,
        });
      }
      if (snapshot.discovered.length > 0) {
        allSections.push({
          label: vscode.l10n.t('Discovered'),
          projects: snapshot.discovered,
          showGroupName: false,
        });
      }

      for (const section of allSections) {
        items.push({
          label: section.label,
          kind: vscode.QuickPickItemKind.Separator,
        });
        for (const project of section.projects) {
          items.push(
            buildProjectRow(project, section.showGroupName, uncachedProjects, uncheckedLocalProjects)
          );
        }
      }
    } else {
      const filtered = collectSnapshotProjects(snapshot).filter((project) =>
        matchesScope(project, activeScope)
      );
      items.push({
        label: getScopeLabel(activeScope, store),
        kind: vscode.QuickPickItemKind.Separator,
      });

      if (filtered.length > 0) {
        for (const project of filtered) {
          items.push(
            buildProjectRow(
              project,
              !activeScope.startsWith('group:'),
              uncachedProjects,
              uncheckedLocalProjects
            )
          );
        }
      } else {
        items.push({
          label: `$(clear-all) ${vscode.l10n.t('Show All Projects')}`,
          description: vscode.l10n.t('Clear active category filter'),
          quickAction: 'resetScope',
        });
      }
    }

    const typedQuery = (qp.value ?? '').trim();
    const projectOnlyItems = items.filter((item) => Boolean(item.project) && !item.isDirectPath);
    lastProjectItems = projectOnlyItems;
    const needsNoMatchFallback =
      typedQuery.length > 0 && !directPathCandidate && !queryMatchesAnyProject(typedQuery, projectOnlyItems);
    showingNoMatchFallback = needsNoMatchFallback;

    if (needsNoMatchFallback) {
      items.push({
        label: `$(folder-opened) ${
          mode === 'newWindow'
            ? vscode.l10n.t('Open Folder in New Window...')
            : vscode.l10n.t('Open Folder in Current Window...')
        }`,
        description: vscode.l10n.t('No matching project in list — browse local folders'),
        alwaysShow: true,
        quickAction: mode === 'newWindow' ? 'openFolderNewWindow' : 'openFolderCurrentWindow',
      });
    }

    items.push({
      label: vscode.l10n.t('Quick Actions'),
      kind: vscode.QuickPickItemKind.Separator,
    });
    items.push(
      {
        label: `$(folder-opened) ${vscode.l10n.t('Open Folder in Current Window...')}`,
        description: vscode.l10n.t('Browse and open any folder in this window (recorded in Recent)'),
        quickAction: 'openFolderCurrentWindow',
      },
      {
        label: `$(empty-window) ${vscode.l10n.t('Open Folder in New Window...')}`,
        description: vscode.l10n.t('Browse and open any folder in a new window'),
        quickAction: 'openFolderNewWindow',
      },
      {
        label: `$(new-folder) ${vscode.l10n.t('Add Project Folder...')}`,
        description: vscode.l10n.t('Save a project directory to the list'),
        quickAction: 'addProject',
      },
      {
        label: `$(filter) ${vscode.l10n.t('Filter by Category or Group...')}`,
        description:
          activeScope === 'all'
            ? vscode.l10n.t('All Projects')
            : getScopeLabel(activeScope, store),
        quickAction: 'openScopes',
      },
      {
        label: `$(layout-panel) ${vscode.l10n.t('Open Full IDEA Manager Panel')}`,
        description: vscode.l10n.t('Expand two-pane project manager with sidebar and group editing'),
        quickAction: 'openFullPanel',
      },
      {
        label: `$(search) ${vscode.l10n.t('Manage Scan Folders...')}`,
        description: vscode.l10n.t('Add or remove directories for automatic project discovery'),
        quickAction: 'manageScanRoots',
      },
      {
        label: `$(window) ${vscode.l10n.t('Open Empty New Window')}`,
        description: vscode.l10n.t('Open a blank VS Code window'),
        quickAction: 'openEmptyNewWindow',
      }
    );

    return { items, uncachedProjects, uncheckedLocalProjects };
  };

  const applyActiveFocus = (
    items: ProjectQuickPickItem[],
    snapshot: ProjectSnapshot,
    preferredId?: string
  ) => {
    const directItem = items.find((item) => item.isDirectPath);
    if (directItem) {
      qp.activeItems = [directItem];
      return;
    }

    if ((qp.value ?? '').trim().length > 0) {
      if (showingNoMatchFallback) {
        const fallback = items.find((item) => item.alwaysShow && item.quickAction);
        if (fallback) {
          qp.activeItems = [fallback];
        }
      }
      return;
    }

    const projectItems = items.filter((item) => Boolean(item.project));
    if (projectItems.length === 0) {
      return;
    }

    if (preferredId) {
      const target = projectItems.find((item) => item.project?.id === preferredId);
      if (target) {
        qp.activeItems = [target];
        return;
      }
    }

    // IDEA-style default focus: highlight the previous project for instant ping-pong switching
    const prev = store.getPreviousProject(getPrimaryWorkspaceRawUri(), snapshot);
    if (prev) {
      const prevItem = projectItems.find((item) => item.project?.id === prev.id);
      if (prevItem) {
        qp.activeItems = [prevItem];
        return;
      }
    }

    const firstOther = projectItems.find((item) => !item.project?.isCurrent);
    qp.activeItems = [firstOther ?? projectItems[0]];
  };

  const renderProjectsSync = (
    preferredFocusId?: string,
    reveal = false
  ): {
    uncachedProjects: Map<string, ResolvedProject>;
    uncheckedLocalProjects: Map<string, ResolvedProject>;
  } => {
    view = 'projects';
    const activeId = preferredFocusId ?? qp.activeItems[0]?.project?.id;
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    if (reveal && preferredFocusId && activeScope !== 'all') {
      const target = snapshot.allFlatRecent.find((p) => p.id === preferredFocusId);
      if (target && !matchesScope(target, activeScope)) {
        activeScope = 'all';
      }
    }
    const { items, uncachedProjects, uncheckedLocalProjects } = buildItemsSync(snapshot);
    const hasProjects = items.some((item) => Boolean(item.project));
    updateProjectsHeader(hasProjects);
    qp.items = items;
    applyActiveFocus(items, snapshot, activeId);
    return { uncachedProjects, uncheckedLocalProjects };
  };

  const renderScopesSync = () => {
    view = 'scopes';
    store.reloadFromAdapters();
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    const allProjects = collectSnapshotProjects(snapshot);
    const groupCounts = new Map<string, number>();
    for (const project of allProjects) {
      if (project.groupId) {
        groupCounts.set(project.groupId, (groupCounts.get(project.groupId) ?? 0) + 1);
      }
    }

    const scopeCount = (scope: SwitcherScope): number =>
      allProjects.filter((p) => matchesScope(p, scope)).length;

    const makeScopeItem = (
      scope: SwitcherScope,
      icon: string,
      label: string,
      count: number
    ): ProjectQuickPickItem => ({
      label: `${icon} ${label}`,
      description:
        activeScope === scope
          ? `$(check) ${vscode.l10n.t('{0} projects', count)}`
          : vscode.l10n.t('{0} projects', count),
      scopeChoice: scope,
    });

    const items: ProjectQuickPickItem[] = [
      makeScopeItem('all', '$(layers)', vscode.l10n.t('All Projects'), allProjects.length),
    ];

    const currentCount = scopeCount('current');
    if (currentCount > 0) {
      items.push(
        makeScopeItem('current', '$(folder-active)', vscode.l10n.t('Current & Attached'), currentCount)
      );
    }
    items.push(
      makeScopeItem('pinned', '$(pinned)', vscode.l10n.t('Pinned'), scopeCount('pinned')),
      makeScopeItem('recent', '$(history)', vscode.l10n.t('Recent'), scopeCount('recent'))
    );
    const discoveredCount = scopeCount('discovered');
    if (discoveredCount > 0) {
      items.push(
        makeScopeItem('discovered', '$(compass)', vscode.l10n.t('Discovered'), discoveredCount)
      );
    }

    items.push({
      label: vscode.l10n.t('Groups'),
      kind: vscode.QuickPickItemKind.Separator,
    });

    for (const { group } of snapshot.groups) {
      const scopeId: SwitcherScope = `group:${group.id}`;
      items.push(makeScopeItem(scopeId, '$(folder-library)', group.name, groupCounts.get(group.id) ?? 0));
    }

    const ungroupedCount = scopeCount('ungrouped');
    if (snapshot.groups.length > 0 && ungroupedCount > 0) {
      items.push(
        makeScopeItem('ungrouped', '$(list-flat)', vscode.l10n.t('Ungrouped'), ungroupedCount)
      );
    }

    items.push(
      {
        label: vscode.l10n.t('Quick Actions'),
        kind: vscode.QuickPickItemKind.Separator,
      },
      {
        label: `$(add) ${vscode.l10n.t('Create New Group...')}`,
        quickAction: 'createGroup',
      }
    );

    qp.title = vscode.l10n.t('Filter Projects');
    qp.placeholder = vscode.l10n.t('Select a category or group to filter projects...');
    qp.buttons = [vscode.QuickInputButtons.Back];
    qp.items = items;

    const currentItem = items.find((item) => item.scopeChoice === activeScope);
    if (currentItem) {
      qp.activeItems = [currentItem];
    }
  };

  const renderProjectActionsSync = (project: ResolvedProject) => {
    view = 'projectActions';
    actionProjectId = project.id;

    const items: ProjectQuickPickItem[] = [
      {
        label: `$(window) ${vscode.l10n.t('Switch in Current Window')}`,
        projectMenuAction: 'switchCurrent',
      },
      {
        label: `$(empty-window) ${vscode.l10n.t('Open in New Window')}`,
        projectMenuAction: 'openNewWindow',
      },
      ...(!project.isCurrent && !project.isAttached
        ? [
            {
              label: `$(add) ${vscode.l10n.t('Attach to Current Workspace')}`,
              projectMenuAction: 'attach' as const,
            },
          ]
        : project.isAttached
          ? [
              {
                label: `$(remove) ${vscode.l10n.t('Detach from Workspace')}`,
                projectMenuAction: 'detach' as const,
              },
            ]
          : []),
      {
        label: vscode.l10n.t('Organize'),
        kind: vscode.QuickPickItemKind.Separator,
      },
      {
        label: `$(${project.pinned ? 'pinned' : 'pin'}) ${
          project.pinned ? vscode.l10n.t('Unpin Project') : vscode.l10n.t('Pin Project')
        }`,
        projectMenuAction: 'togglePin',
      },
      {
        label: `$(folder-library) ${vscode.l10n.t('Move to Group...')}`,
        description: project.groupName,
        projectMenuAction: 'moveToGroup',
      },
      {
        label: `$(edit) ${vscode.l10n.t('Set Alias...')}`,
        description: project.alias,
        projectMenuAction: 'renameAlias',
      },
      {
        label: vscode.l10n.t('System'),
        kind: vscode.QuickPickItemKind.Separator,
      },
      {
        label: `$(terminal) ${vscode.l10n.t('Open in Integrated Terminal')}`,
        projectMenuAction: 'openTerminal',
      },
      {
        label: `$(folder-opened) ${vscode.l10n.t('Reveal in File Explorer / Finder')}`,
        projectMenuAction: 'revealInOS',
      },
      {
        label: `$(copy) ${vscode.l10n.t('Copy Project Path')}`,
        projectMenuAction: 'copyPath',
      },
      {
        label: '',
        kind: vscode.QuickPickItemKind.Separator,
      },
      {
        label: `$(trash) ${vscode.l10n.t('Remove from List')}`,
        projectMenuAction: 'remove',
      },
    ];

    qp.title = project.displayName;
    qp.placeholder = project.shortPath;
    qp.buttons = [vscode.QuickInputButtons.Back];
    qp.items = items;
  };

  const resolveBranchesInBackground = async (uncachedProjects: Map<string, ResolvedProject>) => {
    if (uncachedProjects.size === 0 || !config.showGitBranch) {
      return;
    }
    let changed = false;
    await Promise.all(
      Array.from(uncachedProjects.entries()).map(async ([projectId, project]) => {
        const gitDir =
          project.kind === 'folder'
            ? project.resolvedPath
            : await resolveProjectGitDir(project);
        if (!gitDir) {
          return;
        }
        resolvedGitDirByProjectId.set(projectId, gitDir);
        const branch = await gitCache.getBranch(gitDir);
        if (branch && branchByProjectId.get(projectId) !== branch) {
          branchByProjectId.set(projectId, branch);
          changed = true;
        } else if (!branch && branchByProjectId.delete(projectId)) {
          changed = true;
        }
      })
    );
    if (disposed || view !== 'projects') {
      return;
    }
    if (changed) {
      renderProjectsSync();
    }
  };

  const checkExistenceInBackground = async (uncheckedLocalProjects: Map<string, ResolvedProject>) => {
    if (uncheckedLocalProjects.size === 0) {
      return;
    }
    let changed = false;
    await Promise.all(
      Array.from(uncheckedLocalProjects.entries()).map(async ([projectId, project]) => {
        const exists = await existenceCache.check(project.resolvedPath);
        if (exists === undefined) {
          return;
        }
        const isMissing = !exists;
        if ((missingByProjectId.get(projectId) ?? false) !== isMissing) {
          missingByProjectId.set(projectId, isMissing);
          changed = true;
        }
      })
    );
    if (disposed || view !== 'projects') {
      return;
    }
    if (changed) {
      renderProjectsSync();
    }
  };

  const runBackgroundChecks = (pending: {
    uncachedProjects: Map<string, ResolvedProject>;
    uncheckedLocalProjects: Map<string, ResolvedProject>;
  }) => {
    void resolveBranchesInBackground(pending.uncachedProjects);
    void checkExistenceInBackground(pending.uncheckedLocalProjects);
  };

  const reopenQuickPick = async (focusProjectId?: string) => {
    await showProjectQuickPick(store, gitCache, config, homeDir, callbacks, {
      ...options,
      mode,
      focusProjectId,
      initialScope: activeScope,
      existenceCache,
    });
  };

  const runAddAndRefocus = async () => {
    qp.hide();
    const addedId = await callbacks.onAddProject(true);
    if (addedId) {
      await reopenQuickPick(addedId);
    }
  };

  qp.onDidChangeValue?.((value) => {
    if (disposed || view !== 'projects') {
      return;
    }
    const gen = ++pathLookupGeneration;
    const trimmed = value.trim();
    if (!looksLikeLocalPathInput(trimmed)) {
      const hadDirect = Boolean(directPathCandidate);
      directPathCandidate = undefined;
      const needsFallback = trimmed.length > 0 && !queryMatchesAnyProject(trimmed, lastProjectItems);
      if (hadDirect || needsFallback !== showingNoMatchFallback) {
        renderProjectsSync();
      }
      return;
    }

    void resolveLocalProjectCandidate(trimmed, homeDir).then((candidate) => {
      if (disposed || view !== 'projects' || gen !== pathLookupGeneration) {
        return;
      }
      const nextId = candidate?.id;
      const prevId = directPathCandidate?.id;
      directPathCandidate = candidate;
      const needsFallback = !candidate && !queryMatchesAnyProject(trimmed, lastProjectItems);
      if (nextId !== prevId || needsFallback !== showingNoMatchFallback) {
        renderProjectsSync();
      }
    });
  });

  qp.onDidTriggerButton(async (button) => {
    if (button === vscode.QuickInputButtons.Back) {
      qp.value = '';
      directPathCandidate = undefined;
      const pending = renderProjectsSync(actionProjectId);
      actionProjectId = undefined;
      runBackgroundChecks(pending);
      return;
    }

    const tagged = button as TaggedButton;
    if (tagged.action === 'clearScope') {
      activeScope = 'all';
      qp.value = '';
      directPathCandidate = undefined;
      runBackgroundChecks(renderProjectsSync());
    } else if (tagged.action === 'filterScope') {
      qp.value = '';
      directPathCandidate = undefined;
      renderScopesSync();
    } else if (tagged.action === 'toggleMode') {
      mode = mode === 'newWindow' ? 'currentWindow' : 'newWindow';
      renderProjectsSync();
    } else if (tagged.action === 'openLocalFolder') {
      qp.hide();
      if (mode === 'newWindow') {
        await callbacks.onOpenFolderInNewWindow();
      } else if (callbacks.onOpenFolderInCurrentWindow) {
        await callbacks.onOpenFolderInCurrentWindow();
      }
    } else if (tagged.action === 'openFullPanel') {
      qp.hide();
      callbacks.onOpenFullPanel(mode);
    } else if (tagged.action === 'addProject') {
      await runAddAndRefocus();
    } else if (tagged.action === 'refresh') {
      qp.busy = true;
      try {
        branchByProjectId.clear();
        resolvedGitDirByProjectId.clear();
        missingByProjectId.clear();
        existenceCache.invalidate();
        await callbacks.onRefresh();
        if (!disposed && view === 'projects') {
          runBackgroundChecks(renderProjectsSync());
        }
      } finally {
        if (!disposed) {
          qp.busy = false;
        }
      }
    }
  });

  qp.onDidTriggerItemButton(async (event) => {
    const project = event.item.project;
    if (!project) {
      return;
    }
    const tagged = event.button as TaggedButton;
    if (tagged.action === 'attach') {
      qp.hide();
      await attachToWorkspace(project, store, homeDir, config);
      callbacks.onChanged();
    } else if (tagged.action === 'detach') {
      qp.hide();
      await detachFromWorkspace(project, homeDir);
      callbacks.onChanged();
    } else if (tagged.action === 'openNewWindow') {
      qp.hide();
      await openInNewWindow(project, store, options.focusStore, config);
    } else if (tagged.action === 'openCurrentWindow') {
      qp.hide();
      await switchInCurrentWindow(project, store, options.focusStore, config);
    } else if (tagged.action === 'pin') {
      await store.togglePin(project.id, project);
      callbacks.onChanged();
      if (!disposed && view === 'projects') {
        renderProjectsSync(project.id);
      }
    } else if (tagged.action === 'moreActions') {
      qp.value = '';
      renderProjectActionsSync(project);
    }
  });

  qp.onDidAccept(async () => {
    const selected = qp.selectedItems[0];
    if (!selected) {
      return;
    }

    if (view === 'scopes') {
      if (selected.scopeChoice) {
        activeScope = selected.scopeChoice;
        qp.value = '';
        directPathCandidate = undefined;
        runBackgroundChecks(renderProjectsSync());
        return;
      }
      if (selected.quickAction === 'createGroup') {
        qp.hide();
        await callbacks.onCreateGroup();
        await reopenQuickPick();
      }
      return;
    }

    if (view === 'projectActions') {
      const target = resolveProjectById(actionProjectId);
      const menuAction = selected.projectMenuAction;
      if (!target || !menuAction) {
        return;
      }

      if (menuAction === 'switchCurrent') {
        qp.hide();
        await switchInCurrentWindow(target, store, options.focusStore, config);
        callbacks.onChanged();
      } else if (menuAction === 'openNewWindow') {
        qp.hide();
        await openInNewWindow(target, store, options.focusStore, config);
      } else if (menuAction === 'attach') {
        qp.hide();
        await attachToWorkspace(target, store, homeDir, config);
        callbacks.onChanged();
      } else if (menuAction === 'detach') {
        qp.hide();
        await detachFromWorkspace(target, homeDir);
        callbacks.onChanged();
      } else if (menuAction === 'togglePin') {
        await store.togglePin(target.id, target);
        callbacks.onChanged();
        if (disposed || actionProjectId !== target.id) return;
        qp.value = '';
        renderProjectsSync(target.id);
        actionProjectId = undefined;
      } else if (menuAction === 'moveToGroup') {
        qp.hide();
        await callbacks.onMoveToGroup(target);
        await reopenQuickPick(target.id);
      } else if (menuAction === 'renameAlias') {
        qp.hide();
        await callbacks.onRenameAlias(target);
        await reopenQuickPick(target.id);
      } else if (menuAction === 'openTerminal') {
        qp.hide();
        await callbacks.onOpenTerminal(target);
      } else if (menuAction === 'revealInOS') {
        qp.hide();
        await callbacks.onRevealInOS(target);
      } else if (menuAction === 'copyPath') {
        qp.hide();
        await callbacks.onCopyPath(target);
      } else if (menuAction === 'remove') {
        if (callbacks.onRemoveProject) {
          await callbacks.onRemoveProject(target);
        } else {
          await store.removeProject(target.id);
          callbacks.onChanged();
        }
        if (disposed || actionProjectId !== target.id) return;
        qp.value = '';
        actionProjectId = undefined;
        renderProjectsSync();
      }
      return;
    }

    if (selected.quickAction === 'openScopes') {
      qp.value = '';
      directPathCandidate = undefined;
      renderScopesSync();
      return;
    }
    if (selected.quickAction === 'resetScope') {
      activeScope = 'all';
      qp.value = '';
      directPathCandidate = undefined;
      runBackgroundChecks(renderProjectsSync());
      return;
    }
    if (selected.quickAction === 'openFullPanel') {
      qp.hide();
      callbacks.onOpenFullPanel(mode);
      return;
    }
    if (selected.quickAction === 'manageScanRoots') {
      qp.hide();
      await callbacks.onManageScanRoots();
      return;
    }
    if (selected.quickAction === 'openFolderCurrentWindow') {
      qp.hide();
      if (callbacks.onOpenFolderInCurrentWindow) {
        await callbacks.onOpenFolderInCurrentWindow();
      }
      return;
    }
    if (selected.quickAction === 'openFolderNewWindow') {
      qp.hide();
      await callbacks.onOpenFolderInNewWindow();
      return;
    }
    if (selected.quickAction === 'addProject') {
      await runAddAndRefocus();
      return;
    }
    if (selected.quickAction === 'openEmptyNewWindow') {
      qp.hide();
      await openEmptyNewWindow();
      return;
    }

    if (!selected.project) {
      return;
    }
    qp.hide();
    if (mode === 'newWindow') {
      await openInNewWindow(selected.project, store, options.focusStore, config);
    } else {
      await switchInCurrentWindow(selected.project, store, options.focusStore, config);
    }
  });

  const applyMode = (nextMode: QuickPickMode) => {
    if (disposed || (mode === nextMode && view === 'projects')) {
      return;
    }
    mode = nextMode;
    if (view === 'projects') {
      renderProjectsSync();
    } else {
      qp.value = '';
      directPathCandidate = undefined;
      actionProjectId = undefined;
      runBackgroundChecks(renderProjectsSync());
    }
  };

  const cleanup = () => {
    if (disposed) {
      return;
    }
    disposed = true;
    if (activeQuickPickSession === session) {
      activeQuickPickSession = undefined;
      setQuickPickContext(false);
    }
    qp.dispose?.();
  };

  const session: ActiveQuickPickSession = {
    openAlternate: async () => {
      if (disposed || view !== 'projects') {
        return;
      }
      const project = qp.activeItems[0]?.project;
      if (!project) {
        return;
      }
      qp.hide();
      if (mode === 'newWindow') {
        await switchInCurrentWindow(project, store, options.focusStore, config);
      } else {
        await openInNewWindow(project, store, options.focusStore, config);
      }
    },
    toggleAttach: async () => {
      if (disposed || view !== 'projects') {
        return;
      }
      const project = qp.activeItems[0]?.project;
      if (!project || project.isCurrent) {
        return;
      }
      qp.hide();
      if (project.isAttached) {
        await detachFromWorkspace(project, homeDir);
      } else {
        await attachToWorkspace(project, store, homeDir, config);
      }
      callbacks.onChanged();
    },
    toggleMode: () => {
      applyMode(mode === 'newWindow' ? 'currentWindow' : 'newWindow');
    },
    setMode: (nextMode: QuickPickMode) => {
      applyMode(nextMode);
    },
    dispose: () => {
      if (!disposed) {
        qp.hide();
        cleanup();
      }
    },
  };

  qp.onDidHide(cleanup);

  const pending = renderProjectsSync(options.focusProjectId, true);
  activeQuickPickSession = session;
  setQuickPickContext(true);
  qp.show();
  runBackgroundChecks(pending);
}
