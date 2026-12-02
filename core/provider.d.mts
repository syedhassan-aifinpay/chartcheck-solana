export type Interval = "hour" | "minute";
export type Verdict =
  | "supported"
  | "intraday-only"
  | "mixed"
  | "unsupported"
  | "insufficient";
export interface ClaimInput {
  mint: string;
  date: string;
  claim: string | number;
  interval?: Interval;
}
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
  apiUrls: string[];
  bars: Bar[];
  open: number | null;
  close: number | null;
  high: number | null;
  low: number | null;
  highPct: number | null;
  lowPct: number | null;
  closePct: number | null;
  observed: number;
  expected: number;
  coverage: number;
  alignment: boolean;
  usable: boolean;
  closeMatch: boolean;
  reached: boolean;
  status: Verdict;
  reason: string | null;
  error?: string;
  symbol?: string | null;
}
export interface ClaimResult {
  mint: string;
  date: string;
  claim: string;
  symbol: string | null;
  interval: Interval;
  status: Verdict;
  title: string;
  summary: string;
  sourceMode: "archive" | "live";
  pools: Pool[];
  notices: string[];
  coverage: {
    sampled: number;
    comparable: number;
    closeMatches: number;
    intradayReached: number;
  };
}
export interface CheckOptions {
  proKey?: string;
  demoKey?: string;
  now?: number;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}
export const SOL_MINT: string;
export const EXAMPLE_DATE: string;
export class ClaimError extends Error {
  status: number;
  constructor(status: number, message: string);
}
export function archivedClaim(input?: { claim?: string | number }): ClaimResult;
export function checkClaim(
  input: ClaimInput,
  options?: CheckOptions,
): Promise<ClaimResult>;
export function validateClaim(
  input: ClaimInput,
  options?: { now?: number; allowArchive?: boolean },
): ClaimInput & {
  start: number;
  step: number;
  decimals: number;
  interval: Interval;
};
