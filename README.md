![ProjDeck — Switch projects in VS Code](resources/banner.jpg)

# ProjDeck

Click the ProjDeck icon in the editor title bar or the Explorer header to open the floating project picker (hold `Option` on macOS or `Alt` on Windows/Linux while clicking to open in a new window). Type to filter projects, then press **Enter** to switch. The previous project is preselected so you can jump back quickly.

## Managing projects

- **Open any local project in the current window**: use **ProjDeck: Open Folder in Current Window...** (also available from the QuickPick header button, the Panel sidebar, the status bar tooltip, or when a search returns no matches), or paste/type any local directory or `.code-workspace` path (e.g. `~/Projects/new-app`) directly into the QuickPick or Panel search box and press **Enter**. Newly opened local paths are recorded in local **Recent** history without polluting your synced Saved list.
- **Open another window** with `Cmd+Enter` (`Ctrl+Enter` on Windows and Linux) in the picker. Use `Alt+Enter` to attach or detach a folder.
- **Organize projects in the two-pane Panel** with **ProjDeck: Open ProjDeck Panel** in the Command Palette. Set `projectSwitcher.switcherStyle` to `panel` to open it from the switching shortcuts. The top bar icons always open the floating picker.
  - Drag sidebar groups to reorder them, and drag projects onto any group, **Pinned**, or **Ungrouped**.
  - Hover rows for an explicit **This Window** / **New Window** action button, or toggle checkboxes (`Shift+Click` for range selection) and use the batch toolbar to pin, unpin, move to a group, or remove multiple projects at once. Press `Alt+M` (`⌥M` on macOS) to toggle window mode.
  - Removing projects (single or batch) shows an **Undo** notification that restores full saved metadata, recent history, and hidden discovery state.
- **Work across windows** with synced project lists, live Git branch updates (including `.code-workspace` primary local folders and Git worktrees), pinned projects, and groups.
- **Discover projects automatically**: use **ProjDeck: Manage Scan Folders...** (also available from QuickPick and the Panel empty state/sidebar) to add detected common code folders (`~/Projects`, `~/Code`, `~/Workspace`, etc.) in one click or manage `projectSwitcher.scanRoots` visually. Removing a discovered project hides it locally across rescans; restore it anytime with **ProjDeck: Restore Hidden Discovered Projects...** or from the Panel footer. The extension never deletes project files.
- **Switch without an open editor** using the Explorer header icon, the single current-project switcher in the bottom status bar, or keyboard shortcuts. Enable `projectSwitcher.showNewWindowStatusBar` if you also want the compact New Window icon in the status bar. English and Simplified Chinese are supported.
- **Detect & prune missing paths safely**: local projects are checked asynchronously and marked with a **Missing** badge when their path no longer exists on disk (with a quick **Prune Missing** bar in the Panel). Pruning removes missing local paths from the saved list and recent history while retaining inaccessible paths. Reconnect external drives before pruning, since an unmounted drive can appear missing.
- **Import & Export**: export saves the project list and groups to `projdeck-export.json`. Import validates the entire file before applying it and supports both ProjDeck JSON exports and VS Code Project Manager `projects.json` arrays (`merge` preserves existing records; `replace` overwrites saved projects and groups after confirmation). Recent history and locally hidden discoveries are excluded from exports.

## Shortcuts

- `Cmd+Alt+P` (`Ctrl+Alt+P`): Quick Switch Project (press again while QuickPick is open to toggle Current / New Window mode)
- `Cmd+Alt+N` (`Ctrl+Alt+N`): Open Project in New Window
- `Cmd+Alt+O` (`Ctrl+Alt+O`): Switch to Previous Project
- Inside QuickPick: `Enter` opens in the active mode, `Cmd+Enter` (`Ctrl+Enter`) opens in the opposite window, and `Alt+Enter` attaches/detaches the highlighted project

## 中文简介

- 点击编辑器顶栏或资源管理器顶栏的 ProjDeck 图标即可唤出悬浮项目切换器（按住 `Option`/`Alt` 点击在新窗口打开）。
- **当前窗口极速打开新项目**：补齐「在当前窗口打开本地目录...」（支持 QuickPick 顶栏按钮、Panel 侧栏、状态栏悬浮提示与搜索无结果快捷入口），并支持在搜索框直接输入/粘贴本地目录或 `.code-workspace` 路径回车打开；新打开的本地目录仅记入本地最近记录，不污染同步收藏列表。
- **主次操作更直观与防误删**：QuickPick 标题/占位符明确提示 `Enter` 当前窗口模式且将「在当前窗口切换」置于行内首位；Panel 悬停提供显式「当前窗口 / 新窗口」主按钮与 `⌥M`/`Alt+M` 快捷切模式；移除项目支持一键撤销（Undo）。
- **异步失效路径检测与智能扫描推荐**：后台非阻塞检测本地失效路径并展示标记及一键清理栏；管理自动扫描目录时自动探测 `~/Projects`、`~/Code` 等常见代码目录支持一键加入。
- 通过 **打开 ProjDeck 面板** 使用双栏管理器：支持侧栏分组拖拽排序、项目拖拽入组/置顶/取消分组，以及复选框多选批量操作。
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
