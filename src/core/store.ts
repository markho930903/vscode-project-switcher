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

export interface RemovedProjectsBackup {
  saved: ProjectRecord[];
  recent: RecentRecord[];
  previousId?: string;
  addedHiddenDiscoveredIds: string[];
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
      hiddenDiscoveredIds: raw.hiddenDiscoveredIds,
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
    return (await this.saveProjects([rawPathOrUri], opts, now))[0];
  }

  getHiddenDiscoveredCount(): number {
    return this.recent.hiddenDiscoveredIds?.length ?? 0;
  }

  getHiddenDiscoveredEntries(): DiscoveredEntry[] {
    const ids = new Set(this.recent.hiddenDiscoveredIds ?? []);
    const entries: DiscoveredEntry[] = [];
    for (const id of ids) {
      entries.push(
        this.discovered.get(id) ?? {
          id,
          storedPath: id,
          name: inferProjectName(id),
          kind: inferProjectKind(id),
        }
      );
    }
    return entries.sort((a, b) => a.name.localeCompare(b.name));
  }

  async unhideDiscovered(ids: readonly string[]): Promise<number> {
    if (!ids.length) {
      return 0;
    }
    this.recent = this.loadRecent();
    const existing = this.recent.hiddenDiscoveredIds ?? [];
    if (!existing.length) {
      return 0;
    }
    const toRestore = new Set(ids);
    const remaining = existing.filter((id) => !toRestore.has(id));
    const restoredCount = existing.length - remaining.length;
    if (restoredCount > 0) {
      this.recent.hiddenDiscoveredIds = remaining.length > 0 ? remaining : undefined;
      await this.saveRecent();
    }
    return restoredCount;
  }

  async saveProjects(
    paths: readonly string[],
    opts?: { alias?: string; groupId?: string; pinned?: boolean },
    now = Date.now()
  ): Promise<ProjectRecord[]> {
    this.synced = this.loadSynced();
    const byId = new Map(this.synced.projects.map((p) => [p.id, p]));
    const records = paths.map((raw) => {
      const storedPath = toStoredPath(raw, this.homeDir);
      if (!storedPath) throw new Error('Empty project path');
      const id = makeProjectId(storedPath);
      let record = byId.get(id);
      if (!record) {
        record = {
          id, storedPath, name: inferProjectName(storedPath), kind: inferProjectKind(storedPath),
          saved: true, pinned: false, addedAt: now,
        };
        this.synced.projects.push(record);
        byId.set(id, record);
      }
      record.storedPath = storedPath;
      record.saved = true;
      if (opts?.alias !== undefined) record.alias = opts.alias.trim() || undefined;
      if (opts?.groupId !== undefined) record.groupId = opts.groupId || undefined;
      if (opts?.pinned !== undefined) record.pinned = opts.pinned;
      return record;
    });
    if (records.length) {
      await this.saveSynced();
      const hidden = this.recent.hiddenDiscoveredIds;
      if (hidden?.length) {
        const savedIds = new Set(records.map((r) => r.id));
        if (hidden.some((id) => savedIds.has(id))) {
          await this.unhideDiscovered(records.map((r) => r.id));
        }
      }
    }
    return records;
  }

  async updateProjects(
    projects: readonly ResolvedProject[],
    changes: { pinned?: boolean; groupId?: string }
  ): Promise<void> {
    if (!projects.length) return;
    this.synced = this.loadSynced();
    const byId = new Map(this.synced.projects.map((p) => [p.id, p]));
    for (const { id, storedPath, name, kind } of projects) {
      let record = byId.get(id);
      if (!record) {
        record = { id, storedPath, name, kind, saved: true, addedAt: Date.now() };
        this.synced.projects.push(record);
        byId.set(id, record);
      }
      if (changes.pinned !== undefined) record.pinned = changes.pinned;
      if ('groupId' in changes) record.groupId = changes.groupId || undefined;
    }
    await this.saveSynced();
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
    await this.removeProjects([id]);
  }

  async removeProjects(ids: readonly string[]): Promise<void> {
    await this.removeProjectsWithBackup(ids);
  }

  async removeProjectsWithBackup(ids: readonly string[]): Promise<RemovedProjectsBackup> {
    this.reloadFromAdapters();
    const idSet = new Set(ids);
    const removedSaved = this.synced.projects
      .filter((p) => idSet.has(p.id))
      .map((p) => ({ ...p }));
    const removedRecent = this.recent.items
      .filter((r) => idSet.has(r.id))
      .map((r) => ({ ...r }));
    const clearedPreviousId =
      this.recent.previousId && idSet.has(this.recent.previousId)
        ? this.recent.previousId
        : undefined;
    const prevHidden = new Set(this.recent.hiddenDiscoveredIds ?? []);
    const addedHiddenDiscoveredIds: string[] = [];
    for (const id of idSet) {
      if (this.discovered.has(id) && !prevHidden.has(id)) {
        addedHiddenDiscoveredIds.push(id);
      }
    }

    await this.removeRecords(idSet, true);
    return {
      saved: removedSaved,
      recent: removedRecent,
      previousId: clearedPreviousId,
      addedHiddenDiscoveredIds,
    };
  }

  async restoreRemovedProjects(backup: RemovedProjectsBackup): Promise<number> {
    this.reloadFromAdapters();
    const restoredIds = new Set<string>();

    let syncedChanged = false;
    if (backup.saved.length > 0) {
      const existingSaved = new Set(this.synced.projects.map((p) => p.id));
      const validGroupIds = new Set(this.synced.groups.map((g) => g.id));
      for (const record of backup.saved) {
        if (!existingSaved.has(record.id)) {
          this.synced.projects.push({
            ...record,
            groupId: record.groupId && validGroupIds.has(record.groupId) ? record.groupId : undefined,
          });
          existingSaved.add(record.id);
          restoredIds.add(record.id);
          syncedChanged = true;
        }
      }
    }

    let recentChanged = false;
    if (backup.recent.length > 0) {
      const existingRecent = new Set(this.recent.items.map((r) => r.id));
      const toAdd: RecentRecord[] = [];
      for (const item of backup.recent) {
        if (!existingRecent.has(item.id)) {
          toAdd.push({ ...item });
          existingRecent.add(item.id);
          restoredIds.add(item.id);
        }
      }
      if (toAdd.length > 0) {
        this.recent.items = [...this.recent.items, ...toAdd]
          .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)
          .slice(0, this.maxRecentItems);
        recentChanged = true;
      }
    }

    if (backup.previousId && !this.recent.previousId) {
      this.recent.previousId = backup.previousId;
      recentChanged = true;
    }

    if (backup.addedHiddenDiscoveredIds.length > 0 && this.recent.hiddenDiscoveredIds?.length) {
      const toUnhide = new Set(backup.addedHiddenDiscoveredIds);
      const nextHidden = this.recent.hiddenDiscoveredIds.filter((id) => !toUnhide.has(id));
      if (nextHidden.length !== this.recent.hiddenDiscoveredIds.length) {
        this.recent.hiddenDiscoveredIds = nextHidden.length > 0 ? nextHidden : undefined;
        for (const id of backup.addedHiddenDiscoveredIds) {
          restoredIds.add(id);
        }
        recentChanged = true;
      }
    }

    await Promise.all([syncedChanged && this.saveSynced(), recentChanged && this.saveRecent()]);
    return restoredIds.size;
  }

  private async removeRecords(ids: Set<string>, hideDiscovered: boolean): Promise<void> {
    // Issue both updates before yielding to another command.
    const saved = this.synced.projects;
    const recent = this.recent.items;
    this.synced.projects = saved.filter((p) => !ids.has(p.id));
    this.recent.items = recent.filter((r) => !ids.has(r.id));
    let recentChanged = this.recent.items.length !== recent.length;
    if (this.recent.previousId && ids.has(this.recent.previousId)) {
      this.recent.previousId = undefined;
      recentChanged = true;
    }
    if (hideDiscovered) {
      const hidden = new Set(this.recent.hiddenDiscoveredIds);
      for (const id of ids) {
        if (this.discovered.has(id)) hidden.add(id);
      }
      if (hidden.size !== (this.recent.hiddenDiscoveredIds?.length ?? 0)) {
        this.recent.hiddenDiscoveredIds = [...hidden];
        recentChanged = true;
      }
    }
    await Promise.all([
      this.synced.projects.length !== saved.length && this.saveSynced(),
      recentChanged && this.saveRecent(),
    ]);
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

    const beforeSaved = new Map(this.synced.projects.map((p) => [p.id, p]));
    const beforeRecent = new Map(this.recent.items.map((p) => [p.id, p]));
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
    const entries = localById.entries();
    const checkNext = async () => {
      for (const [id, resolvedPath] of entries) {
        if (!(await existsCheck(resolvedPath))) missingIds.add(id);
      }
    };
    await Promise.all(Array.from({ length: Math.min(8, localById.size) }, checkNext));
    if (missingIds.size) {
      // A project can be saved or reopened in another window during the filesystem checks.
      this.reloadFromAdapters();
      for (const project of this.synced.projects) {
        if (missingIds.has(project.id) &&
            JSON.stringify(beforeSaved.get(project.id)) !== JSON.stringify(project)) {
          missingIds.delete(project.id);
        }
      }
      for (const item of this.recent.items) {
        if (beforeRecent.get(item.id)?.lastOpenedAt !== item.lastOpenedAt) missingIds.delete(item.id);
      }
      await this.removeRecords(missingIds, false);
      for (const id of missingIds) this.discovered.delete(id);
    }
    return missingIds.size;
  }

  getPreviousProject(currentPrimaryRawPath?: string, snapshot?: ProjectSnapshot): ResolvedProject | undefined {
    const currentId = currentPrimaryRawPath
      ? makeProjectId(toStoredPath(currentPrimaryRawPath, this.homeDir))
      : undefined;

    const all = (snapshot ?? this.getSnapshot([])).allFlatRecent;
    if (this.recent.previousId && this.recent.previousId !== currentId) {
      const prev = all.find((p) => p.id === this.recent.previousId);
      if (prev) {
        return prev;
      }
    }

    const latest = this.recent.items.find((p) => p.id !== currentId);
    return latest && all.find((p) => p.id === latest.id);
  }

  getPrimaryProject(entries: ActiveEntry[]): ResolvedProject | undefined {
    const entry = entries.find((e) => e.isPrimary) ?? entries[0];
    if (!entry) return undefined;
    const storedPath = toStoredPath(entry.rawPathOrUri, this.homeDir);
    if (!storedPath) return undefined;
    const id = makeProjectId(storedPath);
    const saved = this.synced.projects.find((p) => p.id === id);
    const recent = this.recent.items.find((p) => p.id === id);
    const group = saved?.groupId ? this.synced.groups.find((g) => g.id === saved.groupId) : undefined;
    return this.resolveProject(id, saved, recent, { storedPath, isPrimary: entry.isPrimary }, group);
  }

  private resolveProject(
    id: string,
    saved: ProjectRecord | undefined,
    recent: RecentRecord | undefined,
    active: { storedPath: string; isPrimary: boolean } | undefined,
    group: ProjectGroup | undefined
  ): ResolvedProject {
    const disc = this.discovered.get(id);
    const storedPath =
      saved?.storedPath ?? recent?.storedPath ?? disc?.storedPath ?? active?.storedPath ?? id;
    const name = saved?.name ?? recent?.name ?? disc?.name ?? inferProjectName(storedPath);
    const alias = saved?.alias;
    const kind = saved?.kind ?? recent?.kind ?? disc?.kind ?? inferProjectKind(storedPath);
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
      groupId: group?.id,
      groupName: group?.name,
      saved: Boolean(saved),
      addedAt: saved?.addedAt,
      lastOpenedAt: recent?.lastOpenedAt,
      source,
      isCurrent: Boolean(active?.isPrimary),
      isAttached: Boolean(active && !active.isPrimary),
    };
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

    const resolveId = (id: string) => {
      const saved = savedMap.get(id);
      return this.resolveProject(id, saved, recentMap.get(id), activeById.get(id),
        saved?.groupId ? groupMap.get(saved.groupId) : undefined);
    };

    const current: ResolvedProject[] = activeIdsOrdered
      .map((id) => resolveId(id))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));

    // Union of all non-ephemeral known projects (saved, recent, discovered)
    const allIds = new Set<string>();
    for (const id of savedMap.keys()) allIds.add(id);
    for (const id of recentMap.keys()) allIds.add(id);
    const hidden = new Set(this.recent.hiddenDiscoveredIds);
    for (const id of this.discovered.keys()) {
      if (!hidden.has(id)) allIds.add(id);
    }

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

    const pinned: ResolvedProject[] = [];
    const discovered: ResolvedProject[] = [];

    const buckets = new Map<string, ResolvedProject[]>();
    const recent: ResolvedProject[] = [];
    for (const project of resolvedAll) {
      if (project.pinned) {
        pinned.push(project);
      } else if (project.groupId) {
        const bucket = buckets.get(project.groupId) ?? [];
        bucket.push(project);
        buckets.set(project.groupId, bucket);
      } else if (project.lastOpenedAt !== undefined || project.saved) {
        if (!activeById.has(project.id)) {
          recent.push(project);
        }
      } else {
        discovered.push(project);
      }
    }
    const groups: GroupedSection[] = this.getGroups().map((group) => ({
      group,
      projects: (buckets.get(group.id) ?? []).sort(compareByRecencyThenName),
    }));
    recent.sort(compareByRecencyThenName);
    pinned.sort(compareByRecencyThenName);
    discovered.sort((a, b) => a.displayName.localeCompare(b.displayName));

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

    if (Array.isArray(parsed)) {
      return this.importProjectManagerArray(parsed, mode);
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
    const base = mode === 'replace' ? DEFAULT_SYNCED : this.synced;
    const groups = new Map(base.groups.map((g) => [g.id, g]));
    const projects = new Map(base.projects.map((p) => [p.id, p]));
    const seenGroups = new Set<string>();
    const seenProjects = new Set<string>();

    // Build the entire candidate separately so a malformed row cannot partially replace the library.
    for (const [index, group] of incoming.groups.entries()) {
      if (!group || typeof group.id !== 'string' || !group.id.trim() ||
          typeof group.name !== 'string' || !group.name.trim() ||
          (group.order !== undefined && !Number.isFinite(group.order)) ||
          seenGroups.has(group.id)) {
        throw new Error(`Invalid or duplicate group at groups[${index}]`);
      }
      seenGroups.add(group.id);
      if (!groups.has(group.id)) {
        groups.set(group.id, { id: group.id, name: group.name.trim(), order: group.order ?? groups.size });
      }
    }

    for (const [index, project] of incoming.projects.entries()) {
      const invalid = () => new Error(`Invalid or duplicate project at projects[${index}]`);
      if (!project || typeof project.storedPath !== 'string' || !project.storedPath.trim() ||
          (project.name !== undefined && typeof project.name !== 'string') ||
          (project.alias !== undefined && typeof project.alias !== 'string') ||
          (project.pinned !== undefined && typeof project.pinned !== 'boolean') ||
          (project.addedAt !== undefined && !Number.isFinite(project.addedAt)) ||
          (project.groupId !== undefined && !groups.has(project.groupId))) {
        throw invalid();
      }
      const storedPath = toStoredPath(project.storedPath, this.homeDir);
      const id = makeProjectId(storedPath);
      const kind = inferProjectKind(storedPath);
      if (!id || seenProjects.has(id) || (project.kind !== undefined && project.kind !== kind)) {
        throw invalid();
      }
      seenProjects.add(id);
      if (!projects.has(id)) {
        projects.set(id, {
          id, storedPath, kind, saved: true,
          name: project.name?.trim() || inferProjectName(storedPath),
          alias: project.alias?.trim() || undefined,
          pinned: Boolean(project.pinned),
          groupId: project.groupId,
          addedAt: project.addedAt ?? Date.now(),
        });
      }
    }
    this.synced = { version: 1, groups: [...groups.values()], projects: [...projects.values()] };
    await this.saveSynced();
    return {
      groupsAdded: groups.size - base.groups.length,
      projectsAdded: projects.size - base.projects.length,
    };
  }

  private async importProjectManagerArray(
    incoming: unknown[],
    mode: 'merge' | 'replace'
  ): Promise<ImportSummary> {
    interface ProjectManagerEntry {
      name?: string;
      rootPath: string;
      tags?: string[];
      group?: string;
      enabled?: boolean;
    }

    const validated: ProjectManagerEntry[] = [];
    for (const [index, raw] of incoming.entries()) {
      const invalid = () => new Error(`Invalid Project Manager entry at [${index}]`);
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        throw invalid();
      }
      const entry = raw as Record<string, unknown>;
      if (typeof entry.rootPath !== 'string' || !entry.rootPath.trim()) {
        throw invalid();
      }
      if (entry.name !== undefined && typeof entry.name !== 'string') {
        throw invalid();
      }
      if (entry.enabled !== undefined && typeof entry.enabled !== 'boolean') {
        throw invalid();
      }
      if (entry.group !== undefined && typeof entry.group !== 'string') {
        throw invalid();
      }
      if (
        entry.tags !== undefined &&
        (!Array.isArray(entry.tags) || entry.tags.some((t) => typeof t !== 'string'))
      ) {
        throw invalid();
      }
      validated.push({
        name: entry.name,
        rootPath: entry.rootPath,
        tags: entry.tags,
        group: entry.group,
        enabled: entry.enabled,
      });
    }

    this.synced = this.loadSynced();
    const base = mode === 'replace' ? DEFAULT_SYNCED : this.synced;
    const groups = new Map(base.groups.map((g) => [g.id, g]));
    const groupsByLowerName = new Map<string, ProjectGroup>();
    for (const group of groups.values()) {
      groupsByLowerName.set(group.name.toLowerCase(), group);
    }
    const projects = new Map(base.projects.map((p) => [p.id, p]));
    const seenProjects = new Set<string>();
    const now = Date.now();

    const resolveOrCreateGroup = (rawName: string): string => {
      const name = rawName.trim();
      const existing = groupsByLowerName.get(name.toLowerCase());
      if (existing) {
        return existing.id;
      }
      const slug = name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '_')
        .replace(/^_+|_+$/g, '')
        .slice(0, 24);
      let id = `grp_import_${slug || groups.size}`;
      let suffix = 1;
      while (groups.has(id)) {
        id = `grp_import_${slug || 'g'}_${suffix++}`;
      }
      const created: ProjectGroup = { id, name, order: groups.size };
      groups.set(id, created);
      groupsByLowerName.set(name.toLowerCase(), created);
      return id;
    };

    for (const entry of validated) {
      if (entry.enabled === false) {
        continue;
      }
      const storedPath = toStoredPath(entry.rootPath, this.homeDir);
      const id = makeProjectId(storedPath);
      if (!id || seenProjects.has(id)) {
        continue;
      }
      seenProjects.add(id);

      const groupLabel =
        entry.group?.trim() ||
        entry.tags?.map((t) => t.trim()).find(Boolean);
      const groupId = groupLabel ? resolveOrCreateGroup(groupLabel) : undefined;
      const inferredName = inferProjectName(storedPath);
      const trimmedName = entry.name?.trim();
      const alias = trimmedName && trimmedName !== inferredName ? trimmedName : undefined;

      if (!projects.has(id)) {
        projects.set(id, {
          id,
          storedPath,
          name: inferredName,
          alias,
          kind: inferProjectKind(storedPath),
          saved: true,
          pinned: false,
          groupId,
          addedAt: now,
        });
      }
    }

    this.synced = { version: 1, groups: [...groups.values()], projects: [...projects.values()] };
    await this.saveSynced();
    return {
      groupsAdded: groups.size - base.groups.length,
      projectsAdded: projects.size - base.projects.length,
    };
  }
}
