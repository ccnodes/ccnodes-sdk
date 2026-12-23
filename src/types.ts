/**
 * Response types for the ccnodes explorer API (`/explorer/v1`).
 *
 * Hand-written for 0.x from captured live responses on bitcoin, litecoin,
 * dogecoin and ycash. They will be generated from the server's OpenAPI schemas
 * once those are filled in; until then, a field marked optional or null here is
 * one the server really can leave out or send as null, not a guess. Either way
 * the value is unknown (or does not apply), never zero.
 *
 * Amounts are integer base units (satoshis, or the chain's equivalent). Fields
 * typed `Sats` are numbers whenever the value is exact as a JS number, and
 * decimal strings when it is not. Most have a `_str` twin: the same amount as an
 * exact decimal string, absent (or null) when the amount is. `exactAmount` in
 * json.ts takes the two. Fields the server
 * already sends as strings (rich-list balances, supplies, market caps) are
 * typed `string` and are always decimal integers or decimals.
 */

import type { Sats } from "./json.js";

// ---- chains -------------------------------------------------------------------

export interface ChainParams {
  /** Base58 version byte for P2PKH. Absent on chains whose version is two bytes (Zcash family). */
  pubkey_prefix?: number;
  /** Canonical P2PKH version as hex, one OR two bytes. Present on every chain. */
  pubkey_prefix_hex: string;
  script_prefix?: number;
  script_prefix_hex: string;
  wif_prefix?: number;
  bech32_hrp?: string;
  /** Relay floor in base units per 1000 vbytes. */
  min_relay_sat_kvb: number;
  dust_sats: number;
}

export interface ChainStatusSummary {
  tip_height: number;
  tip_hash: string;
  behind: number;
  synced: boolean;
}

export interface Chain {
  id: string;
  name: string;
  ticker: string;
  decimals: number;
  color: string;
  /** `"utxo"` for every chain served today. */
  model: string;
  segwit: boolean;
  /** Absent when the server has none configured for the chain. Every chain served today has them. */
  params?: ChainParams;
  /** Absent when the node is offline. */
  status?: ChainStatusSummary;
  /** Where the chain's `supplyBreakdown` comes from; absent on chains that have none. */
  value_pools?: string;
}

// ---- blocks -------------------------------------------------------------------

export interface MwebHeader {
  kernel_offset: string;
  kernel_root: string;
  leaf_root: string;
  output_root: string;
  stealth_offset: string;
}

/** Litecoin only. MW→MW amounts are confidential; these are the visible totals. */
export interface MwebBlockSummary {
  header: MwebHeader;
  num_inputs: number;
  num_kernels: number;
  num_outputs: number;
  peg_in_count: number;
  peg_out_count: number;
  peg_out_amount?: Sats;
  txo_set_size: number;
  mweb_amount?: Sats;
  amount_change?: Sats;
}

export interface ShieldedPool {
  name: string;
  /** Both are absent when the node does not track the pool: unknown, not an empty pool. */
  chain_value?: Sats;
  value_delta?: Sats;
}

/** Who mined a block. */
export interface BlockMiner {
  /** Display name, e.g. `F2Pool`. */
  pool: string;
  /** Stable id, e.g. `f2pool`. */
  slug: string;
  /** How it was identified: `address` or `tag`. */
  method: string;
}

/** Zcash-family chains only. */
export interface ShieldedBlockSummary {
  shielded_txs: number;
  joinsplits: number;
  sapling_spends: number;
  sapling_outputs: number;
  orchard_actions: number;
  ironwood_actions: number;
  pools: ShieldedPool[];
}

export interface Block {
  /** Block hash. */
  id: string;
  height: number;
  version: number;
  timestamp: number;
  /** Null on chains whose daemon does not report it. */
  mediantime: number | null;
  /** Null on the first block of a chain. */
  previousblockhash: string | null;
  merkle_root: string;
  bits: number;
  difficulty: number;
  /** Absent on chains with 32-byte nonces (Zcash family); see `nonce_hex`. */
  nonce?: number;
  nonce_hex?: string;
  size: number;
  /**
   * Absent when unknown. On Dash, Ycash and Zcash, whose nodes state no weight,
   * absent since API v0.6.0; 0 before that.
   */
  weight?: number;
  tx_count: number;
  /** Value of all outputs. Absent in most lists of recent blocks (`blocks`). */
  total_out?: Sats;
  total_out_str?: string;
  /** Fees paid by the block's transactions. Only on a single block; absent when unknown. */
  total_fees?: Sats;
  total_fees_str?: string;
  /**
   * New coins the block may create; its miner may have taken less. Only on a
   * single block. Absent when unknown: where rewards are random, for example.
   */
  subsidy?: Sats;
  subsidy_str?: string;
  /** Absent when the block's miner was not identified. */
  miner?: BlockMiner;
  /** `false` on a block that was reorged off the main chain. Absent otherwise (i.e. true). */
  in_best_chain?: boolean;
  mweb?: MwebBlockSummary;
  shielded?: ShieldedBlockSummary;
}

export interface Tip {
  height: number;
  hash: string;
  synced: boolean;
}

// ---- transactions -------------------------------------------------------------

export interface TxStatus {
  confirmed: boolean;
  block_height?: number;
  block_hash?: string;
  block_time?: number;
  /**
   * The reorged-out block that alone holds this transaction. It is then neither
   * confirmed nor waiting in the mempool.
   */
  orphaned_block?: string;
}

export interface TxOut {
  value: Sats;
  value_str: string;
  scriptpubkey: string;
  scriptpubkey_type?: string;
  /** Absent for outputs with no standard address (OP_RETURN, bare multisig…). */
  scriptpubkey_address?: string;
}

export interface TxIn {
  /** The one sure sign of a coinbase; `txid`, `vout` and the fee are not. */
  is_coinbase: boolean;
  /**
   * The output this input spends. A coinbase spends none: `txid` and `vout` are
   * then absent, or, in the block lists of some chains (seen on Dogecoin and
   * Soqucoin), 64 zeros and 4294967295.
   */
  txid?: string;
  vout?: number;
  sequence: number;
  scriptsig?: string;
  witness?: string[];
  /** The output this input spends. Absent when it could not be resolved. */
  prevout?: TxOut;
}

/** A Zcash post-quantum transparent output (NU8). It has a commitment, no address. */
export interface PqTxOut {
  /** Position across `vout` and `pqvout` together. */
  n: number;
  value: Sats;
  value_str: string;
  parameter_set: string;
  format: number;
  scheme: number;
  commitment: string;
}

export interface PqTxIn {
  txid: string;
  /** The spent output's `n`. */
  vout: number;
  sequence: number;
  scriptsig?: string;
  /** Absent when it could not be resolved. */
  prevout?: PqTxOut;
}

/** Litecoin only: the HogEx, and transactions that touch MWEB. */
export interface MwebTxSummary {
  /** The per-block transaction that anchors the extension block. */
  is_hogex: boolean;
  num_kernels?: number;
  num_inputs?: number;
  num_outputs?: number;
  /** Absent when there are none. */
  peg_outs?: Array<{ address?: string; amount: Sats; scriptpubkey: string }>;
  [k: string]: unknown;
}

/** Zcash-family chains only. The balances are signed: positive means OUT of the pool. */
export interface ShieldedTxSummary {
  sapling_spends: number;
  sapling_outputs: number;
  joinsplits: number;
  orchard_actions: number;
  ironwood_actions: number;
  /** Sapling's. */
  value_balance: Sats;
  orchard_value_balance: Sats;
  ironwood_value_balance: Sats;
  /** Sprout: value moved into the pool. */
  vpub_old: Sats;
  /** Sprout: value moved out of the pool. */
  vpub_new: Sats;
  [k: string]: unknown;
}

export interface Transaction {
  txid: string;
  version: number;
  locktime: number;
  /** `size`, `weight` and `vsize` are as the chain's node counts them, and absent when unknown. */
  size?: number;
  /**
   * On Dash, Ycash and Zcash, whose nodes state no weight, absent since API
   * v0.6.0; 0 before that.
   */
  weight?: number;
  /** Do not derive it from `weight`, or the other way round. */
  vsize?: number;
  /**
   * Absent when it cannot be stated exactly, because an input is unresolved.
   * Never estimated. On shielded chains it includes the pool terms, so it is
   * correct where plain `inputs - outputs` would not be.
   *
   * A coinbase pays no fee: absent, or 0 (and `fee_str` "0") in the block lists
   * of some chains. Recognise one by `is_coinbase` of its input.
   */
  fee?: Sats;
  fee_str?: string;
  vin: TxIn[];
  vout: TxOut[];
  /** Zcash post-quantum inputs. Absent when there are none. */
  pqvin?: PqTxIn[];
  /** Zcash post-quantum outputs. Absent when there are none. */
  pqvout?: PqTxOut[];
  /** Value a Zcash transaction removes from circulation (ZIP 233). */
  zip233_amount?: Sats;
  status: TxStatus;
  mweb?: MwebTxSummary;
  shielded?: ShieldedTxSummary;
}

export interface BroadcastResult {
  txid: string;
  /** The chain already had this transaction; nothing was sent. */
  already_known?: boolean;
}

// ---- addresses ----------------------------------------------------------------

export interface ScriptStats {
  funded_txo_count: number;
  funded_txo_sum: Sats;
  funded_txo_sum_str: string;
  spent_txo_count: number;
  spent_txo_sum: Sats;
  spent_txo_sum_str: string;
  tx_count: number;
}

export interface AddressStats {
  address: string;
  chain_stats: ScriptStats;
  mempool_stats: ScriptStats;
  /**
   * `false` when the address has too much history to summarise within the
   * server's time budget. The counters are then zeroed and MUST NOT be read as
   * zero — they mean "unknown". Omitted (i.e. true) otherwise.
   */
  available?: boolean;
  /**
   * Names of the `ScriptStats` fields this chain's index cannot measure, in both
   * blocks. Ignore their values, which are placeholders and not always 0. Funded
   * minus spent is still the exact balance. Absent when everything is measured.
   *
   * Bitcoin and Litecoin: both sums and both output counts. Dash, Ycash and
   * Zcash: both output counts.
   */
  unmeasured?: string[];
}

export interface Utxo {
  txid: string;
  vout: number;
  value: Sats;
  value_str: string;
  status: TxStatus;
}

/** Every unspent output of an address (`allAddressUtxos`). */
export interface UtxoList {
  utxos: Utxo[];
  /** How many outputs the WHOLE list has. */
  totalCount: number;
  /** Their sum, decimal string in base units. */
  totalValue: string;
  /** The block the list is true at. Null when it is live, unconfirmed outputs included. */
  asOfHeight: number | null;
}

/** One page of it (`addressUtxoPage`): `utxos` is the page, the totals are of the whole list. */
export interface UtxoPage extends UtxoList {
  /** Pass as `after` for the next page; null when there is none. */
  nextAfter: string | null;
}

export interface BalancePoint {
  /** Absent in a stored history (`source: "stored"`), where a point is a block. */
  txid?: string;
  /** Block height. Null while unconfirmed. */
  h: number | null;
  /** Block time. Null while unconfirmed. */
  t: number | null;
  /** Running balance after this transaction (or block), decimal string in base units. */
  balance: string;
  /** Stored history: transactions in the block, and the change it made (signed decimal string). */
  txs?: number;
  delta?: string;
}

export interface BalanceHistory {
  address: string;
  /** Absent when `available` is false. */
  decimals?: number;
  /**
   * False when the curve was not drawn: `reason` says why (`too-large` for an
   * address past the server's history cap, `timeout`, or `inconsistent`). Never a
   * partial curve.
   */
  available: boolean;
  reason?: string;
  note?: string;
  /** Null when the index would not say. */
  tx_count?: number | null;
  max_txs?: number;
  /** The final balance was cross-checked against the address's live UTXOs. */
  checked_against_utxos?: boolean;
  /** The block of that check. Null when it was against the live list. */
  checked_at_height?: number | null;
  /** `"stored"` for a history built ahead of time. The fields down to `downsampled` come only with it. */
  source?: string;
  /** What it was checked against: `utxo_set` or `index`. */
  checked_against?: string;
  /** The newest block in it; later ones are missing. */
  as_of_height?: number;
  /** All that the address received and sent, decimal strings in base units. */
  received?: string;
  sent?: string;
  from?: number | null;
  opening?: string | null;
  /** Points before thinning. With `downsampled: true`, `points` has fewer. */
  block_points?: number;
  downsampled?: boolean;
  /** `too-large` only: the state of a stored history being built for this address. */
  stored_build?: { state: string; applied?: number; total?: number | null; queued_secs?: number | null };
  /** False when history paging ran out of time; points then cover only part of it. */
  complete?: boolean;
  /** Absent when `available` is false. */
  points?: BalancePoint[];
}

export interface AddressRank {
  address: string;
  /**
   * Null when the address is outside the ranked top-N (`ranked_within`). That is
   * not a claim of zero balance.
   */
  rank: number | null;
  ranked_within?: number;
  /** Decimal string in base units, when ranked. */
  balance?: string;
  utxo_count?: number;
  /** The ranking's block, when ranked. Null when not known. */
  height?: number | null;
}

// ---- rich list ------------------------------------------------------------------

export interface RichListEntry {
  rank: number;
  address: string;
  /** Decimal string in base units. */
  balance: string;
  utxo_count: number;
}

export interface RichListBucket {
  /** log10 of whole coins: -1 is (0,1), 0 is [1,10), 1 is [10,100)… */
  bucket: number;
  addresses: number;
  total: string;
}

export interface RichList {
  chain: string;
  /** The block of the ranking, which is redone about once an hour. Null when not known. */
  height: number | null;
  /** `all`, or `transparent` on shielded chains, where shares are of transparent supply only. */
  scope: string;
  total_supply: string;
  /** Supply in outputs with no decodable address: real coins belonging to no rank. */
  unattributed: string;
  top10_sum: string;
  top100_sum: string;
  address_count: number;
  utxo_count: number;
  ranked_count: number;
  limit: number;
  offset: number;
  /** When the ranking was made (RFC 3339). Null when not known. */
  updated_at: string | null;
  verified: boolean | null;
  verified_at: string | null;
  entries: RichListEntry[];
  distribution: RichListBucket[];
}

// ---- market, supply, stats ------------------------------------------------------

export interface MarketQuote {
  usd: number;
  /** Decimal string, USD. */
  market_cap: string | null;
  volume_24h: string | null;
  /** Whole coins, as reported by the market feed. */
  circulating_supply: string | null;
  chg_24h: number | null;
  /** When the quote was taken (RFC 3339). */
  ts: string;
  /** Seconds since `ts`. */
  age_secs: number;
  /**
   * The feed has not updated for a while (default: 30 minutes). The price is
   * the last real one, but it is not live — show its age.
   */
  stale: boolean;
  source: string;
}

/** Circulating supply measured by our own node. Exact, in base units. */
export interface SupplyFromScan {
  sats: string;
  source: string;
  height: number;
  taken_at: string;
  utxo_count: number | null;
}

/** Circulating supply from the market feed, in WHOLE COINS — not base units. */
export interface SupplyFromMarket {
  coins: string;
  source: string;
}

export type Supply = SupplyFromScan | SupplyFromMarket;

export interface ChainStats {
  chain: string;
  ticker: string;
  decimals: number;
  /** The newest block we have sampled, a little behind the tip. Null, like all that is measured, without samples. */
  height: string | null;
  difficulty: number | null;
  hashrate: number | null;
  hashrate_window_blocks: number | null;
  block_target_secs: number;
  block_interval_24h_secs: number | null;
  blocks_24h: string | null;
  samples_full_24h: string | null;
  txs_per_block_24h: number | null;
  /** Null on chains with no market we can quote — never a price of 0. */
  market: MarketQuote | null;
  market_note: string | null;
  /** Null when we hold no figure. */
  supply: Supply | null;
}

// ---- charts ---------------------------------------------------------------------

export type ChartRange = "24h" | "7d" | "30d" | "1y" | "all";

export interface Charts {
  chain: string;
  ticker: string;
  decimals: number;
  range: string;
  from: number;
  to: number;
  bucket_secs: number;
  block_target_secs: number;
  /** Sampled blocks per bucket. A sampled total is not a total; see `samples_full`. */
  stride_blocks: number;
  samples: number;
  samples_full: number;
  complete: boolean;
  /** Bucket start times (unix seconds), aligned with every series. */
  t: number[];
  /** Samples per bucket. */
  n: number[];
  series: {
    difficulty: Array<number | null>;
    hashrate: Array<number | null>;
    block_interval: Array<number | null>;
    /** Null on chains with no per-block economics (header-only chains). */
    block_size: Array<number | null> | null;
    tx_count: Array<number | null> | null;
    fee_rate: Array<number | null> | null;
  };
}

export interface MarketCharts {
  chain: string;
  range: string;
  has_market: boolean;
  market_note: string | null;
  market: { day: string[]; usd: Array<number | null>; market_cap: Array<string | null> } | null;
  supply: Array<{ t: number; height: number; sats: string; source: string }>;
}

export interface HolderCharts {
  chain: string;
  range: string;
  /** Number of daily snapshots behind the series; one means "still collecting". */
  snapshots: number;
  /** Null when `range` has no snapshot. */
  since: number | null;
  t: number[];
  /**
   * Whether the snapshot passed the check against the node: false when it
   * failed, null when it never had one. Sent since API v0.8.0.
   */
  verified?: Array<boolean | null>;
  /** Null where `verified` is not true (since API v0.8.0). */
  supply: Array<string | null>;
  address_count: number[];
  top10: string[];
  top100: string[];
  top1000: string[];
  addresses: Array<{ address: string; rank: number; t: number[]; balance: string[] }>;
}

// ---- mempool and fees -------------------------------------------------------------

export interface MempoolInfo {
  count: number;
  vsize: number;
  /** Null when it could not be measured. Never 0 for unknown. */
  total_fee: Sats | null;
  /** Absent when `total_fee` is null. */
  total_fee_str?: string;
}

export interface MempoolTxs {
  count: number;
  /**
   * `fee` (with `fee_str`) and `vsize` are null when the node does not state them. `feerate` is
   * null without both, or when `vsize` is 0 (Litecoin's MWEB-only transactions).
   */
  txs: Array<{
    txid: string;
    fee: Sats | null;
    fee_str: string | null;
    vsize: number | null;
    feerate: number | null;
    time: number;
  }>;
  /** Transactions with a null `feerate` are in `count` but in no band. */
  histogram: Array<{ from: number | null; to: number | null; count: number; vsize: number }>;
}

/** Base units per vbyte. */
export interface FeeEstimate {
  fastest: number;
  half_hour: number;
  hour: number;
  economy: number;
  minimum: number;
}

// ---- fleet-wide -------------------------------------------------------------------

export interface OverviewChain {
  id: string;
  name: string;
  ticker: string;
  color: string;
  decimals: number;
  model: string;
  /** While false, `height`, `headers` and `tip_hash` are placeholders (0 and ""), not measurements. */
  online: boolean;
  state: string;
  height: number;
  headers: number;
  tip_hash: string;
  /** The tip block's own timestamp, read from the node. Null when it did not answer in time. */
  tip_time: number | null;
  difficulty: number | null;
  hashrate: number | null;
  /** 30 days of daily mean hashrate; null for a day with no sample, or as a whole when there is none. */
  hashrate_30d: Array<number | null> | null;
  /** 30 closed days of daily closing price, USD. Null without a market quote. */
  price_30d: Array<number | null> | null;
  block_target_secs: number;
  block_interval_24h_secs: number | null;
  blocks_24h: string | null;
  txs_per_block_24h: number | null;
  mempool: { count: number; vsize: number } | null;
  market: MarketQuote | null;
  market_note: string | null;
  /** Null when we hold no figure. */
  supply: Supply | null;
  /** The chain's rich list has finished building. */
  richlist: boolean;
  /** Null when not known. */
  indexer_online: boolean | null;
}

export interface Overview {
  /** Ordered by market cap, largest first; chains with no quote come last. */
  chains: OverviewChain[];
  default_chain: string;
  generated_at: number;
  hashrate_30d_from: number;
  hashrate_30d_bucket_secs: number;
  price_30d_from: number;
  price_30d_bucket_secs: number;
}

export interface SearchResult {
  chain: string;
  kind: "tx" | "block" | "address" | string;
  id: string;
  height?: number;
  confirmed?: boolean;
  /** Transactions only: the reorged-out block that alone holds it. */
  orphaned_block?: string;
  /**
   * Addresses only. False: a valid address of a kind the chain's index cannot
   * look up, so that it has no history here says nothing. Absent otherwise.
   */
  indexed?: false;
  /** Absent means "could not establish", which is not zero. */
  tx_count?: number;
}

export interface SearchResponse {
  query: string;
  kind: string;
  /** Ranked by where the query actually has history. Can name several chains. */
  results: SearchResult[];
  /**
   * False means "not found" was NOT established: some chains did not answer in
   * time (`inconclusive`). Do not show an empty result as "does not exist"
   * without checking this.
   */
  complete: boolean;
  inconclusive: string[];
  /** Present when `query` is nothing we recognise. */
  note?: string;
}

export interface NodeStatus {
  id: string;
  name: string;
  ticker: string;
  color: string;
  enabled: boolean;
  /** While false, the node's figures below are placeholders (0 and ""), not measurements. */
  online: boolean;
  state: string;
  blocks: number;
  headers: number;
  verification_progress: number;
  peers: number;
  best_block_hash: string;
  indexer?: {
    kind: string;
    primary_label: string;
    primary_online: boolean;
    backup_label: string | null;
    backup_online: boolean | null;
  };
}

export interface Plan {
  id: string;
  name: string;
  blurb: string;
  usd_month: number | null;
  monthly_cu: number | null;
  rate_per_sec: number;
  max_keys: number | null;
}

export interface Pricing {
  /** False while the API is free in preview: usage is recorded, nothing is billed. */
  enforced: boolean;
  enabled: boolean;
  plans: Plan[];
  free_monthly_cu: number;
  cu_per_usd: number;
  min_usd: number;
  endpoint_costs: Record<string, number>;
  auth_methods: { siwe: boolean; email: boolean };
  [k: string]: unknown;
}

export interface Usage {
  [k: string]: unknown;
}

// ---- mining pools and value pools ---------------------------------------------------

export interface MiningPoolShare {
  name: string;
  slug: string;
  blocks: number;
  /** Fraction of `blocks` in the window, 0–1. */
  share: number;
}

export interface MiningPools {
  chain: string;
  range: string;
  /** Window start (unix seconds); null for `range=all`. */
  from: number | null;
  /** Oldest block we hold (unix seconds); null when we hold none. */
  collected_since: number | null;
  /** False when the window reaches back past `collected_since`; shares then cover only what we hold. */
  complete: boolean;
  blocks: number;
  identified: number;
  pools: MiningPoolShare[];
  /** Blocks no pool tag or address matched. Reported, never dropped. */
  unidentified: { blocks: number; share: number };
}

export interface SupplyBreakdown {
  chain: string;
  ticker: string;
  decimals: number;
  range: string;
  /** `valuepools` (Zcash family), `mweb` (Litecoin, Junkcoin) or `dash_credit` (Dash). */
  source: string;
  /** Pool names, e.g. `sapling`, `orchard`, `mweb`, `platform_credit`. */
  pools: string[];
  from: number;
  to: number;
  bucket_secs: number;
  stride_blocks: number;
  /** The pool's first block (0 on the Zcash family). */
  activation_height: number;
  collected_from: number;
  /** True once collection reaches `activation_height`. */
  complete_history: boolean;
  /** Newest stored block. Balances are decimal strings in base units; null means not tracked then. */
  latest: { height: number; time: number; pools: Record<string, string | null> };
  /** Bucket start times (unix seconds), aligned with every series. */
  t: number[];
  /** Per pool: balance after the last block in each bucket, decimal string; null means not tracked then, never zero. */
  series: Record<string, Array<string | null>>;
}

/** The former name of `SupplyBreakdown`. */
export type ValuePoolCharts = SupplyBreakdown;

// ---- MWEB (Litecoin) ------------------------------------------------------------------

export interface MwebSummary {
  chain: string;
  height: number;
  time: number;
  /** Pool balance from the block header, decimal string in base units. */
  pool_sats: string;
  /** Cumulative count of MWEB outputs ever created, NOT a live UTXO count. Decimal string. */
  outputs_ever_created: string;
  activation_height: number;
  collected_from: number;
  /** False until the ledger reaches MWEB activation. */
  complete_history: boolean;
  last_24h: {
    blocks: number;
    peg_ins: number;
    peg_outs: number;
    pegged_in_sats: string;
    pegged_out_sats: string;
    /** Signed decimal string. */
    pool_change_sats: string;
  };
}

export interface MwebPeg {
  direction: "in" | "out";
  txid: string;
  vout: number;
  height: number;
  time: number;
  block_hash: string;
  amount_sats: string;
  /** Peg-outs only. A peg-in's destination is inside MWEB and is not public. */
  to_address?: string;
}

export interface MwebPegs {
  chain: string;
  /** Null while nothing is collected. */
  collected_from: number | null;
  complete_history: boolean;
  /**
   * Pass as `before` for the next page; null when there is none. A page ends
   * with a whole block, so it can hold more than `limit` entries.
   */
  next_before: number | null;
  pegs: MwebPeg[];
}

export interface MwebSupply {
  chain: string;
  range: string;
  bucket_secs: number;
  /** Null while nothing is collected. */
  collected_from: number | null;
  complete_history: boolean;
  /** Bucket start times (unix seconds), aligned with every series. */
  t: number[];
  /** Pool balance at the end of each bucket, decimal string in base units. */
  pool_sats: string[];
  pegged_in_sats: string[];
  pegged_out_sats: string[];
  peg_ins: number[];
  peg_outs: number[];
}

// ---- masternodes (Dash) ---------------------------------------------------------------

export interface MasternodeTypeCounts {
  total: number;
  enabled: number;
  pose_banned: number;
}

export interface MasternodeSummary {
  chain: string;
  /** Unix seconds. */
  updated: number;
  total: number;
  enabled: number;
  pose_banned: number;
  pose_penalized: number;
  revoked: number;
  /** Keyed by type: `Regular`, `Evo`. */
  by_type: Record<string, MasternodeTypeCounts>;
  /** ProTx format (BLS key scheme), NOT the software version. */
  protx_versions: Array<{ version: number; count: number }>;
  /** From the network crawler; `crawled` of `enabled` is the coverage. */
  software_versions: { crawled: number; versions: Array<{ agent: string; count: number }> };
  address_families: Array<{ family: string; count: number }>;
  /** An estimate: enabled Regular + 4 × enabled Evo blocks. */
  payment_cycle: { blocks: number; secs: number; estimate: boolean };
  /** Newest payment the list records; measure `last_paid_height` against this. */
  list_height: number;
  /** Null while no payment is collected. */
  payments_collected_from: number | null;
  payments_24h: {
    blocks: number;
    through_height: number;
    to_masternodes_sats: string;
    /** Dash Platform credit-pool share, never part of `to_masternodes_sats`. */
    to_platform_sats: string;
  };
  /** Event counts over 7 days, keyed by event; a key with no events may be absent. */
  events_7d: Record<string, number>;
}

export interface Masternode {
  protx: string;
  /** `Regular` or `Evo`. */
  type: string;
  /** e.g. `ENABLED`, `POSE_BANNED`. */
  status: string;
  /** `ip:port`. */
  address: string;
  payee: string;
  /** ProTx format (BLS key scheme), NOT the software version. */
  protx_version: number;
  /** Null when not known. */
  registered_height: number | null;
  /** Null means never paid. */
  last_paid_height: number | null;
  consecutive_payments: number;
  pose_penalty: number;
  /** Null means not banned. */
  pose_ban_height: number | null;
  pose_revived_height: number | null;
  revocation_reason: number;
}

export interface MasternodeList {
  chain: string;
  count: number;
  masternodes: Masternode[];
}

export interface MasternodeEvent {
  /** `registered`, `pose_banned`, `revived`, `revoked` or `removed`. */
  event: string;
  detail: string;
  height: number;
  time: number;
  protx: string;
}

export interface MasternodeEvents {
  chain: string;
  events: MasternodeEvent[];
  /**
   * Unix time to pass as `before` for the next page; null when there is none.
   * Events of one moment stay together, so a page can hold more than `limit`.
   */
  next_before: number | null;
}

export interface MasternodePayment {
  protx: string;
  payee: string;
  height: number;
  time: number;
  block_hash: string;
  amount_sats: string;
  /** Dash Platform credit-pool share of the same block, paid to an OP_RETURN. */
  platform_sats: string;
}

export interface MasternodePayments {
  chain: string;
  payments: MasternodePayment[];
  /** Block height to pass as `before` for the next page; null when there is none. */
  next_before: number | null;
}

export interface MasternodeDetail {
  chain: string;
  /** Current state, or the last known one if it left the list (`in_list: false`). */
  masternode: Masternode & {
    in_list: boolean;
    owner_address: string;
    voting_address: string;
    collateral_address: string;
  };
  /** Its last 50 payouts. */
  payments: MasternodePayment[];
  /** Totals over the payouts we hold (since `payments_collected_from`). */
  payments_total: { count: number; amount_sats: string };
  payments_collected_from: number;
  events: Array<Omit<MasternodeEvent, "protx">>;
}

// ---- P2P network crawler -------------------------------------------------------------

export interface P2PNetwork {
  chain: string;
  crawled_at: number;
  /** Nodes that accept inbound connections; no crawler can see the others. */
  reachable: number;
  unreachable_ipv4: number;
  /** Known from gossip but not tested: our server has no IPv6 route. */
  ipv6_untested: number;
  /** Height of each reachable node relative to our tip when probed. */
  heights: { synced: number; behind: number; far_behind: number; ahead: number; unknown: number };
  agents: Array<{ agent: string; count: number }>;
  protocols: Array<{ protocol: number; count: number }>;
  ports: Array<{ port: number; count: number }>;
  pass: {
    started: number;
    finished: number;
    tried: number;
    /** Peers judged to belong to another chain or fork. */
    foreign: number;
    our_tip: number;
    our_protocol: number;
  };
}

export interface P2PNode {
  /** `ip:port`. */
  addr: string;
  agent: string;
  protocol: number;
  /** Service flags, hex. */
  services: string;
  /** Height when probed; null when the node did not say. */
  height: number | null;
  /** `synced`, `behind`, `far_behind`, `ahead` or `unknown`. */
  height_state: string;
  /** TCP connect time from our server: a hint of distance, not a ping. */
  connect_ms: number;
  first_seen: number;
  last_seen: number;
}

export interface P2PNodeList {
  chain: string;
  crawled_at: number;
  count: number;
  nodes: P2PNode[];
}

export interface AddnodeList {
  chain: string;
  crawled_at: number;
  count: number;
  /** `addnode=ip:port` lines. */
  lines: string[];
  /** The same lines joined by newlines, ready for a conf file. */
  conf: string;
}
