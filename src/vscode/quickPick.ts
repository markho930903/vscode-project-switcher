import * as vscode from 'vscode';
import type { FocusIntentStore } from '../core/focus.js';
import type { GitBranchCache } from '../core/git.js';
import type { ProjectStore } from '../core/store.js';
import type { ResolvedProject } from '../core/types.js';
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

export type QuickPickMode = 'currentWindow' | 'newWindow';

interface TaggedButton extends vscode.QuickInputButton {
  action:
    | 'toggleMode'
    | 'addProject'
    | 'refresh'
    | 'openNewWindow'
    | 'openCurrentWindow'
    | 'attach'
    | 'detach'
    | 'pin'
    | 'remove';
}

interface ProjectQuickPickItem extends vscode.QuickPickItem {
  project?: ResolvedProject;
  quickAction?: 'openFolderNewWindow' | 'addProject' | 'openEmptyNewWindow';
}

export interface QuickPickCallbacks {
  onAddProject: (fromQuickPick?: boolean) => Promise<string | undefined>;
  onOpenFolderInNewWindow: () => Promise<void>;
  onRefresh: () => Promise<void>;
  onChanged: () => void;
}

export interface QuickPickOptions {
  mode?: QuickPickMode;
  focusProjectId?: string;
  focusStore?: FocusIntentStore;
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
  let disposed = false;

  const qp = vscode.window.createQuickPick<ProjectQuickPickItem>();
  qp.matchOnDescription = true;
  qp.matchOnDetail = true;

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

  const updateHeader = (hasProjects: boolean) => {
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

    qp.title =
      mode === 'newWindow'
        ? vscode.l10n.t('Open Project in New Window')
        : vscode.l10n.t('Switch Project');

    if (!hasProjects) {
      qp.placeholder = vscode.l10n.t('No projects found. Add a project or configure scanRoots.');
    } else {
      qp.placeholder =
        mode === 'newWindow'
          ? vscode.l10n.t('Select a project to open in a new window...')
          : vscode.l10n.t('Search by project name, group, branch, or path...');
    }

    qp.buttons = [toggleModeButton, addButton, refreshButton];
  };

  const buildItemsSync = (): { items: ProjectQuickPickItem[]; uncachedFolders: Map<string, string> } => {
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    const items: ProjectQuickPickItem[] = [];
    const uncachedFolders = new Map<string, string>();

    const allSections: Array<{ label: string; projects: ResolvedProject[]; groupTag?: string }> = [];
    if (snapshot.current.length > 0) {
      allSections.push({ label: vscode.l10n.t('Current & Attached'), projects: snapshot.current });
    }
    if (snapshot.pinned.length > 0) {
      allSections.push({ label: vscode.l10n.t('Pinned'), projects: snapshot.pinned });
    }
    for (const { group, projects } of snapshot.groups) {
      if (projects.length > 0) {
        allSections.push({ label: group.name, projects, groupTag: group.name });
      }
    }
    if (snapshot.recent.length > 0) {
      allSections.push({ label: vscode.l10n.t('Recent'), projects: snapshot.recent });
    }
    if (snapshot.discovered.length > 0) {
      allSections.push({ label: vscode.l10n.t('Discovered'), projects: snapshot.discovered });
    }

    for (const section of allSections) {
      items.push({
        label: section.label,
        kind: vscode.QuickPickItemKind.Separator,
      });

      for (const project of section.projects) {
        let branch: string | undefined;
        if (config.showGitBranch && project.kind === 'folder') {
          branch = gitCache.peekBranch(project.resolvedPath);
          if (!gitCache.hasFresh(project.resolvedPath)) {
            uncachedFolders.set(project.id, project.resolvedPath);
          }
        }

        const descParts: string[] = [];
        if (section.groupTag) {
          descParts.push(`[${section.groupTag}]`);
        }
        if (branch) {
          descParts.push(branch);
        }
        descParts.push(project.shortPath);

        const itemButtons: TaggedButton[] = [];
        if (mode === 'newWindow') {
          itemButtons.push({
            action: 'openCurrentWindow',
            iconPath: new vscode.ThemeIcon('window'),
            tooltip: vscode.l10n.t('Switch in Current Window'),
          });
        } else {
          itemButtons.push({
            action: 'openNewWindow',
            iconPath: new vscode.ThemeIcon('empty-window'),
            tooltip: vscode.l10n.t('Open in New Window'),
          });
        }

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

        itemButtons.push({
          action: 'pin',
          iconPath: new vscode.ThemeIcon(project.pinned ? 'pinned' : 'pin'),
          tooltip: project.pinned
            ? vscode.l10n.t('Unpin Project')
            : vscode.l10n.t('Pin Project'),
        });

        if (project.source !== 'discovered') {
          itemButtons.push({
            action: 'remove',
            iconPath: new vscode.ThemeIcon('trash'),
            tooltip: vscode.l10n.t('Remove from List'),
          });
        }

        items.push({
          label: `${getQuickPickIcon(project)} ${project.displayName}`,
          description: descParts.join(' · '),
          buttons: itemButtons,
          project,
        });
      }
    }

    items.push({
      label: vscode.l10n.t('Quick Actions'),
      kind: vscode.QuickPickItemKind.Separator,
    });
    items.push(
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
        label: `$(window) ${vscode.l10n.t('Open Empty New Window')}`,
        description: vscode.l10n.t('Open a blank VS Code window'),
        quickAction: 'openEmptyNewWindow',
      }
    );

    return { items, uncachedFolders };
  };

  const applyActiveFocus = (items: ProjectQuickPickItem[], preferredId?: string) => {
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
    const prev = store.getPreviousProject(getPrimaryWorkspaceRawUri());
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

  const renderSync = (preferredFocusId?: string): Map<string, string> => {
    const activeId = preferredFocusId ?? qp.activeItems[0]?.project?.id;
    const { items, uncachedFolders } = buildItemsSync();
    const hasProjects = items.some((item) => Boolean(item.project));
    updateHeader(hasProjects);
    qp.items = items;
    applyActiveFocus(items, activeId);
    return uncachedFolders;
  };

  const resolveBranchesInBackground = async (uncachedFolders: Map<string, string>) => {
    if (uncachedFolders.size === 0 || !config.showGitBranch) {
      return;
    }
    const results = await Promise.all(
      Array.from(uncachedFolders.values()).map((dirPath) => gitCache.getBranch(dirPath))
    );
    if (disposed) {
      return;
    }
    if (results.some((branch) => Boolean(branch))) {
      renderSync();
    }
  };

  const runAddAndRefocus = async () => {
    qp.hide();
    const addedId = await callbacks.onAddProject(true);
    if (addedId) {
      await showProjectQuickPick(store, gitCache, config, homeDir, callbacks, {
        ...options,
        mode,
        focusProjectId: addedId,
      });
    }
  };

  qp.onDidTriggerButton(async (button) => {
    const tagged = button as TaggedButton;
    if (tagged.action === 'toggleMode') {
      mode = mode === 'newWindow' ? 'currentWindow' : 'newWindow';
      renderSync();
    } else if (tagged.action === 'addProject') {
      await runAddAndRefocus();
    } else if (tagged.action === 'refresh') {
      qp.busy = true;
      try {
        await callbacks.onRefresh();
        const uncached = renderSync();
        void resolveBranchesInBackground(uncached);
      } finally {
        qp.busy = false;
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
      renderSync(project.id);
    } else if (tagged.action === 'remove') {
      await store.removeProject(project.id);
      callbacks.onChanged();
      renderSync();
    }
  });

  qp.onDidAccept(async () => {
    const selected = qp.selectedItems[0];
    if (!selected) {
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

  qp.onDidHide(() => {
    disposed = true;
    qp.dispose();
  });

  const uncached = renderSync(options.focusProjectId);
  qp.show();
  void resolveBranchesInBackground(uncached);
}
