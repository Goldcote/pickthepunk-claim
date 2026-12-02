# pickthepunk-claim

The code behind making a CryptoPunk's page yours on [pickthepunk.com](https://pickthepunk.com): what the claim page asks your wallet for, the message you sign, how a proof is checked, and a tool to check any page's proof yourself.

No build step for the check tool or the claim page's script: the files you read here are the files that run. The one built file, `browser/wallet.js` (the phone wallet), comes with its build, and `npm run build:wallet` rebuilds it byte for byte.

## What your wallet will be asked

Two things, and nothing else: to connect, then to sign in with one plain-text message that names the page, the punk and your wallet. Never a transaction, an approval, an offer, an order or a permit, so it can't move your punk or put it up for sale, wrapped or not, even with open approvals on OpenSea or Blur.

[WALLET.md](WALLET.md) shows the message line by line, says why it can't take your punk, and lists what should make you stop and reject. The claim page shows the same under "Before you connect: see exactly what your wallet will show". If a page and WALLET.md ever differ, trust WALLET.md and your wallet, not the page.

Rather connect nothing? Way 2 asks only for a transfer of a few cents, an exact amount that is the claim's code, from your own wallet to goldcote.eth. [HOW-WE-CHECK.md](HOW-WE-CHECK.md) says how both ways are checked.

## Who holds a punk

CryptoPunks keep their holders in their own contract, from before NFTs had a standard (`punkIndexToAddress`). A punk can also sit in a wrapper that makes it a standard NFT, Wrapped Cryptopunks or CryptoPunks 721: then the CryptoPunks contract names the wrapper, and the wrapper names the holder. The checks read both, so a punk counts as yours whether it is wrapped or not ([src/chain.js](src/chain.js)).

## Check any page's proof yourself

```
npx github:Goldcote/pickthepunk-claim#v1.1.0 1234
```

The `#v1.1.0` runs exactly this release; without it, npx runs whatever is newest here. Give a punk's number or a page's address (`1234.pickthepunk.com`). The tool reads the page's proof (`/proof.json`), checks that the signed message is the claim message for that page word for word and that the signature comes from the wallet it names (or that the transfer is a real payment of a code's amount from that wallet to goldcote.eth), then reads who holds the punk today, and whether that wallet still holds it or acts for its holder on delegate.xyz.

It says only what it can prove. When a signature arrived, and which claim a transfer paid for (a plain transfer names no punk), are the site's record: it marks them so and never counts them as checked. It ends with one of three results, and an exit code to match: the proof holds (0); the proof held when it was made, but another wallet holds the punk today (4); the proof does not hold (1).

It asks a public Ethereum node; `--rpc` and an address of your own picks another. It only reads: no wallet, no key, nothing sent. It fetches the address you give it and follows its redirects, so run it yourself, never as a service for addresses others send. It needs Node.js 20.19 or later.

## What is in here

- `browser/claim.js`: the script on every claim page. pickthepunk.com serves it as `/site/claim.js`, byte for byte this file at the version the page names. The tests check it asks a wallet for `eth_requestAccounts`, `personal_sign` and `wallet_revokePermissions`, and nothing else.
- `browser/wallet-entry.js` and `browser/wallet.js`: what a phone wallet connects through, Reown's AppKit 1.8.24 for WalletConnect, and its bundle, the page's `/site/wallet.js`, byte for byte. The claim page loads it only when someone picks a phone wallet. `scripts/wallet-build.mjs` builds it with esbuild: `npm ci`, then `npm run build:wallet`, and the file comes out the same (`test/wallet.test.js` checks it).
- `src/claim.js`: the message, the codes of way 2, the checks a proof has to pass, and the rules people are shown (what the page asks a wallet for, and the stop signs).
- `src/chain.js`: Ethereum, read and never written: who holds a punk (the CryptoPunks contract and its two wrappers), delegate.xyz's registries, contract wallets (EIP-1271), the transfers to goldcote.eth.
- `src/eth.js`: Keccak-256, the hash a wallet signs a plain message under (EIP-191), signature recovery, checksummed addresses (EIP-55), call encoding. The curve maths is [@noble/curves](https://github.com/paulmillr/noble-curves) and the hash [@noble/hashes](https://github.com/paulmillr/noble-hashes), both audited.
- `src/check.js` and `bin/check.js`: the check tool.
- `src/howwecheck.js`: [HOW-WE-CHECK.md](HOW-WE-CHECK.md), also at `/how-we-check` on every punk's page (such as 1234.pickthepunk.com/how-we-check).
- `src/version.js`: this release's number, which the check command and the claim pages name.
- `test/`: `npm install`, then `npm test`.

## What you can check, and what you trust us for

- **You can check** the script your browser runs on a claim page: compare `/site/claim.js` with `browser/claim.js`, and `/site/wallet.js` with `browser/wallet.js`, at the version the page names. You can check every request in your wallet's own window, against [WALLET.md](WALLET.md). And you can check every claimed page's proof, with the tool above or on Etherscan.
- **You trust us** to run these same checks on our server before a page becomes someone's. For way 1 you never have to: the signature names the page, the punk and the wallet, and the tool checks it again. For way 2 you trust our record for one thing: which claim a transfer paid for, since a plain transfer names no punk. The payment itself, its amount and the wallet it came from are on Ethereum for anyone to check.

## Versions

- `v1.0.0`, 19 November 2026: the first release, with the pages. "Connect wallet" brings the wallet list into view, the proof's progress shows under the wallets, and a proof ends with confetti and its links a click away.
- `v1.1.0`, 2 December 2026: after an outside review of the penguins' code, which this code mirrors. The check tool proves only what Ethereum shows: the holder named in a proof file and the time it arrived are marked as the site's record, way 2 says that which claim a transfer paid for is the site's record, and a punk sold since gets its own result ("the proof held when it was made") and exit code. The signed message must name exactly `https://` and this page's `/claim`, and the page the proof came from. Before a wallet is asked, the claim page's script checks the message is this page's claim, and "Open your panel" leads only to pickthesite's panel. The block scan reads at most an hour of Ethereum a call. The check command names its version, and the phone wallet file is built here, from a lockfile, so anyone can rebuild it. The check tool's second public Ethereum node is eth.drpc.org, as eth.llamarpc.com no longer answers. How a claim works is unchanged.

pickthepunk.com runs a tagged release of this repository, and every claim page names it at its foot. Any change comes as a new release here first.

## Using this code

It is public so you can check us: read it, run it and its tests, and check any page's proof with it, free. Any other use, such as claims for another collection, needs an agreement with Goldcote Ltd first: write to hello@pickthesite.com. [LICENSE](LICENSE) has the terms.

## Who

Goldcote Ltd, the company named in pickthepunk's Terms. goldcote.eth is its address on Ethereum. A question, or a problem found: hello@pickthesite.com.

pickthepunk is independent: not affiliated with or endorsed by CryptoPunks or its owners.
