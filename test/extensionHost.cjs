// Run only in a disposable VS Code profile via --extensionTestsPath.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vscode = require('vscode');
const manifest = require('../package.json');

exports.run = async () => {
  assert.ok(
    fs.existsSync(path.join(__dirname, '..', 'dist', 'webview', 'switcherPanel.css')),
    'dist/webview/switcherPanel.css is missing'
  );
  const extension = vscode.extensions.getExtension(manifest.publisher + '.' + manifest.name);
  assert.ok(extension);
  await extension.activate();
  const registered = new Set(await vscode.commands.getCommands(true));
  for (const { command } of manifest.contributes.commands) {
    assert.ok(registered.has(command), command);
  }
  assert.equal(manifest.contributes.viewsContainers, undefined);
  assert.equal(manifest.contributes.views, undefined);
  const showOverlayCmd = manifest.contributes.commands.find(
    (c) => c.command === 'projectSwitcher.showOverlay'
  );
  assert.equal(showOverlayCmd?.icon, '$(multiple-windows)');
  const [action] = manifest.contributes.menus['editor/title'];
  assert.match(action.group, /^navigation/);
  assert.equal(action.alt, 'projectSwitcher.quickOpenInNewWindow');
  const [explorerAction] = manifest.contributes.menus['view/title'];
  assert.equal(explorerAction.command, 'projectSwitcher.showOverlay');
  assert.equal(explorerAction.alt, 'projectSwitcher.quickOpenInNewWindow');
  assert.match(explorerAction.group, /^navigation/);
  assert.ok(explorerAction.when.includes('workbench.explorer.fileView'));
  assert.ok(explorerAction.when.includes('workbench.explorer.emptyView'));
  assert.equal(
    manifest.contributes.configuration.properties['projectSwitcher.showNewWindowStatusBar'].default,
    false
  );
  await vscode.commands.executeCommand(action.command);
  await vscode.commands.executeCommand('workbench.action.closeQuickOpen');
  await vscode.commands.executeCommand('projectSwitcher.refresh');
  await vscode.commands.executeCommand('projectSwitcher.openPanel');
  const panelTab = () => vscode.window.tabGroups.all.flatMap((group) => group.tabs)
    .find(({ input }) => input instanceof vscode.TabInputWebview &&
      input.viewType.includes('projectSwitcher.panel'));
  for (let attempt = 0; !panelTab() && attempt < 100; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  const tab = panelTab();
  assert.ok(tab, 'ProjDeck panel did not open');
  await vscode.window.tabGroups.close(tab);
  console.log('ProjDeck extension host checks passed');
};
