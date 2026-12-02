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
const html = (await readFile("index.html", "utf8"))
  .replace('href="/app.css"', 'href="./assets/chartcheck.css"')
  .replace('src="/app.js"', 'src="./assets/chartcheck.js"');
await writeFile("docs/index.html", html);
await writeFile("docs/.nojekyll", "");
