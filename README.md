# ccnodes

Typed client for the [ccnodes](https://ccnodes.net) explorer API: blocks, transactions,
addresses, rich lists, charts and mempools for Bitcoin, Litecoin, Dogecoin, Zcash, Dash,
Ycash and the scrypt family. The data comes from full nodes and indexers we run ourselves.

```sh
npm install ccnodes
```

```ts
import { CcnodesClient } from "ccnodes";

const cc = new CcnodesClient(); // anonymous: no key needed to start

const tip = await cc.tip("bitcoin");
const block = await cc.block("bitcoin", tip.height);
const txs = await cc.blockTxs("bitcoin", block.id, { limit: 10 });
console.log(txs.map((t) => [t.txid, t.fee])); // fees and input values included
```

Node 18+, modern browsers, Deno and Bun. No runtime dependencies. ESM and CommonJS.

## What's in the box

| | |
|---|---|
| **Chains** | `listChains()`, `overview()` (every chain's headline numbers, ordered by market cap), `status()`, plus `client.chains` (see below) |
| **Search** | `search(q)`: a txid, block hash, height or address, across every chain at once |
| **Blocks** | `tip`, `blocks`, `block(chain, heightOrHash)`, `blockTxs` |
| **Transactions** | `tx`, `txHex`, `broadcast` |
| **Addresses** | `address`, `addressTxs`, `allAddressUtxos`, `addressUtxoPage`, `addressUtxos`, `addressRank`, `balanceHistory` |
| **Rich lists & stats** | `richList`, `stats`, `charts`, `marketCharts`, `holderCharts`, `supplyBreakdown` |
| **Mempool & fees** | `mempool`, `mempoolTxs`, `fees` |
| **Account** | `usage()`; sign-in and API keys in [`ccnodes/account`](#api-keys-sign-in-with-a-wallet) |

Anything not wrapped yet: `cc.get<T>("/some/path", { query: "params" })`.

## Read this before you do arithmetic on amounts

Amounts are integers in the chain's base unit (satoshis, or that chain's equivalent).
Several chains here have a total supply **past 2^53 base units**: TrumPOW's is about
1.9 × 10^19. A JavaScript `number` can't hold such a value exactly, and plain
`JSON.parse` would round it without warning.

So this client parses losslessly. Any integer outside the safe range arrives as an
exact decimal **string**, which is why amount fields are typed `Sats = number | string`.
Beside most amounts the API also sends the same value as a decimal string (`value_str`,
`fee_str`, …). For arithmetic, give both to `exactAmount`:

```ts
import { exactAmount, formatUnits } from "ccnodes";

const tx = await cc.tx("trumpow", "45e7a29e9a61701afa566ef7cd83412b4bfbb7dc72b3d192ec5a19c2e98fe638");
const paid = exactAmount(tx.vout[0].value, tx.vout[0].value_str); // 534940497967106400n
formatUnits(paid, 8); // "5349404979.671064", no float involved
```

It uses the string, or the number if that is a safe integer. Anything else throws, an
unknown amount included: that is not 0. (`toBigInt` returns `null` instead.)

Fields the API already sends as strings (rich-list balances, supplies, market caps) are
typed `string`.

## All unspent outputs of an address

The API sends at most 2,000 outputs per answer. `allAddressUtxos` reads all of them, or
throws; it never returns part of the list:

```ts
const { utxos, totalValue, asOfHeight } = await cc.allAddressUtxos("trumpow", address);
```

The outputs are checked against the count and value the server states. If the list changes
while it is read, the client starts again (`maxRestarts`, default 3), then gives up with a
`CcnodesIncompleteListError`. `asOfHeight` is the block the list is true at, or `null` for a
live one, which includes unconfirmed outputs.

All pages must be read between two blocks. By our estimate that works up to about 50,000
outputs on a chain with a block per minute, and more on slower chains. An address with
millions can't be read this way: a single page can take a minute. Each request may take
120 s (`pageTimeoutMs`), and one that times out isn't repeated. To see the size first, read
`totalCount` from `addressUtxoPage`.

`addressUtxos` returns only the first 2,000, without saying so.

## Page through an address's history

```ts
let page = await cc.addressTxs("trumpow", address, { after: "" }); // newest confirmed page
while (page.length > 0) {
  for (const tx of page) console.log(tx.txid);
  page = await cc.addressTxs("trumpow", address, { after: page[page.length - 1].txid });
}
```

A page has 25 transactions, or more when one block needs it. If a reorg removes the
transaction you continue from, the next page is empty too, so compare the number you read
with `chain_stats.tx_count` from `address()`.

## Honest answers

The API prefers "we don't know" to a plausible wrong number, and the types say so:

- **`err.isBuilding`**: a rich list, rank or holder chart on a chain whose UTXO-set scan
  hasn't finished answers `503 {"state":"building"}`. That's a state, not an outage, so the
  client doesn't retry it. A chain that has no rich list at all (Ycash) answers 404 with
  `err.reason === "no-rich-list"`.
  ```ts
  try { await cc.richList(chain); }
  catch (e) {
    if (!(e instanceof CcnodesApiError)) throw e;
    if (e.isBuilding) showStillScanning();
    else if (e.reason === "no-rich-list") hideRichList();
    else throw e;
  }
  ```
- **`search().complete === false`**: some chains didn't answer in time (`inconclusive`).
  An empty `results` then means *not established*, not *does not exist*.
- **`address().available === false`**: the address has too much history to summarise. Its
  counters are zeroed and must be read as *unknown*, never as zero.
- **`address().unmeasured`**: names the counters this chain's index can't measure. Ignore
  those. The balance is exact all the same:
  ```ts
  const { available, chain_stats: s } = await cc.address("bitcoin", address);
  if (available === false) throw new Error("balance unknown");
  const balance = exactAmount(s.funded_txo_sum, s.funded_txo_sum_str) - exactAmount(s.spent_txo_sum, s.spent_txo_sum_str);
  ```
- **`size`, `weight`, `vsize` absent**: the node didn't supply them.
- **`status.orphaned_block`**: a reorg removed the only block that holds this transaction. It
  is neither confirmed nor waiting in the mempool.
- **`fee` absent** means it couldn't be stated exactly. It is never estimated. On shielded
  chains it includes the pool terms, so it's correct where `inputs − outputs` isn't.
- **A coinbase** is a transaction with `vin[0].is_coinbase`. Don't go by a missing `fee` or
  `txid`: some chains' block lists send `fee: 0` and a `txid` of 64 zeros.
- **`market.stale`**: the price feed hasn't updated for a while. The price shown is the last
  real one; show its age (`market.age_secs`). `market: null` means no market we can quote,
  never a price of zero.

## API keys: sign in with a wallet

Anonymous access is rate-limited per IP. For your own quota, get a key, either from
[ccnodes.net](https://ccnodes.net) or in code, by signing in with an Ethereum wallet. The
first sign-in creates the account. There's no email and no form.

```ts
import { CcnodesClient } from "ccnodes";
import { ensureApiKey } from "ccnodes/account";
import { fileCredentialStore, privateKeySigner } from "ccnodes/node";

const signer = await privateKeySigner(process.env.WALLET_KEY!); // or any personal_sign
const { apiKey } = await ensureApiKey({
  client: new CcnodesClient(),
  ...signer,
  store: fileCredentialStore(), // ~/.ccnodes/credentials.json, mode 0600
});
const cc = new CcnodesClient({ apiKey, ratePerSec: 20 /* the account's rate_per_sec */ });
```

`ensureApiKey` is careful on purpose:

- It **reuses** a stored key with no network call. The server returns a raw key exactly
  once, so losing it means rotating, not re-creating.
- It **creates at most one** key, and only when there is room. An account holds two keys
  for life, and revoked keys count, so a library that minted a key per run would lock you
  out by the third run.
- It **never rotates** a key it didn't create. Pass `{ rotate: true }` or
  `{ rotateKeyId }` to do that deliberately.

In a browser, pass the wallet's own signer instead of a private key:

```ts
const signMessage = (msg: string) =>
  window.ethereum.request({ method: "personal_sign", params: [msg, address] });
```

`privateKeySigner` needs two optional peer dependencies:
`npm install @noble/curves @noble/hashes`. The core never loads them.

## Entry points

| Import | For | Pulls in |
|---|---|---|
| `ccnodes` | every read endpoint | nothing |
| `ccnodes/account` | wallet sign-in, API keys | nothing |
| `ccnodes/node` | credentials on disk, `clientFromEnv`, `privateKeySigner` | `node:fs`; `@noble/*` only when signing |

## New chains without a new release

The package ships a snapshot of the chain list, so `client.chains.get("dogecoin")` works
offline from the first line. Constructing a client fetches **nothing**: your startup never
waits on our uptime. The list refreshes lazily, the first time you ask
`client.chains.resolve(id)` about a chain it doesn't know, or when you call
`client.chains.refresh()`. A failed refresh keeps the list you had. In Node,
`clientFromEnv()` caches refreshes in `~/.ccnodes/chains.json`.

## Options

```ts
new CcnodesClient({
  apiKey,              // ccx_…; omit for the anonymous tier
  baseUrl,             // default https://ccnodes.net/explorer/v1
  ratePerSec: 8,       // pace to your rate (without a key: 8/s)
  burst,               // default max(rate × 5, 40), like the server
  maxRetries: 3,       // reads: network errors, 429 and 5xx (never a 503 "building" or the daily limit)
  timeoutMs: 30_000,   // per attempt
  fetch,               // bring your own
  appId: "my-app/1.0", // appended to the client identifier
});
```

Every method takes `{ signal }` for cancellation. The client sends
`X-Ccnodes-Client: ccnodes-sdk/<version> (<runtime>)`, which is how SDK usage shows up in our
stats. It's never used for rate limits or access.

## Development

```sh
npm test            # unit tests, offline
npm run test:live   # against the real API (light: it skips heavy addresses)
npm run build
npm run snapshot:chains   # refresh the bundled chain list
```

Releases are published from a `v*` tag by the release workflow.

MIT licence.
