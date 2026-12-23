import { createServer, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";

type Fixed = { status?: number; body?: unknown; text?: string; headers?: Record<string, string> };

/** A scripted fetch: each call takes the next handler, and every request is recorded. */
export type Handler = (req: { url: string; method: string; headers: Record<string, string>; body?: string }) =>
  | Fixed
  | Promise<Fixed>;

/** Handlers may be functions or fixed responses; a single one answers every call. */
export function mockFetch(handlers: Array<Handler | Fixed> | Handler | Fixed) {
  const calls: Array<{ url: string; method: string; headers: Record<string, string>; body?: string; cache?: RequestCache }> = [];
  let i = 0;
  const fn = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const headers: Record<string, string> = {};
    for (const [k, v] of Object.entries((init?.headers as Record<string, string>) ?? {})) headers[k.toLowerCase()] = v;
    const req = { url: String(input), method: init?.method ?? "GET", headers, body: init?.body as string | undefined, cache: init?.cache };
    calls.push(req);
    const h = Array.isArray(handlers) ? handlers[Math.min(i++, handlers.length - 1)]! : handlers;
    const r = typeof h === "function" ? await h(req) : h;
    const text = r.text ?? (r.body === undefined ? "" : JSON.stringify(r.body));
    return new Response(text, { status: r.status ?? 200, headers: r.headers });
  };
  return { fn: fn as typeof fetch, calls };
}

export interface FakeOutput {
  txid: string;
  vout: number;
  value: bigint;
  height: number;
}

/**
 * A real HTTP server that pages an address's unspent outputs as the API does:
 * newest first, the totals of the WHOLE list and its height in the headers, and
 * a cursor that still works once its output has been spent.
 */
export async function fakeUtxoServer(outputs: FakeOutput[], pageSize: number) {
  const state = {
    outputs,
    height: 1000 as number | null,
    /** Every `after` received; null for a first page. */
    requests: [] as Array<string | null>,
    /** Runs before a request is answered, with the number of requests so far. */
    beforeAnswer: (_requestCount: number): void | Promise<void> => {},
    /** Changes the headers of an answer. */
    editHeaders: (headers: Record<string, string>): Record<string, string> => headers,
    /** Set to answer something else; return true once done. */
    override: (_after: string | null, _res: ServerResponse): boolean => false,
  };
  const server = createServer(async (req, res) => {
    const after = new URL(req.url!, "http://localhost").searchParams.get("after");
    state.requests.push(after);
    await state.beforeAnswer(state.requests.length);
    if (state.override(after, res)) return;
    const newestFirst = [...state.outputs].sort((a, b) => b.height - a.height || (a.txid < b.txid ? -1 : a.txid > b.txid ? 1 : a.vout - b.vout));
    const isAfter = (o: FakeOutput) => {
      if (after === null) return true;
      const [height, txid, vout] = after.split(":") as [string, string, string];
      if (o.height !== Number(height)) return o.height < Number(height);
      return o.txid !== txid ? o.txid > txid : o.vout > Number(vout);
    };
    const page = newestFirst.filter(isAfter).slice(0, pageSize);
    const last = page.at(-1);
    const headers: Record<string, string> = {
      "content-type": "application/json",
      "x-total-count": String(newestFirst.length),
      "x-total-value": newestFirst.reduce((sum, o) => sum + o.value, 0n).toString(),
    };
    if (state.height !== null) headers["x-as-of-height"] = String(state.height);
    // As the API does: a full page may turn out to be the last, and then the next is empty.
    if (last && page.length === pageSize && newestFirst.length > page.length) {
      headers["x-next-after"] = `${last.height}:${last.txid}:${last.vout}`;
    }
    res.writeHead(200, state.editHeaders(headers));
    // By hand: JSON.stringify cannot write a number past 2^53.
    res.end(
      `[${page
        .map((o) => `{"txid":"${o.txid}","vout":${o.vout},"value":${o.value},"value_str":"${o.value}","status":{"confirmed":true,"block_height":${o.height}}}`)
        .join(",")}]`,
    );
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  return {
    state,
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/v1`,
    close: () =>
      new Promise((resolve) => {
        server.close(resolve);
        server.closeAllConnections(); // Node 18 otherwise waits for idle ones to time out
      }),
  };
}
