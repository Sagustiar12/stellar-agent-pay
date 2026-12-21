/**
 * Bundle the browser demo with esbuild: web/app.js (+ shared src modules
 * and @stellar/stellar-sdk) -> web/dist/app.bundle.js
 */
import { build } from 'esbuild';
import { mkdirSync } from 'node:fs';

mkdirSync(new URL('../web/dist', import.meta.url), { recursive: true });

await build({
  entryPoints: [new URL('../web/app.js', import.meta.url).pathname],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: ['es2020'],
  outfile: new URL('../web/dist/app.bundle.js', import.meta.url).pathname,
  logLevel: 'info',
});

console.log('Web bundle built: web/dist/app.bundle.js');
