import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import { GitBranchCache } from '../src/core/git.js';
import { ProjectStore } from '../src/core/store.js';
import type { StateAdapter } from '../src/core/types.js';
import type { ProjectSwitcherConfig } from '../src/vscode/config.js';
import type { QuickPickCallbacks } from '../src/vscode/quickPick.js';

// Load the actual views with a small VS Code host substitute, without patching Node's module loader.
const bundle = buildSync({
  stdin: {
    contents: `
      export * from './src/vscode/quickPick';
      export * from './src/vscode/statusBar';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  platform: 'node',
  mainFields: ['module', 'main'],
  external: ['vscode'],
  write: false,
}).outputFiles[0].text;

function makeMockUri(raw: string) {
  return {
    scheme: raw.includes('://') ? raw.split('://')[0] : 'file',
    path: raw.startsWith('file://') ? raw.slice('file://'.length) : raw,
    toString: () => (raw.includes('://') ? raw : `file://${raw}`),
  };
}

function setup(
  window = {},
  workspaceOverrides: {
    workspaceFolders?: Array<{ uri: ReturnType<typeof makeMockUri> }>;
    workspaceFile?: ReturnType<typeof makeMockUri>;
  } = {}
) {
  const executedCommands: Array<{ command: string; args: unknown[] }> = [];
  const updateWorkspaceCalls: Array<{
    start: number;
    deleteCount: number;
    added: unknown[];
  }> = [];
  const workspaceFolders = workspaceOverrides.workspaceFolders ?? [
    { uri: makeMockUri('/current') },
  ];
  const vscode = {
    window,
    commands: {
      executeCommand: async (command: string, ...args: unknown[]) => {
        executedCommands.push({ command, args });
        return undefined;
      },
    },
    Uri: {
      file: (p: string) => makeMockUri(`file://${p}`),
      parse: (raw: string) => makeMockUri(raw),
    },
    workspace: {
      workspaceFile: workspaceOverrides.workspaceFile,
      workspaceFolders,
      updateWorkspaceFolders: (start: number, deleteCount: number, ...added: Array<{ uri: ReturnType<typeof makeMockUri> }>) => {
        updateWorkspaceCalls.push({ start, deleteCount, added });
        workspaceFolders.splice(start, deleteCount, ...added.map((a) => ({ uri: a.uri })));
        return true;
      },
    },
    l10n: { t: (key: string, ...args: unknown[]) => args.reduce<string>((acc, arg, idx) => acc.replace(`{${idx}}`, String(arg)), key) },
    QuickPickItemKind: { Separator: -1 },
    QuickInputButtons: { Back: {} },
    StatusBarAlignment: { Left: 1 },
    EventEmitter: class { fire() {} },
    ThemeIcon: class {},
    MarkdownString: class {
      text = '';
      appendMarkdown(chunk: string) {
        this.text += chunk;
      }
    },
  };
  const mod = { exports: {} };
  runInNewContext(bundle, {
    module: mod, process, URL,
    require: (id: string) => id === 'vscode' ? vscode : require(id),
  });
  const views = mod.exports as typeof import('../src/vscode/quickPick.js')
    & typeof import('../src/vscode/statusBar.js');
  const data = new Map<string, unknown>();
  const adapter: StateAdapter = {
    get: <T>(key: string, fallback: T) => (data.get(key) as T) ?? fallback,
    update(key, value) { data.set(key, value); },
  };
  const store = new ProjectStore(adapter, adapter, '/home');
  const config = {
    showStatusBar: true,
    showGitBranch: true,
    autoFocusOnChange: false,
  } as ProjectSwitcherConfig;
  return {
    ...views,
    store,
    config,
    git: new GitBranchCache(),
    executedCommands,
    updateWorkspaceCalls,
    workspaceFolders,
  };
}

function createMockPicker() {
  const hideListeners: Array<() => void> = [];
  let triggerButton: ((button: { action: string }) => Promise<void> | void) | undefined;
  let changeValue: ((value: string) => void) | undefined;
  let acceptHandler: (() => Promise<void> | void) | undefined;
  return {
    title: '',
    placeholder: '',
    value: '',
    busy: false,
    buttons: [] as Array<{ action?: string }>,
    items: [] as Array<{
      label?: string;
      description?: string;
      detail?: string;
      alwaysShow?: boolean;
      buttons?: Array<{ action?: string }>;
      project?: { id: string; name: string; saved?: boolean };
      isDirectPath?: boolean;
      quickAction?: string;
    }>,
    activeItems: [] as Array<{
      project?: { id: string; name: string };
      isDirectPath?: boolean;
      quickAction?: string;
    }>,
    selectedItems: [] as Array<{
      project?: { id: string; name: string };
      isDirectPath?: boolean;
      quickAction?: string;
    }>,
    hideCalls: 0,
    disposeCalls: 0,
    onDidTriggerButton(fn: typeof triggerButton) { triggerButton = fn; },
    async trigger(button: { action: string }) { await triggerButton?.(button); },
    onDidTriggerItemButton() {},
    onDidChangeValue(fn: typeof changeValue) { changeValue = fn; },
    emitValue(value: string) {
      this.value = value;
      changeValue?.(value);
    },
    onDidAccept(fn: typeof acceptHandler) { acceptHandler = fn; },
    async accept() { await acceptHandler?.(); },
    onDidHide(fn: () => void) { hideListeners.push(fn); },
    hide() {
      this.hideCalls++;
      for (const fn of hideListeners) {
        fn();
      }
    },
    emitHideOnly() {
      for (const fn of hideListeners) {
        fn();
      }
    },
    dispose() { this.disposeCalls++; },
    show() {},
  };
}

it('reveals the added project even when it falls outside the current QuickPick filter', async (t) => {
  const picker = {
    activeItems: [] as { project?: { name: string } }[],
    onDidTriggerButton(fn: typeof this.trigger) { this.trigger = fn; },
    async trigger(_button: { action: string }) {},
    onDidTriggerItemButton() {}, onDidAccept() {}, onDidHide() {}, hide() {}, show() {},
  };
  const { store, git, config, showProjectQuickPick } = setup({ createQuickPick: () => picker });
  config.showGitBranch = false;
  await store.saveProject('/old', { pinned: true });
  const snapshots = t.mock.method(store, 'getSnapshot');
  await showProjectQuickPick(store, git, config, '/home', {
    onAddProject: async () => (await store.saveProject('/new')).id,
  } as QuickPickCallbacks, { initialScope: 'pinned' });
  assert.equal(snapshots.mock.callCount(), 1);
  assert.equal(picker.activeItems[0].project?.name, 'old');
  await picker.trigger({ action: 'addProject' });
  assert.equal(picker.activeItems[0].project?.name, 'new');
});

it('does not reshow a disabled status bar when a pending branch lookup resolves', async (t) => {
  const show = t.mock.fn();
  const { store, git, config, ProjectStatusBar } = setup({
    createStatusBarItem: () => ({ show, hide() {} }),
  });
  const snapshots = t.mock.method(store, 'getSnapshot');
  let finish!: (branch: string) => void;
  git.getBranch = () => new Promise((resolve) => { finish = resolve; });
  const bar = new ProjectStatusBar(store, git, () => config);
  const pending = bar.update();
  config.showStatusBar = false;
  await bar.update();
  finish('main');
  await pending;
  assert.equal(show.mock.callCount(), 0);
  assert.equal(snapshots.mock.callCount(), 0);
});

it('tracks QuickPick context key across open, hide, and replaced sessions without stale clearing', async () => {
  const pickers = [createMockPicker(), createMockPicker()];
  let index = 0;
  const { store, git, config, showProjectQuickPick, QUICK_PICK_CONTEXT_KEY, executedCommands } =
    setup({ createQuickPick: () => pickers[index++] });
  config.showGitBranch = false;
  await store.saveProject('/proj-a');

  await showProjectQuickPick(store, git, config, '/home', {} as QuickPickCallbacks);
  assert.deepEqual(executedCommands.at(-1), {
    command: 'setContext',
    args: [QUICK_PICK_CONTEXT_KEY, true],
  });

  // Open a replacement QuickPick before the previous one emits onDidHide
  await showProjectQuickPick(store, git, config, '/home', {} as QuickPickCallbacks);
  const countAfterSecondOpen = executedCommands.length;
  pickers[0].emitHideOnly();
  assert.equal(executedCommands.length, countAfterSecondOpen);

  pickers[1].hide();
  assert.deepEqual(executedCommands.at(-1), {
    command: 'setContext',
    args: [QUICK_PICK_CONTEXT_KEY, false],
  });
});

it('opens highlighted project in opposite window on alternate shortcut and toggles mode in place', async (t) => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ps-qp-alt-'));
  t.after(() => fs.rm(tmpDir, { recursive: true, force: true }));

  const picker = createMockPicker();
  const {
    store,
    git,
    config,
    showProjectQuickPick,
    triggerQuickPickAlternateOpen,
    toggleActiveQuickPickMode,
    setActiveQuickPickMode,
    executedCommands,
  } = setup({ createQuickPick: () => picker });
  config.showGitBranch = false;
  await store.saveProject(tmpDir);

  assert.equal(toggleActiveQuickPickMode(), false);
  assert.equal(setActiveQuickPickMode('newWindow'), false);

  await showProjectQuickPick(store, git, config, '/home', {} as QuickPickCallbacks);
  assert.equal(picker.title, 'Switch Project · This Window');
  assert.match(picker.placeholder, /Enter: This Window/);
  assert.match(picker.placeholder, /\+Enter: New Window/);

  assert.equal(toggleActiveQuickPickMode(), true);
  assert.equal(picker.title, 'Open Project in New Window');
  assert.match(picker.placeholder, /Enter: New Window/);
  assert.match(picker.placeholder, /\+Enter: This Window/);

  assert.equal(setActiveQuickPickMode('currentWindow'), true);
  assert.equal(picker.title, 'Switch Project · This Window');

  // Alternate open from currentWindow mode -> forceNewWindow: true
  await triggerQuickPickAlternateOpen();
  const firstOpen = executedCommands.find((c) => c.command === 'vscode.openFolder');
  assert.ok(firstOpen);
  assert.equal((firstOpen.args[1] as { forceNewWindow?: boolean }).forceNewWindow, true);

  // Open again in newWindow mode -> alternate open uses forceNewWindow: false
  const picker2 = createMockPicker();
  const ctx2 = setup({ createQuickPick: () => picker2 });
  ctx2.config.showGitBranch = false;
  await ctx2.store.saveProject(tmpDir);
  await ctx2.showProjectQuickPick(ctx2.store, ctx2.git, ctx2.config, '/home', {} as QuickPickCallbacks, {
    mode: 'newWindow',
  });

  // Non-project item should be ignored by alternate shortcut
  const savedActive = picker2.activeItems;
  picker2.activeItems = [{ quickAction: 'openFullPanel' }];
  await ctx2.triggerQuickPickAlternateOpen();
  assert.equal(picker2.hideCalls, 0);

  picker2.activeItems = savedActive;
  await ctx2.triggerQuickPickAlternateOpen();
  const secondOpen = ctx2.executedCommands.find((c) => c.command === 'vscode.openFolder');
  assert.ok(secondOpen);
  assert.equal((secondOpen.args[1] as { forceNewWindow?: boolean }).forceNewWindow, false);
  assert.equal(ctx2.toggleActiveQuickPickMode(), false);
});

it('attaches and detaches highlighted project via Alt+Enter shortcut and ignores current primary', async (t) => {
  const currentDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ps-qp-cur-'));
  const targetDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ps-qp-att-'));
  t.after(async () => {
    await fs.rm(currentDir, { recursive: true, force: true });
    await fs.rm(targetDir, { recursive: true, force: true });
  });

  const picker = createMockPicker();
  let changedCount = 0;
  const {
    store,
    git,
    config,
    showProjectQuickPick,
    triggerQuickPickToggleAttach,
    updateWorkspaceCalls,
    workspaceFolders,
  } = setup(
    { createQuickPick: () => picker },
    { workspaceFolders: [{ uri: makeMockUri(`file://${currentDir}`) }] }
  );
  config.showGitBranch = false;
  const currentProj = await store.saveProject(currentDir);
  const attachProj = await store.saveProject(targetDir);

  await showProjectQuickPick(store, git, config, '/home', {
    onChanged: () => { changedCount++; },
  } as QuickPickCallbacks);

  // Current primary project cannot be attached/detached
  const currentItem = picker.items.find((item) => item.project?.id === currentProj.id);
  assert.ok(currentItem);
  picker.activeItems = [currentItem];
  await triggerQuickPickToggleAttach();
  assert.equal(updateWorkspaceCalls.length, 0);
  assert.equal(picker.hideCalls, 0);

  // Highlight attachable project -> attaches and triggers onChanged
  const attachItem = picker.items.find((item) => item.project?.id === attachProj.id);
  assert.ok(attachItem);
  picker.activeItems = [attachItem];
  await triggerQuickPickToggleAttach();
  assert.equal(updateWorkspaceCalls.length, 1);
  assert.equal(workspaceFolders.length, 2);
  assert.equal(changedCount, 1);

  // Reopen and highlight attached project -> detaches
  const picker2 = createMockPicker();
  const ctx2 = setup(
    { createQuickPick: () => picker2 },
    { workspaceFolders: [{ uri: makeMockUri(`file://${currentDir}`) }, { uri: makeMockUri(`file://${targetDir}`) }] }
  );
  ctx2.config.showGitBranch = false;
  await ctx2.store.saveProject(currentDir);
  await ctx2.store.saveProject(targetDir);
  let changed2 = 0;
  await ctx2.showProjectQuickPick(ctx2.store, ctx2.git, ctx2.config, '/home', {
    onChanged: () => { changed2++; },
  } as QuickPickCallbacks);
  const attachedItem = picker2.items.find((item) => item.project?.id === attachProj.id);
  assert.ok(attachedItem);
  picker2.activeItems = [attachedItem];
  await ctx2.triggerQuickPickToggleAttach();
  assert.equal(ctx2.updateWorkspaceCalls.length, 1);
  assert.equal(ctx2.updateWorkspaceCalls[0].deleteCount, 1);
  assert.equal(ctx2.workspaceFolders.length, 1);
  assert.equal(changed2, 1);
});

it('displays Cmd+Alt+N / Ctrl+Alt+N instead of 4-key Shift+Alt+P in status bar tooltip', async () => {
  const newWindowItem = { tooltip: '', show() {}, hide() {} };
  const mainItem = { text: '', tooltip: undefined as unknown, show() {}, hide() {} };
  let calls = 0;
  const { store, git, config, ProjectStatusBar } = setup({
    createStatusBarItem: () => (calls++ === 0 ? mainItem : newWindowItem),
  });
  config.showGitBranch = false;
  config.showNewWindowStatusBar = true;
  const bar = new ProjectStatusBar(store, git, () => config);
  await bar.update();
  const expectedShortcut = process.platform === 'darwin' ? 'Cmd+Alt+N' : 'Ctrl+Alt+N';
  assert.ok(newWindowItem.tooltip.includes(expectedShortcut));
  assert.equal(newWindowItem.tooltip.includes('Shift+Alt+P'), false);
  const md = mainItem.tooltip as { text: string };
  assert.ok(md.text.includes(expectedShortcut));
  assert.equal(md.text.includes('Shift+Alt+P'), false);
});

it('shows only the primary status bar item when showNewWindowStatusBar is false', async (t) => {
  const mainShow = t.mock.fn();
  const mainHide = t.mock.fn();
  const newWindowShow = t.mock.fn();
  const newWindowHide = t.mock.fn();
  const mainItem = { text: '', tooltip: undefined as unknown, show: mainShow, hide: mainHide };
  const newWindowItem = { tooltip: '', show: newWindowShow, hide: newWindowHide };
  let calls = 0;
  const { store, git, config, ProjectStatusBar } = setup({
    createStatusBarItem: () => (calls++ === 0 ? mainItem : newWindowItem),
  });
  config.showGitBranch = false;
  config.showNewWindowStatusBar = false;
  const bar = new ProjectStatusBar(store, git, () => config);
  await bar.update();
  assert.equal(mainShow.mock.callCount(), 1);
  assert.equal(newWindowHide.mock.callCount(), 1);
  assert.equal(newWindowShow.mock.callCount(), 0);
});

it('renders current project only under Current & Attached and not again under Recent in QuickPick', async () => {
  const picker = createMockPicker();
  const { store, git, config, showProjectQuickPick } = setup(
    { createQuickPick: () => picker },
    { workspaceFolders: [{ uri: makeMockUri('file:///current') }] }
  );
  config.showGitBranch = false;
  await store.recordOpened('/other', 100);
  await store.recordOpened('/current', 200);

  await showProjectQuickPick(store, git, config, '/home', {} as QuickPickCallbacks);
  const projectItems = picker.items.filter((item) => Boolean(item.project));
  assert.deepEqual(
    Array.from(projectItems, (item) => item.project?.name),
    ['current', 'other']
  );
});

it('displays Git branch for an active .code-workspace using its primary local folder', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-ws-branch-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.mkdir(path.join(dir, '.git'), { recursive: true });
  await fs.writeFile(path.join(dir, '.git', 'HEAD'), 'ref: refs/heads/feat/live-watch\n');
  const wsFile = path.join(dir, 'demo.code-workspace');
  await fs.writeFile(wsFile, JSON.stringify({ folders: [{ path: '.' }] }));

  const mainItem = { text: '', tooltip: undefined as unknown, show() {}, hide() {} };
  const newWindowItem = { tooltip: '', show() {}, hide() {} };
  let calls = 0;
  const { store, git, config, ProjectStatusBar } = setup(
    { createStatusBarItem: () => (calls++ === 0 ? mainItem : newWindowItem) },
    {
      workspaceFile: makeMockUri(`file://${wsFile}`),
      workspaceFolders: [{ uri: makeMockUri(`file://${dir}`) }],
    }
  );
  config.showGitBranch = true;
  config.showStatusBar = true;

  const bar = new ProjectStatusBar(store, git, () => config);
  await bar.update();
  const md = mainItem.tooltip as { text: string };
  assert.ok(md.text.includes('feat/live-watch'), `Expected branch in tooltip, got: ${md.text}`);
  assert.ok(md.text.includes('command:projectSwitcher.openFolderInCurrentWindow'));
});

it('puts openCurrentWindow first on QuickPick rows, routes mode-aware openLocalFolder, and handles direct path & missing badges', async (t) => {
  const existingDir = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-qp-direct-'));
  const missingDir = path.join(existingDir, 'gone-subdir');
  t.after(() => fs.rm(existingDir, { recursive: true, force: true }));

  const picker = createMockPicker();
  let currentWindowCalls = 0;
  let newWindowCalls = 0;
  const { store, git, config, showProjectQuickPick, executedCommands } = setup({
    createQuickPick: () => picker,
  });
  config.showGitBranch = false;
  await store.saveProject(missingDir);

  await showProjectQuickPick(store, git, config, '/home', {
    onOpenFolderInCurrentWindow: async () => { currentWindowCalls++; },
    onOpenFolderInNewWindow: async () => { newWindowCalls++; },
  } as QuickPickCallbacks);

  // Row inline button puts Switch in Current Window first (before Open in New Window)
  const projRow = picker.items.find((item) => item.project?.name === 'gone-subdir');
  assert.ok(projRow);
  assert.equal(projRow.buttons?.[0]?.action, 'openCurrentWindow');
  assert.equal(projRow.buttons?.[1]?.action, 'openNewWindow');

  // Wait briefly for background existence check to mark missing project
  await new Promise((resolve) => setTimeout(resolve, 40));
  const updatedMissingRow = picker.items.find((item) => item.project?.name === 'gone-subdir');
  assert.ok(updatedMissingRow?.description?.includes('Missing'));

  // Typing an unmatched query adds an alwaysShow browse fallback item
  picker.emitValue('zzz-no-match-project');
  const fallbackRow = picker.items.find(
    (item) => item.alwaysShow && item.quickAction === 'openFolderCurrentWindow'
  );
  assert.ok(fallbackRow);

  // Typing an existing local path inserts an alwaysShow direct-path item and opens in current window (Recent only)
  picker.emitValue(existingDir);
  await new Promise((resolve) => setTimeout(resolve, 40));
  const directRow = picker.items.find((item) => item.isDirectPath && item.alwaysShow);
  assert.ok(directRow);
  assert.equal(picker.activeItems[0], directRow);

  picker.selectedItems = [directRow];
  await picker.accept();
  const openCmd = executedCommands.find((c) => c.command === 'vscode.openFolder');
  assert.ok(openCmd);
  assert.equal((openCmd.args[1] as { forceNewWindow?: boolean }).forceNewWindow, false);

  // Direct-path project is recorded in Recent, not Saved
  const snap = store.getSnapshot([]);
  const openedRecord = snap.allFlatRecent.find((p) => p.resolvedPath === existingDir);
  assert.ok(openedRecord);
  assert.equal(openedRecord.saved, false);
  assert.equal(openedRecord.source, 'recent');

  // Mode-aware openLocalFolder header button routes to currentWindow vs newWindow callback
  const picker2 = createMockPicker();
  const ctx2 = setup({ createQuickPick: () => picker2 });
  ctx2.config.showGitBranch = false;
  await ctx2.showProjectQuickPick(ctx2.store, ctx2.git, ctx2.config, '/home', {
    onOpenFolderInCurrentWindow: async () => { currentWindowCalls++; },
    onOpenFolderInNewWindow: async () => { newWindowCalls++; },
  } as QuickPickCallbacks);
  await picker2.trigger({ action: 'openLocalFolder' });
  assert.equal(currentWindowCalls, 1);
  assert.equal(newWindowCalls, 0);

  const picker3 = createMockPicker();
  const ctx3 = setup({ createQuickPick: () => picker3 });
  ctx3.config.showGitBranch = false;
  await ctx3.showProjectQuickPick(ctx3.store, ctx3.git, ctx3.config, '/home', {
    onOpenFolderInCurrentWindow: async () => { currentWindowCalls++; },
    onOpenFolderInNewWindow: async () => { newWindowCalls++; },
  } as QuickPickCallbacks, { mode: 'newWindow' });
  await picker3.trigger({ action: 'openLocalFolder' });
  assert.equal(currentWindowCalls, 1);
  assert.equal(newWindowCalls, 1);
});
