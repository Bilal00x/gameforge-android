// Bundles src/main.ts (with Three.js) into one self-contained HTML file for the Flutter WebView.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const result = await build({
  entryPoints: ['src/main.ts'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  write: false,
});

// Prevent the bundle from closing the inline <script> tag early.
const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync('web/index.html', 'utf8').replace('/*BUNDLE*/', () => js);

mkdirSync('dist', { recursive: true });
writeFileSync('dist/index.html', html);
console.log(`built dist/index.html (${(html.length / 1024).toFixed(0)} KB)`);
