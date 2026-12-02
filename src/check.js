// Check a claimed page's proof yourself, from public Ethereum data, without trusting pickthepunk: bin/check.js runs this.
// It reads the page's proof (/proof.json), checks the signed message word for word and its signature (or the transfer
// to goldcote.eth), then reads who holds the punk today (itself, or through a wrapper). It says only what it can
// prove. What rests on the site's own record (when a proof arrived, which claim a transfer was for, the holder a proof
// was made for) is marked as the site's record, and never counts as checked.

import { blockTime, contractAccepts, delegateOf, GOLDCOTE, holderOf, nodeRpc, transferByHash } from './chain.js';
import { codeEth, CODES, codeWei, messageProblems, readMessage } from './claim.js';
import { checksum, isAddress, personalHash, recoverSigner } from './eth.js';

/** Where a page's proof is: a punk's number, a page's address, or an address with its scheme.
 *  @param {string} target */
export function proofUrl(target) {
  const t = String(target ?? '').trim();
  if (/^\d{1,4}$/.test(t)) return `https://${Number(t)}.pickthepunk.com/proof.json`;
  if (/^https?:\/\//i.test(t)) return new URL('/proof.json', t).href;
  if (/^[a-z0-9.-]+(:\d+)?$/i.test(t)) return `https://${t.toLowerCase()}/proof.json`;
  return null;
}

const short = (/** @type {string} */ a) => `${a.slice(0, 6)}…${a.slice(-4)}`;
const day = (/** @type {number} */ ms) => new Date(ms).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const CODE_WEI = new Set(CODES.map((k) => String(codeWei(k))));

/** `ok`: the proof holds. `held`: who holds the punk today, as far as Ethereum shows: 'now' when the wallet that proved
 *  it still holds it or acts for today's holder on delegate.xyz, 'then' when another wallet holds it now (the proof held
 *  when it was made), null when the proof doesn't hold.
 *  @typedef {{ ok: boolean; held: 'now' | 'then' | null; lines: string[] }} Report */
/** @param {string} target @param {{ rpc?: import('./chain.js').Rpc; hosts?: RegExp }} [o] @returns {Promise<Report>} */
export async function checkProof(target, o = {}) {
  const rpc = o.rpc ?? nodeRpc();
  /** @type {string[]} */
  const lines = [];
  let ok = true;
  const yes = (/** @type {string} */ t) => lines.push(`✓ ${t}`);
  const no = (/** @type {string} */ t) => { ok = false; lines.push(`✗ ${t}`); };
  const record = (/** @type {string} */ t) => lines.push(`· ${t}`);
  const fail = (/** @type {string} */ t) => ({ ok: false, held: null, lines: [t] });

  const url = proofUrl(target);
  if (!url) return fail('Give a punk’s number, such as 1234, or a page’s address, such as 1234.pickthepunk.com.');
  let r;
  try { r = await globalThis.fetch(url, { headers: { accept: 'application/json' }, redirect: 'follow' }); }
  catch { return fail(`${url} could not be reached.`); }
  if (r.status === 404) return fail(`Nobody has made this page theirs yet: ${url} has no proof to check.`);
  if (!r.ok) return fail(`${url} answered ${r.status}.`);
  /** @type {any} */
  let p;
  try { p = await r.json(); } catch { return fail(`${url} is not a proof.`); }
  const id = Number(p?.punk);
  if (!Number.isInteger(id) || id < 0 || id > 9999 || !isAddress(p.wallet) || (p.way !== 'sign' && p.way !== 'pay')) return fail(`${url} is not a proof.`);
  const wallet = p.wallet.toLowerCase();
  lines.push(`CryptoPunk #${id} · ${p.page ?? url.replace(/proof\.json$/, '')}`);

  if (p.way === 'sign') {
    const problems = messageProblems(String(p.message ?? ''), { id, wallet, hosts: o.hosts });
    if (problems.length) for (const t of problems) no(`The signed message: ${t}`);
    else yes(`The signed message is the claim message for #${id}, word for word.`);
    const m = readMessage(String(p.message ?? ''));
    // the page the message names is this page: its number address, or the address the proof came from
    const from = new Set([new URL(url).host, r.url ? new URL(r.url).host : new URL(url).host, `${id}.pickthepunk.com`]);
    if (m && !from.has(m.authority)) no(`The signed message names ${m.authority}, not this page.`);
    const hash = personalHash(String(p.message ?? ''));
    if (recoverSigner(hash, String(p.signature ?? '')) === wallet) yes(`The signature comes from ${checksum(wallet)}, the wallet the message names.`);
    else if (await contractAccepts(rpc, wallet, hash, String(p.signature ?? ''))) yes(`The contract wallet ${checksum(wallet)} accepts the signature (EIP-1271).`);
    else no(`The signature does not come from ${checksum(wallet)}.`);
    // when it arrived is the site's clock, not part of the signature
    const until = Date.parse(m?.expirationTime ?? ''), at = Date.parse(p.provedAt ?? '');
    if (until && at && at <= until) record(`The site’s record: it arrived on ${day(at)}, within the message’s ten minutes. When a signature arrives isn’t part of it, so that is the site’s word.`);
    else no('The site’s own record says it did not arrive within the message’s ten minutes.');
  } else {
    const tx = /^0x[0-9a-f]{64}$/i.test(p.transaction ?? '') ? await transferByHash(rpc, p.transaction.toLowerCase()) : null;
    if (!tx) no('The transfer is not on Ethereum.');
    else {
      const at = await blockTime(rpc, tx.block);
      if (tx.ok && tx.to === GOLDCOTE && tx.from === wallet && CODE_WEI.has(String(tx.value)) && String(tx.value) === String(p.amountWei)) yes(`The transfer ${short(tx.hash)} is a real payment of ${codeEth(tx.value)} ETH from ${checksum(wallet)} to goldcote.eth${at ? `, mined on ${day(at)}` : ''}.`);
      else no(`The transfer ${short(tx.hash)} is not a payment of the code’s amount from ${checksum(wallet)} to goldcote.eth.`);
      // which claim it paid for: a plain transfer names no punk, so that is the site's record
      const until = Date.parse(p.expiresAt ?? '');
      if (at && until && at <= until) record(`The site’s record: this amount was the code shown to this claim, and it was mined within the code’s hour. A plain transfer can’t name the punk, so which claim it paid for is the site’s word.`);
      else no('The site’s own record says the code’s hour was over before it was mined.');
    }
  }

  // and today, from Ethereum alone: the wallet that proved it, or a wallet it acts for on delegate.xyz
  /** @type {'now' | 'then'} */
  let held = 'then';
  const { holder: now, contract } = await holderOf(rpc, id);
  if (now === wallet) { held = 'now'; yes(`Today ${checksum(wallet)} still holds #${id}.`); }
  else if (await delegateOf(rpc, wallet, now, id, contract)) { held = 'now'; yes(`Today ${checksum(now)} holds #${id}, and ${checksum(wallet)} acts for it on delegate.xyz.`); }
  else {
    // the site also keeps a page when today's holder acts for the holder it was proved for (a punk moved into its
    // owner's own vault, or wrapped by its owner): that holder is the site's record, not part of the proof, so it only
    // says so
    const holder = isAddress(p.holder) ? p.holder.toLowerCase() : null;
    if (holder && holder !== wallet && holder !== now && (await delegateOf(rpc, holder, now, id, contract))) {
      lines.push(`! Today ${checksum(now)} holds #${id}, another wallet. The site’s record says the proof was made for ${checksum(holder)}, which acts for it on delegate.xyz, so the page stays; that record isn’t part of the proof.`);
    } else lines.push(`! Today #${id} is held by ${checksum(now)}, another wallet: the page goes back to waiting for its new holder at the next daily check.`);
  }
  if (!ok) lines.push('The proof does not hold.');
  else lines.push(held === 'now' ? 'The proof holds.' : `The proof held when it was made, but today another wallet holds #${id}.`);
  return { ok, held: ok ? held : null, lines };
}
