![ProjDeck — Switch projects in VS Code](resources/banner.jpg)

# ProjDeck

Click the ProjDeck icon in the editor title bar or the Explorer header to open the floating project picker (hold `Option` on macOS or `Alt` on Windows/Linux while clicking to open in a new window). Type to filter projects, then press **Enter** to switch. The previous project is preselected so you can jump back quickly.

## Managing projects

- **Open another window** with `Cmd+Enter` (`Ctrl+Enter` on Windows and Linux) in the picker. Use `Alt+Enter` to attach or detach a folder.
- **Organize projects** with **ProjDeck: Open ProjDeck Panel** in the Command Palette. Set `projectSwitcher.switcherStyle` to `panel` to open the two-pane manager from the switching shortcuts. The top bar icons always open the floating picker.
- **Work across windows** with synced project lists, Git branch names, pinned projects and groups. Use the Command Palette to move or pin multiple projects at once.
- **Switch without an open editor** using the Explorer header icon, the single current-project switcher in the bottom status bar, or keyboard shortcuts. Enable `projectSwitcher.showNewWindowStatusBar` if you also want the compact New Window icon in the status bar. English and Simplified Chinese are supported.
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

Check for `ProjDeck extension host checks passed` in the log.
