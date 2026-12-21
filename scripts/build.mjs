import { build } from "esbuild";
await build({
  entryPoints: ["entry.ts"], bundle: true, platform: "node", format: "cjs",
  target: "node22", packages: "external", outfile: "dist/server.cjs",
});