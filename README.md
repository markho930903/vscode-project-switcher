# Project Switcher

Fast, JetBrains IDEA-inspired project switching and workspace management built with 100% native VS Code UI (Status Bar, QuickPick, and Activity Bar TreeView with native Codicons).

## Key Features

- **IDEA-Style Open Prompt & Instant Switching**: Click a project in the sidebar to choose *This Window*, *New Window*, or *Attach* (with one-click *Remember Choice* options), or use `Cmd+Alt+P` (`Ctrl+Alt+P`) for instant zero-flicker QuickPick switching with the previous project pre-focused.
- **Dedicated New Window Quick Entries**: Launch projects or browse any folder directly in a new window via the Status Bar `$(empty-window)` button, QuickPick mode toggle / Quick Actions, TreeView header & inline buttons, or `Cmd+Shift+Alt+P` (`Ctrl+Shift+Alt+P`).
- **Auto-Focus on Add, Attach, and Switch**: Adding a new project directory reveals and focuses it immediately in the Projects TreeView (and in QuickPick when triggered from QuickPick); switching, opening in a new window, or attaching a folder automatically focuses the target directory in Explorer (`projectSwitcher.autoFocusOnChange`).
- **Attach to Current Workspace**: Like JetBrains IDEA's *Attach*, merge another project folder into your current window's workspace with one click, and detach it cleanly when done.
- **Instant Ping-Pong Switching**: Jump right back to the previous project with `Cmd+Alt+O` (`Ctrl+Alt+O`).
- **Multi-Window Sync & Native Organization**: Automatically syncs state across open VS Code windows, displays live Git branches in both QuickPick and TreeView, supports drag-and-drop for projects and groups, multi-select batch actions, pruning missing paths, and JSON export/import.
- **Bilingual Support**: Automatic English and Simplified Chinese (`zh-cn`) UI.

## Shortcuts

- `Cmd+Alt+P` (`Ctrl+Alt+P`): Quick Switch Project
- `Cmd+Shift+Alt+P` (`Ctrl+Shift+Alt+P`): Open Project in New Window
- `Cmd+Alt+O` (`Ctrl+Alt+O`): Switch to Previous Project
