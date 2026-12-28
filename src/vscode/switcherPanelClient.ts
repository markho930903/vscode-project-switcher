/// <reference lib="dom" />
/// <reference lib="dom.iterable" />
import {
  filterAndRankProjects,
  getRelativeTimeToken,
  type FilteredProjectMatch,
  type HighlightRange,
  type PanelProjectItem,
  type PanelState,
  type SwitcherScope,
} from '../core/switcherModel.js';
import type { PanelI18n } from './switcherPanelHtml.js';

interface UiState {
  scope?: SwitcherScope;
  sort?: 'name' | 'recent';
  query?: string;
  collapsedSections?: string[];
}

declare function acquireVsCodeApi(): {
  getState(): UiState | undefined;
  setState?(state: UiState): void;
  postMessage(message: object): void;
};

const BOOT: { i18n: PanelI18n; platform: string } = JSON.parse(
  document.getElementById('panel-config')!.textContent!
);
const I18N = BOOT.i18n;
const IS_MAC = BOOT.platform === 'darwin';
const vscode = acquireVsCodeApi();

const persisted = vscode.getState() ?? {};
let panelState: PanelState | null = null;
let currentScope: SwitcherScope = persisted.scope ?? 'all';
let currentSort: 'name' | 'recent' = persisted.sort ?? 'recent';
const collapsedSections = new Set(persisted.collapsedSections);
// A project can appear in both Current and its regular section.
const visibleRows: HTMLElement[] = [];
let selectedIndex = -1;
let menuProjectId: string | null = null;
let isBusy = false;
let localPathCandidate: { query: string; project: PanelProjectItem } | null = null;
const selectedProjectIds = new Set<string>();
let selectionAnchorIndex = -1;
let dragState:
  | { kind: 'group'; groupId: string }
  | { kind: 'projects'; projectIds: string[] }
  | null = null;

const elMain = document.getElementById('idea-main')!;
const elIdentity = document.getElementById('current-identity')!;
const elScopeNav = document.getElementById('scope-nav')!;
const elGroupsNav = document.getElementById('groups-nav')!;
const elSearch = document.getElementById('search-input') as HTMLInputElement;
const elMatchCount = document.getElementById('search-match-count')!;
const elClearSearch = document.getElementById('btn-clear-search')!;
const elModeSwitch = document.getElementById('mode-switch')!;
const elSortSwitch = document.getElementById('sort-switch')!;
const elScopeHeading = document.getElementById('scope-heading')!;
const elScopeTotal = document.getElementById('scope-total')!;
const elCollapseToggle = document.getElementById('btn-collapse-toggle')!;
const elMissingBar = document.getElementById('missing-bar')!;
const elMissingBarText = document.getElementById('missing-bar-text')!;
const elMissingPrune = document.getElementById('btn-missing-prune')!;
const elBatchBar = document.getElementById('batch-bar')!;
const elBatchCount = document.getElementById('batch-count')!;
const elBatchSelectAll = document.getElementById('btn-batch-select-all') as HTMLButtonElement;
const elBatchPin = document.getElementById('btn-batch-pin') as HTMLButtonElement;
const elBatchUnpin = document.getElementById('btn-batch-unpin') as HTMLButtonElement;
const elBatchMove = document.getElementById('btn-batch-move') as HTMLButtonElement;
const elBatchRemove = document.getElementById('btn-batch-remove') as HTMLButtonElement;
const elBatchClear = document.getElementById('btn-batch-clear') as HTMLButtonElement;
const elRestoreHidden = document.getElementById('btn-restore-hidden') as HTMLButtonElement;
const elList = document.getElementById('project-list')!;
const elRefresh = document.getElementById('btn-refresh') as HTMLButtonElement;
const elAddBtn = document.getElementById('btn-add-project')!;
const elCreateGroupBtn = document.getElementById('btn-create-group')!;
const elMenuAnchor = document.getElementById('menu-anchor')!;
const elMenu = document.getElementById('context-menu') as HTMLElement & {
  showPopover(options: { source: HTMLElement }): void;
};

const SUPPORTS_POPOVER = Object.hasOwn(HTMLElement.prototype, 'popover');
const SUPPORTS_ANCHOR = typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && CSS.supports('position-area: block-end');

if (persisted.query) {
  elSearch.value = persisted.query;
}

function saveUiState() {
  vscode.setState?.({
    scope: currentScope,
    sort: currentSort,
    query: elSearch.value,
    collapsedSections: Array.from(collapsedSections),
  });
}

function looksLikeLocalPath(raw: string): boolean {
  let trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    trimmed = trimmed.slice(1, -1).trim();
  }
  if (!trimmed) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) {
    return trimmed.toLowerCase().startsWith('file://');
  }
  return (
    trimmed === '~' ||
    trimmed.startsWith('~/') ||
    trimmed.startsWith('~\\') ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('\\\\') ||
    /^[a-zA-Z]:[\\/]/.test(trimmed)
  );
}

function requestLocalPathCheck(query: string) {
  const trimmed = query.trim();
  if (!looksLikeLocalPath(trimmed)) {
    localPathCandidate = null;
    return;
  }
  post({ type: 'checkLocalPath', query: trimmed });
}

function updateMissingBar() {
  const count = panelState ? panelState.projects.filter((p) => p.missing).length : 0;
  elMissingBar.hidden = count <= 0;
  if (count > 0) {
    elMissingBarText.textContent = formatTpl(I18N.missingProjectsBanner, count);
  }
}

function post(msg: object) {
  vscode.postMessage(msg);
}

function createSvg(paths: Record<string, string | number>[], size = 14) {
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
    const el = document.createElementNS(ns, String(item.tag || 'path'));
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
  check: () => createSvg([{ d: 'M3.5 8.2l3 3 6-6.2' }], 12),
};

function formatTpl(tpl: string, val: string | number) {
  return String(tpl).replace('{0}', String(val));
}

function formatRelativeTime(ts?: number) {
  const token = getRelativeTimeToken(ts);
  if (!token) return '';
  if (token.kind === 'justNow') return I18N.justNow;
  return formatTpl(I18N[`${token.kind}Ago`], token.value);
}

function appendHighlightedText(container: HTMLElement, text: string, ranges: HighlightRange[]) {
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

function buildAvatarElement(project: PanelProjectItem) {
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

  const { currentProjectId } = panelState;
  const curr = panelState.projects.find((p) => p.id === currentProjectId);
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

function makeScopeButton(scopeId: SwitcherScope, iconNode: SVGElement, labelText: string, count: number) {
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

function clearDragVisuals() {
  for (const el of document.querySelectorAll('.is-dragging, .is-drop-target')) {
    el.classList.remove('is-dragging');
    el.classList.remove('is-drop-target');
  }
}

function getVisibleUniqueProjectIds(): string[] {
  const seen = new Set<string>();
  const ids: string[] = [];
  for (const row of visibleRows) {
    if (row.dataset.directPath === 'true') continue;
    const id = row.dataset.projectId;
    if (id && !seen.has(id)) {
      seen.add(id);
      ids.push(id);
    }
  }
  return ids;
}

function updateBatchBar() {
  const count = selectedProjectIds.size;
  if (typeof elMain.classList.toggle === 'function') {
    elMain.classList.toggle('has-selection', count > 0);
  } else if (count > 0) {
    elMain.classList.add('has-selection');
  } else {
    elMain.classList.remove('has-selection');
  }
  elBatchBar.hidden = count === 0;
  if (count === 0) {
    return;
  }

  elBatchCount.textContent = formatTpl(I18N.selectedCount, count);
  const visibleIds = getVisibleUniqueProjectIds();
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedProjectIds.has(id));
  elBatchSelectAll.textContent = allVisibleSelected ? I18N.clearSelection : I18N.selectAll;

  if (panelState) {
    const selectedProjects = panelState.projects.filter((p) => selectedProjectIds.has(p.id));
    elBatchPin.disabled = !selectedProjects.some((p) => !p.pinned);
    elBatchUnpin.disabled = !selectedProjects.some((p) => p.pinned);
  }
}

function syncCheckedRows() {
  for (const row of visibleRows) {
    const id = row.dataset.projectId;
    const checked = Boolean(id && selectedProjectIds.has(id));
    if (checked) {
      row.classList.add('is-checked');
    } else {
      row.classList.remove('is-checked');
    }
    const checkBtn =
      typeof row.querySelector === 'function'
        ? row.querySelector<HTMLElement>('.row-select-btn')
        : null;
    if (checkBtn) {
      checkBtn.setAttribute('aria-checked', checked ? 'true' : 'false');
    }
  }
  updateBatchBar();
}

function toggleProjectSelection(projectId: string, rowIndex: number, shiftKey: boolean) {
  if (shiftKey && selectionAnchorIndex >= 0 && selectionAnchorIndex < visibleRows.length) {
    const start = Math.min(selectionAnchorIndex, rowIndex);
    const end = Math.max(selectionAnchorIndex, rowIndex);
    for (let i = start; i <= end; i++) {
      const id = visibleRows[i]?.dataset.projectId;
      if (id) selectedProjectIds.add(id);
    }
  } else if (selectedProjectIds.has(projectId)) {
    selectedProjectIds.delete(projectId);
    selectionAnchorIndex = rowIndex;
  } else {
    selectedProjectIds.add(projectId);
    selectionAnchorIndex = rowIndex;
  }
  syncCheckedRows();
}

function attachProjectDropTarget(el: HTMLElement, onDropProjects: (projectIds: string[]) => void) {
  el.addEventListener('dragover', (e: Event) => {
    const de = e as DragEvent;
    if (dragState?.kind !== 'projects') return;
    de.preventDefault();
    if (de.dataTransfer) de.dataTransfer.dropEffect = 'move';
    el.classList.add('is-drop-target');
  });
  el.addEventListener('dragleave', () => {
    el.classList.remove('is-drop-target');
  });
  el.addEventListener('drop', (e: Event) => {
    const de = e as DragEvent;
    el.classList.remove('is-drop-target');
    if (dragState?.kind !== 'projects') return;
    de.preventDefault();
    const projectIds = dragState.projectIds;
    dragState = null;
    clearDragVisuals();
    onDropProjects(projectIds);
    selectedProjectIds.clear();
    selectionAnchorIndex = -1;
    updateBatchBar();
  });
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
  const pinnedBtn = makeScopeButton('pinned', ICONS.pinned(), I18N.pinned, c.pinned);
  attachProjectDropTarget(pinnedBtn, (projectIds) => {
    post({ type: 'batchPin', projectIds, pinned: true });
  });
  elScopeNav.appendChild(pinnedBtn);
  elScopeNav.appendChild(makeScopeButton('recent', ICONS.recent(), I18N.recent, c.recent));
  if (c.discovered > 0) {
    elScopeNav.appendChild(makeScopeButton('discovered', ICONS.discovered(), I18N.discovered, c.discovered));
  }

  for (const group of panelState.groups) {
    const scopeId: SwitcherScope = `group:${group.id}`;
    const row = document.createElement('div');
    row.className = 'group-row' + (currentScope === scopeId ? ' is-active' : '');
    row.dataset.groupId = group.id;
    row.draggable = true;

    row.addEventListener('dragstart', (e: Event) => {
      const de = e as DragEvent;
      dragState = { kind: 'group', groupId: group.id };
      row.classList.add('is-dragging');
      if (de.dataTransfer) {
        de.dataTransfer.effectAllowed = 'move';
        de.dataTransfer.setData('text/plain', group.id);
      }
    });
    row.addEventListener('dragover', (e: Event) => {
      const de = e as DragEvent;
      if (
        !dragState ||
        (dragState.kind === 'group' && dragState.groupId === group.id)
      ) {
        return;
      }
      de.preventDefault();
      if (de.dataTransfer) de.dataTransfer.dropEffect = 'move';
      row.classList.add('is-drop-target');
    });
    row.addEventListener('dragleave', () => {
      row.classList.remove('is-drop-target');
    });
    row.addEventListener('drop', (e: Event) => {
      const de = e as DragEvent;
      row.classList.remove('is-drop-target');
      if (!dragState) return;
      if (dragState.kind === 'group' && dragState.groupId !== group.id) {
        de.preventDefault();
        const sourceGroupId = dragState.groupId;
        dragState = null;
        clearDragVisuals();
        post({ type: 'reorderGroup', sourceGroupId, targetGroupId: group.id });
      } else if (dragState.kind === 'projects') {
        de.preventDefault();
        const projectIds = dragState.projectIds;
        dragState = null;
        clearDragVisuals();
        post({ type: 'assignProjectsToGroup', projectIds, groupId: group.id });
        selectedProjectIds.clear();
        selectionAnchorIndex = -1;
        updateBatchBar();
      }
    });
    row.addEventListener('dragend', () => {
      dragState = null;
      clearDragVisuals();
    });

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
    const ungroupedBtn = makeScopeButton('ungrouped', ICONS.ungrouped(), I18N.ungrouped, c.ungrouped);
    attachProjectDropTarget(ungroupedBtn, (projectIds) => {
      post({ type: 'assignProjectsToGroup', projectIds, groupId: '' });
    });
    elGroupsNav.appendChild(ungroupedBtn);
  }

  const hiddenCount = panelState.hiddenDiscoveredCount ?? 0;
  elRestoreHidden.hidden = hiddenCount <= 0;
  if (hiddenCount > 0) {
    elRestoreHidden.textContent = `${I18N.restoreHidden} (${hiddenCount})`;
    elRestoreHidden.title = `${I18N.restoreHidden} (${hiddenCount})`;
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
  for (const btn of elModeSwitch.querySelectorAll<HTMLElement>('.seg-btn')) {
    const active = btn.dataset.mode === panelState.mode;
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  }
  for (const btn of elSortSwitch.querySelectorAll<HTMLElement>('.seg-btn')) {
    const active = btn.dataset.sort === currentSort;
    btn.setAttribute('aria-checked', active ? 'true' : 'false');
  }
}

function openProjectPrimary(project: PanelProjectItem) {
  if (!panelState) return;
  if (panelState.mode === 'newWindow') {
    post({ type: 'openNewWindow', projectId: project.id });
  } else {
    post({ type: 'switchCurrent', projectId: project.id });
  }
}

function openProjectOpposite(project: PanelProjectItem) {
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
    elMenu.classList.remove('is-open');
    elMenu.style.display = 'none';
  }
  menuProjectId = null;
}

function positionMenuFallback(anchorRect: Pick<DOMRect, 'top' | 'right' | 'bottom' | 'left'>) {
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

function buildMenuActions(project: PanelProjectItem) {
  elMenu.replaceChildren();
  const addItem = (label: string, onClick: () => void, isDanger = false) => {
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

  addSep();
  addItem(I18N.removeFromList, () => post({ type: 'removeProject', projectId: project.id }), true);
}

function showProjectMenu(
  project: PanelProjectItem,
  rowIndex: number,
  sourceEl: HTMLElement,
  cursorPoint?: { x: number; y: number }
) {
  menuProjectId = project.id;
  selectRow(rowIndex, false);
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
    elMenu.classList.add('is-open');
    elMenu.style.display = 'flex';
    const rect = cursorPoint
      ? { left: cursorPoint.x, right: cursorPoint.x, top: cursorPoint.y, bottom: cursorPoint.y }
      : sourceEl.getBoundingClientRect();
    positionMenuFallback(rect);
  }

  const firstItem = elMenu.querySelector<HTMLElement>('.menu-item');
  if (firstItem) {
    firstItem.focus();
  }
}

function buildDirectPathRow(p: PanelProjectItem) {
  const row = document.createElement('div');
  const rowIndex = visibleRows.push(row) - 1;
  row.className = 'project-row is-direct-path';
  row.setAttribute('role', 'option');
  row.setAttribute('aria-selected', 'false');
  row.dataset.projectId = p.id;
  row.dataset.directPath = 'true';

  const av = buildAvatarElement(p);

  const main = document.createElement('div');
  main.className = 'row-main';

  const top = document.createElement('div');
  top.className = 'row-top';

  const title = document.createElement('span');
  title.className = 'row-title';
  title.textContent = p.displayName;
  top.appendChild(title);

  const badge = document.createElement('span');
  badge.className = 'row-status is-attached';
  badge.textContent = I18N.openLocalPath;
  top.appendChild(badge);

  const bottom = document.createElement('div');
  bottom.className = 'row-bottom';

  const pathSpan = document.createElement('span');
  pathSpan.className = 'row-path';
  pathSpan.textContent = p.shortPath;

  const sep = document.createElement('span');
  sep.className = 'row-meta-sep';
  sep.textContent = '·';

  const hintSpan = document.createElement('span');
  hintSpan.className = 'row-meta-text';
  hintSpan.textContent = I18N.directPathHint;
  bottom.append(pathSpan, sep, hintSpan);

  main.append(top, bottom);

  const actions = document.createElement('div');
  actions.className = 'row-actions';

  const isNewMode = panelState && panelState.mode === 'newWindow';
  const primaryBtn = document.createElement('button');
  primaryBtn.type = 'button';
  primaryBtn.className = 'row-primary-btn';
  primaryBtn.title = isNewMode ? I18N.openInNewWindow : I18N.switchInCurrentWindow;
  primaryBtn.appendChild(isNewMode ? ICONS.newWindow() : ICONS.thisWindow());
  primaryBtn.appendChild(document.createTextNode(isNewMode ? I18N.newWindow : I18N.thisWindow));
  primaryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openProjectPrimary(p);
  });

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

  actions.append(primaryBtn, oppBtn, attBtn);
  row.append(av, main, actions);

  row.addEventListener('click', (e) => {
    const me = e as MouseEvent;
    if (me.metaKey || me.ctrlKey) {
      openProjectOpposite(p);
    } else if (me.altKey) {
      post({ type: 'attach', projectId: p.id });
    } else {
      openProjectPrimary(p);
    }
  });

  row.addEventListener('pointerenter', () => selectRow(rowIndex, false));
  return row;
}

function buildProjectRow(match: FilteredProjectMatch, showGroupMeta: boolean) {
  const p = match.project;
  const row = document.createElement('div');
  const rowIndex = visibleRows.push(row) - 1;
  const isChecked = selectedProjectIds.has(p.id);
  row.className =
    'project-row' + (isChecked ? ' is-checked' : '') + (p.missing ? ' is-missing' : '');
  row.setAttribute('role', 'option');
  row.setAttribute('aria-selected', 'false');
  row.dataset.projectId = p.id;
  row.draggable = true;
  row.title = I18N.dragToGroupHint;

  const selectBtn = document.createElement('button');
  selectBtn.type = 'button';
  selectBtn.className = 'row-select-btn';
  selectBtn.setAttribute('role', 'checkbox');
  selectBtn.setAttribute('aria-checked', isChecked ? 'true' : 'false');
  selectBtn.setAttribute('aria-label', formatTpl(I18N.selectProject, p.displayName));
  selectBtn.title = formatTpl(I18N.selectProject, p.displayName);
  selectBtn.appendChild(ICONS.check());
  selectBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleProjectSelection(p.id, rowIndex, (e as MouseEvent).shiftKey);
  });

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

  if (p.missing) {
    const st = document.createElement('span');
    st.className = 'row-status is-missing';
    st.textContent = I18N.missing;
    top.appendChild(st);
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
  const primaryBtn = document.createElement('button');
  primaryBtn.type = 'button';
  primaryBtn.className = 'row-primary-btn';
  primaryBtn.title = isNewMode ? I18N.openInNewWindow : I18N.switchInCurrentWindow;
  primaryBtn.setAttribute('aria-label', primaryBtn.title);
  primaryBtn.appendChild(isNewMode ? ICONS.newWindow() : ICONS.thisWindow());
  primaryBtn.appendChild(document.createTextNode(isNewMode ? I18N.newWindow : I18N.thisWindow));
  primaryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openProjectPrimary(p);
  });
  quickActions.appendChild(primaryBtn);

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
    if (menuProjectId === p.id && (SUPPORTS_POPOVER ? elMenu.matches(':popover-open') : elMenu.classList.contains('is-open'))) {
      closeMenu();
      return;
    }
    showProjectMenu(p, rowIndex, moreBtn);
  });

  actions.append(quickActions, moreBtn);
  row.append(selectBtn, av, main, actions);

  row.addEventListener('dragstart', (e: Event) => {
    const de = e as DragEvent;
    const projectIds =
      selectedProjectIds.has(p.id) && selectedProjectIds.size > 1
        ? Array.from(selectedProjectIds)
        : [p.id];
    dragState = { kind: 'projects', projectIds };
    row.classList.add('is-dragging');
    if (de.dataTransfer) {
      de.dataTransfer.effectAllowed = 'move';
      de.dataTransfer.setData('text/plain', projectIds.join('\n'));
    }
  });

  row.addEventListener('dragend', () => {
    dragState = null;
    clearDragVisuals();
  });

  row.addEventListener('click', (e) => {
    const me = e as MouseEvent;
    if (me.shiftKey) {
      toggleProjectSelection(p.id, rowIndex, true);
    } else if (me.metaKey || me.ctrlKey) {
      openProjectOpposite(p);
    } else if (me.altKey) {
      if (!p.isCurrent && !p.isAttached) post({ type: 'attach', projectId: p.id });
      else if (p.isAttached) post({ type: 'detach', projectId: p.id });
    } else {
      openProjectPrimary(p);
    }
  });

  row.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showProjectMenu(p, rowIndex, row, { x: e.clientX, y: e.clientY });
  });

  row.addEventListener('pointerenter', () => selectRow(rowIndex, false));

  return row;
}

function selectRow(index: number, scrollIntoView = true) {
  const oldRow = visibleRows[selectedIndex];
  const row = visibleRows[index];
  if (!row) return;
  oldRow?.classList.remove('is-selected');
  oldRow?.setAttribute('aria-selected', 'false');
  selectedIndex = index;
  row.classList.add('is-selected');
  row.setAttribute('aria-selected', 'true');
  if (scrollIntoView) row.scrollIntoView({ block: 'nearest' });
}

function renderEmptyState(isSearchOrFiltered: boolean) {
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

  if (isSearchOrFiltered) {
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'empty-actions';

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'primary-btn empty-cta';
    btn.textContent = I18N.resetFilters;
    btn.addEventListener('click', () => {
      elSearch.value = '';
      localPathCandidate = null;
      currentScope = 'all';
      saveUiState();
      renderAll();
      elSearch.focus();
    });

    const isNewMode = panelState && panelState.mode === 'newWindow';
    const openFolderBtn = document.createElement('button');
    openFolderBtn.type = 'button';
    openFolderBtn.className = 'secondary-btn';
    openFolderBtn.textContent = isNewMode ? I18N.openFolderInNewWindow : I18N.openFolderInCurrentWindow;
    openFolderBtn.addEventListener('click', () =>
      post({ type: isNewMode ? 'openFolderInNewWindow' : 'openFolderInCurrentWindow' })
    );

    actionsWrap.append(btn, openFolderBtn);
    wrap.append(icon, title, desc, actionsWrap);
  } else {
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'empty-actions';

    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'primary-btn empty-cta';
    addBtn.textContent = I18N.addProject;
    addBtn.addEventListener('click', () => post({ type: 'addProject' }));

    const scanBtn = document.createElement('button');
    scanBtn.type = 'button';
    scanBtn.className = 'secondary-btn';
    scanBtn.textContent = I18N.manageScanRoots;
    scanBtn.addEventListener('click', () => post({ type: 'manageScanRoots' }));

    actionsWrap.append(addBtn, scanBtn);
    wrap.append(icon, title, desc, actionsWrap);
  }

  elList.appendChild(wrap);
}

function renderList(preferredId = visibleRows[selectedIndex]?.dataset.projectId) {
  const oldIndex = selectedIndex;
  selectedIndex = -1;
  visibleRows.length = 0;
  elList.replaceChildren();
  if (!panelState) return;
  renderRows(panelState);

  let index = preferredId && visibleRows[oldIndex]?.dataset.projectId === preferredId
    ? oldIndex
    : visibleRows.findIndex((row) => row.dataset.projectId === preferredId);
  if (index === -1 && !elSearch.value.trim()) {
    const defaultId = panelState.defaultFocusProjectId;
    index = visibleRows.findIndex((row) => row.dataset.projectId === defaultId);
  }
  selectRow(Math.max(index, 0), false);
  updateBatchBar();
}

function renderRows(panelState: PanelState) {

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

    elScopeHeading.textContent = getCurrentScopeTitle();
    elScopeTotal.textContent = formatTpl(I18N.projectsCount, panelState.projects.length);
    elMatchCount.hidden = true;

    if (panelState.projects.length === 0) {
      renderEmptyState(false);
      return;
    }

    for (const sec of panelState.sections) {
      const secProjects = sec.projectIds.map((id) => byId.get(id)).filter((p) => p !== undefined);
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
          block.appendChild(buildProjectRow({ project: p, score: 0, nameRanges: [], pathRanges: [] }, false));
        }
      }
      elList.appendChild(block);
    }
    return;
  }

  elCollapseToggle.hidden = true;
  const trimmedQuery = query.trim();
  const activeDirectCandidate =
    localPathCandidate && localPathCandidate.query === trimmedQuery
      ? localPathCandidate.project
      : null;

  if (activeDirectCandidate) {
    elList.appendChild(buildDirectPathRow(activeDirectCandidate));
  }

  const matches = filterAndRankProjects(panelState.projects, query, currentScope, currentSort);
  elScopeHeading.textContent = getCurrentScopeTitle();
  elScopeTotal.textContent = formatTpl(I18N.projectsCount, matches.length);

  if (hasQuery) {
    elMatchCount.hidden = false;
    elMatchCount.textContent = formatTpl(I18N.matchCount, matches.length + ' / ' + panelState.projects.length);
  } else {
    elMatchCount.hidden = true;
  }

  if (matches.length === 0 && !activeDirectCandidate) {
    renderEmptyState(panelState.projects.length > 0);
    return;
  }

  for (const m of matches) {
    elList.appendChild(buildProjectRow(m, true));
  }
}

function renderAll(preferredId?: string) {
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
  updateMissingBar();
  renderList(preferredId);
}

function moveSelection(delta: number) {
  selectRow(Math.max(0, Math.min(visibleRows.length - 1, selectedIndex + delta)));
}

// Wire static controls
elSearch.addEventListener('input', () => {
  selectedIndex = -1;
  saveUiState();
  requestLocalPathCheck(elSearch.value);
  renderList();
});

elClearSearch.addEventListener('click', () => {
  elSearch.value = '';
  localPathCandidate = null;
  selectedIndex = -1;
  saveUiState();
  renderList();
  elSearch.focus();
});

elMissingPrune.addEventListener('click', () => post({ type: 'pruneMissing' }));

elModeSwitch.addEventListener('click', (e) => {
  const btn = e.target instanceof Element && e.target.closest<HTMLElement>('.seg-btn');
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
  const btn = e.target instanceof Element && e.target.closest<HTMLElement>('.seg-btn');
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

elBatchSelectAll.addEventListener('click', () => {
  const visibleIds = getVisibleUniqueProjectIds();
  const allSelected = visibleIds.length > 0 && visibleIds.every((id) => selectedProjectIds.has(id));
  if (allSelected) {
    for (const id of visibleIds) selectedProjectIds.delete(id);
  } else {
    for (const id of visibleIds) selectedProjectIds.add(id);
  }
  syncCheckedRows();
});

elBatchPin.addEventListener('click', () => {
  if (selectedProjectIds.size === 0) return;
  post({ type: 'batchPin', projectIds: Array.from(selectedProjectIds), pinned: true });
});

elBatchUnpin.addEventListener('click', () => {
  if (selectedProjectIds.size === 0) return;
  post({ type: 'batchPin', projectIds: Array.from(selectedProjectIds), pinned: false });
});

elBatchMove.addEventListener('click', () => {
  if (selectedProjectIds.size === 0) return;
  post({ type: 'batchMoveToGroup', projectIds: Array.from(selectedProjectIds) });
});

elBatchRemove.addEventListener('click', () => {
  if (selectedProjectIds.size === 0) return;
  const projectIds = Array.from(selectedProjectIds);
  selectedProjectIds.clear();
  selectionAnchorIndex = -1;
  syncCheckedRows();
  post({ type: 'batchRemove', projectIds });
});

elBatchClear.addEventListener('click', () => {
  selectedProjectIds.clear();
  selectionAnchorIndex = -1;
  syncCheckedRows();
});

for (const btn of document.querySelectorAll<HTMLElement>('[data-host-action]')) {
  btn.addEventListener('click', () => {
    post({ type: btn.dataset.hostAction });
  });
}

if (!SUPPORTS_POPOVER) {
  document.addEventListener('pointerdown', (e) => {
    if (elMenu.classList.contains('is-open') && e.target instanceof Node && !elMenu.contains(e.target)) {
      closeMenu();
    }
  });
}

elMenu.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const items = Array.from(elMenu.querySelectorAll<HTMLElement>('.menu-item'));
  if (items.length === 0) return;
  const idx = items.findIndex((item) => item === document.activeElement);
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
  if (e.isComposing) return;
  const menuOpen = SUPPORTS_POPOVER
    ? elMenu.matches(':popover-open')
    : elMenu.classList.contains('is-open');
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
    selectRow(0);
    return;
  }
  if (e.key === 'End' && document.activeElement !== elSearch) {
    e.preventDefault();
    selectRow(visibleRows.length - 1);
    return;
  }

  if (e.altKey && !e.metaKey && !e.ctrlKey && (e.code === 'KeyM' || e.key.toLowerCase() === 'm') && panelState) {
    e.preventDefault();
    const nextMode = panelState.mode === 'newWindow' ? 'currentWindow' : 'newWindow';
    panelState.mode = nextMode;
    post({ type: 'setMode', mode: nextMode });
    updateModeAndSortControls();
    renderList();
    return;
  }

  if (e.key === 'Enter' && selectedIndex >= 0 && panelState) {
    const selectedRow = visibleRows[selectedIndex];
    const selectedProjectId = selectedRow.dataset.projectId;
    const activeEl = document.activeElement;
    if (activeEl && activeEl.tagName === 'BUTTON' && !activeEl.classList.contains('project-row')) {
      return;
    }
    const proj =
      selectedRow.dataset.directPath === 'true' &&
      localPathCandidate &&
      localPathCandidate.project.id === selectedProjectId
        ? localPathCandidate.project
        : panelState.projects.find((p) => p.id === selectedProjectId);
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
    if (selectedProjectIds.size > 0) {
      selectedProjectIds.clear();
      selectionAnchorIndex = -1;
      syncCheckedRows();
    } else if (elSearch.value.length > 0) {
      elSearch.value = '';
      localPathCandidate = null;
      selectedIndex = -1;
      saveUiState();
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
    const nextState: PanelState = msg.state;
    panelState = nextState;
    const validIds = new Set(nextState.projects.map((p) => p.id));
    for (const id of Array.from(selectedProjectIds)) {
      if (!validIds.has(id)) {
        selectedProjectIds.delete(id);
      }
    }
    renderAll(msg.preferredFocusId);
    if (elSearch.value.trim()) {
      requestLocalPathCheck(elSearch.value);
    }
    if (msg.focusSearch) {
      elSearch.focus();
      elSearch.select();
    }
  } else if (msg.type === 'localPathResolved') {
    const query = typeof msg.query === 'string' ? msg.query : '';
    if (query === elSearch.value.trim()) {
      localPathCandidate = msg.candidate ? { query, project: msg.candidate } : null;
      selectedIndex = -1;
      renderList();
    }
  } else if (msg.type === 'existenceUpdated' && panelState && Array.isArray(msg.missingIds)) {
    const missingSet = new Set<string>(msg.missingIds);
    let changed = false;
    for (const p of panelState.projects) {
      const nextMissing = missingSet.has(p.id);
      if (Boolean(p.missing) !== nextMissing) {
        p.missing = nextMissing;
        changed = true;
      }
    }
    if (changed) {
      updateMissingBar();
      renderList();
    }
  } else if (msg.type === 'branchesUpdated' && panelState?.showGitBranch && msg.branches) {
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
