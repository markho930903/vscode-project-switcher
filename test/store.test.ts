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
    assert.deepEqual(snap.recent.map((p) => p.displayName), ['p-recent']);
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
