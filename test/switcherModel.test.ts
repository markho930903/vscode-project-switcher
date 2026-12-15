import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPanelState,
  computeProjectAvatar,
  filterAndRankProjects,
  getRelativeTimeToken,
  matchText,
  type PanelProjectItem,
} from '../src/core/switcherModel.js';
import type { ProjectGroup, ProjectSnapshot, ResolvedProject } from '../src/core/types.js';

function makeResolved(overrides: Partial<ResolvedProject> & { id: string; name: string }): ResolvedProject {
  const displayName = overrides.alias || overrides.name;
  return {
    id: overrides.id,
    storedPath: overrides.storedPath ?? `~/Projects/${overrides.name}`,
    resolvedPath: overrides.resolvedPath ?? `/Users/dev/Projects/${overrides.name}`,
    shortPath: overrides.shortPath ?? `~/Projects/${overrides.name}`,
    name: overrides.name,
    displayName,
    alias: overrides.alias,
    kind: overrides.kind ?? 'folder',
    pinned: overrides.pinned ?? false,
    groupId: overrides.groupId,
    groupName: overrides.groupName,
    saved: overrides.saved ?? true,
    addedAt: overrides.addedAt ?? 1000,
    lastOpenedAt: overrides.lastOpenedAt,
    source: overrides.source ?? 'saved',
    isCurrent: overrides.isCurrent ?? false,
    isAttached: overrides.isAttached ?? false,
  };
}

function makePanelItem(overrides: Partial<PanelProjectItem> & { id: string; name: string }): PanelProjectItem {
  const displayName = overrides.alias || overrides.name;
  return {
    id: overrides.id,
    name: overrides.name,
    displayName,
    alias: overrides.alias,
    shortPath: overrides.shortPath ?? `~/Projects/${overrides.name}`,
    resolvedPath: overrides.resolvedPath ?? `/Users/dev/Projects/${overrides.name}`,
    kind: overrides.kind ?? 'folder',
    pinned: overrides.pinned ?? false,
    groupId: overrides.groupId,
    groupName: overrides.groupName,
    source: overrides.source ?? 'saved',
    isCurrent: overrides.isCurrent ?? false,
    isAttached: overrides.isAttached ?? false,
    lastOpenedAt: overrides.lastOpenedAt,
    addedAt: overrides.addedAt ?? 1000,
    branch: overrides.branch,
    avatar: computeProjectAvatar(overrides.id, displayName),
  };
}

describe('switcherModel', () => {
  it('computes IDEA monogram initials for kebab, snake, camel, single-word, and CJK names', () => {
    assert.equal(computeProjectAvatar('1', 'vscode-project-switcher').initials, 'VP');
    assert.equal(computeProjectAvatar('2', 'api_gateway').initials, 'AG');
    assert.equal(computeProjectAvatar('3', 'myApp').initials, 'MA');
    assert.equal(computeProjectAvatar('4', 'redis').initials, 'RE');
    assert.equal(computeProjectAvatar('5', '订单中心').initials, '订单');
    assert.equal(computeProjectAvatar('6', '   ').initials, 'PR');

    const a1 = computeProjectAvatar('~/Projects/alpha', 'alpha');
    const a2 = computeProjectAvatar('~/Projects/alpha', 'alpha');
    assert.deepEqual(a1, a2);
  });

  it('matches exact prefix, word-boundary, and acronym subsequences with highlight ranges', () => {
    const exact = matchText('vscode-project-switcher', 'vscode');
    assert.ok(exact);
    assert.deepEqual(exact.ranges, [[0, 6]]);

    const acronym = matchText('vscode-project-switcher', 'vps');
    assert.ok(acronym);
    assert.ok(acronym.ranges.length > 0);
    assert.ok(exact.score > acronym.score);

    assert.equal(matchText('redis', 'xyz'), undefined);
  });

  it('filters by multi-token queries across name, branch, group, and path, and supports scope + sort', () => {
    const projects: PanelProjectItem[] = [
      makePanelItem({
        id: '1',
        name: 'vscode-project-switcher',
        branch: 'feat/idea-panel',
        groupId: 'g-tools',
        groupName: 'Tools',
        pinned: true,
        lastOpenedAt: 5000,
      }),
      makePanelItem({
        id: '2',
        name: 'billing-service',
        branch: 'main',
        groupId: 'g-work',
        groupName: 'Work',
        lastOpenedAt: 9000,
      }),
      makePanelItem({
        id: '3',
        name: 'alpha-cli',
        source: 'discovered',
        lastOpenedAt: undefined,
        addedAt: undefined,
      }),
    ];

    const multiToken = filterAndRankProjects(projects, 'vps idea-panel', 'all', 'recent');
    assert.equal(multiToken.length, 1);
    assert.equal(multiToken[0].project.id, '1');
    assert.ok(multiToken[0].nameRanges.length > 0);

    const pinnedOnly = filterAndRankProjects(projects, '', 'pinned', 'recent');
    assert.deepEqual(pinnedOnly.map((m) => m.project.id), ['1']);

    const discoveredOnly = filterAndRankProjects(projects, '', 'discovered', 'recent');
    assert.deepEqual(discoveredOnly.map((m) => m.project.id), ['3']);

    const ungroupedOnly = filterAndRankProjects(projects, '', 'ungrouped', 'recent');
    assert.deepEqual(ungroupedOnly.map((m) => m.project.id), ['3']);

    const groupOnly = filterAndRankProjects(projects, '', 'group:g-work', 'recent');
    assert.deepEqual(groupOnly.map((m) => m.project.id), ['2']);

    const sortedByName = filterAndRankProjects(projects, '', 'all', 'name');
    assert.deepEqual(sortedByName.map((m) => m.project.id), ['3', '2', '1']);
  });

  it('builds panel state with accurate counts, empty groups, section order, and IDEA ping-pong focus', () => {
    const groups: ProjectGroup[] = [
      { id: 'g1', name: 'Core', order: 0 },
      { id: 'g2', name: 'EmptyGroup', order: 1 },
    ];

    const currentProj = makeResolved({
      id: 'p-curr',
      name: 'current-app',
      isCurrent: true,
      groupId: 'g1',
      groupName: 'Core',
      lastOpenedAt: 10000,
    });
    const prevProj = makeResolved({
      id: 'p-prev',
      name: 'previous-app',
      pinned: true,
      groupId: 'g1',
      groupName: 'Core',
      lastOpenedAt: 9000,
    });
    const recentProj = makeResolved({
      id: 'p-recent',
      name: 'recent-app',
      lastOpenedAt: 8000,
    });
    const discProj = makeResolved({
      id: 'p-disc',
      name: 'discovered-app',
      source: 'discovered',
      saved: false,
      addedAt: undefined,
    });

    const snapshot: ProjectSnapshot = {
      current: [currentProj],
      pinned: [prevProj],
      groups: [
        { group: groups[0], projects: [currentProj] },
        { group: groups[1], projects: [] },
      ],
      recent: [recentProj],
      discovered: [discProj],
      allFlatRecent: [prevProj, currentProj, recentProj, discProj],
    };

    const branches = new Map<string, string>([['p-curr', 'main']]);

    const state = buildPanelState(
      snapshot,
      groups,
      branches,
      {
        current: 'Current & Attached',
        pinned: 'Pinned',
        recent: 'Recent',
        discovered: 'Discovered',
      },
      {
        mode: 'currentWindow',
        platform: 'darwin',
        showGitBranch: true,
        previousProjectId: 'p-prev',
      }
    );

    assert.equal(state.currentProjectId, 'p-curr');
    assert.equal(state.defaultFocusProjectId, 'p-prev');
    assert.deepEqual(state.counts, {
      all: 4,
      current: 1,
      pinned: 1,
      recent: 3,
      discovered: 1,
      ungrouped: 2,
    });
    assert.deepEqual(state.groups, [
      { id: 'g1', name: 'Core', count: 2 },
      { id: 'g2', name: 'EmptyGroup', count: 0 },
    ]);
    assert.deepEqual(
      state.sections.map((s) => s.id),
      ['section:current', 'section:pinned', 'section:group:g1', 'section:recent', 'section:discovered']
    );
    assert.equal(state.projects.find((p) => p.id === 'p-curr')?.branch, 'main');
  });

  it('omits current projects from section:recent even if present in snapshot.recent', () => {
    const curr = makeResolved({ id: 'p-curr', name: 'curr', isCurrent: true, lastOpenedAt: 2000 });
    const other = makeResolved({ id: 'p-other', name: 'other', lastOpenedAt: 1000 });

    const withOther = buildPanelState(
      {
        current: [curr],
        pinned: [],
        groups: [],
        recent: [curr, other],
        discovered: [],
        allFlatRecent: [curr, other],
      },
      [],
      new Map(),
      { current: 'Current', pinned: 'Pinned', recent: 'Recent', discovered: 'Discovered' },
      { mode: 'currentWindow', platform: 'darwin', showGitBranch: false }
    );
    const recentSec = withOther.sections.find((s) => s.id === 'section:recent');
    assert.deepEqual(recentSec?.projectIds, ['p-other']);

    const onlyCurrent = buildPanelState(
      {
        current: [curr],
        pinned: [],
        groups: [],
        recent: [curr],
        discovered: [],
        allFlatRecent: [curr],
      },
      [],
      new Map(),
      { current: 'Current', pinned: 'Pinned', recent: 'Recent', discovered: 'Discovered' },
      { mode: 'currentWindow', platform: 'darwin', showGitBranch: false }
    );
    assert.equal(
      onlyCurrent.sections.some((s) => s.id === 'section:recent'),
      false
    );
  });

  it('formats relative time tokens across justNow, minutes, hours, and days', () => {
    const now = 1_700_000_000_000;
    assert.equal(getRelativeTimeToken(undefined, now), undefined);
    assert.deepEqual(getRelativeTimeToken(now - 20_000, now), { kind: 'justNow', value: 0 });
    assert.deepEqual(getRelativeTimeToken(now - 15 * 60_000, now), { kind: 'minutes', value: 15 });
    assert.deepEqual(getRelativeTimeToken(now - 5 * 3600_000, now), { kind: 'hours', value: 5 });
    assert.deepEqual(getRelativeTimeToken(now - 3 * 86_400_000, now), { kind: 'days', value: 3 });
  });
});
