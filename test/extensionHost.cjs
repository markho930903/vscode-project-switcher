// Run only in a disposable VS Code profile via --extensionTestsPath.
const assert = require('node:assert/strict');
const vscode = require('vscode');
const manifest = require('../package.json');

exports.run = async () => {
  const extension = vscode.extensions.getExtension(manifest.publisher + '.' + manifest.name);
  assert.ok(extension);
  await extension.activate();
  const registered = new Set(await vscode.commands.getCommands(true));
  for (const { command } of manifest.contributes.commands) {
    assert.ok(registered.has(command), command);
  }
  await vscode.commands.executeCommand('projectSwitcher.refresh');
  await vscode.commands.executeCommand('projectSwitcher.openPanel');
  const panelTab = () => vscode.window.tabGroups.all.flatMap((group) => group.tabs)
    .find(({ input }) => input instanceof vscode.TabInputWebview &&
      input.viewType.includes('projectSwitcher.panel'));
  for (let attempt = 0; !panelTab() && attempt < 100; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const tab = panelTab();
  assert.ok(tab, 'Project Switcher panel did not open');
  await vscode.window.tabGroups.close(tab);
  console.log('Project Switcher extension host checks passed');
};
