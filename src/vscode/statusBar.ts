import * as vscode from 'vscode';
import type { GitBranchCache } from '../core/git.js';
import type { ProjectStore } from '../core/store.js';
import type { ProjectSwitcherConfig } from './config.js';
import { getActiveWorkspaceEntries, resolveProjectGitDir } from './switcher.js';

function escapeMarkdown(value: string): string {
  return value.replace(/[\\`*_{}[\]()#+\-.!]/g, '\\$&');
}

export class ProjectStatusBar implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private readonly newWindowItem: vscode.StatusBarItem;
  private generation = 0;

  constructor(
    private readonly store: ProjectStore,
    private readonly gitCache: GitBranchCache,
    private readonly getConfig: () => ProjectSwitcherConfig
  ) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 1000);
    this.item.command = 'projectSwitcher.quickSwitch';

    this.newWindowItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 999);
    this.newWindowItem.command = 'projectSwitcher.quickOpenInNewWindow';
    this.newWindowItem.text = '$(empty-window)';
  }

  private buildTooltip(
    headerLines: string[],
    quickShortcut: string,
    newWindowShortcut: string
  ): vscode.MarkdownString {
    const md = new vscode.MarkdownString(undefined, true);
    md.isTrusted = {
      enabledCommands: [
        'projectSwitcher.quickSwitch',
        'projectSwitcher.openFolderInCurrentWindow',
        'projectSwitcher.quickOpenInNewWindow',
        'projectSwitcher.switchPrevious',
        'projectSwitcher.addProject',
      ],
    };
    md.supportThemeIcons = true;

    for (const line of headerLines) {
      md.appendMarkdown(`${line}\n\n`);
    }

    md.appendMarkdown(
      `[$(arrow-swap) ${vscode.l10n.t('Quick Switch')} (${quickShortcut})](command:projectSwitcher.quickSwitch)` +
        ` · [$(folder-opened) ${vscode.l10n.t('Open Folder')}](command:projectSwitcher.openFolderInCurrentWindow)` +
        ` · [$(empty-window) ${vscode.l10n.t('New Window')} (${newWindowShortcut})](command:projectSwitcher.quickOpenInNewWindow)` +
        ` · [$(history) ${vscode.l10n.t('Previous')}](command:projectSwitcher.switchPrevious)` +
        ` · [$(new-folder) ${vscode.l10n.t('Add')}](command:projectSwitcher.addProject)`
    );

    return md;
  }

  async update(): Promise<void> {
    const generation = ++this.generation;
    const cfg = this.getConfig();
    if (!cfg.showStatusBar) {
      this.item.hide();
      this.newWindowItem.hide();
      return;
    }

    const quickShortcut = process.platform === 'darwin' ? 'Cmd+Alt+P' : 'Ctrl+Alt+P';
    const newWindowShortcut =
      process.platform === 'darwin' ? 'Cmd+Alt+N' : 'Ctrl+Alt+N';

    this.newWindowItem.tooltip = vscode.l10n.t(
      'Open Project in New Window ({0})',
      newWindowShortcut
    );
    if (cfg.showNewWindowStatusBar) {
      this.newWindowItem.show();
    } else {
      this.newWindowItem.hide();
    }

    const primary = this.store.getPrimaryProject(getActiveWorkspaceEntries());

    if (!primary) {
      this.item.text = `$(folder) ${vscode.l10n.t('Switch Project')}`;
      this.item.tooltip = this.buildTooltip(
        [vscode.l10n.t('No open project')],
        quickShortcut,
        newWindowShortcut
      );
      this.item.show();
      return;
    }

    const attachedCount = Math.max(0, (vscode.workspace.workspaceFolders?.length ?? 1) - 1);
    const suffix = attachedCount > 0 ? ` (+${attachedCount})` : '';
    const icon = attachedCount > 0 ? '$(root-folder-opened)' : '$(folder-opened)';
    this.item.text = `${icon} ${primary.displayName}${suffix}`;

    let branch: string | undefined;
    if (cfg.showGitBranch && primary.kind === 'folder') {
      branch = await this.gitCache.getBranch(primary.resolvedPath);
      if (generation !== this.generation) {
        return;
      }
    } else if (cfg.showGitBranch && primary.kind === 'workspace') {
      const gitDir = await resolveProjectGitDir(primary);
      if (generation !== this.generation) {
        return;
      }
      if (gitDir) {
        branch = await this.gitCache.getBranch(gitDir);
        if (generation !== this.generation) {
          return;
        }
      }
    }

    const headerLines = [
      `**${escapeMarkdown(primary.displayName)}**`,
      `$(folder) \`${primary.shortPath}\`${branch ? ` · $(git-branch) \`${branch}\`` : ''}`,
    ];

    this.item.tooltip = this.buildTooltip(headerLines, quickShortcut, newWindowShortcut);
    this.item.show();
  }

  dispose(): void {
    this.generation++;
    this.item.dispose();
    this.newWindowItem.dispose();
  }
}
