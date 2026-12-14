import * as vscode from 'vscode';
import type { GitBranchCache } from '../core/git.js';
import type { ProjectStore } from '../core/store.js';
import type { ProjectGroup, ProjectSnapshot, ResolvedProject } from '../core/types.js';
import type { ProjectSwitcherConfig } from './config.js';
import { getActiveWorkspaceEntries } from './switcher.js';

export type TreeViewMode = 'grouped' | 'recent';

export type ProjectLocation = 'current' | 'pinned' | 'group' | 'recent' | 'discovered' | 'flat';

export type TreeNode =
  | { kind: 'section'; section: 'current' | 'pinned' | 'recent' | 'discovered'; projects: ResolvedProject[]; isMultiRoot?: boolean }
  | { kind: 'group'; group: ProjectGroup; projects: ResolvedProject[] }
  | { kind: 'project'; project: ResolvedProject; location: ProjectLocation };

const DND_MIME = 'application/vnd.code.tree.projectswitcher.projects';
const DND_GROUP_MIME = 'application/vnd.code.tree.projectswitcher.groups';

const LOCATION_PRIORITY: readonly ProjectLocation[] = [
  'current',
  'pinned',
  'group',
  'recent',
  'discovered',
  'flat',
];

function getProjectThemeIcon(project: ResolvedProject): vscode.ThemeIcon {
  if (project.isCurrent) {
    return new vscode.ThemeIcon('folder-active', new vscode.ThemeColor('charts.green'));
  }
  if (project.isAttached) {
    return new vscode.ThemeIcon('root-folder', new vscode.ThemeColor('charts.blue'));
  }
  if (project.kind === 'workspace') {
    return new vscode.ThemeIcon('root-folder');
  }
  if (project.pinned) {
    return new vscode.ThemeIcon('pinned', new vscode.ThemeColor('charts.yellow'));
  }
  if (project.kind === 'remote') {
    return new vscode.ThemeIcon('remote');
  }
  return new vscode.ThemeIcon('folder');
}

export class ProjectTreeDataProvider
  implements vscode.TreeDataProvider<TreeNode>, vscode.TreeDragAndDropController<TreeNode>
{
  readonly dropMimeTypes = [DND_MIME, DND_GROUP_MIME];
  readonly dragMimeTypes = [DND_MIME, DND_GROUP_MIME];

  private readonly _onDidChangeTreeData = new vscode.EventEmitter<TreeNode | undefined | void>();
  readonly onDidChangeTreeData = this._onDidChangeTreeData.event;

  private viewMode: TreeViewMode = 'grouped';
  private modelBuilt = false;
  private rootNodes: TreeNode[] = [];
  private childrenMap = new Map<TreeNode, TreeNode[]>();
  private parentMap = new Map<TreeNode, TreeNode | undefined>();
  private projectNodesById = new Map<string, Extract<TreeNode, { kind: 'project' }>[]>();
  private groupNodesById = new Map<string, Extract<TreeNode, { kind: 'group' }>>();
  private prefetchGeneration = 0;
  private visible = false;

  constructor(
    private readonly store: ProjectStore,
    private readonly gitCache: GitBranchCache,
    private getConfig: () => ProjectSwitcherConfig,
    initialMode: TreeViewMode = 'grouped',
    private readonly onModeChange?: (mode: TreeViewMode) => void,
    private readonly onChanged: () => void = () => this.refresh()
  ) {
    this.viewMode = initialMode;
  }

  getViewMode(): TreeViewMode {
    return this.viewMode;
  }

  toggleViewMode(): TreeViewMode {
    this.viewMode = this.viewMode === 'grouped' ? 'recent' : 'grouped';
    this.onModeChange?.(this.viewMode);
    this.refresh();
    return this.viewMode;
  }

  setVisible(visible: boolean): void {
    this.visible = visible;
    if (!visible) {
      this.prefetchGeneration++;
    }
  }

  refresh(): void {
    this.modelBuilt = false;
    if (!this.visible) {
      return;
    }
    this.ensureModel();
    this._onDidChangeTreeData.fire();
  }

  ensureModel(): void {
    if (!this.modelBuilt) {
      this.rebuildModel();
    }
  }

  findProjectNode(
    projectId: string,
    preferredLocation?: ProjectLocation
  ): Extract<TreeNode, { kind: 'project' }> | undefined {
    this.ensureModel();
    const candidates = this.projectNodesById.get(projectId);
    if (!candidates || candidates.length === 0) {
      return undefined;
    }
    if (preferredLocation) {
      const exact = candidates.find((node) => node.location === preferredLocation);
      if (exact) {
        return exact;
      }
    }
    for (const loc of LOCATION_PRIORITY) {
      const match = candidates.find((node) => node.location === loc);
      if (match) {
        return match;
      }
    }
    return candidates[0];
  }

  findGroupNode(groupId: string): Extract<TreeNode, { kind: 'group' }> | undefined {
    this.ensureModel();
    return this.groupNodesById.get(groupId);
  }

  private rebuildModel(): void {
    this.modelBuilt = true;
    const snapshot = this.store.getSnapshot(getActiveWorkspaceEntries());

    const roots: TreeNode[] = [];
    const childrenMap = new Map<TreeNode, TreeNode[]>();
    const parentMap = new Map<TreeNode, TreeNode | undefined>();
    const projectNodesById = new Map<string, Extract<TreeNode, { kind: 'project' }>[]>();
    const groupNodesById = new Map<string, Extract<TreeNode, { kind: 'group' }>>();

    const registerProjectNode = (
      project: ResolvedProject,
      location: ProjectLocation,
      parent: TreeNode | undefined
    ): Extract<TreeNode, { kind: 'project' }> => {
      const node: Extract<TreeNode, { kind: 'project' }> = {
        kind: 'project',
        project,
        location,
      };
      parentMap.set(node, parent);
      const list = projectNodesById.get(project.id);
      if (list) {
        list.push(node);
      } else {
        projectNodesById.set(project.id, [node]);
      }
      return node;
    };

    const addSection = (
      section: 'current' | 'pinned' | 'recent' | 'discovered',
      projects: ResolvedProject[],
      isMultiRoot?: boolean
    ) => {
      const secNode: TreeNode = { kind: 'section', section, projects, isMultiRoot };
      roots.push(secNode);
      parentMap.set(secNode, undefined);
      const kids = projects.map((p) => registerProjectNode(p, section, secNode));
      childrenMap.set(secNode, kids);
    };

    if (this.viewMode === 'recent') {
      if (snapshot.current.length > 0) {
        addSection(
          'current',
          snapshot.current,
          (vscode.workspace.workspaceFolders?.length ?? 0) > 1
        );
      }
      for (const project of snapshot.allFlatRecent) {
        roots.push(registerProjectNode(project, 'flat', undefined));
      }
    } else {
      if (snapshot.current.length > 0) {
        addSection(
          'current',
          snapshot.current,
          (vscode.workspace.workspaceFolders?.length ?? 0) > 1
        );
      }
      if (snapshot.pinned.length > 0) {
        addSection('pinned', snapshot.pinned);
      }
      for (const { group, projects } of snapshot.groups) {
        const grpNode: Extract<TreeNode, { kind: 'group' }> = {
          kind: 'group',
          group,
          projects,
        };
        roots.push(grpNode);
        parentMap.set(grpNode, undefined);
        groupNodesById.set(group.id, grpNode);
        const kids = projects.map((p) => registerProjectNode(p, 'group', grpNode));
        childrenMap.set(grpNode, kids);
      }
      if (snapshot.recent.length > 0) {
        addSection('recent', snapshot.recent);
      }
      if (snapshot.discovered.length > 0) {
        addSection('discovered', snapshot.discovered);
      }
    }

    this.rootNodes = roots;
    this.childrenMap = childrenMap;
    this.parentMap = parentMap;
    this.projectNodesById = projectNodesById;
    this.groupNodesById = groupNodesById;

    const generation = ++this.prefetchGeneration;
    if (this.visible && this.getConfig().showGitBranch) {
      void this.prefetchMissingBranches(snapshot, generation);
    }
  }

  private async prefetchMissingBranches(snapshot: ProjectSnapshot, gen: number): Promise<void> {
    const uncachedPaths = new Set<string>();

    const collect = (projects: readonly ResolvedProject[]) => {
      for (const p of projects) {
        if (p.kind === 'folder' && !this.gitCache.hasFresh(p.resolvedPath)) {
          uncachedPaths.add(p.resolvedPath);
        }
      }
    };

    collect(snapshot.current);
    collect(snapshot.allFlatRecent);

    if (uncachedPaths.size === 0) {
      return;
    }

    const branches = await Promise.all(
      Array.from(uncachedPaths).map((dirPath) => this.gitCache.getBranch(dirPath))
    );
    if (gen !== this.prefetchGeneration) {
      return;
    }

    if (branches.some((b) => Boolean(b))) {
      this._onDidChangeTreeData.fire();
    }
  }

  getParent(element: TreeNode): TreeNode | undefined {
    this.ensureModel();
    return this.parentMap.get(element);
  }

  getTreeItem(element: TreeNode): vscode.TreeItem {
    if (element.kind === 'section') {
      const titles: Record<typeof element.section, string> = {
        current: vscode.l10n.t('Current & Attached'),
        pinned: vscode.l10n.t('Pinned'),
        recent: vscode.l10n.t('Recent'),
        discovered: vscode.l10n.t('Discovered'),
      };
      const defaultState =
        element.section === 'discovered' && element.projects.length > 15
          ? vscode.TreeItemCollapsibleState.Collapsed
          : vscode.TreeItemCollapsibleState.Expanded;

      const item = new vscode.TreeItem(titles[element.section], defaultState);
      item.id = `section:${element.section}`;
      item.description = `${element.projects.length}`;
      item.contextValue =
        element.section === 'current' && element.isMultiRoot
          ? 'section:current:multiroot'
          : `section:${element.section}`;
      return item;
    }

    if (element.kind === 'group') {
      const item = new vscode.TreeItem(
        element.group.name,
        element.projects.length > 0
          ? vscode.TreeItemCollapsibleState.Expanded
          : vscode.TreeItemCollapsibleState.Collapsed
      );
      item.id = `group:${element.group.id}`;
      item.iconPath = new vscode.ThemeIcon('folder-library');
      item.description = `${element.projects.length}`;
      item.contextValue = 'group';
      return item;
    }

    // Project node
    const { project, location } = element;
    const item = new vscode.TreeItem(project.displayName, vscode.TreeItemCollapsibleState.None);
    item.id = `${location}:${project.id}`;
    item.iconPath = getProjectThemeIcon(project);

    const cfg = this.getConfig();
    const cachedBranch =
      cfg.showGitBranch && project.kind === 'folder'
        ? this.gitCache.peekBranch(project.resolvedPath)
        : undefined;
    item.description = cachedBranch ? `${cachedBranch} · ${project.shortPath}` : project.shortPath;

    if (location === 'current' && project.isAttached) {
      item.contextValue = 'attachedProject';
    } else {
      const attachFlag = project.isCurrent || project.isAttached ? 'active' : 'attachable';
      const pinFlag = project.pinned ? 'pinned' : 'unpinned';
      item.contextValue = `project:${attachFlag}:${pinFlag}`;
    }

    if (cfg.treeClickAction !== 'none') {
      const clickTitle =
        cfg.treeClickAction === 'newWindow'
          ? vscode.l10n.t('Open in New Window')
          : cfg.treeClickAction === 'prompt'
            ? vscode.l10n.t('Open Project')
            : vscode.l10n.t('Switch in Current Window');
      item.command = {
        command: 'projectSwitcher.treeItemClick',
        title: clickTitle,
        arguments: [element],
      };
    }

    return item;
  }

  async resolveTreeItem(
    item: vscode.TreeItem,
    element: TreeNode
  ): Promise<vscode.TreeItem> {
    if (element.kind !== 'project') {
      return item;
    }

    const { project } = element;
    const cfg = this.getConfig();
    const branch =
      cfg.showGitBranch && project.kind === 'folder'
        ? await this.gitCache.getBranch(project.resolvedPath)
        : undefined;

    item.description = branch ? `${branch} · ${project.shortPath}` : project.shortPath;
    item.tooltip = this.buildTooltip(project, branch);
    return item;
  }

  private buildTooltip(project: ResolvedProject, branch?: string): vscode.MarkdownString {
    const md = new vscode.MarkdownString(undefined, true);
    md.supportThemeIcons = true;

    const statusBadge = project.isCurrent
      ? ` $(folder-active) **${vscode.l10n.t('Active')}**`
      : project.isAttached
        ? ` $(root-folder) **${vscode.l10n.t('Attached')}**`
        : '';

    md.appendMarkdown(`**${escapeMarkdown(project.displayName)}**${statusBadge}\n\n`);
    md.appendMarkdown(`$(folder) ${vscode.l10n.t('Path')}: \`${project.shortPath}\`\n\n`);

    if (branch) {
      md.appendMarkdown(`$(git-branch) ${vscode.l10n.t('Branch')}: \`${branch}\`\n\n`);
    }

    const kindLabel =
      project.kind === 'workspace'
        ? vscode.l10n.t('Workspace')
        : project.kind === 'remote'
          ? vscode.l10n.t('Remote')
          : vscode.l10n.t('Folder');
    md.appendMarkdown(`$(tag) ${vscode.l10n.t('Type')}: ${kindLabel}\n\n`);

    if (project.groupName) {
      md.appendMarkdown(`$(folder-library) ${vscode.l10n.t('Group')}: ${escapeMarkdown(project.groupName)}\n\n`);
    }

    if (project.lastOpenedAt) {
      const formatted = new Date(project.lastOpenedAt).toLocaleString();
      md.appendMarkdown(`$(history) ${vscode.l10n.t('Last Opened')}: ${formatted}`);
    }

    return md;
  }

  getChildren(element?: TreeNode): TreeNode[] {
    this.ensureModel();
    if (!element) {
      return this.rootNodes;
    }
    return this.childrenMap.get(element) ?? [];
  }

  handleDrag(
    source: readonly TreeNode[],
    dataTransfer: vscode.DataTransfer
  ): void {
    const projects = source
      .filter((node): node is Extract<TreeNode, { kind: 'project' }> => node.kind === 'project')
      .map((node) => node.project);

    if (projects.length > 0) {
      dataTransfer.set(DND_MIME, new vscode.DataTransferItem(projects));
      return;
    }

    const firstGroup = source.find(
      (node): node is Extract<TreeNode, { kind: 'group' }> => node.kind === 'group'
    );
    if (firstGroup) {
      dataTransfer.set(DND_GROUP_MIME, new vscode.DataTransferItem(firstGroup.group));
    }
  }

  async handleDrop(
    target: TreeNode | undefined,
    dataTransfer: vscode.DataTransfer
  ): Promise<void> {
    const groupItem = dataTransfer.get(DND_GROUP_MIME);
    if (groupItem && target?.kind === 'group') {
      const draggedGroup = groupItem.value as ProjectGroup | undefined;
      if (draggedGroup && draggedGroup.id !== target.group.id) {
        if (await this.store.reorderGroup(draggedGroup.id, target.group.id)) {
          this.onChanged();
        }
      }
      return;
    }

    const item = dataTransfer.get(DND_MIME);
    if (!item) {
      return;
    }
    const dragged = item.value as ResolvedProject[] | undefined;
    if (!Array.isArray(dragged) || dragged.length === 0) {
      return;
    }

    const targetGroupId =
      target?.kind === 'group'
        ? target.group.id
        : target?.kind === 'project' && target.location === 'group'
          ? target.project.groupId
          : undefined;

    const dropToPinned =
      (target?.kind === 'section' && target.section === 'pinned') ||
      (target?.kind === 'project' && target.location === 'pinned');

    const dropToRecent =
      !target ||
      (target.kind === 'section' && target.section === 'recent') ||
      (target.kind === 'project' && target.location === 'recent');

    if (dropToPinned) {
      await this.store.updateProjects(dragged, { pinned: true });
    } else if (targetGroupId || dropToRecent) {
      await this.store.updateProjects(dragged, { pinned: false, groupId: targetGroupId });
    } else {
      return;
    }

    this.onChanged();
  }
}

function escapeMarkdown(value: string): string {
  return value.replace(/[\\`*_{}[\]()#+\-.!]/g, '\\$&');
}
