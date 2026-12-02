import { useState } from "react";
import { pct, usd } from "./presentation";
import type { Pool } from "./types";
export function Chart({ pool, date }: { pool: Pool; date: string }) {
  const [active, setActive] = useState<number | null>(null);
  const start = Date.parse(date + "T00:00:00Z") / 1000;
  if (!pool.open || !pool.bars.length)
    return (
      <div className="empty">
        This pool has no opening price for a return chart.
      </div>
    );
  const open = pool.open,
    conv = (n: number) => (n / open - 1) * 100,
    bars = pool.bars,
    step = 86400 / (pool.expected || 24);
  const min = Math.min(0, ...bars.map((b) => conv(b.l))),
    max = Math.max(0, ...bars.map((b) => conv(b.h)));
  const span = Math.max(max - min, 0.001);
  const lo = min - span * 0.1,
    hi = max + span * 0.12,
    L = 52,
    R = 780,
    T = 18,
    B = 146;
  const xx = (t: number) => L + ((t - start) / 86400) * (R - L),
    yy = (n: number) => B - ((n - lo) / (hi - lo)) * (B - T);
  let prev = 0;
  const path = bars
    .map((b) => {
      const cmd = b.t - prev === step ? "L" : "M";
      prev = b.t;
      return (
        cmd + xx(b.t + step / 2).toFixed(2) + "," + yy(conv(b.c)).toFixed(2)
      );
    })
    .join(" ");
  const peak = bars.reduce((a, b) => (a.h > b.h ? a : b)),
    current = active == null ? null : bars[Math.min(active, bars.length - 1)];
  const seek = (clientX: number, el: SVGSVGElement) => {
    const box = el.getBoundingClientRect();
    const target =
      start +
      ((((clientX - box.left) / box.width) * 800 - L) / (R - L)) * 86400;
    let i = 0;
    for (let j = 1; j < bars.length; j++)
      if (
        Math.abs(bars[j].t + step / 2 - target) <
        Math.abs(bars[i].t + step / 2 - target)
      )
        i = j;
    setActive(i);
  };
  return (
    <div className="chartBlock">
      <svg
        viewBox="0 0 800 178"
        role="img"
        aria-label={
          "Hourly price range and closing changes in " +
          pool.dex +
          " on " +
          date
        }
        onPointerMove={(e) => seek(e.clientX, e.currentTarget)}
        onPointerLeave={() => setActive(null)}
      >
        {[
          hi,
          hi - (hi - lo) * 0.25,
          hi - (hi - lo) * 0.5,
          hi - (hi - lo) * 0.75,
          lo,
        ].map((n, i) => (
          <g key={i}>
            <line
              x1={L}
              x2={R}
              y1={yy(n)}
              y2={yy(n)}
              stroke="#d9e0d8"
              strokeDasharray="3 5"
            />
            <text x="44" y={yy(n) + 4} textAnchor="end">
              {pct(n, 1)}
            </text>
          </g>
        ))}
        <line x1={L} x2={R} y1={yy(0)} y2={yy(0)} stroke="#899c8f" />
        {bars.map((b) => (
          <line
            key={b.t}
            x1={xx(b.t + step / 2)}
            x2={xx(b.t + step / 2)}
            y1={yy(conv(b.h))}
            y2={yy(conv(b.l))}
            stroke="#a7c9b2"
            strokeWidth={Math.max(1, Math.min(8, 300 / bars.length))}
          />
        ))}
        <path
          d={path}
          fill="none"
          stroke="#096452"
          strokeWidth="2.7"
          strokeLinejoin="round"
        />
        <circle
          cx={xx(peak.t + step / 2)}
          cy={yy(conv(peak.h))}
          r="4.2"
          fill="#b3483a"
        />
        {current && (
          <line
            x1={xx(current.t + step / 2)}
            x2={xx(current.t + step / 2)}
            y1={T}
            y2={B}
            stroke="#425349"
            strokeDasharray="2 3"
          />
        )}
        {[0, 6, 12, 18, 24].map((h) => (
          <text key={h} x={xx(start + h * 3600)} y="170" textAnchor="middle">
            {String(h).padStart(2, "0")}:00
          </text>
        ))}
      </svg>
      <div className="chartLegend">
        <span>
          <i className="lineKey" /> Interval close
        </span>
        <span>
          <i className="rangeKey" /> Traded range
        </span>
        <span>
          <i className="peakKey" /> Day high
        </span>
        <span className="utc">UTC</span>
      </div>
      <details className="inspect">
        <summary>Inspect interval prices</summary>
        <label>
          Interval{" "}
          <input
            type="range"
            min={0}
            max={bars.length - 1}
            value={active ?? 0}
            onChange={(e) => setActive(Number(e.target.value))}
          />
        </label>
      </details>
      {current && (
        <div className="readout" aria-live="polite">
          {new Date(current.t * 1000).toISOString().slice(11, 16)} UTC · High{" "}
          {usd(current.h)} · Low {usd(current.l)} · Close {usd(current.c)}
        </div>
      )}
    </div>
  );
}
