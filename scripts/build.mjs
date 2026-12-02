import { build } from "esbuild";

await build({
  entryPoints: ["src/client.tsx"],
  bundle: true,
  outdir: "dist",
  entryNames: "app",
  jsx: "automatic",
  format: "esm",
  minify: true,
  legalComments: "eof",
  define: { "process.env.NODE_ENV": '"production"' },
});
