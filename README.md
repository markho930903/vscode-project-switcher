# Project Switcher

Fast, JetBrains IDEA-inspired project switching and workspace management with native VS Code controls and an optional two-pane Webview manager.

## Key Features

- **IDEA-Style Open Prompt & Instant Switching**: Click a project in the sidebar to choose *This Window*, *New Window*, or *Attach* (with one-click *Remember Choice* options), or use `Cmd+Alt+P` (`Ctrl+Alt+P`) for instant zero-flicker QuickPick switching with the previous project pre-focused.
- **Dedicated New Window Quick Entries**: Launch projects or browse any folder directly in a new window via `Cmd+Enter` (`Ctrl+Enter`) inside QuickPick, the Status Bar `$(empty-window)` button, QuickPick mode toggle / Quick Actions, TreeView header & inline buttons, or `Cmd+Alt+N` (`Ctrl+Alt+N`).
- **Auto-Focus on Add, Attach, and Switch**: Adding a new project directory reveals and focuses it immediately in the Projects TreeView (and in QuickPick when triggered from QuickPick); switching, opening in a new window, or attaching a folder automatically focuses the target directory in Explorer (`projectSwitcher.autoFocusOnChange`).
- **Attach to Current Workspace**: Like JetBrains IDEA's *Attach*, merge another project folder into your current window's workspace with one click, and detach it cleanly when done.
- **Instant Ping-Pong Switching**: Jump right back to the previous project with `Cmd+Alt+O` (`Ctrl+Alt+O`).
- **Multi-Window Sync & Native Organization**: Automatically syncs state across open VS Code windows, displays live Git branches in both QuickPick and TreeView, supports drag-and-drop for projects and groups, multi-select batch actions, pruning missing paths, and JSON export/import.
- **Bilingual Support**: Automatic English and Simplified Chinese (`zh-cn`) UI.

## Managing projects

- Choose **Project Switcher** in the Activity Bar, or set `projectSwitcher.switcherStyle` to `panel` for the two-pane manager. QuickPick is the default.
- Configure `projectSwitcher.scanRoots` to discover projects automatically. Removing a discovered project hides it locally across rescans. Adding or opening it again makes it visible. The extension never deletes project files.
- Pruning removes missing local paths from the saved list and recent history. Inaccessible paths are retained. Reconnect external drives before pruning, since an unmounted drive can appear missing.
- Export saves the project list and groups. Import validates the entire file before applying it. Merge preserves existing records. Replace overwrites saved projects and groups after confirmation. Recent history and locally hidden discoveries are excluded from exports.

## Shortcuts

- `Cmd+Alt+P` (`Ctrl+Alt+P`): Quick Switch Project (press again while QuickPick is open to toggle Current / New Window mode)
- `Cmd+Alt+N` (`Ctrl+Alt+N`): Open Project in New Window
- `Cmd+Alt+O` (`Ctrl+Alt+O`): Switch to Previous Project
- Inside QuickPick: `Enter` opens in the active mode, `Cmd+Enter` (`Ctrl+Enter`) opens in the opposite window, and `Alt+Enter` attaches/detaches the highlighted project


## Development

Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build`. The build bundles the extension and Webview separately. Use `npm run watch` for local development and `npm run package` to produce a VSIX.

To smoke-test the built extension in a disposable VS Code profile on macOS or Linux, run

```sh
profile=$(mktemp -d)
code --user-data-dir "$profile/user" --extensions-dir "$profile/extensions" \
  --disable-extensions --extensionDevelopmentPath="$PWD" \
  --extensionTestsPath="$PWD/test/extensionHost.cjs" --wait --verbose
```

Check for `Project Switcher extension host checks passed` in the log.
