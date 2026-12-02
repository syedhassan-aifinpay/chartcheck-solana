import type { Report } from "./types";
export const SOL = "So11111111111111111111111111111111111111112";
export const EXAMPLE = "2026-12-01";
export const pct = (v: number | null, digits = 2) =>
  v == null
    ? "—"
    : (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(digits) + "%";
export const usd = (v: number | null) =>
  v == null
    ? "—"
    : new Intl.NumberFormat("en-US", {
        style: "currency",
        currency: "USD",
        maximumSignificantDigits: 5,
      }).format(v);
export const prettyDate = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
export const refLink = (r: Report) => {
  const u = new URL("/", location.origin);
  u.search = new URLSearchParams({
    mint: r.mint,
    date: r.date,
    claim: r.claim,
    mode: r.sourceMode === "archive" ? "archive" : "live",
  }).toString();
  return u.href;
};
export const citation = (r: Report) =>
  [
    r.summary,
    ...r.pools
      .filter((p) => p.usable)
      .map(
        (p) =>
          p.dex +
          " · open to high " +
          pct(p.highPct) +
          ", open to low " +
          pct(p.lowPct) +
          ", open to close " +
          pct(p.closePct) +
          " (" +
          p.url +
          ")",
      ),
    "Data by CoinGecko API / GeckoTerminal. " + refLink(r),
  ].join("\n");
export async function copyText(s: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(s);
      return;
    } catch {}
  }
  const t = document.createElement("textarea");
  t.value = s;
  t.style.position = "fixed";
  t.style.opacity = "0";
  document.body.appendChild(t);
  t.select();
  const ok = document.execCommand("copy");
  t.remove();
  if (!ok) throw Error("Copy unavailable");
}
export async function exportCard(r: Report) {
  const c = document.createElement("canvas");
  c.width = 1400;
  const pools = r.pools.slice(0, 4);
  c.height = 760 + Math.max(0, pools.length - 2) * 60;
  const x = c.getContext("2d");
  if (!x) throw Error("Cannot create image");
  const w = c.width,
    h = c.height;
  x.fillStyle = "#f9f8f1";
  x.fillRect(0, 0, w, h);
  const txt = (
    s: string,
    a: number,
    b: number,
    font: string,
    color = "#172e29",
  ) => {
    x.fillStyle = color;
    x.font = font;
    x.fillText(s, a, b);
  };
  txt("ChartCheck", 64, 82, "bold 48px Georgia");
  txt(prettyDate(r.date) + "  /  UTC", 990, 76, "25px sans-serif");
  x.fillStyle = "#18372d";
  x.fillRect(64, 108, w - 128, 3);
  txt(
    (r.symbol || "Solana token").slice(0, 16) +
      "  /  claimed move " +
      r.claim +
      "%",
    64,
    169,
    "32px sans-serif",
  );
  txt(r.title, 64, 249, "bold 65px Georgia");
  const words = r.summary.split(" ");
  let line = "",
    y = 310;
  x.font = "28px sans-serif";
  for (const word of words) {
    if (x.measureText(line + " " + word).width > w - 140) {
      txt(line, 64, y, "28px sans-serif");
      line = "";
      y += 39;
    }
    line += (line ? " " : "") + word;
  }
  txt(line, 64, y, "28px sans-serif");
  const off = Math.max(425, y + 70);
  ["Trading pool", "Open → high", "Open → low", "Open → close"].forEach(
    (s, i) => txt(s, [64, 520, 800, 1050][i], off, "bold 25px sans-serif"),
  );
  pools.forEach((p, i) => {
    const yy = off + 58 * (i + 1);
    x.fillStyle = "#cbd3c9";
    x.fillRect(64, yy - 40, w - 128, 1);
    txt(p.dex.slice(0, 22), 64, yy, "28px sans-serif");
    [p.highPct, p.lowPct, p.closePct].forEach((n, j) =>
      txt(pct(n), [520, 800, 1050][j], yy, "28px monospace"),
    );
  });
  txt("Mint  " + r.mint, 64, h - 82, "21px monospace");
  txt(
    "Data by CoinGecko API / GeckoTerminal  ·  " +
      r.coverage.comparable +
      " comparable pools",
    64,
    h - 40,
    "22px sans-serif",
  );
  const blob = await new Promise<Blob | null>((res) =>
    c.toBlob(res, "image/png"),
  );
  if (!blob) throw Error("Cannot save image");
  const u = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = u;
  a.download = "chartcheck-" + r.date + "-" + r.mint.slice(0, 8) + ".png";
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 3000);
}
