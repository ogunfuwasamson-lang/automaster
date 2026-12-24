// builds the chrome extension: bundles extension/src (the shared portal engine + chrome adapter) into
// extension/background.js, writes the in-page helper to extension/dom-helper.js, then zips it for download.
// run: node scripts/build-extension.mjs
import { build } from "esbuild";
import { writeFileSync, rmSync, existsSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { domHelper } from "./dom-helper.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
await build({
  entryPoints: [path.join(root, "extension/src/background.ts")],
  outfile: path.join(root, "extension/background.js"),
  bundle: true,
  format: "iife",
  target: "chrome116",
  platform: "browser",
  tsconfig: path.join(root, "tsconfig.json"),
  legalComments: "none",
  banner: { js: "// Ivyward for Chrome: built from extension/src by scripts/build-extension.mjs. don't edit by hand." },
});
writeFileSync(path.join(root, "extension/dom-helper.js"), await domHelper(root));
if (existsSync(path.join(root, "extension/runner.js"))) rmSync(path.join(root, "extension/runner.js"));
execFileSync("python3", [path.join(root, "scripts/pack-extension.py")], { stdio: "inherit" });
