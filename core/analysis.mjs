/** ChartCheck treats a percentage as a rounded, signed open-to-close claim.
 * Tails are observations of traded extremes. Sparse intervals are never filled.
 * Prices and amounts here are measurements of the selected Solana pools in USD.
 */
export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const EXAMPLE_DATE = "2026-12-01";
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

export class ClaimError extends Error {
  constructor(status, message) {
    super(message);
    this.name = "ClaimError";
    this.status = status;
  }
}

export function isMint(value) {
  if (typeof value !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value))
    return false;
  let decoded = 0n;
  for (const ch of value) decoded = decoded * 58n + BigInt(BASE58.indexOf(ch));
  const leadingZeros = value.match(/^1*/)[0].length;
  const otherBytes =
    decoded === 0n ? 0 : Math.ceil(decoded.toString(16).length / 2);
  return leadingZeros + otherBytes === 32;
}

export function validateClaim(
  input,
  { now = Date.now(), allowArchive = false } = {},
) {
  if (!input || typeof input !== "object")
    throw new ClaimError(
      400,
      "Provide a mint, a UTC date and a claimed percentage.",
    );
  const mint = typeof input.mint === "string" ? input.mint.trim() : "";
  if (!isMint(mint))
    throw new ClaimError(
      400,
      "Enter a valid Solana mint address (32 decoded bytes).",
    );
  const date = typeof input.date === "string" ? input.date.trim() : "";
  const start = Date.parse(date + "T00:00:00Z") / 1000;
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(start) ||
    start < 1577836800 ||
    new Date(start * 1000).toISOString().slice(0, 10) !== date
  )
    throw new ClaimError(
      400,
      "Choose a valid calendar date on or after 1 January 2020.",
    );
  if (!allowArchive && (start + 86400) * 1000 > now)
    throw new ClaimError(
      400,
      "Choose a completed UTC day. Today’s closing price is not available yet.",
    );
  const claim = String(input.claim ?? "")
    .trim()
    .replace(/%$/, "")
    .trim();
  if (!/^[+-]?\d{1,6}(?:\.\d{1,4})?$/.test(claim) || Number(claim) < -100)
    throw new ClaimError(
      400,
      "Enter a signed percentage from -100 to 999999, with up to four decimal places.",
    );
  const interval = input.interval ?? "hour";
  if (!["hour", "minute"].includes(interval))
    throw new ClaimError(400, "Choose hour or minute candles.");
  return {
    mint,
    date,
    claim,
    interval,
    start,
    step: interval === "hour" ? 3600 : 60,
    decimals: (claim.split(".")[1] || "").length,
  };
}

function interpretPool(spec, pool) {
  const { start, step, claim, decimals } = spec;
  const rows = new Map();
  const conflicts = new Set();
  for (const row of pool.rows || []) {
    if (!Array.isArray(row) || row.length !== 6 || !row.every(Number.isFinite))
      continue;
    const [t, o, h, l, c, v] = row;
    if (
      t < start ||
      t >= start + 86400 ||
      (t - start) % step !== 0 ||
      Math.min(o, h, l, c) <= 0 ||
      h < Math.max(o, c) ||
      l > Math.min(o, c) ||
      v <= 0
    )
      continue;
    const prior = rows.get(t);
    if (
      prior &&
      (prior.o !== o ||
        prior.h !== h ||
        prior.l !== l ||
        prior.c !== c ||
        prior.v !== v)
    )
      conflicts.add(t);
    rows.set(t, { t, o, h, l, c, v });
  }
  for (const t of conflicts) rows.delete(t);
  const bars = [...rows.values()].sort((a, b) => a.t - b.t);
  const count = bars.length,
    expected = 86400 / step;
  const coverage = count / expected;
  const first = bars[0],
    last = bars[count - 1];
  const open = first?.t === start ? first.o : null;
  const close = last?.t === start + 86400 - step ? last.c : null;
  const high = count ? Math.max(...bars.map((b) => b.h)) : null,
    low = count ? Math.min(...bars.map((b) => b.l)) : null;
  const pct = (value) =>
    open !== null && value !== null ? 100 * ((value - open) / open) : null;
  const highPct = pct(high),
    lowPct = pct(low),
    closePct = pct(close);
  const target = Number(claim),
    scale = 10 ** decimals;
  const roundedUnits = (n) =>
    Math.sign(n) *
    Math.round(
      (Math.abs(n) + 4 * Number.EPSILON * Math.max(1, Math.abs(n))) * scale,
    );
  const alignment = open !== null && close !== null;
  const usable =
    alignment &&
    coverage >= 0.75 &&
    !conflicts.size &&
    Number.isFinite(closePct) &&
    Number.isFinite(highPct) &&
    Number.isFinite(lowPct);
  const closeMatch = usable && roundedUnits(closePct) === roundedUnits(target);
  const reached =
    usable &&
    (target > 0
      ? roundedUnits(highPct) >= roundedUnits(target)
      : target < 0
        ? roundedUnits(lowPct) <= roundedUnits(target)
        : false);
  const status = !usable
    ? "insufficient"
    : closeMatch
      ? "supported"
      : reached
        ? "intraday-only"
        : "unsupported";
  const { rows: unusedRows, ...details } = pool;
  return {
    ...details,
    bars,
    open,
    close,
    high,
    low,
    highPct,
    lowPct,
    closePct,
    coverage,
    alignment,
    status,
    expected,
    observed: count,
    usable,
    closeMatch,
    reached,
    reason:
      pool.error ||
      (conflicts.size
        ? "Conflicting observed candles for the same interval."
        : !count
          ? "No observed trades in this window."
          : !alignment
            ? "Missing opening or closing interval."
            : coverage < 0.75
              ? "Fewer than 75% of intervals contain observed trades."
              : null),
  };
}

export function analyse(
  spec,
  rawPools,
  { sourceMode = "live", notices = [], symbol = null } = {},
) {
  const pools = rawPools.map((p) => interpretPool(spec, p));
  const counted = pools.filter((p) => p.usable);
  const matched = counted.filter((p) => p.closeMatch).length;
  const highs = counted.filter((p) => p.reached).length;
  const status =
    counted.length < 2
      ? "insufficient"
      : matched === counted.length
        ? "supported"
        : matched
          ? "mixed"
          : highs
            ? "intraday-only"
            : "unsupported";
  const titles = {
    supported: "Close confirmed",
    mixed: "Mixed closes",
    "intraday-only": "Intraday only",
    unsupported: "Close unsupported",
    insufficient: "Insufficient evidence",
  };
  const stated =
    (Number(spec.claim) > 0 ? "+" : "") + spec.claim.replace(/^\+/, "") + "%";
  const ending = " on " + spec.date + " UTC.";
  let summary;
  if (status === "supported")
    summary =
      "The open-to-close change rounds to " +
      stated +
      " in all " +
      counted.length +
      " comparable Solana pools" +
      ending;
  else if (status === "mixed")
    summary =
      matched +
      " of " +
      counted.length +
      " comparable pools closed at the claimed " +
      stated +
      " change" +
      ending;
  else if (status === "intraday-only")
    summary =
      highs +
      " of " +
      counted.length +
      " comparable pools reached the claimed " +
      stated +
      " move intraday, within the claim’s stated precision. None matched it at the close" +
      ending;
  else if (status === "unsupported")
    summary =
      Number(spec.claim) === 0
        ? "None of the " +
          counted.length +
          " comparable pools ended flat to the stated precision" +
          ending
        : "None of the " +
          counted.length +
          " comparable pools supported the claimed " +
          stated +
          " close or showed an intraday move to that level in the observed intervals" +
          ending;
  else
    summary =
      counted.length +
      " comparable " +
      (counted.length === 1 ? "pool" : "pools") +
      " for this window. At least two pools with opening and closing trades and 75% coverage are needed to compare the claim.";
  return {
    mint: spec.mint,
    date: spec.date,
    claim: spec.claim,
    symbol,
    interval: spec.interval,
    status,
    title: titles[status],
    summary,
    sourceMode,
    pools,
    notices,
    coverage: {
      sampled: pools.length,
      comparable: counted.length,
      closeMatches: matched,
      intradayReached: highs,
    },
  };
}
