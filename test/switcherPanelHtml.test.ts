import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { buildSync } from 'esbuild';
import { buildSwitcherPanelHtml, escapeJsonForScript, type PanelI18n } from '../src/vscode/switcherPanelHtml.js';

const MOCK_I18N: PanelI18n = {
  title: 'Switch Project',
  searchPlaceholder: 'Search projects...',
  clearSearch: 'Clear search',
  thisWindow: 'This Window',
  newWindow: 'New Window',
  addProject: 'Add Project',
  refresh: 'Refresh Projects',
  allProjects: 'All Projects',
  currentAndAttached: 'Current & Attached',
  pinned: 'Pinned',
  recent: 'Recent',
  discovered: 'Discovered',
  groups: 'Groups',
  ungrouped: 'Ungrouped',
  newGroup: 'New Group',
  renameGroup: 'Rename Group',
  deleteGroup: 'Delete Group',
  addProjectToGroup: 'Add Project to Group',
  manageScanRoots: 'Manage Scan Folders...',
  restoreHidden: 'Restore Hidden',
  openFolderInCurrentWindow: 'Open Folder in Current Window...',
  openFolderInNewWindow: 'Open Folder in New Window...',
  openEmptyNewWindow: 'Open Empty New Window',
  addWorkspaceFile: 'Add Workspace File...',
  pruneMissing: 'Prune Missing',
  importJson: 'Import JSON',
  exportJson: 'Export JSON',
  sortRecent: 'Recent',
  sortName: 'Name',
  collapseAll: 'Collapse All',
  expandAll: 'Expand All',
  noOpenProject: 'No open project',
  noOpenProjectHint: 'Choose a project from the list to open',
  active: 'Active',
  attached: 'Attached',
  missing: 'Missing',
  missingProjectsBanner: '{0} project path(s) not found on disk',
  openLocalPath: 'Open Local Path',
  directPathHint: 'Direct local path · Recorded in Recent',
  switchInCurrentWindow: 'Switch in Current Window',
  openInNewWindow: 'Open in New Window',
  attach: 'Attach to Current Workspace',
  detach: 'Detach from Workspace',
  pin: 'Pin Project',
  unpin: 'Unpin Project',
  moveToGroup: 'Move to Group...',
  setAlias: 'Set Alias...',
  openTerminal: 'Open in Integrated Terminal',
  revealInOS: 'Reveal in File Explorer / Finder',
  copyPath: 'Copy Project Path',
  removeFromList: 'Remove from List',
  moreActionsFor: 'Actions for {0}',
  selectProject: 'Select {0}',
  selectAll: 'Select All',
  clearSelection: 'Clear Selection',
  selectedCount: '{0} selected',
  batchPin: 'Pin',
  batchUnpin: 'Unpin',
  batchMoveToGroup: 'Move',
  batchRemove: 'Remove',
  dragToGroupHint: 'Drag onto a sidebar group to organize',
  emptyTitle: 'No projects yet',
  emptyHint: 'Add a project folder or configure scanRoots in settings.',
  noMatchesTitle: 'No matching projects',
  noMatchesHint: 'Try another search term or switch the category filter.',
  resetFilters: 'Reset Filters',
  projectsCount: '{0} projects',
  matchCount: '{0} matched',
  justNow: 'Just now',
  minutesAgo: '{0}m ago',
  hoursAgo: '{0}h ago',
  daysAgo: '{0}d ago',
  navHint: 'Navigate',
  openHint: 'Open',
  oppositeHint: 'Opposite Window',
  attachHint: 'Attach',
  toggleModeHint: 'Toggle Mode',
  closeHint: 'Close',
};

describe('switcherPanelHtml', () => {
  it('escapes dangerous characters when embedding JSON inside a script tag', () => {
    const escaped = escapeJsonForScript({ text: '</script><img src=x>&' });
    assert.ok(!escaped.includes('</script>'));
    assert.ok(escaped.includes('\\u003c/script\\u003e'));
    assert.ok(escaped.includes('\\u0026'));
  });

  it('builds IDEA-style webview HTML with external stylesheet CSP and expected structural landmarks', () => {
    const html = buildSwitcherPanelHtml({
      nonce: 'test-nonce-123',
      scriptUri: 'https://example.invalid/switcherPanelClient.js',
      styleUri: 'https://example.invalid/switcherPanel.css',
      cspSource: 'https://example.invalid',
      i18n: MOCK_I18N,
      platform: 'darwin',
    });

    assert.ok(
      html.includes(
        "content=\"default-src 'none'; style-src https://example.invalid; script-src 'nonce-test-nonce-123';\""
      )
    );
    assert.ok(html.includes('<link rel="stylesheet" href="https://example.invalid/switcherPanel.css" />'));
    assert.ok(html.includes('<script nonce="test-nonce-123" src="https://example.invalid/switcherPanelClient.js">'));
    assert.ok(html.includes('id="scope-nav"'));
    assert.ok(html.includes('id="groups-nav"'));
    assert.ok(html.includes('id="search-input"'));
    assert.ok(html.includes('id="mode-switch"'));
    assert.ok(html.includes('id="batch-bar"'));
    assert.ok(html.includes('id="missing-bar"'));
    assert.ok(html.includes('data-host-action="openFolderInCurrentWindow"'));
    assert.ok(html.includes('id="btn-restore-hidden"'));
    assert.ok(html.includes('id="project-list"'));
    assert.ok(html.includes('id="context-menu" popover="auto"'));
    assert.ok(html.includes('<footer class="idea-footer">'));
  });

  it('runs the bundled client with repeated rows, multi-token queries, IME, batch ops, and DnD', () => {
    class ElementStub extends EventTarget {
      textContent = '';
      value = '';
      title = '';
      hidden = false;
      draggable = false;
      className = '';
      dataset: Record<string, string> = {};
      style: Record<string, string> = {};
      children: ElementStub[] = [];
      classList = {
        set: new Set<string>(),
        add(cls: string) { this.set.add(cls); },
        remove(cls: string) { this.set.delete(cls); },
        contains(cls: string) { return this.set.has(cls); },
        toggle(cls: string, force?: boolean) {
          const next = force === undefined ? !this.set.has(cls) : force;
          if (next) this.set.add(cls);
          else this.set.delete(cls);
          return next;
        },
      };
      append(...nodes: ElementStub[]) { this.children.push(...nodes); }
      appendChild(node: ElementStub) { this.children.push(node); return node; }
      replaceChildren(...nodes: ElementStub[]) { this.children = [...nodes]; }
      querySelector(sel: string): ElementStub | null {
        const cls = sel.startsWith('.') ? sel.slice(1) : '';
        if (!cls) return null;
        for (const child of this.children) {
          if (child.className.split(/\s+/).includes(cls)) return child;
          const nested = child.querySelector(sel);
          if (nested) return nested;
        }
        return null;
      }
      querySelectorAll() { return []; }
      setAttribute() {}
      focus() {}
      scrollIntoView() {}
    }
    const html = buildSwitcherPanelHtml({
      nonce: 'test',
      i18n: MOCK_I18N,
      platform: 'darwin',
      scriptUri: 'client.js',
      styleUri: 'panel.css',
      cspSource: 'https://example.invalid',
    });
    const config = new ElementStub();
    config.textContent = html.match(/id="panel-config"[^>]*>(.*?)<\/script>/)![1];
    const els = new Map<string, ElementStub>([['panel-config', config]]);
    const getEl = (id: string) => {
      let el = els.get(id);
      if (!el) {
        el = new ElementStub();
        els.set(id, el);
      }
      return el;
    };
    const search = getEl('search-input');
    const document = Object.assign(new ElementStub(), {
      createElement: () => new ElementStub(),
      createElementNS: () => new ElementStub(),
      createTextNode: () => new ElementStub(),
      getElementById: getEl,
    });
    const window = new EventTarget();
    const messages: Array<{
      type: string;
      projectId?: string;
      projectIds?: string[];
      groupId?: string;
      sourceGroupId?: string;
      targetGroupId?: string;
      pinned?: boolean;
    }> = [];
    const bundle = buildSync({
      entryPoints: ['src/vscode/switcherPanelClient.ts'], platform: 'browser',
      bundle: true, write: false, minify: true,
    });
    let persistedState: unknown = undefined;
    runInNewContext(bundle.outputFiles[0].text, {
      window, document, HTMLElement: ElementStub,
      acquireVsCodeApi: () => ({
        getState: () => persistedState,
        setState: (s: unknown) => { persistedState = s; },
        postMessage: messages.push.bind(messages),
      }),
    });
    assert.equal(messages.pop()?.type, 'ready');
    const projects = ['foo', 'bar'].map((id) => ({
      id, displayName: id, shortPath: '/' + id, avatar: {}, pinned: false, groupName: id === 'foo' ? 'backend' : '',
    }));
    const state = {
      projects,
      defaultFocusProjectId: 'bar',
      groups: [{ id: 'g1', name: 'One', count: 1 }, { id: 'g2', name: 'Two', count: 0 }],
      counts: { all: 2, current: 1, pinned: 0, recent: 1, discovered: 0, ungrouped: 1 },
      showGitBranch: false,
      hiddenDiscoveredCount: 2,
      scanRootsCount: 1,
      sections: [{ id: 'current', projectIds: ['foo'] }, { id: 'recent', projectIds: ['foo', 'bar'] }],
    };
    const send = (data: object) => window.dispatchEvent(Object.assign(new Event('message'), { data }));
    const key = (k: string, isComposing = false) =>
      document.dispatchEvent(Object.assign(new Event('keydown'), { key: k, isComposing }));
    send({ type: 'state', state });
    assert.equal(getEl('btn-restore-hidden').hidden, false);
    key('ArrowUp');
    key('ArrowDown');
    key('Enter');
    assert.equal(messages.pop()?.projectId, 'bar');
    for (const query of ['s', 'stale', 'foo backend']) {
      send({ type: 'branchesUpdated', branches: { bar: 'stale' } });
      search.value = query;
      search.dispatchEvent(new Event('input'));
      key('Enter', true);
      assert.equal(messages.length, 0);
      key('Enter');
      assert.equal(messages.pop()?.projectId, query === 'foo backend' ? 'foo' : undefined);
    }

    // Batch selection and actions
    search.value = '';
    search.dispatchEvent(new Event('input'));
    const selectAllBtn = getEl('btn-batch-select-all');
    selectAllBtn.dispatchEvent(new Event('click'));
    getEl('btn-batch-pin').dispatchEvent(new Event('click'));
    const pinMsg = messages.pop();
    assert.equal(pinMsg?.type, 'batchPin');
    assert.equal(pinMsg?.pinned, true);
    assert.deepEqual([...(pinMsg?.projectIds ?? [])].sort(), ['bar', 'foo']);

    getEl('btn-batch-move').dispatchEvent(new Event('click'));
    assert.equal(messages.pop()?.type, 'batchMoveToGroup');

    getEl('btn-batch-remove').dispatchEvent(new Event('click'));
    assert.equal(messages.pop()?.type, 'batchRemove');

    // Drag-and-drop group reorder and project -> group assignment
    const groupsNav = getEl('groups-nav');
    const [g1Row, g2Row] = groupsNav.children;
    const makeDragEvent = (type: string) =>
      Object.assign(new Event(type, { cancelable: true }), {
        dataTransfer: { effectAllowed: '', dropEffect: '', setData() {} },
      });
    g2Row.dispatchEvent(makeDragEvent('dragstart'));
    g1Row.dispatchEvent(makeDragEvent('dragover'));
    g1Row.dispatchEvent(makeDragEvent('drop'));
    assert.deepEqual(JSON.parse(JSON.stringify(messages.pop())), {
      type: 'reorderGroup',
      sourceGroupId: 'g2',
      targetGroupId: 'g1',
    });

    const firstSection = getEl('project-list').children[0];
    const firstRow = firstSection.children[1];
    assert.ok(firstRow.querySelector('.row-primary-btn'));
    firstRow.dispatchEvent(makeDragEvent('dragstart'));
    g2Row.dispatchEvent(makeDragEvent('dragover'));
    g2Row.dispatchEvent(makeDragEvent('drop'));
    assert.deepEqual(JSON.parse(JSON.stringify(messages.pop())), {
      type: 'assignProjectsToGroup',
      projectIds: ['foo'],
      groupId: 'g2',
    });

    // Existence update displays missing bar and marks row as missing
    send({ type: 'existenceUpdated', missingIds: ['bar'] });
    assert.equal(getEl('missing-bar').hidden, false);
    assert.ok(getEl('missing-bar-text').textContent.includes('1'));

    // Alt+M toggles window mode and notifies host
    document.dispatchEvent(
      Object.assign(new Event('keydown'), { key: 'm', code: 'KeyM', altKey: true, isComposing: false })
    );
    assert.deepEqual(JSON.parse(JSON.stringify(messages.pop())), {
      type: 'setMode',
      mode: 'newWindow',
    });

    // Direct local path search posts checkLocalPath and renders selectable direct path row
    search.value = '~/Projects/brand-new';
    search.dispatchEvent(new Event('input'));
    assert.equal((persistedState as { query?: string })?.query, '~/Projects/brand-new');
    assert.deepEqual(JSON.parse(JSON.stringify(messages.pop())), {
      type: 'checkLocalPath',
      query: '~/Projects/brand-new',
    });
    send({
      type: 'localPathResolved',
      query: '~/Projects/brand-new',
      candidate: {
        id: '~/Projects/brand-new',
        name: 'brand-new',
        displayName: 'brand-new',
        shortPath: '~/Projects/brand-new',
        resolvedPath: '/home/Projects/brand-new',
        kind: 'folder',
        pinned: false,
        source: 'recent',
        isCurrent: false,
        isAttached: false,
        avatar: { initials: 'BN', gradientFrom: '#3574F0', gradientTo: '#5E4CE6' },
      },
    });
    key('Enter');
    assert.deepEqual(JSON.parse(JSON.stringify(messages.pop())), {
      type: 'openNewWindow',
      projectId: '~/Projects/brand-new',
    });
  });
});
