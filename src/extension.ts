import fs from 'node:fs/promises';
import os from 'node:os';
import * as vscode from 'vscode';
import { FocusIntentStore } from './core/focus.js';
import { GitBranchCache } from './core/git.js';
import { detectSuggestedScanRoots, PathExistenceCache } from './core/localCheck.js';
import { formatShortPath, inferProjectKind, inferProjectName, makeProjectId, toStoredPath } from './core/paths.js';
import { scanProjectRoots } from './core/scanner.js';
import { ProjectStore, SYNCED_STORE_KEY } from './core/store.js';
import type { ProjectGroup, ResolvedProject } from './core/types.js';
import { getConfig } from './vscode/config.js';
import { ActiveGitHeadWatcher } from './vscode/gitWatcher.js';
import {
  disposeActiveQuickPickSession,
  setActiveQuickPickMode,
  showProjectQuickPick,
  toggleActiveQuickPickMode,
  triggerQuickPickAlternateOpen,
  triggerQuickPickToggleAttach,
} from './vscode/quickPick.js';
import { ProjectStatusBar } from './vscode/statusBar.js';
import { ProjectSwitcherPanel } from './vscode/switcherPanel.js';
import {
  attachToWorkspace,
  detachFromWorkspace,
  focusDirectoryInExplorer,
  getActiveWorkspaceEntries,
  getPrimaryWorkspaceRawUri,
  openEmptyNewWindow,
  openInNewWindow,
  switchInCurrentWindow,
} from './vscode/switcher.js';

function extractProject(arg: unknown): ResolvedProject | undefined {
  if (!arg || typeof arg !== 'object') {
    return undefined;
  }
  if ('storedPath' in arg && 'id' in arg) {
    return arg as ResolvedProject;
  }
  return undefined;
}

function extractProjects(arg?: unknown, selected?: unknown): ResolvedProject[] {
  const candidates = Array.isArray(selected) && selected.length > 0 ? selected : [arg];
  const seen = new Set<string>();
  const result: ResolvedProject[] = [];
  for (const item of candidates) {
    const project = extractProject(item);
    if (project && !seen.has(project.id)) {
      seen.add(project.id);
      result.push(project);
    }
  }
  return result;
}

export function activate(context: vscode.ExtensionContext): void {
  if (typeof context.globalState.setKeysForSync === 'function') {
    context.globalState.setKeysForSync([SYNCED_STORE_KEY]);
  }

  const homeDir = os.homedir();
  const initialConfig = getConfig();
  const store = new ProjectStore(
    context.globalState,
    context.globalState,
    homeDir,
    initialConfig.maxRecentItems
  );
  const focusStore = new FocusIntentStore(context.globalState);
  const gitCache = new GitBranchCache();
  const existenceCache = new PathExistenceCache();

  const statusBar = new ProjectStatusBar(store, gitCache, getConfig);

  const refreshUI = () => {
    void statusBar.update();
    switcherPanel.refreshIfOpen();
  };

  const gitWatcher = new ActiveGitHeadWatcher(gitCache, getConfig, refreshUI);

  const promptAddedProjectActions = (project: ResolvedProject) => {
    const thisWindowLabel = vscode.l10n.t('This Window');
    const newWindowLabel = vscode.l10n.t('New Window');
    const attachLabel = vscode.l10n.t('Attach');

    void vscode.window
      .showInformationMessage(
        vscode.l10n.t('Added project "{0}".', project.displayName),
        thisWindowLabel,
        newWindowLabel,
        attachLabel
      )
      .then((choice) => {
        const cfg = getConfig();
        if (choice === thisWindowLabel) {
          void switchInCurrentWindow(project, store, focusStore, cfg);
        } else if (choice === newWindowLabel) {
          void openInNewWindow(project, store, focusStore, cfg);
        } else if (choice === attachLabel) {
          void attachToWorkspace(project, store, homeDir, cfg).then(() => {
            refreshUI();
          });
        }
      });
  };

  let activeScan: AbortController | undefined;
  context.subscriptions.push({ dispose: () => activeScan?.abort() });
  const runScan = async (invalidateGit = false) => {
    activeScan?.abort();
    const scan = new AbortController();
    activeScan = scan;
    if (invalidateGit) {
      gitCache.invalidate();
      existenceCache.invalidate();
    }
    const cfg = getConfig();
    if (cfg.scanRoots.length === 0) {
      store.setDiscovered([]);
      refreshUI();
      return;
    }
    const discovered = await scanProjectRoots(cfg.scanRoots, {
      homeDir,
      maxDepth: cfg.scanDepth,
      ignore: cfg.scanIgnore,
      markers: cfg.scanMarkers,
      signal: scan.signal,
    });
    if (scan.signal.aborted) return;
    store.setDiscovered(discovered);
    refreshUI();
  };

  const recordActivePrimary = async (handleStartupFocus = false) => {
    store.reloadFromAdapters();
    const activeEntries = getActiveWorkspaceEntries();
    const primary = getPrimaryWorkspaceRawUri();
    if (primary) {
      await store.recordOpened(primary);
    }
    refreshUI();

    const cfg = getConfig();
    if (handleStartupFocus && cfg.autoFocusOnChange) {
      const activeIds = activeEntries
        .map((e) => toStoredPath(e.rawPathOrUri, homeDir))
        .filter(Boolean)
        .map((sp) => makeProjectId(sp));
      const intent = await focusStore.consumeIfMatches(activeIds);
      if (intent) {
        await focusDirectoryInExplorer(vscode.workspace.workspaceFolders?.[0]?.uri);
      }
    }
  };

  const pickProjectInteractive = async (): Promise<ResolvedProject | undefined> => {
    store.reloadFromAdapters();
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    const candidates = snapshot.allFlatRecent;
    if (candidates.length === 0) {
      return undefined;
    }
    const picked = await vscode.window.showQuickPick(
      candidates.map((p) => ({
        label: p.displayName,
        description: p.shortPath,
        project: p,
      })),
      { placeHolder: vscode.l10n.t('Switch Project') }
    );
    return picked?.project;
  };

  const pickGroup = async (arg?: unknown) => {
    if (arg && typeof arg === 'object' && 'group' in arg) {
      return arg.group as ProjectGroup;
    }
    store.reloadFromAdapters();
    const picked = await vscode.window.showQuickPick(
      store.getGroups().map((group) => ({ label: group.name, group })),
      { placeHolder: vscode.l10n.t('Group') }
    );
    return picked?.group;
  };

  const pickProjects = async (arg?: unknown, selected?: unknown) => {
    const projects = extractProjects(arg, selected);
    if (projects.length) return projects;
    store.reloadFromAdapters();
    const items = store.getSnapshot(getActiveWorkspaceEntries()).allFlatRecent;
    const picked = await vscode.window.showQuickPick(
      items.map((project) => ({ label: project.displayName, description: project.shortPath, project })),
      { canPickMany: true }
    );
    return picked?.map((item) => item.project) ?? [];
  };

  const addProjectFolder = async (opts?: {
    groupId?: string;
    fromQuickPick?: boolean;
  }): Promise<string | undefined> => {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: true,
      openLabel: vscode.l10n.t('Add'),
      title: vscode.l10n.t('Select Project Folder'),
    });
    if (!uris || uris.length === 0) {
      return undefined;
    }

    const saved = await store.saveProjects(
      uris.map((uri) => uri.toString()),
      opts?.groupId ? { groupId: opts.groupId } : undefined
    );
    const lastSavedId = saved.at(-1)?.id;
    refreshUI();

    if (!opts?.fromQuickPick && lastSavedId) {
      const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
      const resolved = snapshot.allFlatRecent.find((p) => p.id === lastSavedId);
      if (uris.length === 1 && resolved) {
        promptAddedProjectActions(resolved);
      } else if (uris.length > 1) {
        void vscode.window.showInformationMessage(
          vscode.l10n.t('Added {0} projects.', uris.length)
        );
      }
    }

    return lastSavedId;
  };

  const addWorkspaceFile = async () => {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: false,
      filters: { [vscode.l10n.t('VS Code Workspace')]: ['code-workspace'] },
      openLabel: vscode.l10n.t('Add'),
      title: vscode.l10n.t('Select VS Code Workspace File'),
    });
    if (!uris || uris.length === 0) {
      return;
    }

    const lastSavedId = (await store.saveProject(uris[0].toString())).id;
    refreshUI();

    if (lastSavedId) {
      const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
      const resolved = snapshot.allFlatRecent.find((p) => p.id === lastSavedId);
      if (resolved) {
        promptAddedProjectActions(resolved);
      }
    }
  };

  const openFolderInCurrentWindow = async () => {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: vscode.l10n.t('Open in This Window'),
      title: vscode.l10n.t('Open Folder in Current Window'),
    });
    if (!uris || uris.length === 0) {
      return;
    }
    const rawUri = uris[0].toString();
    const storedPath = toStoredPath(rawUri, homeDir);
    if (!storedPath) {
      return;
    }
    const id = makeProjectId(storedPath);
    store.reloadFromAdapters();
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    const existing =
      snapshot.current.find((p) => p.id === id) ??
      snapshot.allFlatRecent.find((p) => p.id === id);
    const name = inferProjectName(storedPath);
    const resolved: ResolvedProject = existing ?? {
      id,
      storedPath,
      resolvedPath: uris[0].fsPath,
      shortPath: formatShortPath(storedPath, homeDir),
      name,
      displayName: name,
      kind: inferProjectKind(storedPath),
      pinned: false,
      saved: false,
      source: 'recent',
      isCurrent: false,
      isAttached: false,
    };
    await switchInCurrentWindow(resolved, store, focusStore, getConfig());
    refreshUI();
  };

  const openFolderInNewWindow = async () => {
    const uris = await vscode.window.showOpenDialog({
      canSelectFiles: false,
      canSelectFolders: true,
      canSelectMany: false,
      openLabel: vscode.l10n.t('Open in New Window'),
      title: vscode.l10n.t('Open Folder in New Window'),
    });
    if (!uris || uris.length === 0) {
      return;
    }
    const saved = await store.saveProject(uris[0].toString());
    refreshUI();
    const snapshot = store.getSnapshot(getActiveWorkspaceEntries());
    const resolved = snapshot.allFlatRecent.find((p) => p.id === saved.id);
    if (resolved) {
      await openInNewWindow(resolved, store, focusStore, getConfig());
    }
  };

  const removeProjectsWithUndo = async (projects: ResolvedProject[]): Promise<void> => {
    if (projects.length === 0) {
      return;
    }
    const backup = await store.removeProjectsWithBackup(projects.map((p) => p.id));
    refreshUI();

    const hadChanges =
      backup.saved.length > 0 ||
      backup.recent.length > 0 ||
      backup.addedHiddenDiscoveredIds.length > 0;
    if (!hadChanges) {
      return;
    }

    const undoLabel = vscode.l10n.t('Undo');
    const message =
      projects.length === 1
        ? vscode.l10n.t('Removed "{0}" from list.', projects[0].displayName)
        : vscode.l10n.t('Removed {0} projects from list.', projects.length);

    void vscode.window.showInformationMessage(message, undoLabel).then(async (choice) => {
      if (choice === undoLabel) {
        await store.restoreRemovedProjects(backup);
        refreshUI();
      }
    });
  };

  const openQuickPick = (mode: 'currentWindow' | 'newWindow') =>
    showProjectQuickPick(
      store,
      gitCache,
      getConfig(),
      homeDir,
      {
        onAddProject: (fromQuickPick) => addProjectFolder({ fromQuickPick }),
        onOpenFolderInCurrentWindow: openFolderInCurrentWindow,
        onOpenFolderInNewWindow: openFolderInNewWindow,
        onRefresh: () => runScan(true),
        onChanged: refreshUI,
        onOpenFullPanel: (panelMode) => switcherPanel.show(panelMode),
        onRenameAlias: renameProjectAlias,
        onMoveToGroup: (project) => moveProjectsToGroup([project]),
        onRemoveProject: (project) => removeProjectsWithUndo([project]),
        onRevealInOS: revealProjectInOS,
        onOpenTerminal: openProjectTerminal,
        onCopyPath: copyProjectPath,
        onCreateGroup: createGroupInteractive,
        onManageScanRoots: manageScanRootsInteractive,
      },
      { mode, focusStore, existenceCache }
    );

  const renameProjectAlias = async (project: ResolvedProject): Promise<void> => {
    const input = await vscode.window.showInputBox({
      title: vscode.l10n.t('Project Alias'),
      prompt: vscode.l10n.t('Enter project alias (leave empty to clear)'),
      value: project.alias ?? project.name,
    });
    if (input === undefined) {
      return;
    }
    await store.setAlias(project.id, input, project);
    refreshUI();
  };

  const moveProjectsToGroup = async (projects: ResolvedProject[]): Promise<void> => {
    if (projects.length === 0) {
      return;
    }
    store.reloadFromAdapters();
    const groups = store.getGroups();
    const picks: Array<vscode.QuickPickItem & { groupId?: string; createNew?: boolean }> = [
      { label: `$(close) ${vscode.l10n.t('No Group (Ungrouped)')}`, groupId: undefined },
      ...groups.map((g) => ({
        label: `$(folder-library) ${g.name}`,
        groupId: g.id,
      })),
      { label: `$(add) ${vscode.l10n.t('Create New Group...')}`, createNew: true },
    ];

    const placeHolder =
      projects.length === 1
        ? vscode.l10n.t('Select target group for "{0}"', projects[0].displayName)
        : vscode.l10n.t('Select target group for {0} projects', projects.length);

    const selectedPick = await vscode.window.showQuickPick(picks, { placeHolder });
    if (!selectedPick) {
      return;
    }

    let targetGroupId = selectedPick.groupId;
    if (selectedPick.createNew) {
      const name = await vscode.window.showInputBox({
        title: vscode.l10n.t('Group Name'),
        prompt: vscode.l10n.t('Enter new group name'),
        validateInput: (val) =>
          val.trim() ? undefined : vscode.l10n.t('Group name cannot be empty.'),
      });
      if (!name) {
        return;
      }
      const created = await store.createGroup(name);
      targetGroupId = created.id;
    }

    await store.updateProjects(projects, { groupId: targetGroupId });
    refreshUI();
  };

  const createGroupInteractive = async (): Promise<void> => {
    const name = await vscode.window.showInputBox({
      title: vscode.l10n.t('Group Name'),
      prompt: vscode.l10n.t('Enter new group name'),
      validateInput: (val) =>
        val.trim() ? undefined : vscode.l10n.t('Group name cannot be empty.'),
    });
    if (!name) {
      return;
    }
    await store.createGroup(name);
    refreshUI();
  };

  const renameGroupInteractive = async (group: ProjectGroup): Promise<void> => {
    const name = await vscode.window.showInputBox({
      title: vscode.l10n.t('Rename Group'),
      prompt: vscode.l10n.t('Enter new group name'),
      value: group.name,
      validateInput: (val) =>
        val.trim() ? undefined : vscode.l10n.t('Group name cannot be empty.'),
    });
    if (!name) {
      return;
    }
    await store.renameGroup(group.id, name);
    refreshUI();
  };

  const deleteGroupInteractive = async (group: ProjectGroup): Promise<void> => {
    const deleteLabel = vscode.l10n.t('Delete');
    const cancelLabel = vscode.l10n.t('Cancel');
    const choice = await vscode.window.showWarningMessage(
      vscode.l10n.t('Delete group "{0}"? Projects inside will be kept ungrouped.', group.name),
      { modal: true },
      deleteLabel,
      cancelLabel
    );
    if (choice === deleteLabel) {
      await store.deleteGroup(group.id);
      refreshUI();
    }
  };

  const pruneMissingProjects = async (): Promise<void> => {
    let skipped = 0;
    const removed = await store.pruneMissing(async (resolvedPath) => {
      try {
        await fs.access(resolvedPath);
        return true;
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code === 'ENOENT' || code === 'ENOTDIR') return false;
        skipped++;
        return true;
      }
    });
    existenceCache.invalidate();
    refreshUI();
    if (skipped) {
      void vscode.window.showWarningMessage(
        vscode.l10n.t('Removed {0} missing project(s). Kept {1} inaccessible path(s).', removed, skipped)
      );
    } else if (removed === 0) {
      void vscode.window.showInformationMessage(vscode.l10n.t('All project paths are valid.'));
    } else {
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Removed {0} missing project(s).', removed)
      );
    }
  };

  const revealProjectInOS = async (project: ResolvedProject): Promise<void> => {
    if (project.kind === 'remote') {
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Cannot reveal remote URI in local file explorer.')
      );
      return;
    }
    await vscode.commands.executeCommand(
      'revealFileInOS',
      vscode.Uri.file(project.resolvedPath)
    );
  };

  const copyProjectPath = async (project: ResolvedProject): Promise<void> => {
    await vscode.env.clipboard.writeText(project.resolvedPath);
    void vscode.window.showInformationMessage(vscode.l10n.t('Copied path to clipboard.'));
  };

  const openProjectTerminal = async (project: ResolvedProject): Promise<void> => {
    if (project.kind === 'remote') {
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Cannot open local terminal for remote project path directly.')
      );
      return;
    }
    const cwd =
      project.kind === 'workspace'
        ? vscode.Uri.joinPath(vscode.Uri.file(project.resolvedPath), '..').fsPath
        : project.resolvedPath;
    const terminal = vscode.window.createTerminal({ name: project.displayName, cwd });
    terminal.show();
  };

  const manageScanRootsInteractive = async (): Promise<void> => {
    type ScanItem = vscode.QuickPickItem & {
      action?: 'add' | 'addSuggested' | 'settings';
      rootValue?: string;
    };

    const removeButton: vscode.QuickInputButton = {
      iconPath: new vscode.ThemeIcon('trash'),
      tooltip: vscode.l10n.t('Remove Scan Folder'),
    };

    const updateRoots = async (nextRoots: string[]) => {
      await vscode.workspace
        .getConfiguration('projectSwitcher')
        .update('scanRoots', nextRoots, vscode.ConfigurationTarget.Global);
      await runScan(true);
    };

    const qp = vscode.window.createQuickPick<ScanItem>();
    qp.title = vscode.l10n.t('Manage Scan Folders');
    qp.placeholder = vscode.l10n.t('Add or remove directories for automatic project discovery');

    let suggestedRoots: string[] = [];
    let isClosed = false;

    const render = () => {
      const roots = getConfig().scanRoots;
      const items: ScanItem[] = [
        {
          label: `$(new-folder) ${vscode.l10n.t('Add Scan Folder...')}`,
          description: vscode.l10n.t('Automatically discover projects under a parent folder'),
          action: 'add',
        },
      ];
      if (roots.length > 0) {
        items.push({
          label: vscode.l10n.t('Configured Scan Folders'),
          kind: vscode.QuickPickItemKind.Separator,
        });
        for (const root of roots) {
          items.push({
            label: `$(folder-library) ${root}`,
            rootValue: root,
            buttons: [removeButton],
          });
        }
      }
      if (suggestedRoots.length > 0) {
        items.push({
          label: vscode.l10n.t('Suggested Scan Folders'),
          kind: vscode.QuickPickItemKind.Separator,
        });
        for (const suggested of suggestedRoots) {
          items.push({
            label: `$(add) ${suggested}`,
            description: vscode.l10n.t('Detected on disk · Click to add and scan'),
            action: 'addSuggested',
            rootValue: suggested,
          });
        }
      }
      items.push(
        { label: '', kind: vscode.QuickPickItemKind.Separator },
        {
          label: `$(gear) ${vscode.l10n.t('Open Scan Settings')}`,
          action: 'settings',
        }
      );
      qp.items = items;
    };

    const refreshSuggestions = async () => {
      const detected = await detectSuggestedScanRoots(homeDir, getConfig().scanRoots);
      if (isClosed) {
        return;
      }
      suggestedRoots = detected;
      render();
    };

    await new Promise<void>((resolve) => {
      qp.onDidHide(() => {
        isClosed = true;
        qp.dispose();
        resolve();
      });
      qp.onDidTriggerItemButton(async (event) => {
        const rootValue = event.item.rootValue;
        if (!rootValue) {
          return;
        }
        const nextRoots = getConfig().scanRoots.filter((r) => r !== rootValue);
        await updateRoots(nextRoots);
        await refreshSuggestions();
      });
      qp.onDidAccept(async () => {
        const picked = qp.selectedItems[0];
        if (!picked) {
          return;
        }
        if (picked.action === 'settings') {
          qp.hide();
          await vscode.commands.executeCommand(
            'workbench.action.openSettings',
            'projectSwitcher.scanRoots'
          );
          return;
        }
        if (picked.action === 'addSuggested' && picked.rootValue) {
          const current = getConfig().scanRoots;
          if (!current.includes(picked.rootValue)) {
            await updateRoots([...current, picked.rootValue]);
            void vscode.window.showInformationMessage(
              vscode.l10n.t('Added {0} scan folder(s).', 1)
            );
          }
          await refreshSuggestions();
          return;
        }
        if (picked.action === 'add') {
          qp.hide();
          const uris = await vscode.window.showOpenDialog({
            canSelectFiles: false,
            canSelectFolders: true,
            canSelectMany: true,
            openLabel: vscode.l10n.t('Add'),
            title: vscode.l10n.t('Select Parent Folder to Scan'),
          });
          if (!uris || uris.length === 0) {
            return;
          }
          const current = getConfig().scanRoots;
          const seen = new Set(current);
          const nextRoots = [...current];
          let addedCount = 0;
          for (const uri of uris) {
            const stored = toStoredPath(uri.fsPath, homeDir);
            if (stored && !seen.has(stored)) {
              seen.add(stored);
              nextRoots.push(stored);
              addedCount++;
            }
          }
          if (addedCount > 0) {
            await updateRoots(nextRoots);
            void vscode.window.showInformationMessage(
              vscode.l10n.t('Added {0} scan folder(s).', addedCount)
            );
          }
        }
      });
      render();
      qp.show();
      void refreshSuggestions();
    });
  };

  const restoreHiddenDiscoveredInteractive = async (): Promise<void> => {
    store.reloadFromAdapters();
    const hidden = store.getHiddenDiscoveredEntries();
    if (hidden.length === 0) {
      void vscode.window.showInformationMessage(
        vscode.l10n.t('No hidden discovered projects.')
      );
      return;
    }
    const picked = await vscode.window.showQuickPick(
      hidden.map((entry) => ({
        label: `$(folder) ${entry.name}`,
        description: entry.storedPath,
        entry,
      })),
      {
        canPickMany: true,
        title: vscode.l10n.t('Restore Hidden Projects'),
        placeHolder: vscode.l10n.t('Select hidden discovered projects to show again'),
      }
    );
    if (!picked || picked.length === 0) {
      return;
    }
    const restored = await store.unhideDiscovered(picked.map((item) => item.entry.id));
    refreshUI();
    void vscode.window.showInformationMessage(
      vscode.l10n.t('Restored {0} discovered project(s).', restored)
    );
  };

  const exportProjectsJson = async (): Promise<void> => {
    store.reloadFromAdapters();
    const uri = await vscode.window.showSaveDialog({
      title: vscode.l10n.t('Export Projects JSON'),
      filters: { JSON: ['json'] },
      defaultUri: vscode.Uri.file(`${homeDir}/projdeck-export.json`),
    });
    if (!uri) {
      return;
    }
    await vscode.workspace.fs.writeFile(uri, Buffer.from(store.exportJson(), 'utf8'));
    void vscode.window.showInformationMessage(vscode.l10n.t('Exported project configuration.'));
  };

  const importProjectsJson = async (): Promise<void> => {
    const uris = await vscode.window.showOpenDialog({
      title: vscode.l10n.t('Import Projects JSON'),
      canSelectFiles: true,
      canSelectFolders: false,
      canSelectMany: false,
      filters: { JSON: ['json'] },
    });
    if (!uris || uris.length === 0) {
      return;
    }
    const mergeLabel = vscode.l10n.t('Merge with existing');
    const replaceLabel = vscode.l10n.t('Replace existing');
    const modePick = await vscode.window.showQuickPick([mergeLabel, replaceLabel], {
      placeHolder: vscode.l10n.t('How should the imported projects be applied?'),
    });
    if (!modePick) {
      return;
    }

    if (modePick === replaceLabel) {
      const confirm = await vscode.window.showWarningMessage(
        vscode.l10n.t('Replace all saved projects and groups with the imported data?'),
        { modal: true },
        replaceLabel
      );
      if (confirm !== replaceLabel) return;
    }
    try {
      const bytes = await vscode.workspace.fs.readFile(uris[0]);
      const summary = await store.importJson(
        Buffer.from(bytes).toString('utf8'),
        modePick === replaceLabel ? 'replace' : 'merge'
      );
      refreshUI();
      void vscode.window.showInformationMessage(
        vscode.l10n.t(
          'Imported {0} group(s) and {1} project(s).',
          summary.groupsAdded,
          summary.projectsAdded
        )
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      void vscode.window.showErrorMessage(vscode.l10n.t('Failed to import JSON: {0}', message));
    }
  };

  const switcherPanel = new ProjectSwitcherPanel(
    context.extensionUri,
    store,
    gitCache,
    existenceCache,
    getConfig,
    homeDir,
    focusStore,
    {
      onAddProject: (opts) => addProjectFolder(opts),
      onAddWorkspaceFile: addWorkspaceFile,
      onOpenFolderInCurrentWindow: openFolderInCurrentWindow,
      onOpenFolderInNewWindow: openFolderInNewWindow,
      onRefresh: async () => {
        store.reloadFromAdapters();
        await runScan(true);
      },
      onChanged: refreshUI,
      onRenameAlias: renameProjectAlias,
      onMoveProjectsToGroup: moveProjectsToGroup,
      onRemoveProjects: removeProjectsWithUndo,
      onRevealInOS: revealProjectInOS,
      onOpenTerminal: openProjectTerminal,
      onCopyPath: copyProjectPath,
      onCreateGroup: createGroupInteractive,
      onRenameGroup: renameGroupInteractive,
      onDeleteGroup: deleteGroupInteractive,
      onManageScanRoots: manageScanRootsInteractive,
      onRestoreHiddenDiscovered: restoreHiddenDiscoveredInteractive,
      onPruneMissing: pruneMissingProjects,
      onExportJson: exportProjectsJson,
      onImportJson: importProjectsJson,
    }
  );

  const openSwitcher = (mode: 'currentWindow' | 'newWindow') => {
    if (getConfig().switcherStyle === 'quickPick') {
      return openQuickPick(mode);
    }
    switcherPanel.show(mode);
    return undefined;
  };

  context.subscriptions.push(
    statusBar,
    gitWatcher,
    switcherPanel,
    { dispose: disposeActiveQuickPickSession },
    vscode.window.onDidChangeWindowState((e) => {
      if (e.focused) {
        store.reloadFromAdapters();
        refreshUI();
      }
    }),
    vscode.workspace.onDidChangeWorkspaceFolders(() => {
      void recordActivePrimary(false);
      void gitWatcher.syncToWorkspace();
    }),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (!e.affectsConfiguration('projectSwitcher')) {
        return;
      }
      const cfg = getConfig();
      store.setMaxRecentItems(cfg.maxRecentItems);
      if (e.affectsConfiguration('projectSwitcher.showGitBranch')) {
        void gitWatcher.syncToWorkspace();
      }
      if (
        e.affectsConfiguration('projectSwitcher.scanRoots') ||
        e.affectsConfiguration('projectSwitcher.scanDepth') ||
        e.affectsConfiguration('projectSwitcher.scanIgnore') ||
        e.affectsConfiguration('projectSwitcher.scanMarkers')
      ) {
        void runScan(true);
      } else {
        refreshUI();
      }
    }),
    vscode.commands.registerCommand('projectSwitcher.showOverlay', () => openQuickPick('currentWindow')),
    vscode.commands.registerCommand('projectSwitcher.quickSwitch', () => {
      if (getConfig().switcherStyle === 'quickPick' && toggleActiveQuickPickMode()) {
        return undefined;
      }
      return openSwitcher('currentWindow');
    }),
    vscode.commands.registerCommand('projectSwitcher.openPanel', () =>
      switcherPanel.show('currentWindow')
    ),
    vscode.commands.registerCommand('projectSwitcher.quickOpenInNewWindow', () => {
      if (getConfig().switcherStyle === 'quickPick' && setActiveQuickPickMode('newWindow')) {
        return undefined;
      }
      return openSwitcher('newWindow');
    }),
    vscode.commands.registerCommand(
      'projectSwitcher.quickPickOpenAlternate',
      triggerQuickPickAlternateOpen
    ),
    vscode.commands.registerCommand(
      'projectSwitcher.quickPickToggleAttach',
      triggerQuickPickToggleAttach
    ),
    vscode.commands.registerCommand(
      'projectSwitcher.openFolderInCurrentWindow',
      openFolderInCurrentWindow
    ),
    vscode.commands.registerCommand('projectSwitcher.openFolderInNewWindow', openFolderInNewWindow),
    vscode.commands.registerCommand('projectSwitcher.openEmptyNewWindow', openEmptyNewWindow),
    vscode.commands.registerCommand('projectSwitcher.switchPrevious', async () => {
      store.reloadFromAdapters();
      const prev = store.getPreviousProject(getPrimaryWorkspaceRawUri());
      if (!prev) {
        void vscode.window.showInformationMessage(
          vscode.l10n.t('No previous project found in history.')
        );
        return;
      }
      await switchInCurrentWindow(prev, store, focusStore, getConfig());
    }),
    vscode.commands.registerCommand('projectSwitcher.openInCurrentWindow', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await switchInCurrentWindow(project, store, focusStore, getConfig());
      refreshUI();
    }),
    vscode.commands.registerCommand('projectSwitcher.attachToWorkspace', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      const cfg = getConfig();
      await attachToWorkspace(project, store, homeDir, cfg);
      refreshUI();
    }),
    vscode.commands.registerCommand('projectSwitcher.detachFromWorkspace', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await detachFromWorkspace(project, homeDir);
      refreshUI();
    }),
    vscode.commands.registerCommand('projectSwitcher.openInNewWindow', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await openInNewWindow(project, store, focusStore, getConfig());
    }),
    vscode.commands.registerCommand('projectSwitcher.saveWorkspace', () =>
      vscode.commands.executeCommand('workbench.action.saveWorkspaceAs')
    ),
    vscode.commands.registerCommand('projectSwitcher.addProject', () => addProjectFolder()),
    vscode.commands.registerCommand('projectSwitcher.addProjectToGroup', async (arg?: unknown) => {
      const group = await pickGroup(arg);
      if (group) await addProjectFolder({ groupId: group.id });
    }),
    vscode.commands.registerCommand('projectSwitcher.addWorkspaceFile', addWorkspaceFile),
    vscode.commands.registerCommand('projectSwitcher.saveCurrentProject', async () => {
      const primary = getPrimaryWorkspaceRawUri();
      if (!primary) {
        void vscode.window.showInformationMessage(
          vscode.l10n.t('No workspace or folder is currently open.')
        );
        return;
      }
      const saved = await store.saveProject(primary);
      refreshUI();
      void vscode.window.showInformationMessage(
        vscode.l10n.t('Saved current project "{0}".', saved.alias || saved.name)
      );
    }),
    vscode.commands.registerCommand(
      'projectSwitcher.togglePin',
      async (arg?: unknown, selected?: unknown) => {
        const projects = await pickProjects(arg, selected);
        if (projects.length === 0) {
          return;
        }
        await store.updateProjects(projects, { pinned: true });
        refreshUI();
      }
    ),
    vscode.commands.registerCommand(
      'projectSwitcher.unpin',
      async (arg?: unknown, selected?: unknown) => {
        const projects = await pickProjects(arg, selected);
        if (projects.length === 0) {
          return;
        }
        await store.updateProjects(projects, { pinned: false });
        refreshUI();
      }
    ),
    vscode.commands.registerCommand('projectSwitcher.renameAlias', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await renameProjectAlias(project);
    }),
    vscode.commands.registerCommand(
      'projectSwitcher.moveToGroup',
      async (arg?: unknown, selected?: unknown) => {
        await moveProjectsToGroup(await pickProjects(arg, selected));
      }
    ),
    vscode.commands.registerCommand(
      'projectSwitcher.removeProject',
      async (arg?: unknown, selected?: unknown) => {
        const projects = await pickProjects(arg, selected);
        await removeProjectsWithUndo(projects);
      }
    ),
    vscode.commands.registerCommand('projectSwitcher.createGroup', () => createGroupInteractive()),
    vscode.commands.registerCommand('projectSwitcher.renameGroup', async (arg?: unknown) => {
      const group = await pickGroup(arg);
      if (!group) {
        return;
      }
      await renameGroupInteractive(group);
    }),
    vscode.commands.registerCommand('projectSwitcher.moveGroupUp', async (arg?: unknown) => {
      const group = await pickGroup(arg);
      if (!group) {
        return;
      }
      if (await store.moveGroupByOffset(group.id, -1)) {
        refreshUI();
      }
    }),
    vscode.commands.registerCommand('projectSwitcher.moveGroupDown', async (arg?: unknown) => {
      const group = await pickGroup(arg);
      if (!group) {
        return;
      }
      if (await store.moveGroupByOffset(group.id, 1)) {
        refreshUI();
      }
    }),
    vscode.commands.registerCommand('projectSwitcher.deleteGroup', async (arg?: unknown) => {
      const group = await pickGroup(arg);
      if (!group) {
        return;
      }
      await deleteGroupInteractive(group);
    }),
    vscode.commands.registerCommand('projectSwitcher.refresh', () => {
      store.reloadFromAdapters();
      return runScan(true);
    }),
    vscode.commands.registerCommand('projectSwitcher.pruneMissing', pruneMissingProjects),
    vscode.commands.registerCommand('projectSwitcher.revealInOS', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await revealProjectInOS(project);
    }),
    vscode.commands.registerCommand('projectSwitcher.copyPath', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await copyProjectPath(project);
    }),
    vscode.commands.registerCommand('projectSwitcher.openTerminal', async (arg?: unknown) => {
      const project = extractProject(arg) ?? (await pickProjectInteractive());
      if (!project) {
        return;
      }
      await openProjectTerminal(project);
    }),
    vscode.commands.registerCommand('projectSwitcher.manageScanRoots', manageScanRootsInteractive),
    vscode.commands.registerCommand(
      'projectSwitcher.restoreHiddenDiscovered',
      restoreHiddenDiscoveredInteractive
    ),
    vscode.commands.registerCommand('projectSwitcher.exportJson', exportProjectsJson),
    vscode.commands.registerCommand('projectSwitcher.importJson', importProjectsJson)
  );

  // Initial population without blocking extension activation
  void recordActivePrimary(true);
  void gitWatcher.syncToWorkspace();
  void runScan(false);
}

export function deactivate(): void {}
