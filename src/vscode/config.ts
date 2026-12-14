import * as vscode from 'vscode';

export type TreeClickAction = 'prompt' | 'switch' | 'newWindow' | 'none';
export type SwitcherStyle = 'panel' | 'quickPick';

export interface ProjectSwitcherConfig {
  scanRoots: string[];
  scanDepth: number;
  scanIgnore: string[];
  scanMarkers: string[];
  switcherStyle: SwitcherStyle;
  treeClickAction: TreeClickAction;
  showGitBranch: boolean;
  showStatusBar: boolean;
  showNewWindowStatusBar: boolean;
  autoFocusOnChange: boolean;
  maxRecentItems: number;
}

export function getConfig(): ProjectSwitcherConfig {
  const cfg = vscode.workspace.getConfiguration('projectSwitcher');
  const treeClickAction = cfg.get<string>('treeClickAction', 'prompt');
  return {
    scanRoots: cfg.get<string[]>('scanRoots', []),
    scanDepth: cfg.get<number>('scanDepth', 2),
    scanIgnore: cfg.get<string[]>('scanIgnore', [
      'node_modules',
      '.git',
      'dist',
      'build',
      'out',
      '.next',
      'target',
      'vendor',
      '.venv',
      '__pycache__',
    ]),
    scanMarkers: cfg.get<string[]>('scanMarkers', [
      '.git',
      'package.json',
      'Cargo.toml',
      'go.mod',
      'pyproject.toml',
      'pom.xml',
      'build.gradle',
      'Makefile',
    ]),
    treeClickAction:
      treeClickAction === 'switch' || treeClickAction === 'newWindow' || treeClickAction === 'none'
        ? treeClickAction
        : 'prompt',
    switcherStyle: cfg.get<string>('switcherStyle', 'quickPick') === 'panel' ? 'panel' : 'quickPick',
    showGitBranch: cfg.get<boolean>('showGitBranch', true),
    showStatusBar: cfg.get<boolean>('showStatusBar', true),
    showNewWindowStatusBar: cfg.get<boolean>('showNewWindowStatusBar', true),
    autoFocusOnChange: cfg.get<boolean>('autoFocusOnChange', true),
    maxRecentItems: cfg.get<number>('maxRecentItems', 30),
  };
}
