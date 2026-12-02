// The check tool against a stand-in page and a stand-in Ethereum: a proof that holds, one whose message was changed,
// one signed by another key, a page nobody claimed, a transfer, and a punk sold since.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { secp256k1 } from '@noble/curves/secp256k1.js';
import { bytesToHex, checkProof, checksum, codeWei, DELEGATE_V1, DELEGATE_V2, GOLDCOTE, keccak, personalHash, proofUrl, PUNKS, selector, signMessage } from '../src/index.js';

const wallet = (seed) => {
  const key = new Uint8Array(32).fill(seed);
  return { key, address: bytesToHex(keccak(secp256k1.getPublicKey(key, false).slice(1)).slice(12)) };
};
const sign = (key, message) => {
  const rec = secp256k1.sign(personalHash(message), key, { prehash: false, format: 'recovered' });
  const out = new Uint8Array(65); out.set(rec.slice(1), 0); out[64] = 27 + rec[0];
  return bytesToHex(out);
};
const ALICE = wallet(7), BOB = wallet(9), CAROL = wallet(11);
const word = (hex) => hex.replace(/^0x/, '').padStart(64, '0');
const issued = Date.UTC(2026, 10, 17, 14, 2, 11);
const message = signMessage({ authority: '42.pickthepunk.com', uri: 'https://42.pickthepunk.com/claim', wallet: ALICE.address, id: 42, nonce: 'k3x9q2m8a7c1d4e5', issued, expires: issued + 600_000 });
const signProof = (o = {}) => ({ punk: 42, page: 'https://42.pickthepunk.com/', holder: checksum(ALICE.address), wallet: checksum(ALICE.address), via: 'owner', way: 'sign', provedAt: new Date(issued + 30_000).toISOString(), expiresAt: new Date(issued + 600_000).toISOString(), message, signature: sign(ALICE.key, message), ...o });

/** Ethereum where `holder` holds #42 today (in CryptoPunks itself), `acts` lists who acts for whom on delegate.xyz ("wallet>holder"), and a
 *  transfer of `value` (0.0000421 ETH) from Alice reached goldcote.eth. */
const chain = (holder = ALICE.address, acts = [], value = codeWei(421)) => async (method, params) => {
  if (method === 'eth_call' && params[0].to === PUNKS && params[0].data.startsWith(selector('punkIndexToAddress(uint256)'))) return `0x${word(holder)}`;
  if (method === 'eth_call' && (params[0].to === DELEGATE_V2 || params[0].to === DELEGATE_V1)) {
    const [w, h] = (params[0].data.slice(10).match(/.{64}/g) ?? []).map((a) => `0x${a.slice(24)}`);
    return `0x${word(acts.includes(`${w}>${h}`) ? '1' : '0')}`;
  }
  if (method === 'eth_call') return `0x${word('0')}`;
  if (method === 'eth_getCode') return '0x';
  if (method === 'eth_getTransactionByHash') return { hash: params[0], from: ALICE.address, to: GOLDCOTE, value: `0x${BigInt(value).toString(16)}`, blockNumber: '0x64' };
  if (method === 'eth_getTransactionReceipt') return { status: '0x1' };
  if (method === 'eth_getBlockByNumber') return { timestamp: `0x${Math.floor((issued + 60_000) / 1000).toString(16)}` };
  throw new Error(method);
};
const withPage = async (body, run) => {
  const real = globalThis.fetch;
  globalThis.fetch = async (url) => (body ? Response.json(body) : new Response('Not found', { status: 404 }));
  try { return await run(); } finally { globalThis.fetch = real; }
};

test('where a proof is: a number, a page’s address, or an address with its scheme', () => {
  assert.equal(proofUrl('42'), 'https://42.pickthepunk.com/proof.json');
  assert.equal(proofUrl('alien.pickthepunk.com'), 'https://alien.pickthepunk.com/proof.json');
  assert.equal(proofUrl('http://0.pickthepunk.localhost:8795/claim'), 'http://0.pickthepunk.localhost:8795/proof.json');
  assert.equal(proofUrl('not a page!'), null);
});

test('a proof that holds: checked from Ethereum, with the site’s own record marked as its record', async () => {
  const r = await withPage(signProof(), () => checkProof('42', { rpc: chain() }));
  assert.equal(r.ok, true, r.lines.join('\n'));
  assert.equal(r.held, 'now');
  const text = r.lines.join('\n');
  assert.match(text, /✓ The signed message is the claim message for #42, word for word[\s\S]*✓ The signature comes from[\s\S]*· The site’s record: it arrived[\s\S]*✓ Today .+ still holds #42/);
  assert.equal(r.lines.at(-1), 'The proof holds.');
});

test('a changed message, a signature from another key, or the site’s own late record, does not hold', async () => {
  const changed = await withPage(signProof({ message: message.replace('no approval', 'an approval') }), () => checkProof('42', { rpc: chain() }));
  assert.equal(changed.ok, false);
  assert.equal(changed.held, null);
  const other = await withPage(signProof({ signature: sign(BOB.key, message) }), () => checkProof('42', { rpc: chain() }));
  assert.equal(other.ok, false);
  assert.match(other.lines.join('\n'), /does not come from/);
  const late = await withPage(signProof({ provedAt: new Date(issued + 700_000).toISOString() }), () => checkProof('42', { rpc: chain() }));
  assert.equal(late.ok, false);
  assert.equal(late.lines.at(-1), 'The proof does not hold.');
});

test('the signed message names this page: its number’s address, or the address the proof came from', async () => {
  // a message for #42 that names another page, served at #42's address: every word matches its own page, but not this one
  const elsewhere = signMessage({ authority: 'evil.pickthepunk.com', uri: 'https://evil.pickthepunk.com/claim', wallet: ALICE.address, id: 42, nonce: 'k3x9q2m8a7c1d4e5', issued, expires: issued + 600_000 });
  const r = await withPage(signProof({ message: elsewhere, signature: sign(ALICE.key, elsewhere) }), () => checkProof('42', { rpc: chain() }));
  assert.equal(r.ok, false);
  assert.match(r.lines.join('\n'), /names evil\.pickthepunk\.com, not this page/);
  // a named page's proof still names the number it was claimed at
  const named = await withPage(signProof(), () => checkProof('alien.pickthepunk.com', { rpc: chain() }));
  assert.equal(named.ok, true, named.lines.join('\n'));
  // a URI that only ends right
  const sly = message.replace('URI: https://42.pickthepunk.com/claim', 'URI: https://other.example//42.pickthepunk.com/claim');
  const s = await withPage(signProof({ message: sly, signature: sign(ALICE.key, sly) }), () => checkProof('42', { rpc: chain() }));
  assert.equal(s.ok, false);
});

test('a page nobody claimed has no proof', async () => {
  const r = await withPage(null, () => checkProof('42', { rpc: chain() }));
  assert.equal(r.ok, false);
  assert.match(r.lines[0], /Nobody has made this page theirs yet/);
});

const pay = { punk: 42, page: 'https://42.pickthepunk.com/', holder: checksum(ALICE.address), wallet: checksum(ALICE.address), via: 'owner', way: 'pay', provedAt: new Date(issued + 90_000).toISOString(), expiresAt: new Date(issued + 3_600_000).toISOString(), transaction: `0x${'ab'.repeat(32)}`, amountWei: String(codeWei(421)), to: checksum(GOLDCOTE) };

test('way 2: a real payment of a code’s amount from the wallet; which claim it paid for is the site’s record', async () => {
  const r = await withPage(pay, () => checkProof('42', { rpc: chain() }));
  assert.equal(r.ok, true, r.lines.join('\n'));
  assert.equal(r.held, 'now');
  assert.match(r.lines.join('\n'), /✓ The transfer 0xabab…abab is a real payment of 0\.0000421 ETH from .+ to goldcote\.eth[\s\S]*· The site’s record: this amount was the code shown to this claim/);
  assert.doesNotMatch(r.lines.join('\n'), /✓ It was mined within/);
  const wrong = await withPage({ ...pay, amountWei: String(codeWei(422)) }, () => checkProof('42', { rpc: chain() }));
  assert.equal(wrong.ok, false);
  // an amount that is no code at all, even when the proof file says it
  const notCode = await withPage({ ...pay, amountWei: '1000000000000000000' }, () => checkProof('42', { rpc: chain(ALICE.address, [], 10n ** 18n) }));
  assert.equal(notCode.ok, false);
  const late = await withPage({ ...pay, expiresAt: new Date(issued + 30_000).toISOString() }, () => checkProof('42', { rpc: chain() }));
  assert.equal(late.ok, false);
});

test('a punk sold since: the proof held when it was made, and that is its own result', async () => {
  const r = await withPage(signProof(), () => checkProof('42', { rpc: chain(BOB.address) }));
  assert.equal(r.ok, true);
  assert.equal(r.held, 'then');
  assert.match(r.lines.join('\n'), /! Today #42 is held by .+ another wallet/);
  assert.equal(r.lines.at(-1), 'The proof held when it was made, but today another wallet holds #42.');
});

test('today’s holder from Ethereum only: the proof file’s “holder” counts for nothing on its own', async () => {
  // Alice proved it and sold it to Bob; Bob's own delegate is Carol. A proof file that says it was made for Carol must
  // not make it look held: Carol isn't in the signature.
  const r = await withPage(signProof({ holder: checksum(CAROL.address) }), () => checkProof('42', { rpc: chain(BOB.address, [`${CAROL.address}>${BOB.address}`]) }));
  assert.equal(r.ok, true);
  assert.equal(r.held, 'then', r.lines.join('\n'));
  assert.match(r.lines.join('\n'), /The site’s record says the proof was made for .+ that record isn’t part of the proof/);
  // the wallet that signed, acting for today's holder on delegate.xyz, is held now
  const vault = await withPage(signProof(), () => checkProof('42', { rpc: chain(BOB.address, [`${ALICE.address}>${BOB.address}`]) }));
  assert.equal(vault.held, 'now');
  assert.match(vault.lines.join('\n'), /acts for it on delegate\.xyz/);
});
