import { analyse, ClaimError, validateClaim } from "./analysis.mjs";

export const SNAPSHOT_MINT = "DLp9NAmY1UHsxhPMRNxr8ntZNBCdg3njRAATrgxtH4Vy";
export const SNAPSHOT_DATE = "2026-12-01";
export const SNAPSHOT_CAPTURED = "2026-12-02T20:30:08Z";

// Four positive-volume hourly observations and the one pool returned during
// the timestamped public discovery. The verdict is recomputed for each claim.
const sample = {
  address: "BJbkkbFao2ePCptuoMoRCeqJhLbFxXNF1QsGBQi3eh37",
  dex: "raydium-clmm",
  name: "jimmy / SOL",
  url: "https://www.geckoterminal.com/solana/pools/BJbkkbFao2ePCptuoMoRCeqJhLbFxXNF1QsGBQi3eh37",
  apiUrl:
    "https://api.geckoterminal.com/api/v2/networks/solana/pools/BJbkkbFao2ePCptuoMoRCeqJhLbFxXNF1QsGBQi3eh37/ohlcv/hour?aggregate=1&before_timestamp=1796169599&limit=24&currency=usd&token=DLp9NAmY1UHsxhPMRNxr8ntZNBCdg3njRAATrgxtH4Vy&include_empty_intervals=false",
  apiUrls: [
    "https://api.geckoterminal.com/api/v2/networks/solana/pools/BJbkkbFao2ePCptuoMoRCeqJhLbFxXNF1QsGBQi3eh37/ohlcv/hour?aggregate=1&before_timestamp=1796169599&limit=24&currency=usd&token=DLp9NAmY1UHsxhPMRNxr8ntZNBCdg3njRAATrgxtH4Vy&include_empty_intervals=false",
  ],
  rows: [
    [
      1796137200, 0.08868487541713069, 0.08894817549023462, 0.08848186153020739,
      0.08892979875375655, 1102116.79798045,
    ],
    [
      1796140800, 0.08892979875375655, 0.08913140533218396, 0.08865370114966019,
      0.08865370114966019, 45.695243384936276,
    ],
    [
      1796148000, 0.08865370114966019, 0.08890644456789779, 0.08865370114966019,
      0.08890644456789779, 14.840296872917662,
    ],
    [
      1796155200, 0.08890644456789779, 0.08925872430462682, 0.08890644456789779,
      0.08925872430462682, 14.901381453719324,
    ],
  ],
};

export function snapshotClaim(input) {
  const spec = validateClaim(
    { ...input, interval: "hour" },
    { allowArchive: true },
  );
  if (spec.mint !== SNAPSHOT_MINT || spec.date !== SNAPSHOT_DATE) {
    throw new ClaimError(
      400,
      "This snapshot covers the jimmy mint on 1 December 2026 UTC.",
    );
  }
  return analyse(spec, [sample], {
    sourceMode: "snapshot",
    symbol: "jimmy",
    notices: [
      "This saved discovery and its four observed candles were captured on 2 December 2026 at 20:30 UTC. A fresh lookup may discover a different set of pools.",
    ],
  });
}
