import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ProjectStore } from '../src/core/store.js';
import type { StateAdapter } from '../src/core/types.js';

function createMemoryAdapter(): StateAdapter {
  const map = new Map<string, unknown>();
  return {
    get<T>(key: string, defaultValue: T): T {
      return map.has(key) ? (map.get(key) as T) : defaultValue;
    },
    update(key: string, value: unknown): void {
      map.set(key, value);
    },
  };
}

describe('ProjectStore', () => {
  const home = '/Users/alice';

  it('tracks recent items, enforces cap, and resolves previous project for ping-pong switching', async () => {
    const synced = createMemoryAdapter();
    const local = createMemoryAdapter();
    const store = new ProjectStore(synced, local, home, 5);

    await store.recordOpened('/Users/alice/Projects/app-a', 100);
    await store.recordOpened('/Users/alice/Projects/app-b', 200);
    await store.recordOpened('/Users/alice/Projects/app-c', 300);

    const prevFromC = store.getPreviousProject('/Users/alice/Projects/app-c');
    assert.equal(prevFromC?.name, 'app-b');

    // Switching back to app-b makes app-c the previous project
    await store.recordOpened('/Users/alice/Projects/app-b', 400);
    const prevFromB = store.getPreviousProject('/Users/alice/Projects/app-b');
    assert.equal(prevFromB?.name, 'app-c');

    // Enforce maxRecentItems = 5
    await store.recordOpened('/Users/alice/Projects/app-d', 500);
    await store.recordOpened('/Users/alice/Projects/app-e', 600);
    await store.recordOpened('/Users/alice/Projects/app-f', 700);
    const snap = store.getSnapshot([]);
    assert.equal(snap.recent.length, 5);
    assert.equal(snap.recent.some((p) => p.name === 'app-a'), false);
  });

  it('deduplicates snapshot sections across current, pinned, groups, recent, and discovered', async () => {
    const store = new ProjectStore(createMemoryAdapter(), createMemoryAdapter(), home, 30);

    await store.recordOpened('/Users/alice/Projects/p-pinned', 100);
    await store.recordOpened('/Users/alice/Projects/p-grouped', 200);
    await store.recordOpened('/Users/alice/Projects/p-recent-other', 250);
    await store.recordOpened('/Users/alice/Projects/p-recent', 300);

    const group = await store.createGroup('Work');
    await store.togglePin('~/Projects/p-pinned');
    await store.moveToGroup('~/Projects/p-grouped', group.id);
    await store.setAlias('~/Projects/p-grouped', 'Core API');

    store.setDiscovered([
      { id: '~/Projects/p-grouped', storedPath: '~/Projects/p-grouped', name: 'p-grouped', kind: 'folder' },
      { id: '~/Projects/p-disc', storedPath: '~/Projects/p-disc', name: 'p-disc', kind: 'folder' },
    ]);

    const snap = store.getSnapshot([
      { rawPathOrUri: '/Users/alice/Projects/p-pinned', isPrimary: true },
      { rawPathOrUri: '/Users/alice/Projects/p-recent', isPrimary: false },
    ]);

    assert.deepEqual(
      snap.current.map((p) => `${p.name}:${p.isCurrent}:${p.isAttached}`),
      ['p-pinned:true:false', 'p-recent:false:true']
    );
    assert.deepEqual(snap.pinned.map((p) => p.displayName), ['p-pinned']);
    assert.equal(snap.groups.length, 1);
    assert.deepEqual(snap.groups[0].projects.map((p) => p.displayName), ['Core API']);
    assert.deepEqual(snap.recent.map((p) => p.displayName), ['p-recent-other']);
    assert.deepEqual(snap.discovered.map((p) => p.displayName), ['p-disc']);
  });

  it('preserves projects when deleting a group and supports JSON export/import', async () => {
    const store = new ProjectStore(createMemoryAdapter(), createMemoryAdapter(), home, 30);
    const grp = await store.createGroup('Backend');
    await store.saveProject('/Users/alice/Projects/svc', { groupId: grp.id, alias: 'Svc' });

    const exported = store.exportJson();

    await store.deleteGroup(grp.id);
    let snap = store.getSnapshot([]);
    assert.equal(snap.groups.length, 0);
    assert.equal(snap.recent.some((p) => p.displayName === 'Svc'), true);

    // Import replace restores group and project
    const res = await store.importJson(exported, 'replace');
    assert.equal(res.groupsAdded, 1);
    assert.equal(res.projectsAdded, 1);
    snap = store.getSnapshot([]);
    assert.equal(snap.groups[0].group.name, 'Backend');
    assert.equal(snap.groups[0].projects[0].displayName, 'Svc');

    await assert.rejects(() => store.importJson('{"bad":true}', 'merge'));
  });

  it('syncs across concurrent store instances without overwriting updates', async () => {
    const synced = createMemoryAdapter();
    const local = createMemoryAdapter();
    const win1 = new ProjectStore(synced, local, home, 30);
    const win2 = new ProjectStore(synced, local, home, 30);

    await win1.saveProject('/Users/alice/Projects/alpha', undefined, 100);
    await win2.saveProject('/Users/alice/Projects/beta', undefined, 200);

    win1.reloadFromAdapters();
    const snap = win1.getSnapshot([]);
    assert.deepEqual(
      snap.recent.map((p) => p.name),
      ['beta', 'alpha']
    );
  });

  it('reorders groups via drag-and-drop and offset moves', async () => {
    const store = new ProjectStore(createMemoryAdapter(), createMemoryAdapter(), home, 30);
    const g1 = await store.createGroup('One');
    await store.createGroup('Two');
    const g3 = await store.createGroup('Three');

    assert.equal(await store.reorderGroup(g3.id, g1.id), true);
    assert.deepEqual(
      store.getGroups().map((g) => g.name),
      ['Three', 'One', 'Two']
    );

    assert.equal(await store.moveGroupByOffset(g1.id, 1), true);
    assert.deepEqual(
      store.getGroups().map((g) => g.name),
      ['Three', 'Two', 'One']
    );
    assert.equal(await store.moveGroupByOffset(g3.id, -1), false);
  });

  it('prunes missing local projects while keeping existing local and remote projects', async () => {
    const store = new ProjectStore(createMemoryAdapter(), createMemoryAdapter(), home, 30);
    await store.saveProject('/Users/alice/Projects/exists', undefined, 100);
    await store.saveProject('/Users/alice/Projects/missing', undefined, 200);
    await store.recordOpened('/Users/alice/Projects/missing', 300);
    await store.saveProject('vscode-remote://ssh-remote+dev/srv/app', undefined, 400);

    const removed = await store.pruneMissing(
      async (resolvedPath) => resolvedPath === '/Users/alice/Projects/exists'
    );
    assert.equal(removed, 1);

    const snap = store.getSnapshot([]);
    assert.deepEqual(
      snap.recent.map((p) => p.name).sort(),
      ['app', 'exists']
    );
  });
});

describe('library integrity', () => {
  it('preserves concurrent additions, edits and recent history while checking paths', async () => {
    const adapter = createMemoryAdapter();
    const a = new ProjectStore(adapter, adapter, '/home');
    const b = new ProjectStore(adapter, adapter, '/home');
    await a.saveProjects(['/missing', '/kept']);
    await a.recordOpened('/missing');
    const removed = await a.pruneMissing(async (path) => {
      if (path === '/kept') return true;
      await b.saveProject('/new');
      await b.setAlias('/kept', 'Changed');
      await b.recordOpened('/new');
      return false;
    });
    assert.equal(removed, 1);
    b.reloadFromAdapters();
    const snapshot = b.getSnapshot([]);
    assert.deepEqual(snapshot.allFlatRecent.map((p) => p.displayName).sort(), ['Changed', 'new']);
    assert.ok(snapshot.allFlatRecent.find((p) => p.id === '/new')?.lastOpenedAt);
  });

  it('rejects invalid and duplicate imports without changing the library', async () => {
    const state = createMemoryAdapter();
    const store = new ProjectStore(state, state, '/home');
    await store.saveProject('/keep');
    const original = store.exportJson();
    for (const mode of ['replace', 'merge'] as const) {
      for (const projects of [
        [{ path: '/missing-key' }],
        [{ storedPath: '/a' }, { storedPath: '/a/' }],
        [{ storedPath: '/a', pinned: 'false' }],
        [{ storedPath: '/a', kind: 'remote' }],
        [{ storedPath: '/a', groupId: 'unknown' }],
      ]) {
        const data = { version: 1, groups: [{ id: 'a', name: 'New' }], projects };
        await assert.rejects(store.importJson(JSON.stringify(data), mode));
        assert.equal(store.exportJson(), original);
        store.reloadFromAdapters();
        assert.equal(store.exportJson(), original);
      }
    }
  });

  it('writes once per batch, including pin and group changes together', async (t) => {
    const synced = createMemoryAdapter();
    const store = new ProjectStore(synced, createMemoryAdapter(), '/home');
    const group = await store.createGroup('Team');
    const writes = t.mock.method(synced, 'update');
    const paths = Array.from({ length: 100 }, (_, i) => '/p' + i);
    await store.saveProjects(paths, { pinned: true });
    assert.equal(writes.mock.callCount(), 1);
    const { pinned } = store.getSnapshot([]);
    await store.updateProjects(pinned, { pinned: false, groupId: group.id });
    assert.equal(writes.mock.callCount(), 2);
    assert.equal(store.getSnapshot([]).groups[0].projects.length, 100);
    await store.updateProjects(pinned, { groupId: undefined });
    assert.equal(store.getSnapshot([]).recent.length, 100);
    await store.removeProjects(paths);
    assert.equal(writes.mock.callCount(), 4);
    assert.equal(store.getSnapshot([]).allFlatRecent.length, 0);
  });

  it('keeps removed discoveries hidden locally across scans until explicitly saved', async () => {
    const synced = createMemoryAdapter();
    const local = createMemoryAdapter();
    const store = new ProjectStore(synced, local, '/home');
    const entries = [{ id: '/app', kind: 'folder' as const, storedPath: '/app', name: 'app' }];
    store.setDiscovered(entries);
    await store.removeProject('/app');
    const next = new ProjectStore(synced, local, '/home');
    next.setDiscovered(entries);
    assert.equal(next.getSnapshot([]).allFlatRecent.length, 0);
    assert.ok(!next.exportJson().includes('/app'));
    await next.saveProject('/app');
    assert.equal(next.getSnapshot([]).recent.length, 1);
  });

  it('lists, restores, and clears hidden discovered entries on explicit save', async () => {
    const synced = createMemoryAdapter();
    const local = createMemoryAdapter();
    const store = new ProjectStore(synced, local, '/home');
    const discovered = [
      { id: '/alpha', kind: 'folder' as const, storedPath: '/alpha', name: 'alpha' },
      { id: '/beta', kind: 'folder' as const, storedPath: '/beta', name: 'beta' },
    ];
    store.setDiscovered(discovered);
    await store.removeProjects(['/alpha', '/beta']);

    assert.equal(store.getHiddenDiscoveredCount(), 2);
    assert.deepEqual(
      store.getHiddenDiscoveredEntries().map((e) => e.name),
      ['alpha', 'beta']
    );

    const restored = await store.unhideDiscovered(['/alpha']);
    assert.equal(restored, 1);
    assert.equal(store.getHiddenDiscoveredCount(), 1);
    assert.deepEqual(
      store.getSnapshot([]).discovered.map((p) => p.name),
      ['alpha']
    );

    // Explicit save also clears hidden status for /beta
    await store.saveProjects(['/beta']);
    assert.equal(store.getHiddenDiscoveredCount(), 0);
  });

  it('imports VS Code Project Manager projects.json arrays atomically', async () => {
    const state = createMemoryAdapter();
    const store = new ProjectStore(state, state, '/home');
    const existingGroup = await store.createGroup('Work');
    await store.saveProject('/home/existing', { groupId: existingGroup.id });

    const pmArray = [
      { name: 'API Service', rootPath: '/home/api', group: 'work' },
      { name: 'web', rootPath: '/home/web', tags: ['Frontend', 'UI'] },
      { name: 'Disabled', rootPath: '/home/off', enabled: false },
      { name: 'Duplicate', rootPath: '/home/api/' },
    ];

    const summary = await store.importJson(JSON.stringify(pmArray), 'merge');
    assert.equal(summary.groupsAdded, 1); // Frontend (work matched existing Work case-insensitively)
    assert.equal(summary.projectsAdded, 2);

    const snap = store.getSnapshot([]);
    const workGroup = snap.groups.find((g) => g.group.name === 'Work');
    const feGroup = snap.groups.find((g) => g.group.name === 'Frontend');
    assert.ok(workGroup);
    assert.ok(feGroup);
    assert.equal(workGroup.projects.some((p) => p.displayName === 'API Service' && p.alias === 'API Service'), true);
    assert.equal(feGroup.projects.some((p) => p.name === 'web' && !p.alias), true);
    assert.equal(snap.allFlatRecent.some((p) => p.name === 'off'), false);

    // Malformed array rejects without altering store
    const before = store.exportJson();
    await assert.rejects(
      store.importJson(JSON.stringify([{ name: 'Ok', rootPath: '/home/ok' }, { name: 'Bad' }]), 'replace')
    );
    assert.equal(store.exportJson(), before);

    // Valid replace resets existing items
    const replaced = await store.importJson(JSON.stringify([{ rootPath: '/home/only' }]), 'replace');
    assert.equal(replaced.groupsAdded, 0);
    assert.equal(replaced.projectsAdded, 1);
    assert.deepEqual(store.getSnapshot([]).allFlatRecent.map((p) => p.name), ['only']);
  });
});

it('keeps entries edited or reopened while a missing-path check is pending', async () => {
  const adapter = createMemoryAdapter();
  const a = new ProjectStore(adapter, adapter, '/home');
  const b = new ProjectStore(adapter, adapter, '/home');
  await a.saveProjects(['/edited', '/opened']);
  const removed = await a.pruneMissing(async (path) => {
    if (path === '/edited') await b.setAlias(path, 'New alias');
    else await b.recordOpened(path);
    return false;
  });
  assert.equal(removed, 0);
  assert.equal(a.getSnapshot([]).recent.length, 2);
});

it('falls back to real open order even when an older project is pinned', async () => {
  const adapter = createMemoryAdapter();
  const store = new ProjectStore(adapter, adapter, '/home');
  await store.saveProject('/old', { pinned: true });
  for (const id of ['/old', '/new', '/deleted', '/current']) await store.recordOpened(id);
  await store.removeProject('/deleted');
  const active = [{ rawPathOrUri: '/current', isPrimary: true }];
  const snapshot = store.getSnapshot(active);
  assert.deepEqual(store.getPrimaryProject(active), snapshot.current[0]);
  assert.equal(store.getPreviousProject('/current', snapshot)?.id, '/new');
});

it('removes projects with backup and restores saved metadata, recent history, and hidden discoveries', async () => {
  const adapter = createMemoryAdapter();
  const store = new ProjectStore(adapter, adapter, '/home');
  const group = await store.createGroup('Core');
  await store.saveProject('/home/app', { alias: 'Main App', groupId: group.id, pinned: true }, 100);
  await store.recordOpened('/home/app', 200);
  await store.recordOpened('/home/other', 300);
  store.setDiscovered([
    { id: '~/auto', storedPath: '~/auto', name: 'auto', kind: 'folder' },
  ]);

  const backup = await store.removeProjectsWithBackup(['~/app', '~/auto']);
  assert.equal(backup.saved.length, 1);
  assert.equal(backup.recent.length, 1);
  assert.equal(backup.previousId, '~/app');
  assert.deepEqual(backup.addedHiddenDiscoveredIds, ['~/auto']);

  const afterRemove = store.getSnapshot([]);
  assert.equal(afterRemove.allFlatRecent.some((p) => p.id === '~/app'), false);
  assert.equal(afterRemove.discovered.some((p) => p.id === '~/auto'), false);
  assert.equal(store.getHiddenDiscoveredCount(), 1);

  const restoredCount = await store.restoreRemovedProjects(backup);
  assert.equal(restoredCount, 2);
  assert.equal(store.getHiddenDiscoveredCount(), 0);

  const afterRestore = store.getSnapshot([]);
  const restoredApp = afterRestore.allFlatRecent.find((p) => p.id === '~/app');
  assert.ok(restoredApp);
  assert.equal(restoredApp.alias, 'Main App');
  assert.equal(restoredApp.pinned, true);
  assert.equal(restoredApp.groupId, group.id);
  assert.equal(restoredApp.lastOpenedAt, 200);
  assert.equal(afterRestore.discovered.some((p) => p.id === '~/auto'), true);
  assert.equal(store.getPreviousProject('/home/other', afterRestore)?.id, '~/app');

  // If the group was deleted before undo, restored project falls back to ungrouped cleanly
  const backup2 = await store.removeProjectsWithBackup(['~/app']);
  await store.deleteGroup(group.id);
  await store.restoreRemovedProjects(backup2);
  const restoredUngrouped = store.getSnapshot([]).allFlatRecent.find((p) => p.id === '~/app');
  assert.ok(restoredUngrouped);
  assert.equal(restoredUngrouped.groupId, undefined);
});
