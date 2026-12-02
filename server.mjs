import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import {
  archivedClaim,
  checkClaim,
  ClaimError,
  EXAMPLE_DATE,
  SOL_MINT,
} from "./core/provider.mjs";

import { snapshotClaim } from "./core/snapshot.mjs";

const files = new Map([
  ["/", ["index.html", "text/html; charset=utf-8"]],
  ["/app.js", ["dist/app.js", "text/javascript; charset=utf-8"]],
  ["/app.css", ["dist/app.css", "text/css; charset=utf-8"]],
]);

async function api(params, signal) {
  const mode = params.get("mode") || "live";
  const claim = params.get("claim") ?? "";
  const mint = params.get("mint");
  const date = params.get("date");
  if (mode === "snapshot")
    return { status: 200, body: snapshotClaim({ mint, date, claim }) };
  if (mode === "archive") {
    if (mint !== SOL_MINT || date !== EXAMPLE_DATE) {
      return {
        status: 400,
        body: { error: "The archived case covers SOL on 2026-12-01 UTC." },
      };
    }
    return { status: 200, body: archivedClaim({ claim }) };
  }
  if (mode !== "live")
    return { status: 400, body: { error: "Choose archive or live." } };
  const body = await checkClaim(
    { mint, date, claim },
    {
      signal,
      proKey: process.env.COINGECKO_PRO_API_KEY,
      demoKey: process.env.COINGECKO_DEMO_API_KEY,
    },
  );
  return { status: 200, body };
}

const server = createServer(async (request, response) => {
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (request.method !== "GET" && request.method !== "HEAD") {
    response.writeHead(405, { Allow: "GET, HEAD" }).end();
    return;
  }
  try {
    const url = new URL(request.url, "http://localhost");
    if (url.pathname === "/api/check") {
      const cancelled = new AbortController();
      response.once("close", () => {
        if (!response.writableEnded) cancelled.abort();
      });
      const { status, body } = await api(url.searchParams, cancelled.signal);
      response.writeHead(status, {
        "Content-Type": "application/json",
        "Cache-Control": "no-store",
      });
      response.end(
        request.method === "HEAD" ? undefined : JSON.stringify(body),
      );
      return;
    }
    const file = files.get(url.pathname);
    if (!file) {
      response.writeHead(404).end("Page not found");
      return;
    }
    const bytes = await readFile(new URL(file[0], import.meta.url));
    response
      .writeHead(200, { "Content-Type": file[1] })
      .end(request.method === "HEAD" ? undefined : bytes);
  } catch (error) {
    if (error instanceof ClaimError) {
      response
        .writeHead(error.status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        })
        .end(JSON.stringify({ error: error.message }));
    } else {
      console.error(
        "ChartCheck request failed:",
        error instanceof Error ? error.name : "UnknownError",
      );
      response.writeHead(500, { "Content-Type": "application/json" }).end(
        JSON.stringify({
          error: "The report could not be loaded. Check setup and try again.",
        }),
      );
    }
  }
});

const port = Number(process.env.PORT ?? 4173);
const host = process.env.HOST ?? "127.0.0.1";
server.listen(port, host, () => {
  const address = server.address();
  console.log(`ChartCheck is running at http://${host}:${address.port}`);
});
