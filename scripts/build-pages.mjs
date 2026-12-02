import { build } from "esbuild";
import { readFile, writeFile } from "node:fs/promises";

await build({
  entryPoints: ["src/pages.tsx"],
  bundle: true,
  outdir: "docs/assets",
  entryNames: "chartcheck",
  jsx: "automatic",
  format: "esm",
  minify: true,
  legalComments: "eof",
  define: { "process.env.NODE_ENV": '"production"' },
});
const site = 'https://syedhassan-aifinpay.github.io/chartcheck-solana/';
const social = [
  '<link rel="icon" type="image/svg+xml" href="./assets/chartcheck.svg">',
  '<link rel="canonical" href="' + site + '">',
  '<meta property="og:type" content="website">',
  '<meta property="og:title" content="ChartCheck · Verify a Solana price claim">',
  '<meta property="og:description" content="Compare a headline with real pool trades, inspect the close and share a cited evidence card.">',
  '<meta property="og:image" content="' + site + 'assets/chartcheck-og.png">',
  '<meta property="og:image:alt" content="ChartCheck compares the recorded SOL intraday high with its daily close.">',
  '<meta property="og:url" content="' + site + '">',
  '<meta name="twitter:card" content="summary_large_image">',
  '<meta name="twitter:image" content="' + site + 'assets/chartcheck-og.png">'
].join('\n');
const html = (await readFile("index.html", "utf8"))
  .replace('</head>', social + '\n</head>')
  .replace('href="/app.css"', 'href="./assets/chartcheck.css"')
  .replace('src="/app.js"', 'src="./assets/chartcheck.js"');
await writeFile("docs/index.html", html);
await writeFile("docs/.nojekyll", "");
