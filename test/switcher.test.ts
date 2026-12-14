import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import Module from 'node:module';
import path from 'node:path';
import { it } from 'node:test';
import { ProjectStore } from '../src/core/store.js';

it('attaches JSONC folders once and never offers removal for an access error', async (t) => {
  const update = t.mock.fn(() => true);
  const warn = t.mock.fn();
  const error = t.mock.fn();
  const vscode = {
    workspace: { updateWorkspaceFolders: update },
    window: { showWarningMessage: warn, showErrorMessage: error },
    Uri: { file: (value: string) => ({ path: value, toString: () => value }) },
    l10n: { t: (text: string) => text },
  };
  const loader = Module as typeof Module & { _load: (id: string, ...args: unknown[]) => unknown };
  const load = loader._load;
  const hook = t.mock.method(loader, '_load', (id: string, ...args: unknown[]) =>
    id === 'vscode' ? vscode : load(id, ...args)
  );
  const { attachToWorkspace } = require('../src/vscode/switcher') as typeof import('../src/vscode/switcher');
  hook.mock.restore();

  const state = { get: <T>(_key: string, fallback: T) => fallback, update: () => {} };
  const store = new ProjectStore(state, state, '/home');
  await store.saveProject('/repo/demo.code-workspace');
  const project = store.getSnapshot([]).allFlatRecent[0];
  t.mock.method(fs, 'access', async () => {});
  const read = t.mock.method(fs, 'readFile', async () =>
    '\uFEFF{"folders":[{"path":"app","name":"a/*b*/"}, // project\n{"path":"./app"},],}'
  );
  assert.equal(await attachToWorkspace(project, store, '/home'), true);
  const args = update.mock.calls[0].arguments as unknown[];
  assert.equal(args.length, 3);
  const folder = args[2] as { name: string; uri: object };
  assert.equal(folder.name, 'a/*b*/');
  assert.equal(folder.uri.toString(), path.resolve('/repo/app'));

  read.mock.mockImplementation(async () => '{"folders":[{"path":"app"},???]}');
  assert.equal(await attachToWorkspace(project, store, '/home'), false);
  assert.equal(update.mock.callCount(), 1);
  assert.equal(warn.mock.callCount(), 1);
  t.mock.method(fs, 'access', async () => {
    throw Object.assign(new Error('Access denied'), { code: 'EACCES' });
  });
  assert.equal(await attachToWorkspace(project, store, '/home'), false);
  assert.equal(error.mock.callCount(), 1);
  assert.equal(warn.mock.callCount(), 1);
});
