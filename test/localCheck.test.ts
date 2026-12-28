import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  detectSuggestedScanRoots,
  PathExistenceCache,
  resolveLocalProjectCandidate,
} from '../src/core/localCheck.js';

describe('localCheck', () => {
  it('caches local path existence, detects missing paths, and supports invalidation', async (t) => {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-exists-'));
    t.after(() => fs.rm(dir, { recursive: true, force: true }));

    const missingPath = path.join(dir, 'does-not-exist');
    const cache = new PathExistenceCache(60_000);

    assert.equal(cache.peek(dir), undefined);
    assert.equal(await cache.check(dir), true);
    assert.equal(cache.peek(dir), true);
    assert.equal(cache.hasFresh(dir), true);

    assert.equal(await cache.check(missingPath), false);
    assert.equal(cache.peek(missingPath), false);

    await fs.mkdir(missingPath);
    // Still cached until invalidated
    assert.equal(await cache.check(missingPath), false);

    cache.invalidate(missingPath);
    assert.equal(cache.hasFresh(missingPath), false);
    assert.equal(await cache.check(missingPath), true);
  });

  it('resolves valid local folder and .code-workspace direct path candidates', async (t) => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-direct-'));
    t.after(() => fs.rm(home, { recursive: true, force: true }));

    const projectDir = path.join(home, 'Projects', 'alpha');
    const wsFile = path.join(home, 'Projects', 'mono.code-workspace');
    const regularFile = path.join(home, 'Projects', 'notes.txt');
    await fs.mkdir(projectDir, { recursive: true });
    await fs.writeFile(wsFile, '{"folders":[]}');
    await fs.writeFile(regularFile, 'hello');

    const folderCandidate = await resolveLocalProjectCandidate(`"${projectDir}"`, home);
    assert.ok(folderCandidate);
    assert.equal(folderCandidate.kind, 'folder');
    assert.equal(folderCandidate.storedPath, '~/Projects/alpha');
    assert.equal(folderCandidate.displayName, 'alpha');
    assert.equal(folderCandidate.saved, false);

    const wsCandidate = await resolveLocalProjectCandidate('~/Projects/mono.code-workspace', home);
    assert.ok(wsCandidate);
    assert.equal(wsCandidate.kind, 'workspace');
    assert.equal(wsCandidate.displayName, 'mono');

    assert.equal(await resolveLocalProjectCandidate(regularFile, home), undefined);
    assert.equal(await resolveLocalProjectCandidate('~/Projects/nonexistent', home), undefined);
    assert.equal(await resolveLocalProjectCandidate('alpha', home), undefined);
  });

  it('detects existing common scan root folders under homeDir while skipping configured ones', async (t) => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), 'pd-suggest-'));
    t.after(() => fs.rm(home, { recursive: true, force: true }));

    await fs.mkdir(path.join(home, 'Projects'));
    await fs.mkdir(path.join(home, 'Code'));
    await fs.mkdir(path.join(home, 'dev'));
    await fs.mkdir(path.join(home, 'RandomFolder'));
    await fs.writeFile(path.join(home, 'workspace'), 'not-a-dir');

    const suggested = await detectSuggestedScanRoots(home, ['~/Code']);
    assert.deepEqual(suggested, ['~/Projects', '~/dev']);

    const suggestedWithAbs = await detectSuggestedScanRoots(home, [path.join(home, 'Projects')]);
    assert.deepEqual(suggestedWithAbs, ['~/Code', '~/dev']);
  });
});
