export interface PanelI18n {
  title: string;
  searchPlaceholder: string;
  clearSearch: string;
  thisWindow: string;
  newWindow: string;
  addProject: string;
  refresh: string;
  allProjects: string;
  currentAndAttached: string;
  pinned: string;
  recent: string;
  discovered: string;
  groups: string;
  ungrouped: string;
  newGroup: string;
  renameGroup: string;
  deleteGroup: string;
  addProjectToGroup: string;
  openFolderInNewWindow: string;
  openEmptyNewWindow: string;
  addWorkspaceFile: string;
  pruneMissing: string;
  importJson: string;
  exportJson: string;
  sortRecent: string;
  sortName: string;
  collapseAll: string;
  expandAll: string;
  noOpenProject: string;
  noOpenProjectHint: string;
  active: string;
  attached: string;
  switchInCurrentWindow: string;
  openInNewWindow: string;
  attach: string;
  detach: string;
  pin: string;
  unpin: string;
  moveToGroup: string;
  setAlias: string;
  openTerminal: string;
  revealInOS: string;
  copyPath: string;
  removeFromList: string;
  moreActionsFor: string;
  emptyTitle: string;
  emptyHint: string;
  noMatchesTitle: string;
  noMatchesHint: string;
  resetFilters: string;
  projectsCount: string;
  matchCount: string;
  justNow: string;
  minutesAgo: string;
  hoursAgo: string;
  daysAgo: string;
  navHint: string;
  openHint: string;
  oppositeHint: string;
  attachHint: string;
  closeHint: string;
}

export interface SwitcherPanelHtmlOptions {
  nonce: string;
  i18n: PanelI18n;
  platform: NodeJS.Platform;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildSwitcherPanelHtml(options: SwitcherPanelHtmlOptions): string {
  const { nonce, i18n, platform } = options;
  const serializedConfig = escapeJsonForScript({ i18n, platform });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'nonce-${escapeHtml(nonce)}'; script-src 'nonce-${escapeHtml(nonce)}';" />
  <title>${escapeHtml(i18n.title)}</title>
  <style nonce="${escapeHtml(nonce)}">
    :root {
      color-scheme: dark light;
      --idea-font: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif);
      --idea-text-title: 13.5px;
      --idea-text-body: 12px;
      --idea-text-caption: 11.5px;
      --idea-ease: cubic-bezier(0.22, 1, 0.36, 1);

      --idea-bg: #1E1F22;
      --idea-sidebar-bg: #2B2D30;
      --idea-surface-hover: #2B2D30;
      --idea-sidebar-hover: #35373B;
      --idea-row-selected: #2E436E;
      --idea-row-selected-hover: #354D7D;
      --idea-border: #393B40;
      --idea-input-bg: #1E1F22;
      --idea-input-border: #4E5157;
      --idea-segment-bg: #1E1F22;
      --idea-segment-active: #393B40;
      --idea-menu-bg: #2B2D30;
      --idea-menu-shadow: 0 12px 32px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.06);
      --idea-accent: #3574F0;
      --idea-accent-hover: #366ACF;
      --idea-accent-fg: #FFFFFF;
      --idea-text: #DFE1E5;
      --idea-text-secondary: #868A91;
      --idea-text-muted: #6F737A;
      --idea-mark-bg: rgba(53, 116, 240, 0.28);
      --idea-mark-fg: #8BB6FF;
      --idea-active-dot: #57965C;
      --idea-active-text: #6AAB73;
      --idea-attached-text: #6897EC;
      --idea-pin-color: #E5A93C;
      --idea-danger: #F75464;
      --idea-kbd-bg: #2B2D30;
      --idea-kbd-border: #43454A;
      --scrollbar-thumb: rgba(140, 145, 155, 0.32);
      --scrollbar-track: transparent;
    }

    body.vscode-light {
      color-scheme: light;
      --idea-bg: #FFFFFF;
      --idea-sidebar-bg: #F7F8FA;
      --idea-surface-hover: #F2F4F8;
      --idea-sidebar-hover: #EAECEF;
      --idea-row-selected: #D4E2FF;
      --idea-row-selected-hover: #C8DAFF;
      --idea-border: #EBECF0;
      --idea-input-bg: #FFFFFF;
      --idea-input-border: #C9CCD6;
      --idea-segment-bg: #EAECEF;
      --idea-segment-active: #FFFFFF;
      --idea-menu-bg: #FFFFFF;
      --idea-menu-shadow: 0 10px 28px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.08);
      --idea-accent: #3574F0;
      --idea-accent-hover: #2E65D6;
      --idea-accent-fg: #FFFFFF;
      --idea-text: #1D1F23;
      --idea-text-secondary: #6C707E;
      --idea-text-muted: #818594;
      --idea-mark-bg: rgba(53, 116, 240, 0.14);
      --idea-mark-fg: #2052C7;
      --idea-active-dot: #369650;
      --idea-active-text: #24783C;
      --idea-attached-text: #2052C7;
      --idea-pin-color: #C97D0C;
      --idea-danger: #DB3B4B;
      --idea-kbd-bg: #F2F4F8;
      --idea-kbd-border: #D3D6DF;
      --scrollbar-thumb: rgba(108, 112, 126, 0.34);
      --scrollbar-track: transparent;
    }

    body.vscode-high-contrast {
      --idea-bg: var(--vscode-editor-background, #000000);
      --idea-sidebar-bg: var(--vscode-sideBar-background, #000000);
      --idea-surface-hover: var(--vscode-list-hoverBackground, #1B1B1B);
      --idea-sidebar-hover: var(--vscode-list-hoverBackground, #1B1B1B);
      --idea-row-selected: var(--vscode-list-activeSelectionBackground, #004488);
      --idea-row-selected-hover: var(--vscode-list-activeSelectionBackground, #004488);
      --idea-border: var(--vscode-contrastBorder, #6FC3DF);
      --idea-input-bg: var(--vscode-input-background, #000000);
      --idea-input-border: var(--vscode-contrastBorder, #6FC3DF);
      --idea-segment-bg: var(--vscode-editor-background, #000000);
      --idea-segment-active: var(--vscode-list-activeSelectionBackground, #004488);
      --idea-menu-bg: var(--vscode-menu-background, #000000);
      --idea-menu-shadow: 0 0 0 1px var(--vscode-contrastBorder, #6FC3DF);
      --idea-accent: var(--vscode-focusBorder, #F38518);
      --idea-text: var(--vscode-foreground, #FFFFFF);
      --idea-text-secondary: var(--vscode-descriptionForeground, #D4D4D4);
      --idea-text-muted: var(--vscode-descriptionForeground, #B8B8B8);
      --scrollbar-thumb: var(--vscode-contrastBorder, #6FC3DF);
    }

    *, *::before, *::after {
      box-sizing: border-box;
    }

    html, body {
      margin: 0;
      padding: 0;
      width: 100%;
      height: 100%;
      overflow: hidden;
      background: var(--idea-bg);
      color: var(--idea-text);
      font-family: var(--idea-font);
      font-size: var(--idea-text-body);
      line-height: 1.45;
      -webkit-font-smoothing: antialiased;
    }

    button, input {
      font: inherit;
      color: inherit;
    }

    button {
      background: none;
      border: none;
      padding: 0;
      cursor: pointer;
    }

    [hidden] {
      display: none !important;
    }

    :where(a, button, input, [tabindex]):focus-visible {
      outline: 2px solid var(--idea-accent);
      outline-offset: 2px;
    }

    .scroller {
      scrollbar-width: thin;
      scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
    }

    @supports not (scrollbar-color: auto) {
      .scroller {
        scrollbar-width: auto;
      }
      .scroller::-webkit-scrollbar {
        width: 8px;
        height: 8px;
      }
      .scroller::-webkit-scrollbar-thumb {
        background: var(--scrollbar-thumb);
        border-radius: 4px;
      }
      .scroller::-webkit-scrollbar-track {
        background: var(--scrollbar-track);
      }
    }

    /* App Layout */
    .idea-shell {
      display: grid;
      grid-template-columns: 236px minmax(0, 1fr);
      height: 100vh;
      width: 100%;
      background: var(--idea-bg);
    }

    /* Sidebar */
    .idea-sidebar {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      background: var(--idea-sidebar-bg);
      border-right: 1px solid var(--idea-border);
      padding: 12px 10px 10px;
      gap: 10px;
    }

    .current-identity {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 4px 6px 10px;
      border-bottom: 1px solid var(--idea-border);
      min-width: 0;
    }

    .avatar {
      position: relative;
      flex: 0 0 auto;
      width: 32px;
      height: 32px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: -0.02em;
      color: #FFFFFF;
      user-select: none;
      box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16);
    }

    .avatar.is-empty {
      background: var(--idea-border);
      color: var(--idea-text-secondary);
      box-shadow: none;
    }

    .avatar-dot {
      position: absolute;
      right: -2px;
      bottom: -2px;
      width: 9px;
      height: 9px;
      border-radius: 50%;
      background: var(--idea-active-dot);
      border: 2px solid var(--idea-bg);
    }

    .current-identity .avatar-dot {
      border-color: var(--idea-sidebar-bg);
    }

    .avatar-kind-badge {
      position: absolute;
      right: -3px;
      top: -3px;
      width: 14px;
      height: 14px;
      border-radius: 4px;
      background: var(--idea-bg);
      border: 1px solid var(--idea-border);
      color: var(--idea-text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .identity-meta {
      min-width: 0;
      flex: 1;
    }

    .identity-name {
      font-size: var(--idea-text-title);
      font-weight: 600;
      color: var(--idea-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .identity-sub {
      display: flex;
      align-items: center;
      gap: 4px;
      font-size: var(--idea-text-body);
      color: var(--idea-text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .sidebar-scroll {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-right: 2px;
    }

    .scope-nav {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .scope-item {
      width: 100%;
      height: 30px;
      padding: 0 8px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--idea-text-body);
      color: var(--idea-text);
      text-align: left;
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .scope-item:hover {
      background: var(--idea-sidebar-hover);
    }

    .scope-item.is-active {
      background: var(--idea-row-selected);
      color: var(--idea-text);
      font-weight: 500;
    }

    .scope-icon {
      flex: 0 0 auto;
      width: 15px;
      height: 15px;
      color: var(--idea-text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .scope-item.is-active .scope-icon {
      color: var(--idea-text);
    }

    .scope-label {
      flex: 1;
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .scope-count {
      flex: 0 0 auto;
      font-size: var(--idea-text-caption);
      color: var(--idea-text-secondary);
      font-variant-numeric: tabular-nums;
      padding-left: 4px;
    }

    .scope-item.is-active .scope-count {
      color: var(--idea-text);
      opacity: 0.88;
    }

    .sidebar-group-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 2px 6px 4px 8px;
      font-size: var(--idea-text-body);
      font-weight: 600;
      color: var(--idea-text-secondary);
    }

    .icon-btn {
      width: 24px;
      height: 24px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--idea-text-secondary);
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .icon-btn:hover {
      background: var(--idea-sidebar-hover);
      color: var(--idea-text);
    }

    .group-row {
      position: relative;
      display: flex;
      align-items: center;
      border-radius: 6px;
      transition: background-color 140ms var(--idea-ease);
    }

    .group-row:hover {
      background: var(--idea-sidebar-hover);
    }

    .group-row.is-active {
      background: var(--idea-row-selected);
    }

    .group-row .scope-item {
      background: transparent;
      flex: 1;
      min-width: 0;
    }

    .group-row .scope-item:hover {
      background: transparent;
    }

    .group-row-actions {
      display: none;
      align-items: center;
      gap: 2px;
      padding-right: 4px;
    }

    .group-row:hover .group-row-actions,
    .group-row:focus-within .group-row-actions {
      display: flex;
    }

    @media (hover: none) {
      .group-row-actions {
        display: flex;
      }
    }

    .group-row:hover .scope-count,
    .group-row:focus-within .scope-count {
      display: none;
    }

    .group-mini-btn {
      width: 20px;
      height: 20px;
      border-radius: 4px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--idea-text-secondary);
    }

    .group-mini-btn:hover {
      background: rgba(128, 128, 128, 0.18);
      color: var(--idea-text);
    }

    .group-mini-btn.is-danger:hover {
      color: var(--idea-danger);
    }

    .sidebar-footer {
      border-top: 1px solid var(--idea-border);
      padding-top: 8px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .sidebar-action-btn {
      width: 100%;
      height: 28px;
      padding: 0 8px;
      border-radius: 6px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--idea-text-body);
      color: var(--idea-text-secondary);
      text-align: left;
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .sidebar-action-btn:hover {
      background: var(--idea-sidebar-hover);
      color: var(--idea-text);
    }

    .sidebar-util-strip {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 2px;
      padding: 6px 2px 0;
      margin-top: 4px;
      border-top: 1px solid var(--idea-border);
    }

    .util-btn {
      flex: 1 1 auto;
      min-width: 0;
      height: 26px;
      padding: 0 4px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      color: var(--idea-text-secondary);
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .util-btn:hover {
      background: var(--idea-sidebar-hover);
      color: var(--idea-text);
    }

    /* Main Panel */
    .idea-main {
      display: flex;
      flex-direction: column;
      min-width: 0;
      min-height: 0;
      background: var(--idea-bg);
    }

    .main-header {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 16px 10px;
      border-bottom: 1px solid var(--idea-border);
      flex-wrap: wrap;
    }

    .search-box {
      flex: 1 1 240px;
      min-width: 180px;
      height: 32px;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 0 10px;
      border-radius: 6px;
      background: var(--idea-input-bg);
      border: 1px solid var(--idea-input-border);
      transition: border-color 140ms var(--idea-ease);
    }

    .search-box:focus-within {
      border-color: var(--idea-accent);
      box-shadow: 0 0 0 1px var(--idea-accent);
    }

    .search-icon {
      flex: 0 0 auto;
      color: var(--idea-text-secondary);
      display: inline-flex;
    }

    #search-input {
      flex: 1;
      min-width: 0;
      border: none;
      background: transparent;
      outline: none;
      font-size: var(--idea-text-title);
      color: var(--idea-text);
    }

    #search-input::placeholder {
      color: var(--idea-text-muted);
    }

    #search-input::-webkit-search-cancel-button {
      display: none;
    }

    .search-match-count {
      font-size: var(--idea-text-caption);
      color: var(--idea-text-secondary);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .search-clear-btn {
      width: 20px;
      height: 20px;
      border-radius: 4px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--idea-text-secondary);
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .search-clear-btn:hover {
      background: var(--idea-surface-hover);
      color: var(--idea-text);
    }

    .header-controls {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 0 0 auto;
    }

    .segmented {
      display: inline-flex;
      align-items: center;
      padding: 2px;
      border-radius: 6px;
      background: var(--idea-segment-bg);
      border: 1px solid var(--idea-border);
      height: 32px;
    }

    .segmented.is-compact {
      height: 26px;
      border-radius: 5px;
    }

    .seg-btn {
      height: 100%;
      padding: 0 10px;
      border-radius: 4px;
      font-size: var(--idea-text-body);
      font-weight: 500;
      color: var(--idea-text-secondary);
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .segmented.is-compact .seg-btn {
      padding: 0 8px;
      font-size: var(--idea-text-caption);
    }

    .seg-btn:hover {
      color: var(--idea-text);
    }

    .seg-btn[aria-checked="true"] {
      background: var(--idea-segment-active);
      color: var(--idea-text);
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16);
    }

    .primary-btn {
      height: 32px;
      padding: 0 12px;
      border-radius: 6px;
      background: var(--idea-accent);
      color: var(--idea-accent-fg);
      font-size: var(--idea-text-body);
      font-weight: 500;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      transition: background-color 140ms var(--idea-ease), transform 120ms var(--idea-ease);
    }

    .primary-btn:hover {
      background: var(--idea-accent-hover);
    }

    .primary-btn:active {
      transform: scale(0.98);
    }

    .toolbar-icon-btn {
      width: 32px;
      height: 32px;
      border-radius: 6px;
      border: 1px solid var(--idea-border);
      background: transparent;
      color: var(--idea-text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .toolbar-icon-btn:hover {
      background: var(--idea-surface-hover);
      color: var(--idea-text);
    }

    .toolbar-icon-btn.is-busy svg {
      animation: spin 0.9s linear infinite;
    }

    @keyframes spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    .sub-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 7px 16px;
      border-bottom: 1px solid var(--idea-border);
      min-height: 38px;
    }

    .sub-toolbar-title {
      display: flex;
      align-items: baseline;
      gap: 8px;
      min-width: 0;
    }

    .scope-heading {
      margin: 0;
      font-size: var(--idea-text-body);
      font-weight: 600;
      color: var(--idea-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .scope-total {
      font-size: var(--idea-text-caption);
      color: var(--idea-text-secondary);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .sub-toolbar-actions {
      display: flex;
      align-items: center;
      gap: 8px;
      flex: 0 0 auto;
    }

    .subtle-text-btn {
      height: 26px;
      padding: 0 8px;
      border-radius: 5px;
      font-size: var(--idea-text-caption);
      color: var(--idea-text-secondary);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .subtle-text-btn:hover {
      background: var(--idea-surface-hover);
      color: var(--idea-text);
    }

    /* Project List */
    .project-list {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      padding: 6px 10px 12px;
      outline: none;
    }

    .section-block {
      margin-bottom: 6px;
    }

    .section-header-row {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 6px 2px;
    }

    .section-toggle {
      flex: 1;
      min-width: 0;
      height: 26px;
      padding: 0 6px;
      border-radius: 5px;
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: var(--idea-text-body);
      font-weight: 600;
      color: var(--idea-text-secondary);
      text-align: left;
      transition: background-color 140ms var(--idea-ease), color 140ms var(--idea-ease);
    }

    .section-toggle:hover {
      background: var(--idea-surface-hover);
      color: var(--idea-text);
    }

    .section-chevron {
      flex: 0 0 auto;
      transition: transform 140ms var(--idea-ease);
    }

    .section-toggle[aria-expanded="false"] .section-chevron {
      transform: rotate(-90deg);
    }

    .section-count {
      font-size: var(--idea-text-caption);
      font-weight: 500;
      color: var(--idea-text-muted);
      font-variant-numeric: tabular-nums;
    }

    .project-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 7px 10px;
      margin: 1px 0;
      border-radius: 7px;
      cursor: pointer;
      user-select: none;
      transition: background-color 120ms var(--idea-ease);
    }

    .project-row:hover {
      background: var(--idea-surface-hover);
    }

    .project-row.is-selected {
      background: var(--idea-row-selected);
    }

    .project-row.is-selected:hover {
      background: var(--idea-row-selected-hover);
    }

    .row-main {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .row-top {
      display: flex;
      align-items: center;
      gap: 7px;
      min-width: 0;
    }

    .row-title {
      font-size: var(--idea-text-title);
      font-weight: 600;
      color: var(--idea-text);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }

    .row-alias-raw {
      font-size: var(--idea-text-body);
      color: var(--idea-text-secondary);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex-shrink: 2;
    }

    .row-branch {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      font-size: var(--idea-text-body);
      color: var(--idea-text-secondary);
      white-space: nowrap;
      flex-shrink: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .row-status {
      font-size: var(--idea-text-caption);
      font-weight: 600;
      white-space: nowrap;
      flex: 0 0 auto;
    }

    .row-status.is-current {
      color: var(--idea-active-text);
    }

    .row-status.is-attached {
      color: var(--idea-attached-text);
    }

    .row-pin-icon {
      color: var(--idea-pin-color);
      display: inline-flex;
      flex: 0 0 auto;
    }

    .row-bottom {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: var(--idea-text-body);
      color: var(--idea-text-secondary);
      min-width: 0;
    }

    .row-path {
      min-width: 0;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .row-meta-sep {
      color: var(--idea-text-muted);
      flex: 0 0 auto;
    }

    .row-meta-text {
      flex: 0 0 auto;
      white-space: nowrap;
      color: var(--idea-text-muted);
      font-variant-numeric: tabular-nums;
    }

    .row-actions {
      display: flex;
      align-items: center;
      gap: 3px;
      flex: 0 0 auto;
    }

    .row-quick-actions {
      display: flex;
      align-items: center;
      gap: 3px;
      opacity: 0;
      transition: opacity 120ms var(--idea-ease);
    }

    .project-row:hover .row-quick-actions,
    .project-row.is-selected .row-quick-actions,
    .project-row:focus-within .row-quick-actions {
      opacity: 1;
    }

    @media (hover: none) {
      .row-quick-actions {
        opacity: 1;
      }
    }

    .row-action-btn {
      width: 26px;
      height: 26px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--idea-text-secondary);
      transition: background-color 120ms var(--idea-ease), color 120ms var(--idea-ease);
    }

    .row-action-btn:hover {
      background: rgba(128, 128, 128, 0.22);
      color: var(--idea-text);
    }

    .row-action-btn.is-pinned {
      color: var(--idea-pin-color);
    }

    .row-more-btn {
      width: 26px;
      height: 26px;
      border-radius: 5px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      color: var(--idea-text-secondary);
      opacity: 0.72;
      transition: background-color 120ms var(--idea-ease), color 120ms var(--idea-ease), opacity 120ms var(--idea-ease);
    }

    .project-row:hover .row-more-btn,
    .project-row.is-selected .row-more-btn,
    .row-more-btn:hover,
    .row-more-btn:focus-visible {
      opacity: 1;
    }

    .row-more-btn:hover {
      background: rgba(128, 128, 128, 0.22);
      color: var(--idea-text);
    }

    mark.match-hl {
      background: var(--idea-mark-bg);
      color: var(--idea-mark-fg);
      border-radius: 2px;
      padding: 0 1px;
    }

    /* Empty State */
    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      text-align: center;
      padding: 48px 24px;
      gap: 10px;
      color: var(--idea-text-secondary);
    }

    .empty-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: var(--idea-surface-hover);
      color: var(--idea-text-secondary);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 4px;
    }

    .empty-title {
      margin: 0;
      font-size: var(--idea-text-title);
      font-weight: 600;
      color: var(--idea-text);
    }

    .empty-desc {
      margin: 0;
      max-width: 360px;
      font-size: var(--idea-text-body);
      color: var(--idea-text-secondary);
    }

    .empty-cta {
      margin-top: 6px;
    }

    /* Footer */
    .idea-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      padding: 7px 16px;
      border-top: 1px solid var(--idea-border);
      background: var(--idea-sidebar-bg);
      font-size: var(--idea-text-caption);
      color: var(--idea-text-secondary);
      overflow: hidden;
    }

    .shortcut-strip {
      display: flex;
      align-items: center;
      gap: 14px;
      flex-wrap: wrap;
    }

    .shortcut-item {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
    }

    kbd {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-width: 18px;
      height: 18px;
      padding: 0 5px;
      border-radius: 4px;
      background: var(--idea-kbd-bg);
      border: 1px solid var(--idea-kbd-border);
      font-family: inherit;
      font-size: 11px;
      color: var(--idea-text);
    }

    /* Context Menu Popover */
    .menu-anchor {
      position: fixed;
      inline-size: 0;
      block-size: 0;
      pointer-events: none;
    }

    .idea-menu {
      margin: 0;
      padding: 5px;
      min-width: 224px;
      max-width: 280px;
      border: 1px solid var(--idea-border);
      border-radius: 8px;
      background: var(--idea-menu-bg);
      color: var(--idea-text);
      box-shadow: var(--idea-menu-shadow);
    }

    @supports not selector(:popover-open) {
      .idea-menu:not(.\:popover-open) {
        display: none;
      }
    }

    .idea-menu:is(:popover-open, .\:popover-open) {
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    @supports (position-area: block-end) {
      .idea-menu[data-anchored="true"] {
        inset: auto;
        position-area: block-end span-inline-start;
        position-try-fallbacks: flip-block, flip-inline, flip-block flip-inline;
      }
      .idea-menu[data-anchored="true"][data-trigger="cursor"] {
        position-area: block-end span-inline-end;
      }
    }

    .menu-item {
      width: 100%;
      height: 28px;
      padding: 0 9px;
      border-radius: 5px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: var(--idea-text-body);
      color: var(--idea-text);
      text-align: left;
      transition: background-color 110ms var(--idea-ease), color 110ms var(--idea-ease);
    }

    .menu-item:hover,
    .menu-item:focus-visible {
      background: var(--idea-row-selected);
      color: var(--idea-text);
      outline: none;
    }

    .menu-item.is-danger {
      color: var(--idea-danger);
    }

    .menu-item.is-danger:hover,
    .menu-item.is-danger:focus-visible {
      background: rgba(247, 84, 100, 0.16);
      color: var(--idea-danger);
    }

    .menu-sep {
      height: 1px;
      margin: 4px 6px;
      background: var(--idea-border);
    }

    /* Responsive narrow viewport (e.g. split editor pane) */
    @media (max-width: 680px) {
      .idea-shell {
        grid-template-columns: 1fr;
        grid-template-rows: auto minmax(0, 1fr);
      }

      .idea-sidebar {
        border-right: none;
        border-bottom: 1px solid var(--idea-border);
        padding: 8px 12px;
        gap: 6px;
      }

      .current-identity,
      .sidebar-footer,
      .sidebar-group-header {
        display: none;
      }

      .sidebar-scroll {
        flex-direction: row;
        overflow-x: auto;
        overflow-y: hidden;
        gap: 6px;
        padding-right: 0;
      }

      .scope-nav,
      #groups-nav {
        flex-direction: row;
        gap: 4px;
      }

      .scope-item {
        width: auto;
        height: 28px;
        padding: 0 9px;
        white-space: nowrap;
      }

      .group-row-actions {
        display: none;
      }

      .main-header {
        padding: 10px 12px;
      }

      .sub-toolbar {
        padding: 6px 12px;
      }

      .project-list {
        padding: 4px 6px 10px;
      }

      .idea-footer {
        display: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.01ms !important;
      }
    }
  </style>
</head>
<body>
  <div class="idea-shell">
    <aside class="idea-sidebar">
      <div class="current-identity" id="current-identity"></div>

      <div class="sidebar-scroll scroller">
        <nav class="scope-nav" id="scope-nav" aria-label="${escapeHtml(i18n.allProjects)}"></nav>

        <div>
          <div class="sidebar-group-header">
            <span>${escapeHtml(i18n.groups)}</span>
            <button type="button" class="icon-btn" id="btn-create-group" title="${escapeHtml(i18n.newGroup)}" aria-label="${escapeHtml(i18n.newGroup)}">
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><path d="M8 3.5v9M3.5 8h9"/></svg>
            </button>
          </div>
          <div class="scope-nav" id="groups-nav"></div>
        </div>
      </div>

      <div class="sidebar-footer">
        <button type="button" class="sidebar-action-btn" data-host-action="openFolderInNewWindow">
          <span class="scope-icon"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5a1.5 1.5 0 0 1 1.5-1.5h3l1.3 1.5H12.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z"/></svg></span>
          <span class="scope-label">${escapeHtml(i18n.openFolderInNewWindow)}</span>
        </button>
        <button type="button" class="sidebar-action-btn" data-host-action="openEmptyNewWindow">
          <span class="scope-icon"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2.5" width="12" height="11" rx="1.5"/><path d="M2 5.5h12"/></svg></span>
          <span class="scope-label">${escapeHtml(i18n.openEmptyNewWindow)}</span>
        </button>
        <button type="button" class="sidebar-action-btn" data-host-action="addWorkspaceFile">
          <span class="scope-icon"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 2.5h5.5L13 6v7.5a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1z"/><path d="M9.5 2.5V6H13"/></svg></span>
          <span class="scope-label">${escapeHtml(i18n.addWorkspaceFile)}</span>
        </button>
        <div class="sidebar-util-strip">
          <button type="button" class="util-btn" data-host-action="pruneMissing" title="${escapeHtml(i18n.pruneMissing)}">${escapeHtml(i18n.pruneMissing)}</button>
          <button type="button" class="util-btn" data-host-action="importJson" title="${escapeHtml(i18n.importJson)}">${escapeHtml(i18n.importJson)}</button>
          <button type="button" class="util-btn" data-host-action="exportJson" title="${escapeHtml(i18n.exportJson)}">${escapeHtml(i18n.exportJson)}</button>
        </div>
      </div>
    </aside>

    <main class="idea-main">
      <header class="main-header">
        <div class="search-box">
          <span class="search-icon" aria-hidden="true">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L13.8 13.8"/></svg>
          </span>
          <input id="search-input" type="search" autocomplete="off" spellcheck="false" placeholder="${escapeHtml(i18n.searchPlaceholder)}" aria-label="${escapeHtml(i18n.searchPlaceholder)}" />
          <span class="search-match-count" id="search-match-count" hidden></span>
          <button type="button" class="search-clear-btn" id="btn-clear-search" title="${escapeHtml(i18n.clearSearch)}" aria-label="${escapeHtml(i18n.clearSearch)}" hidden>
            <svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 4l8 8M12 4l-8 8"/></svg>
          </button>
        </div>

        <div class="header-controls">
          <div class="segmented" role="radiogroup" aria-label="${escapeHtml(i18n.title)}" id="mode-switch">
            <button type="button" class="seg-btn" role="radio" data-mode="currentWindow" aria-checked="true">${escapeHtml(i18n.thisWindow)}</button>
            <button type="button" class="seg-btn" role="radio" data-mode="newWindow" aria-checked="false">${escapeHtml(i18n.newWindow)}</button>
          </div>
          <button type="button" class="primary-btn" id="btn-add-project">
            <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M8 3.2v9.6M3.2 8h9.6"/></svg>
            <span>${escapeHtml(i18n.addProject)}</span>
          </button>
          <button type="button" class="toolbar-icon-btn" id="btn-refresh" title="${escapeHtml(i18n.refresh)}" aria-label="${escapeHtml(i18n.refresh)}">
            <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 8a5.5 5.5 0 1 1-1.4-3.7"/><path d="M13.5 2.5v3h-3"/></svg>
          </button>
        </div>
      </header>

      <div class="sub-toolbar">
        <div class="sub-toolbar-title">
          <h2 class="scope-heading" id="scope-heading">${escapeHtml(i18n.allProjects)}</h2>
          <span class="scope-total" id="scope-total"></span>
        </div>
        <div class="sub-toolbar-actions">
          <button type="button" class="subtle-text-btn" id="btn-collapse-toggle" hidden></button>
          <div class="segmented is-compact" role="radiogroup" id="sort-switch">
            <button type="button" class="seg-btn" role="radio" data-sort="recent" aria-checked="true">${escapeHtml(i18n.sortRecent)}</button>
            <button type="button" class="seg-btn" role="radio" data-sort="name" aria-checked="false">${escapeHtml(i18n.sortName)}</button>
          </div>
        </div>
      </div>

      <div class="project-list scroller" id="project-list" role="listbox" tabindex="0"></div>

      <footer class="idea-footer">
        <div class="shortcut-strip" id="shortcut-strip">
          <span class="shortcut-item"><kbd>↑</kbd><kbd>↓</kbd> ${escapeHtml(i18n.navHint)}</span>
          <span class="shortcut-item"><kbd>↵</kbd> ${escapeHtml(i18n.openHint)}</span>
          <span class="shortcut-item"><kbd>${platform === 'darwin' ? '⌘' : 'Ctrl+'}</kbd><kbd>↵</kbd> ${escapeHtml(i18n.oppositeHint)}</span>
          <span class="shortcut-item"><kbd>${platform === 'darwin' ? '⌥' : 'Alt+'}</kbd><kbd>↵</kbd> ${escapeHtml(i18n.attachHint)}</span>
          <span class="shortcut-item"><kbd>Esc</kbd> ${escapeHtml(i18n.closeHint)}</span>
        </div>
      </footer>
    </main>
  </div>

  <span class="menu-anchor" id="menu-anchor"></span>
  <div id="context-menu" popover="auto" class="idea-menu" role="menu"></div>

  <script nonce="${escapeHtml(nonce)}">
    (() => {
      const BOOT = ${serializedConfig};
      const I18N = BOOT.i18n;
      const IS_MAC = BOOT.platform === 'darwin';
      const vscode = typeof acquireVsCodeApi === 'function' ? acquireVsCodeApi() : null;

      const persisted = vscode && typeof vscode.getState === 'function' ? (vscode.getState() || {}) : {};
      let panelState = null;
      let currentScope = typeof persisted.scope === 'string' ? persisted.scope : 'all';
      let currentSort = persisted.sort === 'name' ? 'name' : 'recent';
      let collapsedSections = new Set(Array.isArray(persisted.collapsedSections) ? persisted.collapsedSections : []);
      let selectedProjectId = null;
      let orderedVisibleIds = [];
      let menuProjectId = null;
      let isBusy = false;

      const elIdentity = document.getElementById('current-identity');
      const elScopeNav = document.getElementById('scope-nav');
      const elGroupsNav = document.getElementById('groups-nav');
      const elSearch = document.getElementById('search-input');
      const elMatchCount = document.getElementById('search-match-count');
      const elClearSearch = document.getElementById('btn-clear-search');
      const elModeSwitch = document.getElementById('mode-switch');
      const elSortSwitch = document.getElementById('sort-switch');
      const elScopeHeading = document.getElementById('scope-heading');
      const elScopeTotal = document.getElementById('scope-total');
      const elCollapseToggle = document.getElementById('btn-collapse-toggle');
      const elList = document.getElementById('project-list');
      const elRefresh = document.getElementById('btn-refresh');
      const elAddBtn = document.getElementById('btn-add-project');
      const elCreateGroupBtn = document.getElementById('btn-create-group');
      const elMenuAnchor = document.getElementById('menu-anchor');
      const elMenu = document.getElementById('context-menu');

      const SUPPORTS_POPOVER = Object.hasOwn(HTMLElement.prototype, 'popover');
      const SUPPORTS_ANCHOR = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-end');

      function saveUiState() {
        if (!vscode || typeof vscode.setState !== 'function') return;
        vscode.setState({
          scope: currentScope,
          sort: currentSort,
          collapsedSections: Array.from(collapsedSections),
        });
      }

      function post(msg) {
        if (vscode) {
          vscode.postMessage(msg);
        }
      }

      function createSvg(paths, size = 14) {
        const ns = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('width', String(size));
        svg.setAttribute('height', String(size));
        svg.setAttribute('viewBox', '0 0 16 16');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '1.45');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        svg.setAttribute('aria-hidden', 'true');
        for (const item of paths) {
          const el = document.createElementNS(ns, item.tag || 'path');
          for (const [k, v] of Object.entries(item)) {
            if (k !== 'tag') el.setAttribute(k, String(v));
          }
          svg.appendChild(el);
        }
        return svg;
      }

      const ICONS = {
        all: () => createSvg([{ tag: 'rect', x: 2, y: 2.5, width: 5, height: 5, rx: 1 }, { tag: 'rect', x: 9, y: 2.5, width: 5, height: 5, rx: 1 }, { tag: 'rect', x: 2, y: 9.5, width: 5, height: 4, rx: 1 }, { tag: 'rect', x: 9, y: 9.5, width: 5, height: 4, rx: 1 }], 14),
        current: () => createSvg([{ tag: 'circle', cx: 8, cy: 8, r: 4.5 }, { tag: 'circle', cx: 8, cy: 8, r: 1.5, fill: 'currentColor' }], 14),
        pinned: () => createSvg([{ d: 'M9.8 2.5l3.7 3.7-1.2 1.2-.8-.3-2.5 2.5.4 2.1-1.1 1.1-2.5-2.5L3 13.1l-.4-.4 2.8-2.8-2.5-2.5L4 6.3l2.1.4 2.5-2.5-.3-.8 1.5-.9z' }], 14),
        recent: () => createSvg([{ tag: 'circle', cx: 8, cy: 8, r: 5.5 }, { d: 'M8 5v3.2l2.2 1.3' }], 14),
        discovered: () => createSvg([{ tag: 'circle', cx: 8, cy: 8, r: 5.5 }, { d: 'M6 10l1.2-3.2L10.4 5.6 9.2 8.8 6 10z' }], 14),
        folder: () => createSvg([{ d: 'M2 4.5A1.5 1.5 0 0 1 3.5 3h3l1.2 1.5h4.8A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z' }], 14),
        ungrouped: () => createSvg([{ d: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h7' }], 14),
        branch: () => createSvg([{ tag: 'circle', cx: 5, cy: 4, r: 1.5 }, { tag: 'circle', cx: 5, cy: 12, r: 1.5 }, { tag: 'circle', cx: 11.5, cy: 6, r: 1.5 }, { d: 'M5 5.5v5M5 9c3.5 0 6.5-.5 6.5-1.5' }], 12),
        chevron: () => createSvg([{ d: 'M4.5 6l3.5 4 3.5-4' }], 12),
        plus: () => createSvg([{ d: 'M8 3.5v9M3.5 8h9' }], 13),
        edit: () => createSvg([{ d: 'M11.5 2.5l2 2L5.5 12.5 3 13l.5-2.5 8-8z' }], 12),
        trash: () => createSvg([{ d: 'M3.5 4.5h9M6 4.5V3h4v1.5M5 4.5l.6 8h4.8l.6-8' }], 12),
        newWindow: () => createSvg([{ tag: 'rect', x: 2.5, y: 3, width: 11, height: 10, rx: 1.5 }, { d: 'M8.5 7.5l3-3M9 4.5h2.5V7' }], 14),
        thisWindow: () => createSvg([{ tag: 'rect', x: 2.5, y: 3, width: 11, height: 10, rx: 1.5 }, { d: 'M2.5 6h11' }], 14),
        attach: () => createSvg([{ d: 'M8 3.5v9M3.5 8h9' }], 14),
        detach: () => createSvg([{ d: 'M3.5 8h9' }], 14),
        more: () => createSvg([{ tag: 'circle', cx: 3.5, cy: 8, r: 1.1, fill: 'currentColor', stroke: 'none' }, { tag: 'circle', cx: 8, cy: 8, r: 1.1, fill: 'currentColor', stroke: 'none' }, { tag: 'circle', cx: 12.5, cy: 8, r: 1.1, fill: 'currentColor', stroke: 'none' }], 14),
        workspace: () => createSvg([{ tag: 'rect', x: 2.5, y: 2.5, width: 4.5, height: 4.5, rx: 0.8 }, { tag: 'rect', x: 9, y: 2.5, width: 4.5, height: 4.5, rx: 0.8 }, { tag: 'rect', x: 2.5, y: 9, width: 11, height: 4.5, rx: 0.8 }], 9),
        remote: () => createSvg([{ d: 'M5.5 5L2.5 8l3 3M10.5 5l3 3-3 3' }], 9),
      };

      function formatTpl(tpl, val) {
        return String(tpl).replace('{0}', String(val));
      }

      function formatRelativeTime(ts) {
        if (!ts) return '';
        const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
        if (diffSec < 60) return I18N.justNow;
        const mins = Math.floor(diffSec / 60);
        if (mins < 60) return formatTpl(I18N.minutesAgo, mins);
        const hours = Math.floor(mins / 60);
        if (hours < 24) return formatTpl(I18N.hoursAgo, hours);
        const days = Math.floor(hours / 24);
        return formatTpl(I18N.daysAgo, days);
      }

      function mergeRanges(ranges) {
        if (ranges.length <= 1) return ranges;
        const sorted = ranges.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        const merged = [sorted[0].slice()];
        for (let i = 1; i < sorted.length; i++) {
          const prev = merged[merged.length - 1];
          const curr = sorted[i];
          if (curr[0] <= prev[1]) {
            prev[1] = Math.max(prev[1], curr[1]);
          } else {
            merged.push(curr.slice());
          }
        }
        return merged;
      }

      function isWordBoundary(text, index) {
        if (index === 0) return true;
        const prev = text[index - 1];
        const curr = text[index];
        if (/[-_./\\\\\s]/.test(prev)) return true;
        return /[a-z0-9]/.test(prev) && /[A-Z]/.test(curr);
      }

      function matchText(text, token) {
        if (!token) return { score: 0, ranges: [] };
        if (!text) return null;
        const lowerText = text.toLowerCase();
        const lowerToken = token.toLowerCase();
        const exactIdx = lowerText.indexOf(lowerToken);
        if (exactIdx !== -1) {
          let score = 120;
          if (exactIdx === 0) {
            score = lowerText.length === lowerToken.length ? 320 : 260;
          } else if (isWordBoundary(text, exactIdx)) {
            score = 200;
          }
          score -= Math.min(exactIdx, 40) * 0.5;
          return { score, ranges: [[exactIdx, exactIdx + lowerToken.length]] };
        }
        if (lowerToken.length < 2) return null;
        const ranges = [];
        let ti = 0;
        let score = 40;
        let prevMatchIdx = -2;
        for (let i = 0; i < lowerText.length && ti < lowerToken.length; i++) {
          if (lowerText[i] === lowerToken[ti]) {
            if (isWordBoundary(text, i)) score += 24;
            else if (i === prevMatchIdx + 1) score += 14;
            else score += 3;
            if (i === 0) score += 16;
            ranges.push([i, i + 1]);
            prevMatchIdx = i;
            ti++;
          }
        }
        if (ti !== lowerToken.length) return null;
        const span = prevMatchIdx - ranges[0][0] + 1;
        score -= Math.min(span - lowerToken.length, 40) * 0.4;
        return { score: Math.max(10, score), ranges: mergeRanges(ranges) };
      }

      function matchesScope(project, scope) {
        if (scope === 'all') return true;
        if (scope === 'current') return project.isCurrent || project.isAttached;
        if (scope === 'pinned') return project.pinned;
        if (scope === 'recent') return project.lastOpenedAt !== undefined || project.source === 'saved';
        if (scope === 'discovered') return project.source === 'discovered';
        if (scope === 'ungrouped') return !project.groupId;
        if (scope.startsWith('group:')) return project.groupId === scope.slice(6);
        return true;
      }

      function recencyTs(p) {
        return Math.max(p.lastOpenedAt || 0, p.addedAt || 0);
      }

      function filterProjects(projects, query, scope, sort) {
        const tokens = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const hasQuery = tokens.length > 0;
        const out = [];
        for (const p of projects) {
          if (!matchesScope(p, scope)) continue;
          if (!hasQuery) {
            out.push({ project: p, score: 0, nameRanges: [], pathRanges: [] });
            continue;
          }
          let totalScore = 0;
          const nameRanges = [];
          const pathRanges = [];
          let ok = true;
          for (const tok of tokens) {
            const dm = matchText(p.displayName, tok);
            const rm = p.alias && p.name !== p.displayName ? matchText(p.name, tok) : null;
            const pm = matchText(p.shortPath, tok);
            const gm = p.groupName ? matchText(p.groupName, tok) : null;
            const bm = p.branch ? matchText(p.branch, tok) : null;
            const best = Math.max(
              dm ? dm.score * 1.4 : -1,
              rm ? rm.score * 1.1 : -1,
              bm ? bm.score * 0.95 : -1,
              gm ? gm.score * 0.9 : -1,
              pm ? pm.score * 0.8 : -1
            );
            if (best < 0) {
              ok = false;
              break;
            }
            totalScore += best;
            if (dm) nameRanges.push(...dm.ranges);
            if (pm) pathRanges.push(...pm.ranges);
          }
          if (!ok) continue;
          if (p.isCurrent) totalScore += 8;
          else if (p.pinned) totalScore += 5;
          out.push({
            project: p,
            score: totalScore,
            nameRanges: mergeRanges(nameRanges),
            pathRanges: mergeRanges(pathRanges),
          });
        }
        out.sort((a, b) => {
          if (hasQuery && Math.abs(b.score - a.score) > 0.001) {
            return b.score - a.score;
          }
          if (!hasQuery && sort === 'recent') {
            if (a.project.pinned !== b.project.pinned) return a.project.pinned ? -1 : 1;
            const td = recencyTs(b.project) - recencyTs(a.project);
            if (td !== 0) return td;
          }
          if (sort === 'name') {
            const nc = a.project.displayName.localeCompare(b.project.displayName);
            if (nc !== 0) return nc;
          }
          const td = recencyTs(b.project) - recencyTs(a.project);
          if (td !== 0) return td;
          return a.project.displayName.localeCompare(b.project.displayName);
        });
        return out;
      }

      function appendHighlightedText(container, text, ranges) {
        if (!ranges || ranges.length === 0) {
          container.appendChild(document.createTextNode(text));
          return;
        }
        let cursor = 0;
        for (const [start, end] of ranges) {
          if (start > cursor) {
            container.appendChild(document.createTextNode(text.slice(cursor, start)));
          }
          const mark = document.createElement('mark');
          mark.className = 'match-hl';
          mark.textContent = text.slice(start, end);
          container.appendChild(mark);
          cursor = end;
        }
        if (cursor < text.length) {
          container.appendChild(document.createTextNode(text.slice(cursor)));
        }
      }

      function buildAvatarElement(project) {
        const av = document.createElement('div');
        av.className = 'avatar';
        av.style.background = 'linear-gradient(135deg, ' + project.avatar.gradientFrom + ', ' + project.avatar.gradientTo + ')';
        av.textContent = project.avatar.initials;
        if (project.isCurrent) {
          const dot = document.createElement('span');
          dot.className = 'avatar-dot';
          av.appendChild(dot);
        }
        if (project.kind === 'workspace' || project.kind === 'remote') {
          const badge = document.createElement('span');
          badge.className = 'avatar-kind-badge';
          badge.appendChild(project.kind === 'workspace' ? ICONS.workspace() : ICONS.remote());
          av.appendChild(badge);
        }
        return av;
      }

      function renderIdentity() {
        elIdentity.replaceChildren();
        if (!panelState || !panelState.currentProjectId) {
          const av = document.createElement('div');
          av.className = 'avatar is-empty';
          av.appendChild(ICONS.folder());
          const meta = document.createElement('div');
          meta.className = 'identity-meta';
          const name = document.createElement('div');
          name.className = 'identity-name';
          name.textContent = I18N.noOpenProject;
          const sub = document.createElement('div');
          sub.className = 'identity-sub';
          sub.textContent = I18N.noOpenProjectHint;
          meta.append(name, sub);
          elIdentity.append(av, meta);
          return;
        }

        const curr = panelState.projects.find((p) => p.id === panelState.currentProjectId);
        if (!curr) return;
        const av = buildAvatarElement(curr);
        const meta = document.createElement('div');
        meta.className = 'identity-meta';
        const name = document.createElement('div');
        name.className = 'identity-name';
        name.textContent = curr.displayName;
        const sub = document.createElement('div');
        sub.className = 'identity-sub';
        if (curr.branch) {
          sub.appendChild(ICONS.branch());
          sub.appendChild(document.createTextNode(curr.branch));
        } else {
          sub.textContent = curr.shortPath;
        }
        meta.append(name, sub);
        elIdentity.append(av, meta);
      }

      function makeScopeButton(scopeId, iconNode, labelText, count) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scope-item' + (currentScope === scopeId ? ' is-active' : '');
        btn.dataset.scope = scopeId;

        const iconSpan = document.createElement('span');
        iconSpan.className = 'scope-icon';
        iconSpan.appendChild(iconNode);

        const labelSpan = document.createElement('span');
        labelSpan.className = 'scope-label';
        labelSpan.textContent = labelText;

        const countSpan = document.createElement('span');
        countSpan.className = 'scope-count';
        countSpan.textContent = String(count);

        btn.append(iconSpan, labelSpan, countSpan);
        btn.addEventListener('click', () => {
          currentScope = scopeId;
          saveUiState();
          renderAll();
        });
        return btn;
      }

      function renderSidebar() {
        if (!panelState) return;
        elScopeNav.replaceChildren();
        elGroupsNav.replaceChildren();

        const c = panelState.counts;
        elScopeNav.appendChild(makeScopeButton('all', ICONS.all(), I18N.allProjects, c.all));
        if (c.current > 0) {
          elScopeNav.appendChild(makeScopeButton('current', ICONS.current(), I18N.currentAndAttached, c.current));
        }
        elScopeNav.appendChild(makeScopeButton('pinned', ICONS.pinned(), I18N.pinned, c.pinned));
        elScopeNav.appendChild(makeScopeButton('recent', ICONS.recent(), I18N.recent, c.recent));
        if (c.discovered > 0) {
          elScopeNav.appendChild(makeScopeButton('discovered', ICONS.discovered(), I18N.discovered, c.discovered));
        }

        for (const group of panelState.groups) {
          const scopeId = 'group:' + group.id;
          const row = document.createElement('div');
          row.className = 'group-row' + (currentScope === scopeId ? ' is-active' : '');

          const btn = makeScopeButton(scopeId, ICONS.folder(), group.name, group.count);

          const actions = document.createElement('div');
          actions.className = 'group-row-actions';

          const renameBtn = document.createElement('button');
          renameBtn.type = 'button';
          renameBtn.className = 'group-mini-btn';
          renameBtn.title = I18N.renameGroup;
          renameBtn.setAttribute('aria-label', I18N.renameGroup + ' ' + group.name);
          renameBtn.appendChild(ICONS.edit());
          renameBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            post({ type: 'renameGroup', groupId: group.id });
          });

          const deleteBtn = document.createElement('button');
          deleteBtn.type = 'button';
          deleteBtn.className = 'group-mini-btn is-danger';
          deleteBtn.title = I18N.deleteGroup;
          deleteBtn.setAttribute('aria-label', I18N.deleteGroup + ' ' + group.name);
          deleteBtn.appendChild(ICONS.trash());
          deleteBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            post({ type: 'deleteGroup', groupId: group.id });
          });

          actions.append(renameBtn, deleteBtn);
          row.append(btn, actions);
          elGroupsNav.appendChild(row);
        }

        if (panelState.groups.length > 0 && c.ungrouped > 0) {
          elGroupsNav.appendChild(makeScopeButton('ungrouped', ICONS.ungrouped(), I18N.ungrouped, c.ungrouped));
        }
      }

      function getCurrentScopeTitle() {
        if (!panelState) return I18N.allProjects;
        if (currentScope === 'all') return I18N.allProjects;
        if (currentScope === 'current') return I18N.currentAndAttached;
        if (currentScope === 'pinned') return I18N.pinned;
        if (currentScope === 'recent') return I18N.recent;
        if (currentScope === 'discovered') return I18N.discovered;
        if (currentScope === 'ungrouped') return I18N.ungrouped;
        if (currentScope.startsWith('group:')) {
          const gid = currentScope.slice(6);
          const g = panelState.groups.find((item) => item.id === gid);
          if (g) return g.name;
        }
        return I18N.allProjects;
      }

      function updateModeAndSortControls() {
        if (!panelState) return;
        for (const btn of elModeSwitch.querySelectorAll('.seg-btn')) {
          const active = btn.dataset.mode === panelState.mode;
          btn.setAttribute('aria-checked', active ? 'true' : 'false');
        }
        for (const btn of elSortSwitch.querySelectorAll('.seg-btn')) {
          const active = btn.dataset.sort === currentSort;
          btn.setAttribute('aria-checked', active ? 'true' : 'false');
        }
      }

      function openProjectPrimary(project) {
        if (!panelState) return;
        if (panelState.mode === 'newWindow') {
          post({ type: 'openNewWindow', projectId: project.id });
        } else {
          post({ type: 'switchCurrent', projectId: project.id });
        }
      }

      function openProjectOpposite(project) {
        if (!panelState) return;
        if (panelState.mode === 'newWindow') {
          post({ type: 'switchCurrent', projectId: project.id });
        } else {
          post({ type: 'openNewWindow', projectId: project.id });
        }
      }

      function closeMenu() {
        if (SUPPORTS_POPOVER) {
          if (elMenu.matches(':popover-open')) {
            elMenu.hidePopover();
          }
        } else {
          elMenu.classList.remove(':popover-open');
          elMenu.style.display = 'none';
        }
        menuProjectId = null;
      }

      function positionMenuFallback(anchorRect) {
        const menuRect = elMenu.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        let left = anchorRect.left;
        let top = anchorRect.bottom + 4;
        if (left + menuRect.width > vw - 8) {
          left = Math.max(8, anchorRect.right - menuRect.width);
        }
        if (top + menuRect.height > vh - 8) {
          top = Math.max(8, anchorRect.top - menuRect.height - 4);
        }
        elMenu.style.position = 'fixed';
        elMenu.style.left = Math.max(8, left) + 'px';
        elMenu.style.top = Math.max(8, top) + 'px';
      }

      function buildMenuActions(project) {
        elMenu.replaceChildren();
        const addItem = (label, onClick, isDanger = false) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'menu-item' + (isDanger ? ' is-danger' : '');
          btn.setAttribute('role', 'menuitem');
          btn.textContent = label;
          btn.addEventListener('click', () => {
            closeMenu();
            onClick();
          });
          elMenu.appendChild(btn);
        };
        const addSep = () => {
          const sep = document.createElement('div');
          sep.className = 'menu-sep';
          sep.setAttribute('role', 'separator');
          elMenu.appendChild(sep);
        };

        addItem(I18N.switchInCurrentWindow, () => post({ type: 'switchCurrent', projectId: project.id }));
        addItem(I18N.openInNewWindow, () => post({ type: 'openNewWindow', projectId: project.id }));
        if (!project.isCurrent && !project.isAttached) {
          addItem(I18N.attach, () => post({ type: 'attach', projectId: project.id }));
        } else if (project.isAttached) {
          addItem(I18N.detach, () => post({ type: 'detach', projectId: project.id }));
        }

        addSep();
        addItem(project.pinned ? I18N.unpin : I18N.pin, () => post({ type: 'togglePin', projectId: project.id }));
        addItem(I18N.moveToGroup, () => post({ type: 'moveToGroup', projectId: project.id }));
        addItem(I18N.setAlias, () => post({ type: 'renameAlias', projectId: project.id }));

        addSep();
        addItem(I18N.openTerminal, () => post({ type: 'openTerminal', projectId: project.id }));
        addItem(I18N.revealInOS, () => post({ type: 'revealInOS', projectId: project.id }));
        addItem(I18N.copyPath, () => post({ type: 'copyPath', projectId: project.id }));

        if (project.source !== 'discovered') {
          addSep();
          addItem(I18N.removeFromList, () => post({ type: 'removeProject', projectId: project.id }), true);
        }
      }

      function showProjectMenu(project, sourceEl, cursorPoint) {
        menuProjectId = project.id;
        selectProject(project.id, false);
        buildMenuActions(project);

        if (SUPPORTS_POPOVER && SUPPORTS_ANCHOR) {
          elMenu.setAttribute('data-anchored', 'true');
          if (cursorPoint) {
            elMenu.setAttribute('data-trigger', 'cursor');
            elMenuAnchor.style.left = cursorPoint.x + 'px';
            elMenuAnchor.style.top = cursorPoint.y + 'px';
            elMenu.showPopover({ source: elMenuAnchor });
          } else {
            elMenu.setAttribute('data-trigger', 'button');
            elMenu.showPopover({ source: sourceEl });
          }
        } else if (SUPPORTS_POPOVER) {
          elMenu.removeAttribute('data-anchored');
          elMenu.showPopover();
          const rect = cursorPoint
            ? { left: cursorPoint.x, right: cursorPoint.x, top: cursorPoint.y, bottom: cursorPoint.y }
            : sourceEl.getBoundingClientRect();
          positionMenuFallback(rect);
        } else {
          elMenu.removeAttribute('data-anchored');
          elMenu.classList.add(':popover-open');
          elMenu.style.display = 'flex';
          const rect = cursorPoint
            ? { left: cursorPoint.x, right: cursorPoint.x, top: cursorPoint.y, bottom: cursorPoint.y }
            : sourceEl.getBoundingClientRect();
          positionMenuFallback(rect);
        }

        const firstItem = elMenu.querySelector('.menu-item');
        if (firstItem) {
          firstItem.focus();
        }
      }

      function buildProjectRow(match, showGroupMeta) {
        const p = match.project;
        const row = document.createElement('div');
        row.className = 'project-row' + (p.id === selectedProjectId ? ' is-selected' : '');
        row.setAttribute('role', 'option');
        row.setAttribute('aria-selected', p.id === selectedProjectId ? 'true' : 'false');
        row.dataset.projectId = p.id;

        const av = buildAvatarElement(p);

        const main = document.createElement('div');
        main.className = 'row-main';

        const top = document.createElement('div');
        top.className = 'row-top';

        const title = document.createElement('span');
        title.className = 'row-title';
        appendHighlightedText(title, p.displayName, match.nameRanges);
        top.appendChild(title);

        if (p.alias && p.name !== p.displayName) {
          const raw = document.createElement('span');
          raw.className = 'row-alias-raw';
          raw.textContent = '(' + p.name + ')';
          top.appendChild(raw);
        }

        if (p.branch) {
          const br = document.createElement('span');
          br.className = 'row-branch';
          br.appendChild(ICONS.branch());
          const brTxt = document.createElement('span');
          brTxt.textContent = p.branch;
          br.appendChild(brTxt);
          top.appendChild(br);
        }

        if (p.isCurrent) {
          const st = document.createElement('span');
          st.className = 'row-status is-current';
          st.textContent = I18N.active;
          top.appendChild(st);
        } else if (p.isAttached) {
          const st = document.createElement('span');
          st.className = 'row-status is-attached';
          st.textContent = I18N.attached;
          top.appendChild(st);
        }

        if (p.pinned) {
          const pin = document.createElement('span');
          pin.className = 'row-pin-icon';
          pin.title = I18N.pinned;
          pin.appendChild(ICONS.pinned());
          top.appendChild(pin);
        }

        const bottom = document.createElement('div');
        bottom.className = 'row-bottom';

        const pathSpan = document.createElement('span');
        pathSpan.className = 'row-path';
        appendHighlightedText(pathSpan, p.shortPath, match.pathRanges);
        bottom.appendChild(pathSpan);

        if (showGroupMeta && p.groupName) {
          const sep = document.createElement('span');
          sep.className = 'row-meta-sep';
          sep.textContent = '·';
          const grp = document.createElement('span');
          grp.className = 'row-meta-text';
          grp.textContent = p.groupName;
          bottom.append(sep, grp);
        }

        const relTime = formatRelativeTime(p.lastOpenedAt || (p.source === 'saved' ? p.addedAt : undefined));
        if (relTime) {
          const sep = document.createElement('span');
          sep.className = 'row-meta-sep';
          sep.textContent = '·';
          const timeSpan = document.createElement('span');
          timeSpan.className = 'row-meta-text';
          timeSpan.textContent = relTime;
          bottom.append(sep, timeSpan);
        }

        main.append(top, bottom);

        const actions = document.createElement('div');
        actions.className = 'row-actions';

        const quickActions = document.createElement('div');
        quickActions.className = 'row-quick-actions';

        const isNewMode = panelState && panelState.mode === 'newWindow';
        const oppBtn = document.createElement('button');
        oppBtn.type = 'button';
        oppBtn.className = 'row-action-btn';
        oppBtn.title = isNewMode ? I18N.switchInCurrentWindow : I18N.openInNewWindow;
        oppBtn.setAttribute('aria-label', oppBtn.title);
        oppBtn.appendChild(isNewMode ? ICONS.thisWindow() : ICONS.newWindow());
        oppBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          openProjectOpposite(p);
        });
        quickActions.appendChild(oppBtn);

        if (!p.isCurrent && !p.isAttached) {
          const attBtn = document.createElement('button');
          attBtn.type = 'button';
          attBtn.className = 'row-action-btn';
          attBtn.title = I18N.attach;
          attBtn.setAttribute('aria-label', I18N.attach);
          attBtn.appendChild(ICONS.attach());
          attBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            post({ type: 'attach', projectId: p.id });
          });
          quickActions.appendChild(attBtn);
        } else if (p.isAttached) {
          const detBtn = document.createElement('button');
          detBtn.type = 'button';
          detBtn.className = 'row-action-btn';
          detBtn.title = I18N.detach;
          detBtn.setAttribute('aria-label', I18N.detach);
          detBtn.appendChild(ICONS.detach());
          detBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            post({ type: 'detach', projectId: p.id });
          });
          quickActions.appendChild(detBtn);
        }

        const pinBtn = document.createElement('button');
        pinBtn.type = 'button';
        pinBtn.className = 'row-action-btn' + (p.pinned ? ' is-pinned' : '');
        pinBtn.title = p.pinned ? I18N.unpin : I18N.pin;
        pinBtn.setAttribute('aria-label', pinBtn.title);
        pinBtn.appendChild(ICONS.pinned());
        pinBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          post({ type: 'togglePin', projectId: p.id });
        });
        quickActions.appendChild(pinBtn);

        const moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'row-more-btn';
        moreBtn.title = formatTpl(I18N.moreActionsFor, p.displayName);
        moreBtn.setAttribute('aria-label', formatTpl(I18N.moreActionsFor, p.displayName));
        moreBtn.setAttribute('aria-haspopup', 'menu');
        moreBtn.appendChild(ICONS.more());
        moreBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          if (menuProjectId === p.id && (SUPPORTS_POPOVER ? elMenu.matches(':popover-open') : elMenu.classList.contains(':popover-open'))) {
            closeMenu();
            return;
          }
          showProjectMenu(p, moreBtn, null);
        });

        actions.append(quickActions, moreBtn);
        row.append(av, main, actions);

        row.addEventListener('click', (e) => {
          if (e.metaKey || e.ctrlKey) {
            openProjectOpposite(p);
          } else if (e.altKey) {
            if (!p.isCurrent && !p.isAttached) post({ type: 'attach', projectId: p.id });
            else if (p.isAttached) post({ type: 'detach', projectId: p.id });
          } else {
            openProjectPrimary(p);
          }
        });

        row.addEventListener('contextmenu', (e) => {
          e.preventDefault();
          showProjectMenu(p, row, { x: e.clientX, y: e.clientY });
        });

        row.addEventListener('pointerenter', () => {
          if (selectedProjectId !== p.id) {
            selectProject(p.id, false);
          }
        });

        return row;
      }

      function selectProject(projectId, scrollIntoView = true) {
        selectedProjectId = projectId;
        for (const row of elList.querySelectorAll('.project-row')) {
          const isSel = row.dataset.projectId === projectId;
          row.classList.toggle('is-selected', isSel);
          row.setAttribute('aria-selected', isSel ? 'true' : 'false');
          if (isSel && scrollIntoView) {
            row.scrollIntoView({ block: 'nearest' });
          }
        }
      }

      function renderEmptyState(isSearchOrFiltered) {
        const wrap = document.createElement('div');
        wrap.className = 'empty-state';

        const icon = document.createElement('div');
        icon.className = 'empty-icon';
        icon.appendChild(isSearchOrFiltered ? ICONS.discovered() : ICONS.folder());

        const title = document.createElement('p');
        title.className = 'empty-title';
        title.textContent = isSearchOrFiltered ? I18N.noMatchesTitle : I18N.emptyTitle;

        const desc = document.createElement('p');
        desc.className = 'empty-desc';
        desc.textContent = isSearchOrFiltered ? I18N.noMatchesHint : I18N.emptyHint;

        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'primary-btn empty-cta';
        if (isSearchOrFiltered) {
          btn.textContent = I18N.resetFilters;
          btn.addEventListener('click', () => {
            elSearch.value = '';
            currentScope = 'all';
            saveUiState();
            renderAll();
            elSearch.focus();
          });
        } else {
          btn.textContent = I18N.addProject;
          btn.addEventListener('click', () => post({ type: 'addProject' }));
        }

        wrap.append(icon, title, desc, btn);
        elList.appendChild(wrap);
      }

      function renderList() {
        elList.replaceChildren();
        orderedVisibleIds = [];
        if (!panelState) return;

        const query = elSearch.value;
        const hasQuery = query.trim().length > 0;
        elClearSearch.hidden = query.length === 0;

        const showGrouped = !hasQuery && currentScope === 'all' && currentSort === 'recent';

        if (showGrouped) {
          const byId = new Map(panelState.projects.map((p) => [p.id, p]));
          const allCollapsibleIds = panelState.sections.map((s) => s.id);
          const allCollapsed = allCollapsibleIds.length > 0 && allCollapsibleIds.every((id) => collapsedSections.has(id));
          elCollapseToggle.hidden = panelState.sections.length <= 1;
          elCollapseToggle.textContent = allCollapsed ? I18N.expandAll : I18N.collapseAll;

          const visibleIds = [];
          for (const sec of panelState.sections) {
            if (!collapsedSections.has(sec.id)) {
              for (const pid of sec.projectIds) {
                if (byId.has(pid)) visibleIds.push(pid);
              }
            }
          }

          if (!selectedProjectId || !visibleIds.includes(selectedProjectId)) {
            selectedProjectId =
              (panelState.defaultFocusProjectId && visibleIds.includes(panelState.defaultFocusProjectId)
                ? panelState.defaultFocusProjectId
                : visibleIds[0]) || null;
          }

          elScopeHeading.textContent = getCurrentScopeTitle();
          elScopeTotal.textContent = formatTpl(I18N.projectsCount, panelState.projects.length);
          elMatchCount.hidden = true;

          if (panelState.projects.length === 0) {
            renderEmptyState(false);
            return;
          }

          for (const sec of panelState.sections) {
            const secProjects = sec.projectIds.map((id) => byId.get(id)).filter(Boolean);
            if (secProjects.length === 0) continue;

            const block = document.createElement('section');
            block.className = 'section-block';

            const headerRow = document.createElement('div');
            headerRow.className = 'section-header-row';

            const isExpanded = !collapsedSections.has(sec.id);
            const toggleBtn = document.createElement('button');
            toggleBtn.type = 'button';
            toggleBtn.className = 'section-toggle';
            toggleBtn.setAttribute('aria-expanded', isExpanded ? 'true' : 'false');

            const chev = document.createElement('span');
            chev.className = 'section-chevron';
            chev.appendChild(ICONS.chevron());

            const label = document.createElement('span');
            label.textContent = sec.label;

            const cnt = document.createElement('span');
            cnt.className = 'section-count';
            cnt.textContent = String(secProjects.length);

            toggleBtn.append(chev, label, cnt);
            toggleBtn.addEventListener('click', () => {
              if (collapsedSections.has(sec.id)) collapsedSections.delete(sec.id);
              else collapsedSections.add(sec.id);
              saveUiState();
              renderList();
            });
            headerRow.appendChild(toggleBtn);

            if (sec.kind === 'group' && sec.groupId) {
              const addToGrp = document.createElement('button');
              addToGrp.type = 'button';
              addToGrp.className = 'icon-btn';
              addToGrp.title = I18N.addProjectToGroup;
              addToGrp.setAttribute('aria-label', I18N.addProjectToGroup);
              addToGrp.appendChild(ICONS.plus());
              addToGrp.addEventListener('click', () => post({ type: 'addProjectToGroup', groupId: sec.groupId }));
              headerRow.appendChild(addToGrp);
            }

            block.appendChild(headerRow);

            if (isExpanded) {
              for (const p of secProjects) {
                orderedVisibleIds.push(p.id);
                block.appendChild(buildProjectRow({ project: p, score: 0, nameRanges: [], pathRanges: [] }, false));
              }
            }
            elList.appendChild(block);
          }
          return;
        }

        elCollapseToggle.hidden = true;
        const matches = filterProjects(panelState.projects, query, currentScope, currentSort);
        orderedVisibleIds = matches.map((m) => m.project.id);

        if (!selectedProjectId || !orderedVisibleIds.includes(selectedProjectId)) {
          selectedProjectId =
            (panelState.defaultFocusProjectId && orderedVisibleIds.includes(panelState.defaultFocusProjectId)
              ? panelState.defaultFocusProjectId
              : orderedVisibleIds[0]) || null;
        }

        elScopeHeading.textContent = getCurrentScopeTitle();
        elScopeTotal.textContent = formatTpl(I18N.projectsCount, matches.length);

        if (hasQuery) {
          elMatchCount.hidden = false;
          elMatchCount.textContent = formatTpl(I18N.matchCount, matches.length + ' / ' + panelState.projects.length);
        } else {
          elMatchCount.hidden = true;
        }

        if (matches.length === 0) {
          renderEmptyState(panelState.projects.length > 0);
          return;
        }

        for (const m of matches) {
          elList.appendChild(buildProjectRow(m, true));
        }
      }

      function renderAll() {
        if (!panelState) return;
        // Reset stale group scope if group was deleted
        if (currentScope.startsWith('group:')) {
          const gid = currentScope.slice(6);
          if (!panelState.groups.some((g) => g.id === gid)) {
            currentScope = 'all';
            saveUiState();
          }
        }
        renderIdentity();
        renderSidebar();
        updateModeAndSortControls();
        renderList();
      }

      function moveSelection(delta) {
        if (orderedVisibleIds.length === 0) return;
        const idx = selectedProjectId ? orderedVisibleIds.indexOf(selectedProjectId) : -1;
        let nextIdx = idx + delta;
        if (idx === -1) nextIdx = delta > 0 ? 0 : orderedVisibleIds.length - 1;
        else nextIdx = Math.max(0, Math.min(orderedVisibleIds.length - 1, nextIdx));
        selectProject(orderedVisibleIds[nextIdx], true);
      }

      // Wire static controls
      elSearch.addEventListener('input', () => {
        selectedProjectId = null;
        renderList();
      });

      elClearSearch.addEventListener('click', () => {
        elSearch.value = '';
        selectedProjectId = null;
        renderList();
        elSearch.focus();
      });

      elModeSwitch.addEventListener('click', (e) => {
        const btn = e.target.closest('.seg-btn');
        if (!btn || !panelState) return;
        const nextMode = btn.dataset.mode;
        if (nextMode === 'currentWindow' || nextMode === 'newWindow') {
          panelState.mode = nextMode;
          post({ type: 'setMode', mode: nextMode });
          updateModeAndSortControls();
          renderList();
        }
      });

      elSortSwitch.addEventListener('click', (e) => {
        const btn = e.target.closest('.seg-btn');
        if (!btn) return;
        const nextSort = btn.dataset.sort;
        if (nextSort === 'recent' || nextSort === 'name') {
          currentSort = nextSort;
          saveUiState();
          updateModeAndSortControls();
          renderList();
        }
      });

      elCollapseToggle.addEventListener('click', () => {
        if (!panelState) return;
        const ids = panelState.sections.map((s) => s.id);
        const allCollapsed = ids.length > 0 && ids.every((id) => collapsedSections.has(id));
        if (allCollapsed) {
          collapsedSections.clear();
        } else {
          for (const id of ids) collapsedSections.add(id);
        }
        saveUiState();
        renderList();
      });

      elAddBtn.addEventListener('click', () => {
        if (currentScope.startsWith('group:')) {
          post({ type: 'addProjectToGroup', groupId: currentScope.slice(6) });
        } else {
          post({ type: 'addProject' });
        }
      });

      elRefresh.addEventListener('click', () => post({ type: 'refresh' }));
      elCreateGroupBtn.addEventListener('click', () => post({ type: 'createGroup' }));

      for (const btn of document.querySelectorAll('[data-host-action]')) {
        btn.addEventListener('click', () => {
          post({ type: btn.dataset.hostAction });
        });
      }

      if (!SUPPORTS_POPOVER) {
        document.addEventListener('pointerdown', (e) => {
          if (elMenu.classList.contains(':popover-open') && !elMenu.contains(e.target)) {
            closeMenu();
          }
        });
      }

      elMenu.addEventListener('keydown', (e) => {
        const items = Array.from(elMenu.querySelectorAll('.menu-item'));
        if (items.length === 0) return;
        const idx = items.indexOf(document.activeElement);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          items[(idx + 1) % items.length].focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          items[(idx - 1 + items.length) % items.length].focus();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          e.stopPropagation();
          closeMenu();
          elSearch.focus();
        }
      });

      document.addEventListener('keydown', (e) => {
        const menuOpen = SUPPORTS_POPOVER
          ? elMenu.matches(':popover-open')
          : elMenu.classList.contains(':popover-open');
        if (menuOpen) return;

        const mod = IS_MAC ? e.metaKey : e.ctrlKey;

        if ((mod && e.key.toLowerCase() === 'f') || (e.key === '/' && document.activeElement !== elSearch)) {
          e.preventDefault();
          elSearch.focus();
          elSearch.select();
          return;
        }

        if (e.key === 'ArrowDown' || (IS_MAC && e.ctrlKey && e.key.toLowerCase() === 'n')) {
          e.preventDefault();
          moveSelection(1);
          return;
        }
        if (e.key === 'ArrowUp' || (IS_MAC && e.ctrlKey && e.key.toLowerCase() === 'p')) {
          e.preventDefault();
          moveSelection(-1);
          return;
        }
        if (e.key === 'Home' && document.activeElement !== elSearch) {
          e.preventDefault();
          if (orderedVisibleIds.length > 0) selectProject(orderedVisibleIds[0], true);
          return;
        }
        if (e.key === 'End' && document.activeElement !== elSearch) {
          e.preventDefault();
          if (orderedVisibleIds.length > 0) selectProject(orderedVisibleIds[orderedVisibleIds.length - 1], true);
          return;
        }

        if (e.key === 'Enter' && selectedProjectId && panelState) {
          const activeEl = document.activeElement;
          if (activeEl && activeEl.tagName === 'BUTTON' && !activeEl.classList.contains('project-row')) {
            return;
          }
          const proj = panelState.projects.find((p) => p.id === selectedProjectId);
          if (!proj) return;
          e.preventDefault();
          if (mod) {
            openProjectOpposite(proj);
          } else if (e.altKey) {
            if (!proj.isCurrent && !proj.isAttached) post({ type: 'attach', projectId: proj.id });
            else if (proj.isAttached) post({ type: 'detach', projectId: proj.id });
          } else {
            openProjectPrimary(proj);
          }
          return;
        }

        if (e.key === 'Escape') {
          e.preventDefault();
          if (elSearch.value.length > 0) {
            elSearch.value = '';
            selectedProjectId = null;
            renderList();
            elSearch.focus();
          } else {
            post({ type: 'close' });
          }
        }
      });

      window.addEventListener('message', (event) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'state') {
          panelState = msg.state;
          if (msg.preferredFocusId) {
            selectedProjectId = msg.preferredFocusId;
          } else if (!selectedProjectId || !panelState.projects.some((p) => p.id === selectedProjectId)) {
            selectedProjectId = panelState.defaultFocusProjectId || null;
          }
          renderAll();
          if (msg.focusSearch) {
            elSearch.focus();
            elSearch.select();
          }
        } else if (msg.type === 'branchesUpdated' && panelState && msg.branches) {
          let changed = false;
          for (const p of panelState.projects) {
            if (Object.hasOwn(msg.branches, p.id) && p.branch !== msg.branches[p.id]) {
              p.branch = msg.branches[p.id];
              changed = true;
            }
          }
          if (changed) {
            renderIdentity();
            renderList();
          }
        } else if (msg.type === 'busy') {
          isBusy = Boolean(msg.busy);
          elRefresh.classList.toggle('is-busy', isBusy);
          elRefresh.disabled = isBusy;
        }
      });

      elSearch.focus();
      post({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
}
