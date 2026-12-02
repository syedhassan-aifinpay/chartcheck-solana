import {
  analyse,
  ClaimError,
  EXAMPLE_DATE,
  isMint,
  SOL_MINT,
  validateClaim,
} from "./analysis.mjs";
import sample from "./archive.mjs";
export {
  SOL_MINT,
  EXAMPLE_DATE,
  ClaimError,
  validateClaim,
} from "./analysis.mjs";

const publicApi = "https://api.geckoterminal.com/api/v2";
const pathForPool = (address, interval) =>
  "/networks/solana/pools/" + address + "/ohlcv/" + interval;
const queryFor = (spec, before, limit) =>
  new URLSearchParams({
    aggregate: "1",
    before_timestamp: String(before),
    limit: String(limit),
    currency: "usd",
    token: spec.mint,
    include_empty_intervals: "false",
  }).toString();
function candleRequests(spec) {
  const end = spec.start + 86399,
    expected = 86400 / spec.step;
  return expected > 1000
    ? [
        { end: spec.start + 999 * spec.step, limit: 1000 },
        { end, limit: expected - 1000 },
      ]
    : [{ end, limit: expected }];
}
function links(address, spec) {
  const apiUrls = candleRequests(spec).map(
    (part) =>
      publicApi +
      pathForPool(address, spec.interval) +
      "?" +
      queryFor(spec, part.end, part.limit),
  );
  return {
    url: "https://www.geckoterminal.com/solana/pools/" + address,
    apiUrl: apiUrls[0],
    apiUrls,
  };
}
export function archivedClaim(input = {}) {
  const spec = validateClaim(
    {
      mint: SOL_MINT,
      date: EXAMPLE_DATE,
      claim: input.claim ?? "2.8",
      interval: "hour",
    },
    { allowArchive: true },
  );
  const pools = sample.map((p) => ({
    address: p.id,
    dex: p.dex,
    name: "SOL / USDC",
    ...links(p.id, spec),
    rows: p.rows,
  }));
  return analyse(spec, pools, {
    sourceMode: "archive",
    symbol: "SOL",
    notices: [
      "Archived public CoinGecko / GeckoTerminal hourly data for two named SOL / USDC pools on 1 December 2026 UTC.",
    ],
  });
}

function apiConfig(options) {
  if (options.proKey)
    return {
      base: "https://pro-api.coingecko.com/api/v3/onchain",
      headers: { "x-cg-pro-api-key": options.proKey },
      source: "CoinGecko Pro",
    };
  if (options.demoKey)
    return {
      base: "https://api.coingecko.com/api/v3/onchain",
      headers: { "x-cg-demo-api-key": options.demoKey },
      source: "CoinGecko Demo",
    };
  return {
    base: publicApi,
    headers: {},
    source: "CoinGecko / GeckoTerminal public API",
  };
}

const publicCaches = new WeakMap();
const byAddressTimeout = 18000;
const cacheLimit = 32;

function cancelled(signal) {
  if (signal?.aborted)
    throw new ClaimError(499, "Market data lookup was cancelled.");
}

function makeReadContext(options) {
  const request = options.fetchImpl ?? fetch;
  const config = apiConfig(options);
  let cache;
  if (config.base === publicApi) {
    cache = publicCaches.get(request);
    if (!cache) {
      cache = new Map();
      publicCaches.set(request, cache);
    }
  }
  return { config, request, cache, signal: options.signal, rateLimited: false };
}

async function requestOnce(url, ctx) {
  const controller = new AbortController();
  const onCancel = () => controller.abort();
  cancelled(ctx.signal);
  ctx.signal?.addEventListener("abort", onCancel, { once: true });
  const timer = setTimeout(onCancel, byAddressTimeout);
  try {
    const request = ctx.request;
    const res = await request(url, {
      headers: { accept: "application/json", ...ctx.config.headers },
      credentials: "omit",
      signal: controller.signal,
      redirect: "error",
    });
    if (res.status === 429) {
      ctx.rateLimited = true;
      throw new ClaimError(
        429,
        "CoinGecko’s rate limit was reached. Please try again later.",
      );
    }
    if (res.status === 404) return { json: { data: [] }, cacheable: false };
    if (res.status === 401 || res.status === 403)
      throw new ClaimError(
        503,
        "The market data provider rejected this request. Please check provider access or try the archived example.",
      );
    if ([408, 500, 502, 503, 504].includes(res.status))
      throw new TypeError("Transient upstream response");
    if (!res.ok)
      throw new ClaimError(
        503,
        "The market data provider could not complete this request.",
      );
    let json;
    try {
      json = await res.json();
    } catch (error) {
      if (error instanceof SyntaxError)
        throw new ClaimError(
          502,
          "The market data provider returned unreadable JSON.",
        );
      throw error;
    }
    return { json, cacheable: true };
  } finally {
    clearTimeout(timer);
    ctx.signal?.removeEventListener("abort", onCancel);
  }
}

function retryDelay(signal) {
  cancelled(signal);
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(new ClaimError(499, "Market data lookup was cancelled."));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", cancel);
      resolve();
    }, 650);
    signal?.addEventListener("abort", cancel, { once: true });
  });
}

async function getJson(url, ctx) {
  cancelled(ctx.signal);
  const hit = ctx.cache?.get(url);
  if (hit && hit.until > Date.now()) {
    ctx.cache.delete(url);
    ctx.cache.set(url, hit);
    return hit.json;
  }
  if (hit) ctx.cache.delete(url);
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const { json, cacheable } = await requestOnce(url, ctx);
      cancelled(ctx.signal);
      const pastCandles = url.includes("/ohlcv/");
      const validShape = pastCandles
        ? Array.isArray(json?.data?.attributes?.ohlcv_list) &&
          [json.meta?.base?.address, json.meta?.quote?.address].includes(
            new URL(url).searchParams.get("token"),
          )
        : Array.isArray(json?.data);
      if (ctx.cache && cacheable && validShape) {
        if (ctx.cache.size >= cacheLimit)
          ctx.cache.delete(ctx.cache.keys().next().value);
        ctx.cache.set(url, {
          until: Date.now() + (pastCandles ? 3600000 : 120000),
          json,
        });
      }
      return json;
    } catch (error) {
      cancelled(ctx.signal);
      if (error instanceof ClaimError) throw error;
      if (attempt === 1 || ctx.rateLimited)
        throw new ClaimError(
          503,
          "The market data provider could not be reached. Please try again shortly or open the archived example.",
        );
      await retryDelay(ctx.signal);
    }
  }
}

const stableMints = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // Native USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // Native USDT, per Tether supported protocols
]);
function identifyPools(reported, mint) {
  const unique = new Map();
  for (const candidate of reported.slice(0, 20)) {
    const attributes = candidate?.attributes || {};
    const address = attributes.address;
    if (!isMint(address) || unique.has(address)) continue;
    const rel = candidate.relationships || {};
    if (
      ![rel.base_token?.data?.id, rel.quote_token?.data?.id].includes(
        "solana_" + mint,
      )
    )
      continue;
    const dex = String(rel.dex?.data?.id || "DEX pool").slice(0, 60);
    const name = String(attributes.name || "Solana pool").slice(0, 100);
    const base = rel.base_token?.data?.id,
      quote = rel.quote_token?.data?.id;
    const pairedWith = String(base === "solana_" + mint ? quote : base).replace(
      /^solana_/,
      "",
    );
    unique.set(address, {
      address,
      dex,
      name,
      pairRank: stableMints.has(pairedWith)
        ? 2
        : pairedWith === SOL_MINT
          ? 1
          : 0,
      createdAt: Date.parse(attributes.pool_created_at),
    });
  }
  return [...unique.values()].sort((a, b) => b.pairRank - a.pairRank);
}

async function readPool(pool, spec, ctx) {
  const ranges = candleRequests(spec);
  const rows = [];
  let symbol = null;
  for (const part of ranges) {
    const json = await getJson(
      ctx.config.base +
        pathForPool(pool.address, spec.interval) +
        "?" +
        queryFor(spec, part.end, part.limit),
      ctx,
    );
    if (Array.isArray(json.data) && !json.data.length) continue;
    const token = [json.meta?.base, json.meta?.quote].find(
      (t) => t?.address === spec.mint,
    );
    if (!token || !Array.isArray(json.data?.attributes?.ohlcv_list))
      throw new ClaimError(
        502,
        "Could not verify the token and candle series returned by the provider.",
      );
    if (token.symbol) symbol = String(token.symbol).slice(0, 45);
    if (json.data.attributes.ohlcv_list.length > part.limit)
      throw new ClaimError(
        502,
        "The provider returned more candles than requested.",
      );
    rows.push(...json.data.attributes.ohlcv_list);
  }
  return { ...pool, ...links(pool.address, spec), rows, symbol };
}

export async function checkClaim(input, options = {}) {
  const spec = validateClaim(input, { now: options.now ?? Date.now() });
  const ctx = makeReadContext(options);
  const listing = await getJson(
    ctx.config.base + "/networks/solana/tokens/" + spec.mint + "/pools?page=1",
    ctx,
  );
  if (!Array.isArray(listing.data))
    throw new ClaimError(
      502,
      "Pool discovery returned an unreadable response.",
    );
  const eligible = identifyPools(listing.data, spec.mint).filter(
    (p) =>
      !Number.isFinite(p.createdAt) ||
      p.createdAt < (spec.start + 86400) * 1000,
  );
  // Keep the provider's rank within the reference-asset group, and favor
  // different venues among comparable reference pairs.
  const poolOrder = [];
  for (const rank of [2, 1, 0]) {
    const group = eligible.filter((pool) => pool.pairRank === rank);
    const seen = new Set();
    for (const pool of group)
      if (!seen.has(pool.dex)) {
        poolOrder.push(pool);
        seen.add(pool.dex);
      }
    for (const pool of group)
      if (!poolOrder.includes(pool)) poolOrder.push(pool);
  }
  const selected = poolOrder.slice(0, 3);
  const notices = [
    ctx.config.source +
      ". Current pool discovery samples up to three pools that existed by the end of the selected day. Stablecoin pairs (native USDC or USDT) come first, then wrapped SOL pairs, then other pools. Within each group, distinct venues are preferred. This is not an exhaustive historical list.",
  ];
  const settlements = await Promise.all(
    selected.map((pool) =>
      readPool(pool, spec, ctx).then(
        (value) => ({ value }),
        (error) => ({ error }),
      ),
    ),
  );
  cancelled(ctx.signal);
  const failed = settlements.filter((x) => x.error);
  if (failed.length && failed.length === selected.length)
    throw (failed.find((x) => x.error?.status === 429) || failed[0]).error;
  if (failed.length)
    notices.push(
      failed.length +
        " sampled pool request(s) failed. Unavailable observations are excluded from the verdict.",
    );
  if (!selected.length)
    notices.push(
      "No currently listed pools with the exact mint and eligible creation date were returned.",
    );
  const pools = settlements.map(
    (item, i) =>
      item.value || {
        ...selected[i],
        ...links(selected[i].address, spec),
        rows: [],
        error: item.error.message,
      },
  );
  return analyse(spec, pools, {
    sourceMode: "live",
    notices,
    symbol: pools.find((p) => p.symbol)?.symbol || null,
  });
}
