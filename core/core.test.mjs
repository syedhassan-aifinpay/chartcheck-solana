import test from "node:test";
import assert from "node:assert/strict";
import {
  analyse,
  EXAMPLE_DATE,
  isMint,
  SOL_MINT,
  validateClaim,
} from "./analysis.mjs";
import { archivedClaim, checkClaim } from "./provider.mjs";
const input = { mint: SOL_MINT, date: EXAMPLE_DATE, claim: "2.8" };
const now = Date.UTC(2026, 11, 3);
const spec = validateClaim(input, { now });
const rows = Array.from({ length: 24 }, (_, i) => [
  spec.start + i * 3600,
  100,
  101,
  99.5,
  100,
  10,
]);
const raw = (address, series = rows) => ({
  address,
  dex: "test",
  rows: series,
});
test("reference case reconstructs published prices from the two 24-hour series", () => {
  const r = archivedClaim();
  assert.equal(r.status, "intraday-only");
  assert.equal(r.coverage.comparable, 2);
  assert.deepEqual(
    r.pools.map((p) => p.highPct.toFixed(2)),
    ["2.77", "2.19"],
  );
  assert.deepEqual(
    r.pools.map((p) => p.closePct.toFixed(2)),
    ["-0.10", "-0.10"],
  );
  assert.equal(archivedClaim({ claim: "-0.1" }).status, "supported");
  assert.equal(archivedClaim({ claim: "-0.1038" }).status, "mixed");
  assert.equal(archivedClaim({ claim: "85.0200" }).status, "unsupported");
});
test("bad or incomplete calendar windows, precision and base58 addresses are rejected", () => {
  assert.equal(isMint(SOL_MINT), true);
  assert.equal(isMint("1".repeat(40)), false);
  for (const fields of [
    { mint: "SOL" },
    { date: "2026-02-30" },
    { date: "2026-12-03" },
    { claim: "-100.1" },
    { claim: "2e4" },
    { claim: "1.12345" },
    { interval: "week" },
  ]) {
    assert.throws(
      () => validateClaim({ ...input, ...fields }, { now }),
      (err) => err.status === 400,
    );
  }
});
test("missing boundary, insufficient coverage and invalid candles never support a verdict", () => {
  for (const series of [
    rows.slice(1),
    rows.slice(0, -1),
    rows.filter((_, i) => i % 2 === 0 || i === 23),
    rows.map((a) => [...a.slice(0, 5), 0]),
  ]) {
    const r = analyse(spec, [raw("aa"), raw("bb", series)]);
    assert.equal(r.status, "insufficient");
    assert.equal(r.pools[1].usable, false);
  }
  const r = analyse(spec, [
    raw("aa", [...rows].reverse().concat(rows[0])),
    raw("bb"),
  ]);
  assert.equal(r.pools[0].observed, 24);
});
test("dips use opening price as denominator, sign survives formatting", () => {
  const down = rows.map((a, i) =>
    i === 8 ? [a[0], 100, 101, 95, 100, 10] : a,
  );
  const s = validateClaim({ ...input, claim: "-4.5" }, { now });
  const r = analyse(s, [raw("aa", down), raw("bb")]);
  assert.equal(r.pools[0].lowPct.toFixed(1), "-5.0");
  assert.equal(r.status, "intraday-only");
});
const ids = [
  "Czfq3xZZDmsdGdUyrNLtRhGc47cXcZtLG4crryfu44zE",
  "3ucNos4NbumPLZNWztqGHNFFgkHeRMBQAVemeeomsUxv",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
];
function listed(address, mint = SOL_MINT) {
  return {
    attributes: { address, name: "SOL / USDC", pool_created_at: "2024-01-01" },
    relationships: {
      base_token: { data: { id: "solana_" + mint } },
      dex: { data: { id: "sample" } },
    },
  };
}
const ok = (data) => new Response(JSON.stringify(data));
const payload = (ohlcv_list) => ({
  data: { attributes: { ohlcv_list } },
  meta: { base: { address: SOL_MINT, symbol: "SOL" } },
});
test("enforces mint, deduplicates discovery, filters new pools, and separates partial provider failures", async () => {
  let calls = 0;
  const late = listed(ids[2]);
  late.attributes.pool_created_at = "2026-12-02T00:00:00Z";
  const fetchImpl = async (url) => {
    calls++;
    if (url.includes("/tokens/"))
      return ok({
        data: [
          listed(ids[0]),
          listed(ids[0]),
          listed(ids[1]),
          listed(ids[2], ids[1]),
          late,
        ],
      });
    if (url.includes(ids[1])) return new Response(null, { status: 429 });
    return ok(payload(rows));
  };
  const r = await checkClaim(input, { now, fetchImpl });
  assert.equal(calls, 3);
  assert.equal(r.status, "insufficient");
  assert.equal(r.coverage.comparable, 1);
  assert.equal(r.pools[1].error.includes("rate limit"), true);
  await assert.rejects(
    () =>
      checkClaim(input, {
        now,
        fetchImpl: async () => new Response(null, { status: 429 }),
      }),
    (err) => err.status === 429,
  );
});
test("minute mode covers the full day in two bounded requests per pool and returns correct open/close", async () => {
  const history = Array.from({ length: 1440 }, (_, i) => [
    spec.start + i * 60,
    100,
    101,
    99,
    100,
    10,
  ]);
  let count = 0;
  const fetchImpl = async (url, init) => {
    assert.equal(init.headers["x-cg-pro-api-key"], "test-key");
    if (url.includes("/tokens/"))
      return ok({ data: [listed(ids[0]), listed(ids[1])] });
    count++;
    const q = new URL(url).searchParams;
    assert.equal(q.get("token"), SOL_MINT);
    assert.equal(q.get("currency"), "usd");
    const before = Number(q.get("before_timestamp")),
      limit = Number(q.get("limit"));
    return ok(
      payload(
        history
          .filter((r) => r[0] <= before)
          .slice(-limit)
          .reverse(),
      ),
    );
  };
  const r = await checkClaim(
    { ...input, interval: "minute", claim: "0.0" },
    { now, proKey: "test-key", fetchImpl },
  );
  assert.equal(r.pools[0].apiUrls.length, 2);
  assert.equal(count, 4);
  assert.equal(r.pools[0].observed, 1440);
  assert.equal(r.status, "supported");
  assert.equal(JSON.stringify(r).includes("test-key"), false);
});
test("wrong-token candles cannot influence a verdict", async () => {
  const fetchImpl = async (url) =>
    url.includes("/tokens/")
      ? ok({ data: [listed(ids[0])] })
      : ok({
          data: { attributes: { ohlcv_list: rows } },
          meta: { base: { address: ids[2] } },
        });
  await assert.rejects(
    () => checkClaim(input, { fetchImpl, now }),
    (err) => err.status === 502,
  );
});

test("conflicting duplicate candles keep the pool out of the verdict", () => {
  const r = analyse(spec, [
    raw("aa"),
    raw("bb", [...rows, [rows[3][0], 100, 102, 99.5, 101.5, 20]]),
  ]);
  assert.equal(r.status, "insufficient");
  assert.match(r.pools[1].reason, /Conflicting/);
});
test("zero claim is tested only against a rounded day close", () => {
  const r = archivedClaim({ claim: "0.00" });
  assert.equal(r.status, "unsupported");
  assert.match(r.summary, /ended flat/);
});
test("signed half increments round away from zero at the stated precision", () => {
  const cases = [
    ["2.8", 102.75, true],
    ["2.7", 102.75, false],
    ["-2.8", 97.25, true],
    ["-2.7", 97.25, false],
  ];
  for (const [claim, end, expected] of cases) {
    const changed = rows.map((a, i) =>
      i === 23
        ? [a[0], 100, Math.max(101, end), Math.min(99.5, end), end, 10]
        : a,
    );
    const r = analyse(validateClaim({ ...input, claim }, { now }), [
      raw("aa", changed),
      raw("bb", changed),
    ]);
    assert.equal(r.pools[0].closeMatch, expected);
  }
});

test("USDC and USDT mint matches outrank ticker lookalikes in the source list", async () => {
  const other = "11111111111111111111111111111111";
  const pool = (address, quote) => ({
    ...listed(address),
    relationships: {
      ...listed(address).relationships,
      quote_token: { data: { id: "solana_" + quote } },
    },
  });
  const listedPools = [
    pool(ids[0], other),
    pool(ids[1], "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB"),
    pool(ids[2], ids[2]),
  ];
  const r = await checkClaim(input, {
    now,
    fetchImpl: async (url) =>
      url.includes("/tokens/") ? ok({ data: listedPools }) : ok(payload(rows)),
  });
  assert.deepEqual(
    r.pools.map((p) => p.address),
    [ids[1], ids[2], ids[0]],
  );
});

test("retries once after a transient gateway failure, never after a visible rate limit", async () => {
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return calls === 1 ? new Response(null, { status: 502 }) : ok({ data: [] });
  };
  assert.equal(
    (await checkClaim(input, { now, fetchImpl })).status,
    "insufficient",
  );
  assert.equal(calls, 2);
  for (const status of [429, 403]) {
    let count = 0;
    await assert.rejects(() =>
      checkClaim(input, {
        now,
        fetchImpl: async () => {
          count++;
          return new Response(null, { status });
        },
      }),
    );
    assert.equal(count, 1);
  }
  let fails = 0;
  await assert.rejects(
    () =>
      checkClaim(input, {
        now,
        fetchImpl: async () => {
          fails++;
          throw new TypeError("disconnected");
        },
      }),
    (e) => e.status === 503,
  );
  assert.equal(fails, 2);
});
test("reuses previously successful public reads across claims; paid reads and injected fetches are isolated", async () => {
  let calls = 0;
  const fetchImpl = async (url) => {
    calls++;
    return url.includes("/tokens/")
      ? ok({ data: [listed(ids[0]), listed(ids[1])] })
      : ok(payload(rows));
  };
  await checkClaim(input, { now, fetchImpl });
  assert.equal(calls, 3);
  await checkClaim({ ...input, claim: "0.0" }, { now, fetchImpl });
  assert.equal(calls, 3);
  await checkClaim(input, { now, proKey: "test-only", fetchImpl });
  assert.equal(calls, 6);
  await checkClaim(input, { now, proKey: "test-only", fetchImpl });
  assert.equal(calls, 9);
  const other = (...args) => fetchImpl(...args);
  await checkClaim(input, { now, fetchImpl: other });
  assert.equal(calls, 12);
});
test("caller cancellation reaches in-flight fetch and prevents retries or cached responses", async () => {
  const ctrl = new AbortController();
  let calls = 0;
  const fetchImpl = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      calls++;
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
    });
  const active = checkClaim(input, { now, signal: ctrl.signal, fetchImpl });
  ctrl.abort();
  await assert.rejects(
    () => active,
    (e) => e.status === 499,
  );
  await assert.rejects(
    () => checkClaim(input, { now, signal: ctrl.signal, fetchImpl }),
    (e) => e.status === 499,
  );
  assert.equal(calls, 1);
});
