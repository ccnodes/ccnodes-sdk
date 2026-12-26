# Changelog

## 0.2.0 — unreleased

For API v0.14.2.

### A chain without a rich list

- Ycash has none. It answered `isBuilding`; it is now a 404 with `reason`
  `no-rich-list`.

### Payments to a public key

- `AddressStats.may_be_incomplete` and `Utxo.scriptpubkey_type`. On Dogecoin,
  Dingocoin, Luckycoin, Pepecoin, Shibacoin and TrumPOW an address now includes
  outputs paid to its bare public key. If you build transactions, check the
  type: such an output needs another kind of signature script.

### Daily limit

- Once the daily limit is used up the API answers 429 with a `Retry-After` of
  minutes or hours. The client now throws that at once instead of retrying it.

### Check your code: fields that can be missing or null

These types said that a value is always there. The API can leave it out or send
null, so TypeScript now asks you to check. Missing means unknown, never 0.

- `Transaction`: `size`, `weight` and `vsize` can be absent. The advice to
  derive `vsize` from `weight / 4` was wrong and is gone.
- `Block`: `weight` can be absent; `previousblockhash` is null on a chain's
  first block.
- On Dash, Ycash and Zcash the `weight` of blocks and transactions is unknown:
  absent since API v0.6.0; 0 before that.
- A coinbase does not always lack `txid`, `vout` and `fee`, as the types said:
  in the block lists of some chains they are 64 zeros, 4294967295 and 0. Use
  `is_coinbase`.
- `RichList`: `height` and `updated_at` can be null. They now describe the
  ranking itself.
- `BalanceHistory`: `points` and `decimals` are absent when `available` is
  false, and `tx_count` can be null. `BalancePoint`: `txid` is absent in a
  stored history; `h` and `t` are null while unconfirmed.
- `ChainStats` and `OverviewChain`: every measured figure can be null, and
  `supply` is null, not absent, when there is none.
- `Chain.params`, `ChainParams.wif_prefix`, `ShieldedPool.chain_value` and
  `value_delta`, and `MwebBlockSummary.peg_out_amount` can be absent.
- `HolderCharts.supply` has null for a snapshot without a passed check against
  the node (`verified`).
- `HolderCharts.since`, `MiningPools.collected_since`, `collected_from` of
  `MwebPegs` and `MwebSupply`, `MasternodeSummary.payments_collected_from` and
  `Masternode.registered_height` can be null.

If you build these objects yourself, in test data for example, the new `_str`
fields, and `price_30d` of the overview, are required where the API always
sends them.

### Added

- `exactAmount(number, string)`: an amount as an exact bigint, or an error.
- `allAddressUtxos`: every unspent output of an address, checked against the
  server's count and value, or a `CcnodesIncompleteListError`; never a partial
  list. `addressUtxoPage` reads one page. `addressUtxos` still returns only the
  first 2,000. Pages have a timeout of their own (120 s) and are not requested
  again after one. Not for addresses with very many outputs: see the README.
- `addressTxs` takes `after`, to page through confirmed history.
- Exact decimal strings: `value_str`, `fee_str`, `total_out_str`,
  `total_fees_str`, `subsidy_str`, `total_fee_str`, `funded_txo_sum_str` and
  `spent_txo_sum_str`.
- `AddressStats.unmeasured`, `orphaned_block` on a transaction's status and on
  search results, `AddressRank.height`, and `Block.in_best_chain`, `miner` and
  `subsidy`.
- `CcnodesApiError.reason`, the server's word for what went wrong, and
  `SearchResult.indexed`.
- `supplyBreakdown`, the API's new name for `valuePoolCharts`, which stays as a
  deprecated alias.
- Types for `Transaction.mweb` and `Transaction.shielded`, the fields of a
  stored balance history, `Chain.value_pools`, `price_30d` in the overview and
  `SearchResponse.note`.
- The bundled chain list has Soqucoin.
- Chain-data endpoints: `pools`, `valuePoolCharts`, `mweb`, `mwebPegs`,
  `mwebSupply`, `masternodes`, `masternodeList`, `masternodeEvents`,
  `masternodePayments`, `masternode`, `p2pNodes`, `p2pNodeList`, `addnodes`
  and `addnodesText`, plus a test that fails when the server documents a data
  endpoint the SDK lacks.

## 0.1.0 — unreleased

First release.

- `CcnodesClient`: every read endpoint of the explorer API — blocks, block
  transactions (with prevouts and fees), transactions, broadcast, addresses,
  balance history, rich lists, chain stats, charts, mempool, fees, and the
  fleet-wide `overview`, `search` and `status`.
- Lossless JSON: integers past 2^53 arrive as exact decimal strings, never as
  rounded floats. `toBigInt` and `formatUnits` for exact arithmetic.
- Typed errors: `CcnodesApiError` (`isBuilding`, `isRateLimited`,
  `isNotFound`) and `CcnodesNetworkError`.
- Pacing that mirrors the server's token bucket, retries with jittered backoff
  for transient failures, a per-attempt timeout and `AbortSignal` support.
- The chain list ships as a snapshot and refreshes lazily — adding a chain on
  the server needs no SDK release.
- `ccnodes/account`: wallet sign-in (SIWE), API-key management, and
  `ensureApiKey`, which creates a key at most once and never rotates one it did
  not create.
- `ccnodes/node`: file-backed credential store (0600) and chain cache,
  `clientFromEnv`, and an opt-in `privateKeySigner`.
