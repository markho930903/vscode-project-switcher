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
  scriptUri: string;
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
      .idea-menu:not(.is-open) {
        display: none;
      }
    }

    .idea-menu:is(:popover-open, .is-open) {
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

  <script id="panel-config" type="application/json">${serializedConfig}</script>
  <script nonce="${escapeHtml(nonce)}" src="${escapeHtml(options.scriptUri)}"></script>
</body>
</html>`;
}
