// The phone wallet file: browser/wallet-entry.js (Reown's AppKit, for WalletConnect) bundled into browser/wallet.js,
// the file pickthepunk.com's claim pages serve as /site/wallet.js, byte for byte. Anyone can rebuild it and compare:
// `npm ci`, then `npm run build:wallet`, and git shows no change (test/wallet.test.js checks the same). The versions
// are the ones package-lock.json pins; the options never change between releases.
import { build } from 'esbuild';
import { fileURLToPath } from 'node:url';

/** esbuild's options: one file, minified, in strict mode, with nothing of the build's own (no paths, no comments). */
export const walletOptions = {
  entryPoints: [fileURLToPath(new URL('../browser/wallet-entry.js', import.meta.url))],
  bundle: true, minify: true, format: 'iife', target: 'es2020', legalComments: 'none', banner: { js: '"use strict";' }, logLevel: 'warning',
};

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await build({ ...walletOptions, outfile: fileURLToPath(new URL('../browser/wallet.js', import.meta.url)) });
}
