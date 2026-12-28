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
  manageScanRoots: string;
  restoreHidden: string;
  openFolderInCurrentWindow: string;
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
  missing: string;
  missingProjectsBanner: string;
  openLocalPath: string;
  directPathHint: string;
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
  selectProject: string;
  selectAll: string;
  clearSelection: string;
  selectedCount: string;
  batchPin: string;
  batchUnpin: string;
  batchMoveToGroup: string;
  batchRemove: string;
  dragToGroupHint: string;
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
  toggleModeHint: string;
  closeHint: string;
}

export interface SwitcherPanelHtmlOptions {
  nonce: string;
  scriptUri: string;
  styleUri: string;
  cspSource: string;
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
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${escapeHtml(options.cspSource)}; script-src 'nonce-${escapeHtml(nonce)}';" />
  <title>${escapeHtml(i18n.title)}</title>
  <link rel="stylesheet" href="${escapeHtml(options.styleUri)}" />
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
        <button type="button" class="sidebar-action-btn" data-host-action="manageScanRoots">
          <span class="scope-icon"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="7" cy="7" r="4.5"/><path d="M10.5 10.5L13.8 13.8"/></svg></span>
          <span class="scope-label">${escapeHtml(i18n.manageScanRoots)}</span>
        </button>
        <button type="button" class="sidebar-action-btn" data-host-action="openFolderInCurrentWindow">
          <span class="scope-icon"><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 4.5a1.5 1.5 0 0 1 1.5-1.5h3l1.3 1.5H12.5A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5z"/><path d="M8 7v3.5M6.3 8.8L8 7l1.7 1.8"/></svg></span>
          <span class="scope-label">${escapeHtml(i18n.openFolderInCurrentWindow)}</span>
        </button>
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
          <button type="button" class="util-btn" id="btn-restore-hidden" data-host-action="restoreHidden" title="${escapeHtml(i18n.restoreHidden)}" hidden>${escapeHtml(i18n.restoreHidden)}</button>
        </div>
      </div>
    </aside>

    <main class="idea-main" id="idea-main">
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

      <div class="missing-bar" id="missing-bar" role="status" hidden>
        <span class="missing-bar-text" id="missing-bar-text"></span>
        <button type="button" class="batch-btn" id="btn-missing-prune">${escapeHtml(i18n.pruneMissing)}</button>
      </div>

      <div class="batch-bar" id="batch-bar" role="toolbar" aria-label="${escapeHtml(i18n.selectedCount)}" hidden>
        <div class="batch-bar-left">
          <span class="batch-count" id="batch-count"></span>
          <button type="button" class="subtle-text-btn" id="btn-batch-select-all">${escapeHtml(i18n.selectAll)}</button>
        </div>
        <div class="batch-bar-actions">
          <button type="button" class="batch-btn" id="btn-batch-pin">${escapeHtml(i18n.batchPin)}</button>
          <button type="button" class="batch-btn" id="btn-batch-unpin">${escapeHtml(i18n.batchUnpin)}</button>
          <button type="button" class="batch-btn" id="btn-batch-move">${escapeHtml(i18n.batchMoveToGroup)}</button>
          <button type="button" class="batch-btn is-danger" id="btn-batch-remove">${escapeHtml(i18n.batchRemove)}</button>
          <button type="button" class="subtle-text-btn" id="btn-batch-clear">${escapeHtml(i18n.clearSelection)}</button>
        </div>
      </div>

      <div class="project-list scroller" id="project-list" role="listbox" tabindex="0"></div>

      <footer class="idea-footer">
        <div class="shortcut-strip" id="shortcut-strip">
          <span class="shortcut-item"><kbd>↑</kbd><kbd>↓</kbd> ${escapeHtml(i18n.navHint)}</span>
          <span class="shortcut-item"><kbd>↵</kbd> ${escapeHtml(i18n.openHint)}</span>
          <span class="shortcut-item"><kbd>${platform === 'darwin' ? '⌘' : 'Ctrl+'}</kbd><kbd>↵</kbd> ${escapeHtml(i18n.oppositeHint)}</span>
          <span class="shortcut-item"><kbd>${platform === 'darwin' ? '⌥' : 'Alt+'}</kbd><kbd>↵</kbd> ${escapeHtml(i18n.attachHint)}</span>
          <span class="shortcut-item"><kbd>${platform === 'darwin' ? '⌥' : 'Alt+'}</kbd><kbd>M</kbd> ${escapeHtml(i18n.toggleModeHint)}</span>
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
