import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Chart } from "./Chart";
import {
  SNAPSHOT_MINT,
  SNAPSHOT_DATE,
  snapshotClaim,
} from "../core/snapshot.mjs";
import {
  SOL,
  EXAMPLE,
  pct,
  prettyDate,
  refLink,
  citation,
  copyText,
  exportCard,
} from "./presentation";
import type { Report } from "./types";
import "./chartcheck.css";
export type Form = { mint: string; date: string; claim: string; mode: string };
const example = (claim: string): Form => ({
  mint: SOL,
  date: EXAMPLE,
  claim,
  mode: "archive",
});
const names: Record<string, string> = {
  supported: "Supported at close",
  mixed: "Pools disagree",
  "intraday-only": "Intraday only",
  unsupported: "Unsupported",
  insufficient: "Insufficient evidence",
};
const signed = (s: string) =>
  Number(s) > 0 ? "+" + s.replace(/^\+/, "") : s.replace(/^-/, "−");
function Mark() {
  return (
    <svg viewBox="0 0 36 36" width="32" height="32" aria-hidden="true">
      <rect width="36" height="36" rx="7" fill="#174435" />
      <path
        d="M6 22h6l4-10 5 14 4-12h5"
        fill="none"
        stroke="#c8f5b9"
        strokeWidth="2.7"
        strokeLinejoin="round"
      />
    </svg>
  );
}
type Lookup = (form: Form, signal: AbortSignal) => Promise<Report>;

async function serverLookup(form: Form, signal: AbortSignal): Promise<Report> {
  const response = await fetch("/api/check?" + new URLSearchParams(form), {
    signal,
  });
  const result = await response.json();
  if (!response.ok || result.error)
    throw Error(result.error || "The check could not be completed.");
  return result;
}

export default function ChartCheck({
  initial,
  lookup = serverLookup,
}: {
  initial: Report;
  lookup?: Lookup;
}) {
  const [form, setForm] = useState<Form>(example("2.8")),
    [result, setResult] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [toast, setToast] = useState(""),
    [selected, setSelected] = useState(0);
  const controller = useRef<AbortController | null>(null),
    pending = useRef(0),
    saved = useRef<HTMLDivElement>(null),
    [latestDay, setLatestDay] = useState("");
  function edit(key: keyof Form, value: string) {
    setForm((f) => ({
      ...f,
      [key]: value,
      ...(key === "mint" || key === "date" ? { mode: "live" } : {}),
    }));
    setError("");
  }
  async function run(f: Form, updateUrl = true) {
    const version = ++pending.current;
    controller.current?.abort();
    const ctl = new AbortController();
    controller.current = ctl;
    setBusy(true);
    setError("");
    setToast("");
    try {
      const params = new URLSearchParams(f);
      const data =
        f.mode === "snapshot" ? snapshotClaim(f) : await lookup(f, ctl.signal);
      if (version !== pending.current) return;
      setResult(data);
      setSelected(0);
      if (updateUrl) {
        const u = new URL(location.href);
        u.search = params.toString();
        u.hash = "";
        history.replaceState(null, "", u);
      }
    } catch (e) {
      if (!ctl.signal.aborted && version === pending.current)
        setError(e instanceof Error ? e.message : "Could not load this check.");
    } finally {
      if (version === pending.current) setBusy(false);
    }
  }
  useEffect(() => {
    setLatestDay(new Date(Date.now() - 86400000).toISOString().slice(0, 10));
    const q = new URLSearchParams(location.search);
    if (q.has("mint") || q.has("claim") || q.has("date")) {
      const f = {
        mint: q.get("mint") ?? SOL,
        date: q.get("date") ?? EXAMPLE,
        claim: q.get("claim") ?? "2.8",
        mode:
          q.get("mode") === "snapshot"
            ? "snapshot"
            : q.get("mode") === "archive"
              ? "archive"
              : "live",
      };
      setForm(f);
      void run(f, false);
    }
    return () => {
      controller.current?.abort();
    };
  }, []);
  function submit(e: FormEvent) {
    e.preventDefault();
    void run(form);
  }
  async function action(fn: () => Promise<void>, message: string) {
    try {
      await fn();
      setToast(message);
    } catch {
      setToast(
        "Your browser could not complete that action. Please try again.",
      );
    }
  }
  const r = result,
    p = r.pools[selected],
    symbol = r.symbol || "Token",
    day = prettyDate(r.date),
    sourceLabel =
      r.sourceMode === "snapshot"
        ? "Snapshot · 2 Dec 2026, 20:30 UTC"
        : r.sourceMode === "archive"
          ? "Archived case"
          : "Live query",
    num = Number(r.claim);
  const hi = num < 0 ? p?.lowPct : p?.highPct,
    highest = num < 0 ? "Open to low" : "Open to high";
  return (
    <div className="cc">
      <a className="skip" href="#checker">
        Skip to checker
      </a>
      <header className="top">
        <div className="wrap mast">
          <a className="brand" href="./" aria-label="ChartCheck home">
            <Mark />
            ChartCheck
          </a>
          <nav>
            <a href="#checker">Checker</a>
            <a href="#method">Method</a>
          </nav>
          <span className="net">
            <b />
            Solana mainnet
          </span>
        </div>
      </header>
      <main className="wrap">
        <div className="intro">
          <div>
            <span className="kicker">
              <b /> Market fact-checking
            </span>
            <h1>
              Check the <em>chart.</em>
            </h1>
          </div>
          <p>
            Test a Solana price claim against the trades behind it. Compare the
            peak with the close, then take the evidence with you.
          </p>
        </div>
        <div className="workspace">
          <aside className="controls" id="checker">
            <div className="barHead">
              <span>Claim desk</span>
              <span className="cross">＋</span>
            </div>
            <form onSubmit={submit}>
              <label>
                Solana token mint
                <input
                  required
                  spellCheck={false}
                  autoCapitalize="off"
                  autoComplete="off"
                  value={form.mint}
                  onChange={(e) => edit("mint", e.target.value)}
                  maxLength={48}
                />
              </label>
              <label>
                Trading day <small>UTC</small>
                <input
                  type="date"
                  required
                  min="2020-01-01"
                  max={latestDay || undefined}
                  value={form.date}
                  onChange={(e) => edit("date", e.target.value)}
                />
              </label>
              <label>
                Claimed daily change
                <div className="unit">
                  <input
                    required
                    inputMode="decimal"
                    maxLength={13}
                    placeholder="2.8"
                    value={form.claim}
                    onChange={(e) => edit("claim", e.target.value)}
                  />
                  <span>%</span>
                </div>
              </label>
              <label>
                Evidence source
                <select
                  value={form.mode}
                  onChange={(e) => {
                    const mode = e.target.value;
                    if (mode === "archive") {
                      setForm(example(form.claim));
                      setError("");
                    } else if (mode === "snapshot") {
                      setForm({
                        mint: SNAPSHOT_MINT,
                        date: SNAPSHOT_DATE,
                        claim: form.claim,
                        mode,
                      });
                      setError("");
                    } else edit("mode", mode);
                  }}
                >
                  <option value="archive">Saved SOL case · 1 Dec 2026</option>
                  <option value="snapshot">
                    Saved jimmy observations · 1 Dec 2026
                  </option>
                  <option value="live">Fetch from CoinGecko</option>
                </select>
              </label>
              <button className="primary" disabled={busy}>
                {busy ? "Checking pools…" : "Check claim"}
                <span aria-hidden="true">↗</span>
              </button>
              {error && (
                <div className="error" role="alert">
                  {error} The last completed result is shown.
                  {form.mode === "live" &&
                    form.mint === SNAPSHOT_MINT &&
                    form.date === SNAPSHOT_DATE && (
                      <button
                        type="button"
                        onClick={() => {
                          const f = { ...form, mode: "snapshot" };
                          setForm(f);
                          void run(f);
                        }}
                      >
                        Open saved observations · 2 Dec, 20:30 UTC
                      </button>
                    )}
                </div>
              )}
            </form>
            <div className="try">
              <h3>Try a worked case</h3>
              {[
                ["2.8", "A headline about the high"],
                ["-0.1", "A claim about the close"],
                ["5.0", "A move beyond the range"],
              ].map(([n, t]) => (
                <button
                  disabled={busy}
                  key={n}
                  onClick={() => {
                    const f = example(n);
                    setForm(f);
                    void run(f);
                  }}
                >
                  <span>{t}</span>
                  <span>
                    {signed(n)}% <b>↗</b>
                  </span>
                </button>
              ))}
              <button
                disabled={busy}
                onClick={() => {
                  const f = {
                    mint: SNAPSHOT_MINT,
                    date: EXAMPLE,
                    claim: "10.0",
                    mode: "live",
                  };
                  setForm(f);
                  void run(f);
                }}
              >
                <span>A thinly traded token</span>
                <span>
                  Live <b>↗</b>
                </span>
              </button>
            </div>
          </aside>
          <section
            className="evidence"
            ref={saved}
            aria-busy={busy}
            aria-label="Claim evidence"
          >
            <div className="strip">
              <span>
                <i /> Evidence report
              </span>
              <span>
                {sourceLabel} · {day} UTC
              </span>
            </div>
            <div className="eBody">
              <div className="verdictLine">
                <span className={"verdict " + r.status}>
                  {names[r.status] || r.title}
                </span>
                <small>
                  {r.coverage.comparable} comparable{" "}
                  {r.coverage.comparable === 1 ? "pool" : "pools"}
                </small>
              </div>
              <h2>
                Did {symbol} {num < 0 ? "fall" : num > 0 ? "rise" : "move"}{" "}
                {r.claim.replace(/^[+-]/, "")}%?
              </h2>
              <p className="summary" aria-live="polite">
                {r.summary}
              </p>
              <div className="chartPanel">
                <div className="chartTop">
                  <h3>Price evidence</h3>
                  {r.pools.length > 0 && (
                    <label className="poolPick">
                      <span className="sr">Trading pool</span>
                      <select
                        value={selected}
                        onChange={(e) => setSelected(+e.target.value)}
                      >
                        {r.pools.map((v, i) => (
                          <option key={v.address} value={i}>
                            {v.dex} · {v.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </div>
                {p ? (
                  <>
                    <div className="metrics">
                      <div>
                        <small>Claimed move</small>
                        <strong>{signed(r.claim)}%</strong>
                      </div>
                      <div>
                        <small>{highest}</small>
                        <strong>{pct(hi ?? null)}</strong>
                      </div>
                      <div>
                        <small>Open to close</small>
                        <strong>{pct(p.closePct)}</strong>
                      </div>
                    </div>
                    <Chart
                      key={p.address + r.date + r.claim}
                      pool={p}
                      date={r.date}
                    />
                  </>
                ) : (
                  <p className="empty">
                    No eligible pools were found for this mint and day.
                  </p>
                )}
              </div>
              <div className="tableTitle">
                <h3>Pool comparison</h3>
                <span>
                  USD · {r.interval === "minute" ? "minute" : "hourly"} trades
                </span>
              </div>
              {r.pools.length > 0 && (
                <div className="tableScroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Venue / source</th>
                        <th>Open to high</th>
                        <th>Open to low</th>
                        <th>Open to close</th>
                        <th>Coverage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {r.pools.map((v) => (
                        <tr key={v.address}>
                          <th>
                            <a href={v.url} target="_blank" rel="noreferrer">
                              {v.dex} ↗
                            </a>
                            <small>{v.name}</small>
                          </th>
                          <td>{pct(v.highPct)}</td>
                          <td>{pct(v.lowPct)}</td>
                          <td>
                            <b>{pct(v.closePct)}</b>
                          </td>
                          <td title={v.reason || "Observed intervals"}>
                            {v.observed}/{v.expected}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <details className="sources">
                <summary>Sources and coverage</summary>
                <p className="mint">Mint · {r.mint}</p>
                {r.notices.map((n, i) => (
                  <p key={i}>{n}</p>
                ))}
                {r.pools.map((v) => (
                  <p key={v.address}>
                    <a href={v.apiUrl} target="_blank" rel="noreferrer">
                      {v.dex} · source candles ↗
                    </a>
                    {v.reason ? " · " + v.reason : ""}
                  </p>
                ))}
              </details>
              <div className="export">
                <button
                  onClick={() =>
                    void action(
                      () => exportCard(r),
                      "Evidence card saved as PNG.",
                    )
                  }
                >
                  ↓ Save evidence card
                </button>
                <button
                  onClick={() =>
                    void action(() => copyText(citation(r)), "Citation copied.")
                  }
                >
                  Copy citation
                </button>
                <button
                  onClick={() =>
                    void action(() => copyText(refLink(r)), "Link copied.")
                  }
                >
                  Copy link ↗
                </button>
              </div>
              <div className="attribution">
                <a
                  href="https://www.coingecko.com/en/api"
                  target="_blank"
                  rel="noreferrer"
                >
                  Data by CoinGecko API ↗
                </a>{" "}
                <span>via GeckoTerminal</span>
              </div>
              {toast && (
                <p className="feedback" role="status">
                  {toast}
                </p>
              )}
            </div>
          </section>
        </div>
        <section id="method" className="method">
          <div>
            <span className="kicker">Method notes</span>
            <h2>How we check a claim.</h2>
          </div>
          <div>
            <p>
              <strong>Same token, same day.</strong> We match the Solana mint,
              request USD candles and use a completed UTC day. A live check
              samples up to three pools.
            </p>
            <p>
              <strong>Peak and close answer different questions.</strong> Each
              pool is measured from its first interval’s open. We compare the
              close with the claim at its stated precision. The intraday high or
              low shows whether the claimed level was reached.
            </p>
            <p>
              <strong>Missing trades stay visible.</strong> A comparison needs
              two pools with opening and closing intervals and at least 75%
              coverage each. Results describe the sampled venues.
            </p>
          </div>
        </section>
      </main>
      <footer>
        <div className="wrap">
          <span>ChartCheck</span>
          <a href="https://www.coingecko.com/en/api">
            Data by CoinGecko API ↗
          </a>
          <a href="#checker">Back to checker ↑</a>
        </div>
      </footer>
    </div>
  );
}
