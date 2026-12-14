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
  closeHint: 'Close',
};

describe('switcherPanelHtml', () => {
  it('escapes dangerous characters when embedding JSON inside a script tag', () => {
    const escaped = escapeJsonForScript({ text: '</script><img src=x>&' });
    assert.ok(!escaped.includes('</script>'));
    assert.ok(escaped.includes('\\u003c/script\\u003e'));
    assert.ok(escaped.includes('\\u0026'));
  });

  it('builds IDEA-style webview HTML with strict nonce CSP and expected structural landmarks', () => {
    const html = buildSwitcherPanelHtml({
      nonce: 'test-nonce-123',
      scriptUri: 'https://example.invalid/switcherPanelClient.js',
      i18n: MOCK_I18N,
      platform: 'darwin',
    });

    assert.ok(
      html.includes(
        "content=\"default-src 'none'; style-src 'nonce-test-nonce-123'; script-src 'nonce-test-nonce-123';\""
      )
    );
    assert.ok(html.includes('<style nonce="test-nonce-123">'));
    assert.ok(html.includes('<script nonce="test-nonce-123" src="https://example.invalid/switcherPanelClient.js">'));
    assert.ok(html.includes('id="scope-nav"'));
    assert.ok(html.includes('id="groups-nav"'));
    assert.ok(html.includes('id="search-input"'));
    assert.ok(html.includes('id="mode-switch"'));
    assert.ok(html.includes('id="project-list"'));
    assert.ok(html.includes('id="context-menu" popover="auto"'));
    assert.ok(html.includes('<footer class="idea-footer">'));
  });

  it('runs the bundled client with repeated rows, multi-token queries and IME input', () => {
    class ElementStub extends EventTarget {
      textContent = '';
      value = '';
      dataset = {};
      style = {};
      classList = { add() {}, remove() {}, contains: () => false };
      append() {}
      appendChild() {}
      replaceChildren() {}
      querySelectorAll() { return []; }
      setAttribute() {}
      focus() {}
      scrollIntoView() {}
    }
    const html = buildSwitcherPanelHtml({
      nonce: 'test', i18n: MOCK_I18N, platform: 'darwin', scriptUri: 'client.js',
    });
    const config = new ElementStub();
    config.textContent = html.match(/id="panel-config"[^>]*>(.*?)<\/script>/)![1];
    const search = new ElementStub();
    const document = Object.assign(new ElementStub(), {
      createElement: () => new ElementStub(),
      createElementNS: () => new ElementStub(),
      createTextNode: () => new ElementStub(),
      getElementById: (id: string) =>
        id === 'panel-config' ? config : id === 'search-input' ? search : new ElementStub(),
    });
    const window = new EventTarget();
    const messages: { type: string; projectId?: string }[] = [];
    const bundle = buildSync({
      entryPoints: ['src/vscode/switcherPanelClient.ts'], platform: 'browser',
      bundle: true, write: false, minify: true,
    });
    runInNewContext(bundle.outputFiles[0].text, {
      window, document, HTMLElement: ElementStub,
      acquireVsCodeApi: () => ({ getState() {}, postMessage: messages.push.bind(messages) }),
    });
    assert.equal(messages.pop()?.type, 'ready');
    const projects = ['foo', 'bar'].map((id) => ({
      id, displayName: id, shortPath: '/' + id, avatar: {}, groupName: id === 'foo' ? 'backend' : '',
    }));
    const state = {
      projects, defaultFocusProjectId: 'bar', groups: [], counts: {}, showGitBranch: false,
      sections: [{ id: 'current', projectIds: ['foo'] }, { id: 'recent', projectIds: ['foo', 'bar'] }],
    };
    const send = (data: object) => window.dispatchEvent(Object.assign(new Event('message'), { data }));
    const key = (key: string, isComposing = false) =>
      document.dispatchEvent(Object.assign(new Event('keydown'), { key, isComposing }));
    send({ type: 'state', state });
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
  });
});
