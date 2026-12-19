import esbuild from 'esbuild';

const watch = process.argv.includes('--watch');

const targets = [
  {
    entryPoints: ['src/extension.ts'],
    format: 'cjs',
    platform: 'node',
    // jsonc-parser's UMD entry hides its relative requires from esbuild.
    mainFields: ['module', 'main'],
    target: 'node18',
    outfile: 'dist/extension.js',
    external: ['vscode'],
  },
  {
    entryPoints: ['src/vscode/switcherPanelClient.ts'],
    platform: 'browser',
    target: 'es2022',
    outfile: 'dist/webview/switcherPanelClient.js',
  },
  {
    entryPoints: ['src/vscode/switcherPanel.css'],
    outfile: 'dist/webview/switcherPanel.css',
  },
];

await Promise.all(targets.map(async (target) => {
  const options = { ...target, bundle: true, sourcemap: true, minify: !watch, logLevel: 'info' };
  if (watch) {
    const ctx = await esbuild.context(options);
    await ctx.watch();
  } else {
    await esbuild.build(options);
  }
}));
