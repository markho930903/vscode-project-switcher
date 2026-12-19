![ProjDeck — Switch projects in VS Code](resources/banner.jpg)

# ProjDeck

Click the ProjDeck icon in the editor title bar or the Explorer header to open the floating project picker (hold `Option` on macOS or `Alt` on Windows/Linux while clicking to open in a new window). Type to filter projects, then press **Enter** to switch. The previous project is preselected so you can jump back quickly.

## Managing projects

- **Open another window** with `Cmd+Enter` (`Ctrl+Enter` on Windows and Linux) in the picker. Use `Alt+Enter` to attach or detach a folder.
- **Organize projects in the two-pane Panel** with **ProjDeck: Open ProjDeck Panel** in the Command Palette. Set `projectSwitcher.switcherStyle` to `panel` to open it from the switching shortcuts. The top bar icons always open the floating picker.
  - Drag sidebar groups to reorder them, and drag projects onto any group, **Pinned**, or **Ungrouped**.
  - Hover rows to toggle checkboxes (`Shift+Click` for range selection) and use the batch toolbar to pin, unpin, move to a group, or remove multiple projects at once.
- **Work across windows** with synced project lists, live Git branch updates (including `.code-workspace` primary local folders and Git worktrees), pinned projects, and groups.
- **Discover projects automatically**: use **ProjDeck: Manage Scan Folders...** (also available from QuickPick and the Panel empty state/sidebar) to add or remove `projectSwitcher.scanRoots` folders visually. Removing a discovered project hides it locally across rescans; restore it anytime with **ProjDeck: Restore Hidden Discovered Projects...** or from the Panel footer. The extension never deletes project files.
- **Switch without an open editor** using the Explorer header icon, the single current-project switcher in the bottom status bar, or keyboard shortcuts. Enable `projectSwitcher.showNewWindowStatusBar` if you also want the compact New Window icon in the status bar. English and Simplified Chinese are supported.
- **Prune safely**: pruning removes missing local paths from the saved list and recent history while retaining inaccessible paths. Reconnect external drives before pruning, since an unmounted drive can appear missing.
- **Import & Export**: export saves the project list and groups to `projdeck-export.json`. Import validates the entire file before applying it and supports both ProjDeck JSON exports and VS Code Project Manager `projects.json` arrays (`merge` preserves existing records; `replace` overwrites saved projects and groups after confirmation). Recent history and locally hidden discoveries are excluded from exports.

## Shortcuts

- `Cmd+Alt+P` (`Ctrl+Alt+P`): Quick Switch Project (press again while QuickPick is open to toggle Current / New Window mode)
- `Cmd+Alt+N` (`Ctrl+Alt+N`): Open Project in New Window
- `Cmd+Alt+O` (`Ctrl+Alt+O`): Switch to Previous Project
- Inside QuickPick: `Enter` opens in the active mode, `Cmd+Enter` (`Ctrl+Enter`) opens in the opposite window, and `Alt+Enter` attaches/detaches the highlighted project

## 中文简介

- 点击编辑器顶栏或资源管理器顶栏的 ProjDeck 图标即可唤出悬浮项目切换器（按住 `Option`/`Alt` 点击在新窗口打开）。
- 通过 **打开 ProjDeck 面板** 使用双栏管理器：支持侧栏分组拖拽排序、项目拖拽入组/置顶/取消分组，以及复选框多选批量操作。
- 使用 **管理自动扫描目录...** 可视化配置 `projectSwitcher.scanRoots`；隐藏的自动发现项目可通过 **恢复已隐藏的自动发现项目...** 随时恢复。
- 支持实时监听当前工作区 `.git/HEAD`（兼容 worktree / submodule），切换分支时自动刷新状态栏与已打开面板；`.code-workspace` 会自动显示首个本地目录的分支。
- 导入功能同时兼容 ProjDeck 导出的 JSON 与 VS Code Project Manager 的 `projects.json` 数组格式。

## Development

Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`. The build bundles the extension, Webview client script, and Webview stylesheet separately. Use `npm run watch` for local development and `npm run package` to produce a VSIX.

To smoke-test the built extension in a disposable VS Code profile on macOS or Linux, run

```sh
profile=$(mktemp -d)
code --user-data-dir "$profile/user" --extensions-dir "$profile/extensions" \
  --disable-extensions --extensionDevelopmentPath="$PWD" \
  --extensionTestsPath="$PWD/test/extensionHost.cjs" --wait --verbose
```

Check for `ProjDeck extension host checks passed` in the log.
