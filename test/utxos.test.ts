import { afterEach, describe, expect, it } from "vitest";
import { CcnodesApiError, CcnodesClient, CcnodesIncompleteListError, exactAmount } from "../src/index.js";
import { fakeUtxoServer, mockFetch, type FakeOutput } from "./helpers.js";

const LARGE = 534940497967106400n; // trumpow 45e7a29e9a61…98e638:0

const output = (n: number, value = LARGE + BigInt(n)): FakeOutput => ({
  txid: n.toString(16).padStart(64, "0"),
  vout: n % 3,
  value,
  height: 500 + Math.floor(n / 4), // several outputs share a block
});
const outputs = (count: number) => Array.from({ length: count }, (_, n) => output(n));

let server: Awaited<ReturnType<typeof fakeUtxoServer>>;
afterEach(() => server?.close());

async function start(count: number, pageSize: number) {
  server = await fakeUtxoServer(outputs(count), pageSize);
  return new CcnodesClient({ baseUrl: server.baseUrl, maxRetries: 0 });
}

describe("addressUtxoPage", () => {
  it("returns a page with the totals of the whole list and where to go on", async () => {
    const client = await start(10, 4);
    const page = await client.addressUtxoPage("trumpow", "addr1");
    expect(page.utxos).toHaveLength(4);
    expect(page).toMatchObject({ totalCount: 10, totalValue: (LARGE * 10n + 45n).toString(), asOfHeight: 1000 });
    const next = await client.addressUtxoPage("trumpow", "addr1", { after: page.nextAfter! });
    expect(server.state.requests).toEqual([null, page.nextAfter]);
    expect(next.utxos[0]!.txid).not.toBe(page.utxos[3]!.txid);
  });

  it("has null for a live answer's height and for no next page", async () => {
    const client = await start(3, 4);
    server.state.height = null;
    expect(await client.addressUtxoPage("trumpow", "addr1")).toMatchObject({ asOfHeight: null, nextAfter: null });
  });

  it("refuses an answer that does not say how much there is", async () => {
    for (const missing of ["x-total-count", "x-total-value"]) {
      const headers: Record<string, string> = { "x-total-count": "0", "x-total-value": "0" };
      delete headers[missing];
      const client = new CcnodesClient({ baseUrl: "https://example.test/v1", fetch: mockFetch({ body: [], headers }).fn });
      await expect(client.addressUtxoPage("trumpow", "addr1")).rejects.toThrow(CcnodesIncompleteListError);
    }
  });
});

describe("allAddressUtxos", () => {
  it("reads every page, exactly", async () => {
    // One page; ends inside a page; ends exactly at one (the last is then empty).
    for (const [count, pageSize, requests] of [[0, 4, 1], [3, 4, 1], [4, 4, 1], [10, 4, 3], [12, 4, 4]] as const) {
      const client = await start(count, pageSize);
      const list = await client.allAddressUtxos("trumpow", "addr1");
      expect(new Set(list.utxos.map((u) => `${u.txid}:${u.vout}`)).size).toBe(count);
      expect(list.totalCount).toBe(count);
      const sum = list.utxos.reduce((total, u) => total + exactAmount(u.value, u.value_str), 0n);
      expect(list.totalValue).toBe(sum.toString());
      expect(server.state.requests).toHaveLength(requests);
      await server.close();
    }
  });

  it("starts again when the list changes while it is read", async () => {
    const client = await start(10, 4);
    server.state.beforeAnswer = (requestCount) => {
      if (requestCount !== 2) return;
      server.state.height = 1001;
      server.state.outputs = [...outputs(10).slice(1), output(40)]; // one spent, one received
    };
    const list = await client.allAddressUtxos("trumpow", "addr1");
    expect(list.asOfHeight).toBe(1001);
    const read = list.utxos.map((u) => u.txid).sort();
    expect(read).toEqual(server.state.outputs.map((o) => o.txid).sort());
    expect(server.state.requests.filter((after) => after === null)).toHaveLength(2);
  });

  it("starts again when only the height changed", async () => {
    const client = await start(10, 4);
    server.state.beforeAnswer = (requestCount) => {
      if (requestCount === 3) server.state.height = 1001;
    };
    expect((await client.allAddressUtxos("trumpow", "addr1")).asOfHeight).toBe(1001);
    expect(server.state.requests).toHaveLength(6);
  });

  it("throws when the list never holds still, and says what it had", async () => {
    const client = await start(10, 4);
    server.state.beforeAnswer = (requestCount) => {
      server.state.height = 1000 + requestCount;
    };
    const error = await client.allAddressUtxos("trumpow", "addr1", { maxRestarts: 1 }).catch((e) => e);
    expect(error).toBeInstanceOf(CcnodesIncompleteListError);
    expect(error.message).toMatch(/changed/);
    expect(server.state.requests.filter((after) => after === null)).toHaveLength(2);
  });

  it("throws when the server says there is more but not where", async () => {
    const client = await start(10, 4);
    server.state.editHeaders = ({ "x-next-after": _lost, ...headers }) => headers;
    const error = await client.allAddressUtxos("trumpow", "addr1", { maxRestarts: 0 }).catch((e) => e);
    expect(error).toBeInstanceOf(CcnodesIncompleteListError);
    expect(error.message).toMatch(/4 of 10/);
  });

  it("throws when the outputs do not add up to the stated value", async () => {
    const client = await start(3, 4);
    server.state.editHeaders = (headers) => ({ ...headers, "x-total-value": String(BigInt(headers["x-total-value"]!) + 1n) });
    await expect(client.allAddressUtxos("trumpow", "addr1", { maxRestarts: 0 })).rejects.toThrow(CcnodesIncompleteListError);
  });

  it("does not loop on a cursor that leads nowhere", async () => {
    const client = await start(10, 4);
    server.state.editHeaders = (headers) => ({ ...headers, "x-next-after": `503:${"0".repeat(64)}:0` });
    await expect(client.allAddressUtxos("trumpow", "addr1", { maxRestarts: 0 })).rejects.toThrow(CcnodesIncompleteListError);
    expect(server.state.requests.length).toBeLessThan(5);
  });

  it("throws, and returns nothing, when a later page fails", async () => {
    const client = await start(10, 4);
    server.state.override = (after, res) => {
      if (after === null) return false;
      res.writeHead(503).end('{"error":"the address index is slow right now","reason":"index-slow"}');
      return true;
    };
    const error = await client.allAddressUtxos("trumpow", "addr1").catch((e) => e);
    expect(error).toBeInstanceOf(CcnodesApiError);
    expect(error.status).toBe(503);
  });

  it("stops when aborted", async () => {
    const client = await start(10, 4);
    const abort = new AbortController();
    server.state.beforeAnswer = () => abort.abort();
    await expect(client.allAddressUtxos("trumpow", "addr1", { signal: abort.signal })).rejects.toThrow();
    expect(server.state.requests).toHaveLength(1);
  });
});
