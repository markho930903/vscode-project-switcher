export type ProjectKind = 'folder' | 'workspace' | 'remote';

export type ProjectSource = 'saved' | 'recent' | 'discovered';

export interface ProjectRecord {
  id: string;
  storedPath: string;
  name: string;
  alias?: string;
  kind: ProjectKind;
  pinned?: boolean;
  groupId?: string;
  saved?: boolean;
  addedAt: number;
}

export interface RecentRecord {
  id: string;
  storedPath: string;
  name: string;
  kind: ProjectKind;
  lastOpenedAt: number;
}

export interface DiscoveredEntry {
  id: string;
  storedPath: string;
  name: string;
  kind: ProjectKind;
}

export interface ProjectGroup {
  id: string;
  name: string;
  order: number;
}

export interface SyncedStoreData {
  version: 1;
  groups: ProjectGroup[];
  projects: ProjectRecord[];
}

export interface RecentStoreData {
  version: 1;
  items: RecentRecord[];
  previousId?: string;
  hiddenDiscoveredIds?: string[];
}

export interface ResolvedProject {
  id: string;
  storedPath: string;
  resolvedPath: string;
  shortPath: string;
  name: string;
  displayName: string;
  alias?: string;
  kind: ProjectKind;
  pinned: boolean;
  groupId?: string;
  groupName?: string;
  saved: boolean;
  addedAt?: number;
  lastOpenedAt?: number;
  source: ProjectSource;
  isCurrent: boolean;
  isAttached: boolean;
}

export type FocusIntentAction = 'switch' | 'newWindow' | 'attach' | 'add';

export interface FocusIntent {
  projectId: string;
  storedPath: string;
  action: FocusIntentAction;
  timestamp: number;
}

export interface GroupedSection {
  group: ProjectGroup;
  projects: ResolvedProject[];
}

export interface ProjectSnapshot {
  current: ResolvedProject[];
  pinned: ResolvedProject[];
  groups: GroupedSection[];
  recent: ResolvedProject[];
  discovered: ResolvedProject[];
  allFlatRecent: ResolvedProject[];
}

export interface ActiveEntry {
  rawPathOrUri: string;
  isPrimary: boolean;
}

export interface StateAdapter {
  get<T>(key: string, defaultValue: T): T;
  update(key: string, value: unknown): PromiseLike<void> | void;
}
