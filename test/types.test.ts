/**
 * What the types promise. The assertions are checked by the compiler
 * (`npm run typecheck`); at run time they do nothing. The objects are real
 * answers, shortened, so a field the API sends and the type lacks fails too.
 */
import { describe, expectTypeOf, it } from "vitest";
import type {
  AddressRank,
  AddressStats,
  BalanceHistory,
  Block,
  MempoolInfo,
  MempoolTxs,
  OverviewChain,
  RichList,
  Sats,
  SearchResult,
  Supply,
  Transaction,
  TxOut,
  TxStatus,
  Utxo,
} from "../src/index.js";

describe("types", () => {
  it("what can be unknown must be checked before use", () => {
    expectTypeOf<Transaction["size"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Transaction["weight"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Transaction["vsize"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Transaction["fee"]>().toEqualTypeOf<Sats | undefined>();
    expectTypeOf<Transaction["fee_str"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<Block["weight"]>().toEqualTypeOf<number | undefined>();
    expectTypeOf<Block["previousblockhash"]>().toEqualTypeOf<string | null>();
    expectTypeOf<RichList["height"]>().toEqualTypeOf<number | null>();
    expectTypeOf<RichList["updated_at"]>().toEqualTypeOf<string | null>();
    expectTypeOf<AddressRank["height"]>().toEqualTypeOf<number | null | undefined>();
    expectTypeOf<AddressStats["available"]>().toEqualTypeOf<boolean | undefined>();
    expectTypeOf<AddressStats["unmeasured"]>().toEqualTypeOf<string[] | undefined>();
    expectTypeOf<TxStatus["orphaned_block"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<OverviewChain["hashrate"]>().toEqualTypeOf<number | null>();
    expectTypeOf<OverviewChain["supply"]>().toEqualTypeOf<Supply | null>();
  });

  it("an amount that is always sent has a string that is always sent", () => {
    expectTypeOf<TxOut["value_str"]>().toEqualTypeOf<string>();
    expectTypeOf<Utxo["value_str"]>().toEqualTypeOf<string>();
    expectTypeOf<AddressStats["chain_stats"]["funded_txo_sum_str"]>().toEqualTypeOf<string>();
    expectTypeOf<AddressStats["chain_stats"]["spent_txo_sum_str"]>().toEqualTypeOf<string>();
  });

  it("an unknown mempool fee: the string is absent in the summary and null in the list", () => {
    expectTypeOf<MempoolInfo["total_fee_str"]>().toEqualTypeOf<string | undefined>();
    expectTypeOf<MempoolTxs["txs"][number]["fee_str"]>().toEqualTypeOf<string | null>();
  });

  it("real answers fit", () => {
    const orphanedStatus: TxStatus = {
      confirmed: false,
      orphaned_block: "6debd0d63e887916b0c371a32d5edcdd4304d995f1668e0454f5f37917724ddf",
    };
    const orphanedHit: SearchResult = { chain: "shibacoin", kind: "tx", id: "50de", confirmed: false, orphaned_block: "6deb" };
    const unranked: AddressRank = { address: "TYut", rank: null, ranked_within: 1000 };
    // No weight, no size: a transaction whose node did not supply them.
    const sizeless: Transaction = { txid: "t", version: 1, locktime: 0, vin: [], vout: [], status: orphanedStatus };
    const unavailable: BalanceHistory = { address: "a", available: false, reason: "too-large", tx_count: null, max_txs: 2000, note: "" };
    const storedHistory: BalanceHistory = {
      address: "bc1q",
      as_of_height: 981250,
      available: true,
      block_points: 322,
      checked_against: "utxo_set",
      checked_against_utxos: true,
      checked_at_height: 981236,
      decimals: 8,
      downsampled: false,
      from: null,
      opening: null,
      received: "533475984316343",
      sent: "517774975978040",
      source: "stored",
      tx_count: 358,
      points: [{ balance: "1000000", delta: "1000000", h: 590368, t: 1565949629, txs: 1 }],
    };
    expectTypeOf([orphanedStatus, orphanedHit, unranked, sizeless, unavailable, storedHistory]).toBeArray();
  });
});
