import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  formatShortPath,
  fromStoredPath,
  inferProjectKind,
  inferProjectName,
  isRemotePath,
  looksLikeLocalPathInput,
  makeProjectId,
  parseLocalPathInput,
  toStoredPath,
} from '../src/core/paths.js';

describe('paths', () => {
  const home = '/Users/alice';

  it('normalizes home directory paths to tilde notation and expands them back', () => {
    assert.equal(toStoredPath('/Users/alice/Projects/app/', home), '~/Projects/app');
    assert.equal(toStoredPath('file:///Users/alice/Projects/app/', home), '~/Projects/app');
    assert.equal(toStoredPath('/Users/alice', home), '~');
    assert.equal(toStoredPath('/opt/shared/repo/', home), '/opt/shared/repo');

    assert.equal(fromStoredPath('~/Projects/app', home), '/Users/alice/Projects/app');
    assert.equal(fromStoredPath('~', home), '/Users/alice');
    assert.equal(fromStoredPath('/opt/shared/repo', home), '/opt/shared/repo');
  });

  it('handles Windows drive letter normalization and home collapse', () => {
    const winHome = 'C:\\Users\\Alice';
    assert.equal(toStoredPath('C:\\Users\\Alice\\dev\\my-app\\', winHome), '~/dev/my-app');
    assert.equal(fromStoredPath('~/dev/my-app', winHome), 'C:\\Users\\Alice\\dev\\my-app');
    assert.equal(makeProjectId('D:/Repos/Service'), 'd:/Repos/Service');
  });

  it('preserves remote URIs verbatim and formats short descriptions', () => {
    const remote = 'vscode-remote://ssh-remote+prod-box/home/alice/service/';
    assert.equal(isRemotePath(remote), true);
    assert.equal(isRemotePath('file:///Users/alice/app'), false);

    const stored = toStoredPath(remote, home);
    assert.equal(stored, 'vscode-remote://ssh-remote+prod-box/home/alice/service');
    assert.equal(fromStoredPath(stored, home), stored);
    assert.equal(inferProjectKind(stored), 'remote');
    assert.equal(inferProjectName(stored), 'service');
    assert.equal(formatShortPath(stored, home), '[ssh-remote+prod-box] /home/alice/service');
  });

  it('infers workspace vs folder kind and strips .code-workspace suffix', () => {
    assert.equal(inferProjectKind('~/Projects/mono.code-workspace'), 'workspace');
    assert.equal(inferProjectName('~/Projects/mono.code-workspace'), 'mono');
    assert.equal(inferProjectKind('~/Projects/app'), 'folder');
    assert.equal(inferProjectName('~/Projects/app'), 'app');
  });

  it('detects and parses explicit local path inputs including quoted paths', () => {
    assert.equal(looksLikeLocalPathInput('~/Projects/new-app'), true);
    assert.equal(looksLikeLocalPathInput('"/Users/alice/Projects/new-app"'), true);
    assert.equal(looksLikeLocalPathInput("'/opt/repo'"), true);
    assert.equal(looksLikeLocalPathInput('C:\\Users\\Alice\\repo'), true);
    assert.equal(looksLikeLocalPathInput('file:///Users/alice/Projects/new-app'), true);
    assert.equal(looksLikeLocalPathInput('my-project'), false);
    assert.equal(looksLikeLocalPathInput('vscode-remote://ssh-remote+box/app'), false);

    const parsed = parseLocalPathInput('"/Users/alice/Projects/new-app/"', home);
    assert.deepEqual(parsed, {
      id: '~/Projects/new-app',
      storedPath: '~/Projects/new-app',
      resolvedPath: '/Users/alice/Projects/new-app',
      shortPath: '~/Projects/new-app',
      name: 'new-app',
      kind: 'folder',
    });

    const parsedWs = parseLocalPathInput('~/Projects/mono.code-workspace', home);
    assert.equal(parsedWs?.kind, 'workspace');
    assert.equal(parsedWs?.name, 'mono');
    assert.equal(parseLocalPathInput('just-a-query', home), undefined);
  });
});
