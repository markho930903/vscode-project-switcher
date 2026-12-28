import type { ProjectGroup, ProjectKind, ProjectSnapshot, ProjectSource, ResolvedProject } from './types.js';

export type SwitcherMode = 'currentWindow' | 'newWindow';

export type SwitcherScope =
  | 'all'
  | 'current'
  | 'pinned'
  | 'recent'
  | 'discovered'
  | 'ungrouped'
  | `group:${string}`;

export type SwitcherSort = 'recent' | 'name';

export interface ProjectAvatar {
  initials: string;
  gradientFrom: string;
  gradientTo: string;
}

export interface PanelProjectItem {
  id: string;
  name: string;
  displayName: string;
  alias?: string;
  shortPath: string;
  resolvedPath: string;
  kind: ProjectKind;
  pinned: boolean;
  groupId?: string;
  groupName?: string;
  source: ProjectSource;
  isCurrent: boolean;
  isAttached: boolean;
  lastOpenedAt?: number;
  addedAt?: number;
  branch?: string;
  missing?: boolean;
  avatar: ProjectAvatar;
}

export interface PanelGroupSummary {
  id: string;
  name: string;
  count: number;
}

export interface PanelSection {
  id: string;
  kind: 'current' | 'pinned' | 'group' | 'recent' | 'discovered';
  label: string;
  groupId?: string;
  projectIds: string[];
}

export interface PanelCounts {
  all: number;
  current: number;
  pinned: number;
  recent: number;
  discovered: number;
  ungrouped: number;
}

export interface PanelState {
  mode: SwitcherMode;
  platform: NodeJS.Platform;
  currentProjectId?: string;
  defaultFocusProjectId?: string;
  counts: PanelCounts;
  groups: PanelGroupSummary[];
  projects: PanelProjectItem[];
  sections: PanelSection[];
  showGitBranch: boolean;
  hiddenDiscoveredCount: number;
  scanRootsCount: number;
  missingCount: number;
}

export type HighlightRange = [number, number];

export interface RelativeTimeToken {
  kind: 'justNow' | 'minutes' | 'hours' | 'days';
  value: number;
}

export function getRelativeTimeToken(
  timestamp: number | undefined,
  now = Date.now()
): RelativeTimeToken | undefined {
  if (!timestamp) {
    return undefined;
  }
  const diffSec = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSec < 60) {
    return { kind: 'justNow', value: 0 };
  }
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) {
    return { kind: 'minutes', value: mins };
  }
  const hours = Math.floor(mins / 60);
  if (hours < 24) {
    return { kind: 'hours', value: hours };
  }
  return { kind: 'days', value: Math.floor(hours / 24) };
}

export interface FilteredProjectMatch {
  project: PanelProjectItem;
  score: number;
  nameRanges: HighlightRange[];
  pathRanges: HighlightRange[];
}

export interface SectionLabels {
  current: string;
  pinned: string;
  recent: string;
  discovered: string;
}

export interface BuildPanelStateOptions {
  mode: SwitcherMode;
  platform: NodeJS.Platform;
  showGitBranch: boolean;
  previousProjectId?: string;
  hiddenDiscoveredCount?: number;
  scanRootsCount?: number;
  missingProjectIds?: ReadonlySet<string>;
}

const IDEA_AVATAR_GRADIENTS: readonly [string, string][] = [
  ['#3574F0', '#5E4CE6'],
  ['#E66D40', '#D94862'],
  ['#26A67B', '#1B8A99'],
  ['#DE9A26', '#D96B27'],
  ['#8A5CF5', '#C24BA8'],
  ['#2D9CDB', '#356AE6'],
  ['#E0527A', '#B53D96'],
  ['#3FA656', '#1E8A7A'],
  ['#5B7699', '#3D5578'],
];

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function splitCamelAndSeparators(input: string): string[] {
  const spaced = input
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2');
  return spaced
    .split(/[-_./\\\s]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Generates an IntelliJ IDEA New UI-style 2-character monogram avatar and deterministic gradient.
 */
export function computeProjectAvatar(seedKey: string, displayName: string): ProjectAvatar {
  const trimmed = displayName.trim();
  const tokens = splitCamelAndSeparators(trimmed);

  let initials = 'PR';
  if (tokens.length >= 2) {
    const first = Array.from(tokens[0])[0] ?? '';
    const second = Array.from(tokens[1])[0] ?? '';
    const combined = `${first}${second}`.toUpperCase();
    if (combined) {
      initials = combined;
    }
  } else if (trimmed.length > 0) {
    const chars = Array.from(trimmed.replace(/\s+/g, ''));
    initials = chars.slice(0, 2).join('').toUpperCase() || 'PR';
  }

  const paletteIndex = hashSeed(seedKey || trimmed || 'project') % IDEA_AVATAR_GRADIENTS.length;
  const [gradientFrom, gradientTo] = IDEA_AVATAR_GRADIENTS[paletteIndex];
  return { initials, gradientFrom, gradientTo };
}

export function mergeRanges(ranges: HighlightRange[]): HighlightRange[] {
  if (ranges.length <= 1) {
    return ranges;
  }
  const sorted = [...ranges].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: HighlightRange[] = [sorted[0]];
  for (let i = 1; i < sorted.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = sorted[i];
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push([curr[0], curr[1]]);
    }
  }
  return merged;
}

function isWordBoundary(text: string, index: number): boolean {
  if (index === 0) {
    return true;
  }
  const prev = text[index - 1];
  const curr = text[index];
  if (/[-_./\\\s]/.test(prev)) {
    return true;
  }
  return /[a-z0-9]/.test(prev) && /[A-Z]/.test(curr);
}

/**
 * Matches a single lowercase query token against `text`, returning a relevance score and highlight ranges.
 * Prefers exact prefix > word-boundary substring > substring > acronym/subsequence.
 */
export function matchText(
  text: string,
  token: string
): { score: number; ranges: HighlightRange[] } | undefined {
  if (!token) {
    return { score: 0, ranges: [] };
  }
  if (!text) {
    return undefined;
  }

  const lowerText = text.toLowerCase();
  const lowerToken = token.toLowerCase();

  const exactIdx = lowerText.indexOf(lowerToken);
  if (exactIdx !== -1) {
    let score = 120;
    if (exactIdx === 0) {
      score = 260;
      if (lowerText.length === lowerToken.length) {
        score = 320;
      }
    } else if (isWordBoundary(text, exactIdx)) {
      score = 200;
    }
    score -= Math.min(exactIdx, 40) * 0.5;
    return {
      score,
      ranges: [[exactIdx, exactIdx + lowerToken.length]],
    };
  }

  // Subsequence / acronym match (e.g. "vps" -> "vscode-project-switcher")
  if (lowerToken.length < 2) {
    return undefined;
  }

  const ranges: HighlightRange[] = [];
  let ti = 0;
  let score = 40;
  let prevMatchIdx = -2;

  for (let i = 0; i < lowerText.length && ti < lowerToken.length; i++) {
    if (lowerText[i] === lowerToken[ti]) {
      if (isWordBoundary(text, i)) {
        score += 24;
      } else if (i === prevMatchIdx + 1) {
        score += 14;
      } else {
        score += 3;
      }
      if (i === 0) {
        score += 16;
      }
      ranges.push([i, i + 1]);
      prevMatchIdx = i;
      ti++;
    }
  }

  if (ti !== lowerToken.length) {
    return undefined;
  }

  const span = prevMatchIdx - ranges[0][0] + 1;
  score -= Math.min(span - lowerToken.length, 40) * 0.4;
  return {
    score: Math.max(10, score),
    ranges: mergeRanges(ranges),
  };
}

export type ScopeMatchTarget = Pick<
  PanelProjectItem,
  'isCurrent' | 'isAttached' | 'pinned' | 'lastOpenedAt' | 'source' | 'groupId'
>;

export function matchesScope(project: ScopeMatchTarget, scope: SwitcherScope): boolean {
  if (scope === 'all') {
    return true;
  }
  if (scope === 'current') {
    return project.isCurrent || project.isAttached;
  }
  if (scope === 'pinned') {
    return project.pinned;
  }
  if (scope === 'recent') {
    return project.lastOpenedAt !== undefined || project.source === 'saved';
  }
  if (scope === 'discovered') {
    return project.source === 'discovered';
  }
  if (scope === 'ungrouped') {
    return !project.groupId;
  }
  if (scope.startsWith('group:')) {
    const groupId = scope.slice('group:'.length);
    return project.groupId === groupId;
  }
  return true;
}

function recencyTimestamp(project: PanelProjectItem): number {
  return Math.max(project.lastOpenedAt ?? 0, project.addedAt ?? 0);
}

/**
 * Filters projects by scope and multi-token query, ranking by match quality then sort preference.
 */
export function filterAndRankProjects(
  projects: readonly PanelProjectItem[],
  query: string,
  scope: SwitcherScope,
  sort: SwitcherSort
): FilteredProjectMatch[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);

  const hasQuery = tokens.length > 0;
  const matches: FilteredProjectMatch[] = [];

  for (const project of projects) {
    if (!matchesScope(project, scope)) {
      continue;
    }

    if (!hasQuery) {
      matches.push({
        project,
        score: 0,
        nameRanges: [],
        pathRanges: [],
      });
      continue;
    }

    let totalScore = 0;
    const nameRanges: HighlightRange[] = [];
    const pathRanges: HighlightRange[] = [];
    let allTokensMatched = true;

    for (const token of tokens) {
      const displayMatch = matchText(project.displayName, token);
      const rawNameMatch =
        project.alias && project.name !== project.displayName
          ? matchText(project.name, token)
          : undefined;
      const pathMatch = matchText(project.shortPath, token);
      const groupMatch = project.groupName ? matchText(project.groupName, token) : undefined;
      const branchMatch = project.branch ? matchText(project.branch, token) : undefined;

      const bestScore = Math.max(
        displayMatch ? displayMatch.score * 1.4 : -1,
        rawNameMatch ? rawNameMatch.score * 1.1 : -1,
        branchMatch ? branchMatch.score * 0.95 : -1,
        groupMatch ? groupMatch.score * 0.9 : -1,
        pathMatch ? pathMatch.score * 0.8 : -1
      );

      if (bestScore < 0) {
        allTokensMatched = false;
        break;
      }

      totalScore += bestScore;
      if (displayMatch) {
        nameRanges.push(...displayMatch.ranges);
      }
      if (pathMatch) {
        pathRanges.push(...pathMatch.ranges);
      }
    }

    if (!allTokensMatched) {
      continue;
    }

    if (project.isCurrent) {
      totalScore += 8;
    } else if (project.pinned) {
      totalScore += 5;
    }

    matches.push({
      project,
      score: totalScore,
      nameRanges: mergeRanges(nameRanges),
      pathRanges: mergeRanges(pathRanges),
    });
  }

  matches.sort((a, b) => {
    if (hasQuery && Math.abs(b.score - a.score) > 0.001) {
      return b.score - a.score;
    }

    if (!hasQuery && sort === 'recent') {
      if (a.project.pinned !== b.project.pinned) {
        return a.project.pinned ? -1 : 1;
      }
      const timeDiff = recencyTimestamp(b.project) - recencyTimestamp(a.project);
      if (timeDiff !== 0) {
        return timeDiff;
      }
    }

    if (sort === 'name') {
      const nameCmp = a.project.displayName.localeCompare(b.project.displayName);
      if (nameCmp !== 0) {
        return nameCmp;
      }
    }

    const fallbackTimeDiff = recencyTimestamp(b.project) - recencyTimestamp(a.project);
    if (fallbackTimeDiff !== 0) {
      return fallbackTimeDiff;
    }
    return a.project.displayName.localeCompare(b.project.displayName);
  });

  return matches;
}

function toPanelProjectItem(
  project: ResolvedProject,
  branchByProjectId: ReadonlyMap<string, string>,
  showGitBranch: boolean,
  missingProjectIds?: ReadonlySet<string>
): PanelProjectItem {
  return {
    id: project.id,
    name: project.name,
    displayName: project.displayName,
    alias: project.alias,
    shortPath: project.shortPath,
    resolvedPath: project.resolvedPath,
    kind: project.kind,
    pinned: project.pinned,
    groupId: project.groupId,
    groupName: project.groupName,
    source: project.source,
    isCurrent: project.isCurrent,
    isAttached: project.isAttached,
    lastOpenedAt: project.lastOpenedAt,
    addedAt: project.addedAt,
    branch: showGitBranch ? branchByProjectId.get(project.id) : undefined,
    missing: Boolean(missingProjectIds?.has(project.id)),
    avatar: computeProjectAvatar(project.id, project.displayName),
  };
}

/**
 * Merges active/current projects and flat recent/saved/discovered projects deduplicated by ID.
 */
export function collectSnapshotProjects(snapshot: ProjectSnapshot): ResolvedProject[] {
  const ordered = new Map<string, ResolvedProject>();
  for (const p of snapshot.current) {
    ordered.set(p.id, p);
  }
  for (const p of snapshot.allFlatRecent) {
    if (!ordered.has(p.id)) {
      ordered.set(p.id, p);
    }
  }
  return Array.from(ordered.values());
}

/**
 * Builds the serializable IDEA-style switcher panel state from a ProjectStore snapshot.
 */
export function buildPanelState(
  snapshot: ProjectSnapshot,
  groups: readonly ProjectGroup[],
  branchByProjectId: ReadonlyMap<string, string>,
  sectionLabels: SectionLabels,
  options: BuildPanelStateOptions
): PanelState {
  const projects = collectSnapshotProjects(snapshot).map((p) =>
    toPanelProjectItem(p, branchByProjectId, options.showGitBranch, options.missingProjectIds)
  );
  const projectIds = new Set(projects.map((p) => p.id));

  const currentIds = new Set(snapshot.current.map((p) => p.id));
  const sections: PanelSection[] = [];
  if (snapshot.current.length > 0) {
    sections.push({
      id: 'section:current',
      kind: 'current',
      label: sectionLabels.current,
      projectIds: snapshot.current.map((p) => p.id),
    });
  }
  if (snapshot.pinned.length > 0) {
    sections.push({
      id: 'section:pinned',
      kind: 'pinned',
      label: sectionLabels.pinned,
      projectIds: snapshot.pinned.map((p) => p.id),
    });
  }
  for (const g of snapshot.groups) {
    if (g.projects.length > 0) {
      sections.push({
        id: `section:group:${g.group.id}`,
        kind: 'group',
        label: g.group.name,
        groupId: g.group.id,
        projectIds: g.projects.map((p) => p.id),
      });
    }
  }
  const recentProjects = snapshot.recent.filter((p) => !currentIds.has(p.id));
  if (recentProjects.length > 0) {
    sections.push({
      id: 'section:recent',
      kind: 'recent',
      label: sectionLabels.recent,
      projectIds: recentProjects.map((p) => p.id),
    });
  }
  if (snapshot.discovered.length > 0) {
    sections.push({
      id: 'section:discovered',
      kind: 'discovered',
      label: sectionLabels.discovered,
      projectIds: snapshot.discovered.map((p) => p.id),
    });
  }

  const groupCounts = new Map<string, number>();
  for (const project of projects) {
    if (project.groupId) {
      groupCounts.set(project.groupId, (groupCounts.get(project.groupId) ?? 0) + 1);
    }
  }
  const groupSummaries: PanelGroupSummary[] = groups.map((group) => ({
    id: group.id,
    name: group.name,
    count: groupCounts.get(group.id) ?? 0,
  }));

  const counts: PanelCounts = {
    all: projects.length,
    current: projects.filter((p) => matchesScope(p, 'current')).length,
    pinned: projects.filter((p) => matchesScope(p, 'pinned')).length,
    recent: projects.filter((p) => matchesScope(p, 'recent')).length,
    discovered: projects.filter((p) => matchesScope(p, 'discovered')).length,
    ungrouped: projects.filter((p) => matchesScope(p, 'ungrouped')).length,
  };

  const currentProjectId = snapshot.current.find((p) => p.isCurrent)?.id ?? snapshot.current[0]?.id;

  let defaultFocusProjectId: string | undefined;
  if (
    options.previousProjectId &&
    options.previousProjectId !== currentProjectId &&
    projectIds.has(options.previousProjectId)
  ) {
    defaultFocusProjectId = options.previousProjectId;
  } else {
    defaultFocusProjectId =
      projects.find((p) => !p.isCurrent)?.id ?? projects[0]?.id;
  }

  return {
    mode: options.mode,
    platform: options.platform,
    currentProjectId,
    defaultFocusProjectId,
    counts,
    groups: groupSummaries,
    projects,
    sections,
    showGitBranch: options.showGitBranch,
    hiddenDiscoveredCount: options.hiddenDiscoveredCount ?? 0,
    scanRootsCount: options.scanRootsCount ?? 0,
    missingCount: projects.filter((p) => p.missing).length,
  };
}
