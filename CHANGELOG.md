# Changelog

All notable changes to **ProjDeck** are documented in this file.

## [0.3.0] - 2026-12-28

### Added
- **Open Folder in Current Window**: added **ProjDeck: Open Folder in Current Window...** command, a mode-aware **Open Local Folder** button in the QuickPick header, a sidebar action in the ProjDeck Panel, a status bar tooltip shortcut, and an instant browse fallback when search has no matching project. Newly opened folders are recorded in local **Recent** history without cluttering your synced Saved list.
- **Direct local path open**: paste or type any existing local directory or `.code-workspace` path (including `~/...`, `file://`, or quoted paths) directly into the QuickPick or Panel search box to open it immediately in the current window (`Enter`), opposite window (`Cmd/Ctrl+Enter`), or attach to the current workspace (`Alt+Enter`).
- **Undo project removal**: removing single or multiple projects from QuickPick, Panel, or the Command Palette now shows a non-blocking **Undo** notification that restores saved metadata (alias, pin, group), recent history, and hidden discovery state.
- **Async missing-path detection**: local project paths are checked asynchronously with short-TTL caching (never blocking UI open). Missing paths display a subtle **Missing** badge in QuickPick and Panel, along with a one-click **Prune Missing** bar in the Panel.
- **Smart scan folder suggestions**: **ProjDeck: Manage Scan Folders...** automatically detects common existing code directories under your home folder (e.g. `~/Projects`, `~/Code`, `~/Workspace`, `~/dev`) for one-click adding and scanning.
- **Panel keyboard & state polish**: added `Alt+M` (`⌥M` on macOS) to toggle between **This Window** and **New Window** modes, and preserved the Panel search query across tab switches.

### Changed
- **Clearer current-window visual cues**: QuickPick titles and placeholders explicitly state the active `Enter` window mode, QuickPick row buttons place **Switch in Current Window** first (ahead of **Open in New Window**) to prevent accidental new-window clicks, and Panel rows show an explicit primary mode button (**This Window** / **New Window**) on hover alongside secondary icons.

### Compatibility
- Storage schema remains `version: 1` for full Settings Sync compatibility with v0.1.x and v0.2.x installations.

## [0.2.0] - 2026-12-19

### Added
- **Panel drag-and-drop organization**: reorder sidebar groups by dragging, and drag single or multi-selected projects onto groups, **Pinned**, or **Ungrouped** in the ProjDeck Panel.
- **Panel multi-select & batch action bar**: toggle project checkboxes (`Shift+Click` for range selection) and batch pin, unpin, move to group, or remove projects in one step.
- **Visual scan folder management**: added **ProjDeck: Manage Scan Folders...** command, QuickPick/Panel shortcuts, and an empty-state CTA to add/remove `projectSwitcher.scanRoots` folders without manually editing JSON settings.
- **Restore hidden discovered projects**: added **ProjDeck: Restore Hidden Discovered Projects...** command and a sidebar button in the Panel (visible when hidden discoveries exist).
- **Project Manager JSON import**: `Import Projects JSON` now validates and imports VS Code Project Manager `projects.json` arrays (`merge` or `replace`), mapping `group`/first `tag` to ProjDeck groups and custom `name` to aliases while skipping `enabled: false` entries.
- **Live Git branch watcher & `.code-workspace` branch support**: watches the active local workspace folder's `.git/HEAD` (including worktrees/submodules via `gitdir:`) to refresh the status bar and open Panel immediately when switching branches, and displays the primary local folder's branch for `.code-workspace` projects.
- **GitHub Actions CI**: automated `typecheck`, unit tests, build, and VSIX packaging checks on pushes and pull requests.

### Changed
- Extracted Webview Panel styles into `src/vscode/switcherPanel.css` bundled by esbuild with `style-src` CSP source restriction.
- Consolidated shared `matchesScope` and `collectSnapshotProjects` helpers in `src/core/switcherModel.ts`.
- Updated the default export filename from `project-switcher-export.json` to `projdeck-export.json`.

### Compatibility
- Storage schema remains `version: 1` for full Settings Sync compatibility with v0.1.x installations.

## [0.1.3] - 2026-12-15

### Changed
- Added ProjDeck icon entry to the Explorer view header (`view/title`) alongside the editor title bar (`editor/title`).
- Simplified the default status bar to a single current-project switcher (`showNewWindowStatusBar` defaults to `false`).
- Deduplicated active/current projects so they appear only under **Current & Attached** and not again under **Recent**.

## [0.1.2] - 2026-12-15

### Changed
- Moved the primary project switcher entry to the editor title bar and removed the Activity Bar TreeView.
- Updated ProjDeck brand banner and marketplace icon assets.

## [0.1.1] - 2026-12-14

### Changed
- Added repository metadata and synchronized version `0.1.1`.

## [0.1.0] - 2026-12-14

### Added
- Initial **ProjDeck** release with IDEA-style QuickPick switcher, two-pane Webview Panel, Settings Sync-compatible project store, Git branch reading from `.git/HEAD`, auto-discovery scanner, and English/Simplified Chinese localization.
