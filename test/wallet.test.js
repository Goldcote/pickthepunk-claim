// The phone wallet file the claim pages serve, browser/wallet.js, is what its build makes from browser/wallet-entry.js with
// the versions package-lock.json pins, byte for byte: anyone can rebuild it (npm ci, then npm run build:wallet) and compare.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { build } from 'esbuild';
import { walletOptions } from '../scripts/wallet-build.mjs';

test('browser/wallet.js is its build’s output, byte for byte', async () => {
  const out = await build({ ...walletOptions, write: false, outfile: 'wallet.js' });
  const built = Buffer.from(out.outputFiles[0].contents);
  const kept = readFileSync(new URL('../browser/wallet.js', import.meta.url));
  assert.ok(built.equals(kept), 'npm run build:wallet makes a different file: rebuild it and commit the result');
  assert.ok(kept.toString('utf8', 0, 13) === '"use strict";' && kept.includes('window.punkWallet'), 'it is the punks\' wallet, in strict mode');
});
