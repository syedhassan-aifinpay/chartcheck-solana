export interface Bar {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}
export interface Pool {
  address: string;
  dex: string;
  name: string;
  url: string;
  apiUrl: string;
  bars: Bar[];
  open: number | null;
  high: number | null;
  low: number | null;
  close: number | null;
  highPct: number | null;
  lowPct: number | null;
  closePct: number | null;
  coverage: number;
  observed: number;
  expected: number;
  reason?: string | null;
  status: string;
  usable: boolean;
}
export interface Report {
  mint: string;
  symbol: string | null;
  date: string;
  claim: string;
  interval: string;
  sourceMode: string;
  status: string;
  title: string;
  summary: string;
  pools: Pool[];
  notices: string[];
  coverage: {
    sampled: number;
    comparable: number;
    closeMatches: number;
    intradayReached: number;
  };
}
