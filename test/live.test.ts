/**
 * Against the real API. Opt-in (`npm run test:live`), never in CI: it spends
 * anonymous quota and depends on the network.
 */
import { describe, expect, it } from "vitest";
import { CcnodesApiError, CcnodesClient, exactAmount, toBigInt } from "../src/index.js";
import { operationsOf, uncovered } from "./coverage.js";

const live = process.env.CCNODES_LIVE === "1";
const c = new CcnodesClient({ baseUrl: process.env.CCNODES_BASE_URL, appId: "ccnodes-sdk-tests" });
const decimalString = /^-?\d+$/;

describe.skipIf(!live)("live API", () => {
  it("fleet-wide endpoints", async () => {
    const chains = await c.listChains();
    expect(chains.length).toBeGreaterThan(5);
    for (const ch of chains) expect(ch.params!.pubkey_prefix_hex).toMatch(/^[0-9a-f]{2,4}$/);
    const ov = await c.overview();
    expect(ov.chains[0]!.tip_time).toBeGreaterThan(1.7e9);
    const s = await c.search("1");
    expect(s.complete === true || s.inconclusive.length > 0).toBe(true);
    expect((await c.status()).length).toBeGreaterThan(5);
  }, 60_000);

  for (const chain of ["bitcoin", "litecoin", "dogecoin", "ycash", "zcash"]) {
    it(`per-chain endpoints: ${chain}`, async () => {
      const tip = await c.tip(chain);
      const [byHeight] = await Promise.all([c.block(chain, tip.height - 3)]);
      const byHash = await c.block(chain, byHeight.id);
      expect(byHash.height).toBe(tip.height - 3);
      const recent = await c.blocks(chain, { limit: 10 });
      const busy = recent.find((b) => b.tx_count > 1) ?? recent[0]!;
      const txs = await c.blockTxs(chain, busy.id, { limit: 5 });
      expect(txs.length).toBeGreaterThan(0);
      const spend = txs.find((t) => !t.vin.some((v) => v.is_coinbase));
      if (spend) {
        expect(spend.fee).toBeDefined(); // #139: block txs carry fees on every chain
        const single = await c.tx(chain, spend.txid);
        // With many inputs the block's list can resolve them all where `tx` does
        // not. The fee is then unknown there, never a different one.
        const unresolved = [...single.vin, ...(single.pqvin ?? [])].some((v) => !v.prevout);
        expect(toBigInt(single.fee)).toBe(unresolved ? null : toBigInt(spend.fee));
        expect((await c.txHex(chain, spend.txid)).length).toBeGreaterThan(100);
        const addr = spend.vout.find((o) => o.scriptpubkey_address)?.scriptpubkey_address;
        // The history endpoints cost the server work proportional to the
        // address's history. On a mega-address that is tens of seconds of
        // indexer time per call, and repeating it once wedged a production
        // indexer (ccnodes.net#148). A test suite must not do that, so it only
        // walks modest addresses.
        const st = addr ? await c.address(chain, addr) : undefined;
        if (addr) expect(st!.address).toBe(addr);
        if (addr && st && st.available !== false && st.chain_stats.tx_count < 500) {
          await c.addressTxs(chain, addr);
          await c.addressUtxos(chain, addr).catch((e) => expect(e).toBeInstanceOf(CcnodesApiError));
          const bh = await c.balanceHistory(chain, addr);
          expect(typeof bh.available).toBe("boolean");
        }
      }
      expect(typeof (await c.mempool(chain)).count).toBe("number");
      await c.mempoolTxs(chain);
      expect((await c.fees(chain)).minimum).toBeGreaterThanOrEqual(0);
      const stats = await c.stats(chain);
      if (stats.market) expect(typeof stats.market.stale).toBe("boolean");
      const ch = await c.charts(chain, { range: "7d" });
      expect(ch.t.length).toBe(ch.series.hashrate.length);
      await c.marketCharts(chain, { range: "30d" });
      try {
        const rl = await c.richList(chain, { limit: 3 });
        expect(rl.entries.length).toBe(3);
        expect(typeof rl.entries[0]!.balance).toBe("string");
      } catch (e) {
        const { isBuilding, reason } = e as CcnodesApiError; // still scanning, or no list at all
        expect(isBuilding || reason === "no-rich-list").toBe(true);
      }
    }, 120_000);
  }

  it("keeps a TrumPOW amount past 2^53 exact", async () => {
    // The rich list's top address holds far more than 2^53 base units.
    const rl = await c.richList("trumpow", { limit: 1 });
    const top = rl.entries[0]!;
    expect(toBigInt(top.balance)! > BigInt(Number.MAX_SAFE_INTEGER)).toBe(true);
    // Its address summary returns the same magnitude as JSON NUMBERS; lossless
    // parsing must hand them back as exact strings, not rounded floats.
    const st = await c.address("trumpow", top.address);
    const funded = st.chain_stats.funded_txo_sum;
    if (typeof funded === "string") expect(funded).toMatch(/^\d{16,}$/);
    else expect(Number.isSafeInteger(funded)).toBe(true);
  }, 60_000);

  it("sends an exact string beside a large amount", async () => {
    const tx = await c.tx("trumpow", "45e7a29e9a61701afa566ef7cd83412b4bfbb7dc72b3d192ec5a19c2e98fe638");
    expect(tx.vout[0]!.value_str).toBe("534940497967106400");
    expect(exactAmount(tx.vout[0]!.value, tx.vout[0]!.value_str)).toBe(534940497967106400n);
  }, 30_000);

  it("reads every unspent output of an address with several pages", async () => {
    const ranking = await c.richList("trumpow", { limit: 100 });
    const holder = ranking.entries.find((e) => e.utxo_count > 2500 && e.utxo_count < 20_000);
    expect(holder).toBeDefined();
    const list = await c.allAddressUtxos("trumpow", holder!.address);
    expect(list.utxos.length).toBe(list.totalCount);
    expect(list.totalCount).toBeGreaterThan(2000);
    expect(list.asOfHeight).toBeGreaterThan(0);
  }, 120_000);

  it("pages an address's history from the last txid", async () => {
    const holder = (await c.richList("trumpow", { limit: 1 })).entries[0]!;
    const newest = await c.addressTxs("trumpow", holder.address, { after: "" });
    expect(newest.length).toBeGreaterThanOrEqual(25);
    const older = await c.addressTxs("trumpow", holder.address, { after: newest.at(-1)!.txid });
    const seen = new Set(newest.map((t) => t.txid));
    expect(older.length > 0 && older.every((t) => !seen.has(t.txid))).toBe(true);
  }, 30_000);

  it("names the reorged-out block of an orphaned transaction", async () => {
    const txid = "50dedf0d78d2dbd2ff838a80c2c5e54bed20285257b4d438bff7d6c1b1ce6120";
    const { status } = await c.tx("shibacoin", txid);
    expect(status.confirmed).toBe(false);
    const block = await c.block("shibacoin", status.orphaned_block!);
    expect(block.in_best_chain).toBe(false);
    const hit = (await c.search(txid)).results.find((r) => r.chain === "shibacoin");
    expect(hit!.orphaned_block).toBe(status.orphaned_block);
  }, 30_000);

  it("every data operation in the live spec has an SDK method", async () => {
    // Drift check: a new server endpoint fails here until the SDK covers it
    // (or lists it in NOT_IN_SDK). Refresh the offline copy with
    // `npm run snapshot:openapi`.
    const spec = await c.get<{ paths: Record<string, Record<string, unknown>> }>("/openapi.json");
    expect(uncovered(operationsOf(spec))).toEqual([]);
  }, 30_000);

  it("mining and value pools", async () => {
    const p = await c.pools("bitcoin", { range: "7d" });
    expect(typeof p.complete).toBe("boolean");
    expect(p.identified + p.unidentified.blocks).toBe(p.blocks);
    for (const chain of ["zcash", "ycash", "litecoin", "junkcoin", "dash"]) {
      const v = await c.supplyBreakdown(chain, { range: "7d" });
      expect(v.pools.length).toBeGreaterThan(0);
      for (const pool of v.pools) {
        expect(v.series[pool]!.length).toBe(v.t.length);
        for (const x of v.series[pool]!) if (x !== null) expect(x).toMatch(decimalString);
      }
    }
    const missing = await c.supplyBreakdown("bitcoin").catch((e) => e);
    expect((missing as CcnodesApiError).status).toBe(404);
  }, 60_000);

  it("MWEB (litecoin)", async () => {
    const m = await c.mweb("litecoin");
    expect(m.pool_sats).toMatch(decimalString);
    const pegs = await c.mwebPegs("litecoin", { direction: "out", limit: 5 });
    expect(pegs.pegs.every((x) => x.direction === "out" && typeof x.to_address === "string")).toBe(true);
    const ins = await c.mwebPegs("litecoin", { direction: "in", limit: 5 });
    expect(ins.pegs.every((x) => x.to_address === undefined)).toBe(true);
    const sup = await c.mwebSupply("litecoin", { range: "7d" });
    expect(sup.pool_sats.length).toBe(sup.t.length);
  }, 60_000);

  it("masternodes (dash)", async () => {
    const s = await c.masternodes("dash");
    expect(s.payments_24h.to_platform_sats).toMatch(decimalString);
    expect(s.payment_cycle.estimate).toBe(true);
    // Filtered: the full list is about 1 MB.
    const list = await c.masternodeList("dash", { status: "banned", type: "evo" });
    expect(list.masternodes.length).toBe(list.count);
    // Pages end with a whole moment, so small ones lose nothing that a big one has.
    const first = await c.masternodeEvents("dash", { limit: 3 });
    const second = await c.masternodeEvents("dash", { limit: 3, before: first.next_before! });
    const small = [...first.events, ...second.events];
    const big = await c.masternodeEvents("dash", { limit: 200 });
    const { time } = small.at(-1)!;
    expect(small).toEqual(big.events.filter((e) => e.time >= time).slice(0, small.length));
    expect(big.events.filter((e) => e.time >= time)).toHaveLength(small.length);
    const pay = await c.masternodePayments("dash", { limit: 3 });
    expect(pay.payments[0]!.amount_sats).toMatch(decimalString);
    const one = await c.masternode("dash", pay.payments[0]!.protx);
    expect(one.masternode.protx).toBe(pay.payments[0]!.protx);
    expect(typeof one.masternode.in_list).toBe("boolean");
  }, 60_000);

  it("what we cannot know is said, not left out (API v0.8, v0.9)", async () => {
    const h = await c.holderCharts("shibacoin", { range: "1y" });
    expect(h.verified).toHaveLength(h.t.length);
    h.supply.forEach((supply, i) => expect(supply !== null, `snapshot ${i}`).toBe(h.verified![i] === true));

    const block = await c.block("dogecoin", 600_005); // its miner took 0.0001 of 10,000
    expect([block.subsidy_str, block.total_fees_str]).toEqual(["1000000000000", "0"]);
    expect((await c.block("dogecoin", 144_999)).subsidy).toBeUndefined(); // a random reward

    const refused = await c.address("bitcoin", "notanaddress").catch((e) => e);
    expect([refused.status, refused.reason]).toEqual([400, "invalid-address"]);
  }, 60_000);

  it("P2P nodes", async () => {
    const n = await c.p2pNodes("dogecoin");
    expect(n.reachable).toBeGreaterThan(0);
    const list = await c.p2pNodeList("dogecoin");
    expect(list.nodes.length).toBe(list.count);
    const a = await c.addnodes("bitcoin", { limit: 3 });
    expect(a.lines.join("\n")).toBe(a.conf);
    const txt = await c.addnodesText("bitcoin", { limit: 3 });
    expect(txt.split("\n").every((l) => l.startsWith("addnode="))).toBe(true);
  }, 60_000);
});
