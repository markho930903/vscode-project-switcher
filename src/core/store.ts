import {
  formatShortPath,
  fromStoredPath,
  inferProjectKind,
  inferProjectName,
  makeProjectId,
  toStoredPath,
} from './paths.js';
import type {
  ActiveEntry,
  DiscoveredEntry,
  GroupedSection,
  ProjectGroup,
  ProjectRecord,
  ProjectSnapshot,
  RecentRecord,
  RecentStoreData,
  ResolvedProject,
  StateAdapter,
  SyncedStoreData,
} from './types.js';

export const SYNCED_STORE_KEY = 'projectSwitcher.store.v1';
export const RECENT_STORE_KEY = 'projectSwitcher.recent.v1';

const DEFAULT_SYNCED: SyncedStoreData = {
  version: 1,
  groups: [],
  projects: [],
};

const DEFAULT_RECENT: RecentStoreData = {
  version: 1,
  items: [],
};

interface FallbackMeta {
  storedPath: string;
  name: string;
  kind: ProjectRecord['kind'];
}

export interface ImportSummary {
  groupsAdded: number;
  projectsAdded: number;
}

export class ProjectStore {
  private synced: SyncedStoreData;
  private recent: RecentStoreData;
  private discovered = new Map<string, DiscoveredEntry>();

  constructor(
    private readonly syncedAdapter: StateAdapter,
    private readonly localAdapter: StateAdapter,
    private readonly homeDir: string,
    private maxRecentItems = 30
  ) {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
  }

  setMaxRecentItems(limit: number): void {
    this.maxRecentItems = Math.max(5, Math.min(100, limit));
    this.recent = this.loadRecent();
    if (this.recent.items.length > this.maxRecentItems) {
      this.recent.items = this.recent.items.slice(0, this.maxRecentItems);
      void this.saveRecent();
    }
  }

  private loadSynced(): SyncedStoreData {
    const raw = this.syncedAdapter.get<SyncedStoreData>(SYNCED_STORE_KEY, DEFAULT_SYNCED);
    if (!raw || raw.version !== 1 || !Array.isArray(raw.groups) || !Array.isArray(raw.projects)) {
      return { version: 1, groups: [], projects: [] };
    }
    return {
      version: 1,
      groups: raw.groups.map((g) => ({ ...g })),
      projects: raw.projects.map((p) => ({ ...p })),
    };
  }

  private loadRecent(): RecentStoreData {
    const raw = this.localAdapter.get<RecentStoreData>(RECENT_STORE_KEY, DEFAULT_RECENT);
    if (!raw || raw.version !== 1 || !Array.isArray(raw.items)) {
      return { version: 1, items: [] };
    }
    return {
      version: 1,
      items: raw.items.map((item) => ({ ...item })),
      previousId: raw.previousId,
    };
  }

  private async saveSynced(): Promise<void> {
    await this.syncedAdapter.update(SYNCED_STORE_KEY, this.synced);
  }

  private async saveRecent(): Promise<void> {
    await this.localAdapter.update(RECENT_STORE_KEY, this.recent);
  }

  reloadFromAdapters(): void {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
  }

  setDiscovered(entries: DiscoveredEntry[]): void {
    this.discovered.clear();
    for (const entry of entries) {
      this.discovered.set(entry.id, entry);
    }
  }

  getGroups(): ProjectGroup[] {
    return [...this.synced.groups].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  }

  async recordOpened(rawPathOrUri: string, now = Date.now()): Promise<RecentRecord | undefined> {
    const storedPath = toStoredPath(rawPathOrUri, this.homeDir);
    if (!storedPath) {
      return undefined;
    }

    this.recent = this.loadRecent();
    const id = makeProjectId(storedPath);
    const kind = inferProjectKind(storedPath);
    const name = inferProjectName(storedPath);

    const prevTop = this.recent.items[0];
    if (prevTop && prevTop.id !== id) {
      this.recent.previousId = prevTop.id;
    }

    const record: RecentRecord = {
      id,
      storedPath,
      name,
      kind,
      lastOpenedAt: now,
    };

    this.recent.items = [record, ...this.recent.items.filter((item) => item.id !== id)].slice(
      0,
      this.maxRecentItems
    );

    await this.saveRecent();
    return record;
  }

  async saveProject(
    rawPathOrUri: string,
    opts?: { alias?: string; groupId?: string; pinned?: boolean },
    now = Date.now()
  ): Promise<ProjectRecord> {
    this.synced = this.loadSynced();
    const storedPath = toStoredPath(rawPathOrUri, this.homeDir);
    const id = makeProjectId(storedPath);
    const existing = this.synced.projects.find((p) => p.id === id);

    if (existing) {
      existing.storedPath = storedPath;
      existing.saved = true;
      if (opts?.alias !== undefined) {
        existing.alias = opts.alias.trim() || undefined;
      }
      if (opts?.groupId !== undefined) {
        existing.groupId = opts.groupId || undefined;
      }
      if (opts?.pinned !== undefined) {
        existing.pinned = opts.pinned;
      }
      await this.saveSynced();
      return existing;
    }

    const created: ProjectRecord = {
      id,
      storedPath,
      name: inferProjectName(storedPath),
      alias: opts?.alias?.trim() || undefined,
      kind: inferProjectKind(storedPath),
      pinned: Boolean(opts?.pinned),
      groupId: opts?.groupId || undefined,
      saved: true,
      addedAt: now,
    };
    this.synced.projects.push(created);
    await this.saveSynced();
    return created;
  }

  private ensureSavedRecord(id: string, fallback?: FallbackMeta): ProjectRecord | undefined {
    const existing = this.synced.projects.find((p) => p.id === id);
    if (existing) {
      return existing;
    }

    const fromRecent = this.recent.items.find((r) => r.id === id);
    const fromDiscovered = this.discovered.get(id);
    const meta = fromRecent ?? fromDiscovered ?? fallback;
    if (!meta) {
      return undefined;
    }

    const created: ProjectRecord = {
      id,
      storedPath: meta.storedPath,
      name: meta.name,
      kind: meta.kind,
      saved: true,
      addedAt: Date.now(),
    };
    this.synced.projects.push(created);
    return created;
  }

  async togglePin(id: string, fallback?: FallbackMeta): Promise<boolean> {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
    const record = this.ensureSavedRecord(id, fallback);
    if (!record) {
      return false;
    }
    record.pinned = !record.pinned;
    record.saved = true;
    await this.saveSynced();
    return record.pinned;
  }

  async setPinned(id: string, pinned: boolean, fallback?: FallbackMeta): Promise<void> {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
    const record = this.ensureSavedRecord(id, fallback);
    if (!record) {
      return;
    }
    record.pinned = pinned;
    record.saved = true;
    await this.saveSynced();
  }

  async setAlias(id: string, alias: string, fallback?: FallbackMeta): Promise<void> {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
    const record = this.ensureSavedRecord(id, fallback);
    if (!record) {
      return;
    }
    record.alias = alias.trim() || undefined;
    record.saved = true;
    await this.saveSynced();
  }

  async moveToGroup(id: string, groupId: string | undefined, fallback?: FallbackMeta): Promise<void> {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
    const record = this.ensureSavedRecord(id, fallback);
    if (!record) {
      return;
    }
    record.groupId = groupId || undefined;
    record.saved = true;
    await this.saveSynced();
  }

  async removeProject(id: string): Promise<void> {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();
    const prevSyncedLen = this.synced.projects.length;
    this.synced.projects = this.synced.projects.filter((p) => p.id !== id);
    if (this.synced.projects.length !== prevSyncedLen) {
      await this.saveSynced();
    }

    const prevRecentLen = this.recent.items.length;
    this.recent.items = this.recent.items.filter((r) => r.id !== id);
    if (this.recent.previousId === id) {
      this.recent.previousId = undefined;
    }
    if (this.recent.items.length !== prevRecentLen) {
      await this.saveRecent();
    }
  }

  async createGroup(name: string): Promise<ProjectGroup> {
    const trimmed = name.trim();
    if (!trimmed) {
      throw new Error('Group name cannot be empty');
    }
    this.synced = this.loadSynced();
    const maxOrder = this.synced.groups.reduce((max, g) => Math.max(max, g.order), -1);
    const group: ProjectGroup = {
      id: `grp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      order: maxOrder + 1,
    };
    this.synced.groups.push(group);
    await this.saveSynced();
    return group;
  }

  async renameGroup(groupId: string, name: string): Promise<void> {
    const trimmed = name.trim();
    if (!trimmed) {
      return;
    }
    this.synced = this.loadSynced();
    const group = this.synced.groups.find((g) => g.id === groupId);
    if (!group) {
      return;
    }
    group.name = trimmed;
    await this.saveSynced();
  }

  async deleteGroup(groupId: string): Promise<void> {
    this.synced = this.loadSynced();
    this.synced.groups = this.synced.groups.filter((g) => g.id !== groupId);
    for (const project of this.synced.projects) {
      if (project.groupId === groupId) {
        project.groupId = undefined;
      }
    }
    await this.saveSynced();
  }

  async reorderGroup(sourceGroupId: string, targetGroupId: string): Promise<boolean> {
    if (sourceGroupId === targetGroupId) {
      return false;
    }
    this.synced = this.loadSynced();
    const ordered = this.getGroups();
    const fromIdx = ordered.findIndex((g) => g.id === sourceGroupId);
    const toIdx = ordered.findIndex((g) => g.id === targetGroupId);
    if (fromIdx === -1 || toIdx === -1) {
      return false;
    }

    const [moved] = ordered.splice(fromIdx, 1);
    ordered.splice(toIdx, 0, moved);
    ordered.forEach((g, idx) => {
      g.order = idx;
    });
    this.synced.groups = ordered;
    await this.saveSynced();
    return true;
  }

  async moveGroupByOffset(groupId: string, delta: -1 | 1): Promise<boolean> {
    this.synced = this.loadSynced();
    const ordered = this.getGroups();
    const idx = ordered.findIndex((g) => g.id === groupId);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= ordered.length) {
      return false;
    }

    const [moved] = ordered.splice(idx, 1);
    ordered.splice(targetIdx, 0, moved);
    ordered.forEach((g, i) => {
      g.order = i;
    });
    this.synced.groups = ordered;
    await this.saveSynced();
    return true;
  }

  async pruneMissing(existsCheck: (resolvedPath: string) => Promise<boolean>): Promise<number> {
    this.synced = this.loadSynced();
    this.recent = this.loadRecent();

    const localById = new Map<string, string>();
    for (const p of this.synced.projects) {
      if (p.kind !== 'remote' && !localById.has(p.id)) {
        localById.set(p.id, fromStoredPath(p.storedPath, this.homeDir));
      }
    }
    for (const r of this.recent.items) {
      if (r.kind !== 'remote' && !localById.has(r.id)) {
        localById.set(r.id, fromStoredPath(r.storedPath, this.homeDir));
      }
    }

    const missingIds = new Set<string>();
    await Promise.all(
      Array.from(localById.entries()).map(async ([id, resolvedPath]) => {
        const exists = await existsCheck(resolvedPath);
        if (!exists) {
          missingIds.add(id);
        }
      })
    );

    if (missingIds.size === 0) {
      return 0;
    }

    const prevSyncedLen = this.synced.projects.length;
    this.synced.projects = this.synced.projects.filter((p) => !missingIds.has(p.id));
    if (this.synced.projects.length !== prevSyncedLen) {
      await this.saveSynced();
    }

    const prevRecentLen = this.recent.items.length;
    this.recent.items = this.recent.items.filter((r) => !missingIds.has(r.id));
    let recentChanged = this.recent.items.length !== prevRecentLen;
    if (this.recent.previousId && missingIds.has(this.recent.previousId)) {
      this.recent.previousId = undefined;
      recentChanged = true;
    }
    if (recentChanged) {
      await this.saveRecent();
    }

    return missingIds.size;
  }

  getPreviousProject(currentPrimaryRawPath?: string): ResolvedProject | undefined {
    const currentId = currentPrimaryRawPath
      ? makeProjectId(toStoredPath(currentPrimaryRawPath, this.homeDir))
      : undefined;

    const all = this.getSnapshot([]).allFlatRecent;
    if (this.recent.previousId && this.recent.previousId !== currentId) {
      const prev = all.find((p) => p.id === this.recent.previousId);
      if (prev) {
        return prev;
      }
    }

    return all.find((p) => p.id !== currentId && p.lastOpenedAt !== undefined);
  }

  getSnapshot(activeEntries: ActiveEntry[]): ProjectSnapshot {
    const groupMap = new Map<string, ProjectGroup>();
    for (const group of this.synced.groups) {
      groupMap.set(group.id, group);
    }

    const savedMap = new Map<string, ProjectRecord>();
    for (const p of this.synced.projects) {
      savedMap.set(p.id, p);
    }

    const recentMap = new Map<string, RecentRecord>();
    for (const r of this.recent.items) {
      recentMap.set(r.id, r);
    }

    const activeById = new Map<string, { isPrimary: boolean; storedPath: string }>();
    const activeIdsOrdered: string[] = [];
    for (const entry of activeEntries) {
      const storedPath = toStoredPath(entry.rawPathOrUri, this.homeDir);
      if (!storedPath) {
        continue;
      }
      const id = makeProjectId(storedPath);
      if (!activeById.has(id)) {
        activeById.set(id, { isPrimary: entry.isPrimary, storedPath });
        activeIdsOrdered.push(id);
      } else if (entry.isPrimary) {
        activeById.set(id, { isPrimary: true, storedPath });
      }
    }

    const resolveId = (id: string, fallbackStoredPath?: string): ResolvedProject => {
      const saved = savedMap.get(id);
      const recent = recentMap.get(id);
      const disc = this.discovered.get(id);
      const active = activeById.get(id);

      const storedPath =
        saved?.storedPath ?? recent?.storedPath ?? disc?.storedPath ?? active?.storedPath ?? fallbackStoredPath ?? id;
      const name = saved?.name ?? recent?.name ?? disc?.name ?? inferProjectName(storedPath);
      const alias = saved?.alias;
      const kind = saved?.kind ?? recent?.kind ?? disc?.kind ?? inferProjectKind(storedPath);
      const groupId = saved?.groupId && groupMap.has(saved.groupId) ? saved.groupId : undefined;
      const groupName = groupId ? groupMap.get(groupId)?.name : undefined;
      const source: ResolvedProject['source'] = saved
        ? 'saved'
        : recent
          ? 'recent'
          : 'discovered';

      return {
        id,
        storedPath,
        resolvedPath: fromStoredPath(storedPath, this.homeDir),
        shortPath: formatShortPath(storedPath, this.homeDir),
        name,
        displayName: alias || name,
        alias,
        kind,
        pinned: Boolean(saved?.pinned),
        groupId,
        groupName,
        saved: Boolean(saved),
        addedAt: saved?.addedAt,
        lastOpenedAt: recent?.lastOpenedAt,
        source,
        isCurrent: Boolean(active?.isPrimary),
        isAttached: Boolean(active && !active.isPrimary),
      };
    };

    const current: ResolvedProject[] = activeIdsOrdered
      .map((id) => resolveId(id))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));

    // Union of all non-ephemeral known projects (saved, recent, discovered)
    const allIds = new Set<string>();
    for (const id of savedMap.keys()) allIds.add(id);
    for (const id of recentMap.keys()) allIds.add(id);
    for (const id of this.discovered.keys()) allIds.add(id);

    const resolvedAll = Array.from(allIds).map((id) => resolveId(id));

    const recencyScore = (p: ResolvedProject) =>
      Math.max(p.lastOpenedAt ?? 0, p.saved ? (p.addedAt ?? 0) : 0);

    const compareByRecencyThenName = (a: ResolvedProject, b: ResolvedProject) => {
      const timeDiff = recencyScore(b) - recencyScore(a);
      if (timeDiff !== 0) {
        return timeDiff;
      }
      return a.displayName.localeCompare(b.displayName);
    };

    const pinned = resolvedAll.filter((p) => p.pinned).sort(compareByRecencyThenName);
    const pinnedIds = new Set(pinned.map((p) => p.id));

    const groupedIds = new Set<string>();
    const groups: GroupedSection[] = this.getGroups().map((group) => {
      const projects = resolvedAll
        .filter((p) => !pinnedIds.has(p.id) && p.groupId === group.id)
        .sort(compareByRecencyThenName);
      for (const p of projects) {
        groupedIds.add(p.id);
      }
      return { group, projects };
    });

    const recent = resolvedAll
      .filter(
        (p) =>
          !pinnedIds.has(p.id) &&
          !groupedIds.has(p.id) &&
          (p.lastOpenedAt !== undefined || p.saved)
      )
      .sort(compareByRecencyThenName);
    const recentIds = new Set(recent.map((p) => p.id));

    const discovered = resolvedAll
      .filter(
        (p) =>
          !pinnedIds.has(p.id) &&
          !groupedIds.has(p.id) &&
          !recentIds.has(p.id)
      )
      .sort((a, b) => a.displayName.localeCompare(b.displayName));

    const allFlatRecent = [...resolvedAll].sort((a, b) => {
      if (a.pinned !== b.pinned) {
        return a.pinned ? -1 : 1;
      }
      return compareByRecencyThenName(a, b);
    });

    return {
      current,
      pinned,
      groups,
      recent,
      discovered,
      allFlatRecent,
    };
  }

  exportJson(): string {
    return JSON.stringify(this.synced, null, 2);
  }

  async importJson(rawJson: string, mode: 'merge' | 'replace'): Promise<ImportSummary> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(rawJson);
    } catch {
      throw new Error('Invalid JSON syntax');
    }

    if (
      !parsed ||
      typeof parsed !== 'object' ||
      (parsed as SyncedStoreData).version !== 1 ||
      !Array.isArray((parsed as SyncedStoreData).groups) ||
      !Array.isArray((parsed as SyncedStoreData).projects)
    ) {
      throw new Error('Invalid project switcher export format (expected version 1)');
    }

    const incoming = parsed as SyncedStoreData;
    this.synced = this.loadSynced();
    const validGroups = incoming.groups.filter(
      (g): g is ProjectGroup =>
        Boolean(g && typeof g.id === 'string' && typeof g.name === 'string' && g.name.trim())
    );
    const validProjects = incoming.projects.filter(
      (p): p is ProjectRecord =>
        Boolean(p && typeof p.storedPath === 'string' && p.storedPath.trim())
    );

    if (mode === 'replace') {
      this.synced = {
        version: 1,
        groups: validGroups.map((g, idx) => ({
          id: g.id,
          name: g.name.trim(),
          order: typeof g.order === 'number' ? g.order : idx,
        })),
        projects: validProjects.map((p) => {
          const storedPath = toStoredPath(p.storedPath, this.homeDir);
          return {
            id: makeProjectId(storedPath),
            storedPath,
            name: p.name?.trim() || inferProjectName(storedPath),
            alias: p.alias?.trim() || undefined,
            kind: p.kind ?? inferProjectKind(storedPath),
            pinned: Boolean(p.pinned),
            groupId: p.groupId || undefined,
            saved: true,
            addedAt: typeof p.addedAt === 'number' ? p.addedAt : Date.now(),
          };
        }),
      };
      await this.saveSynced();
      return {
        groupsAdded: this.synced.groups.length,
        projectsAdded: this.synced.projects.length,
      };
    }

    let groupsAdded = 0;
    let projectsAdded = 0;
    const existingGroupIds = new Set(this.synced.groups.map((g) => g.id));
    for (const g of validGroups) {
      if (!existingGroupIds.has(g.id)) {
        this.synced.groups.push({
          id: g.id,
          name: g.name.trim(),
          order: typeof g.order === 'number' ? g.order : this.synced.groups.length,
        });
        existingGroupIds.add(g.id);
        groupsAdded++;
      }
    }

    const existingProjectIds = new Set(this.synced.projects.map((p) => p.id));
    for (const p of validProjects) {
      const storedPath = toStoredPath(p.storedPath, this.homeDir);
      const id = makeProjectId(storedPath);
      if (!existingProjectIds.has(id)) {
        this.synced.projects.push({
          id,
          storedPath,
          name: p.name?.trim() || inferProjectName(storedPath),
          alias: p.alias?.trim() || undefined,
          kind: p.kind ?? inferProjectKind(storedPath),
          pinned: Boolean(p.pinned),
          groupId: p.groupId && existingGroupIds.has(p.groupId) ? p.groupId : undefined,
          saved: true,
          addedAt: typeof p.addedAt === 'number' ? p.addedAt : Date.now(),
        });
        existingProjectIds.add(id);
        projectsAdded++;
      }
    }

    await this.saveSynced();
    return { groupsAdded, projectsAdded };
  }
}
