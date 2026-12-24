// builds the form engine for the phone apps: phone/dist/engine.js (the shared engine and phone/src, for the app's own
// JavaScript engine), phone/dist/hands.js (the page reader that runs beside the school's page) and phone/dist/demo.js (the
// practice form: a made-up school and a stand-in server, phone/demo).
// run: node scripts/build-phone.mjs   then copy them into the apps (the iPhone app keeps them in FormEngine/)
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { domHelper } from "./dom-helper.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "phone/dist");
mkdirSync(dist, { recursive: true });
const bundle = (entry, out, says) => build({
  entryPoints: [path.join(root, entry)],
  outfile: path.join(dist, out),
  bundle: true,
  format: "iife",
  target: ["safari17", "chrome110"],
  platform: "browser",
  tsconfig: path.join(root, "tsconfig.json"),
  // functions are sent to the page as text, so their insides must survive as written
  minifyWhitespace: true,
  minifyIdentifiers: false,
  minifySyntax: false,
  charset: "utf8",
  legalComments: "none",
  metafile: true,
  banner: { js: `// Ivyward: ${says}, built from ${path.dirname(entry)} by scripts/build-phone.mjs. don't edit by hand.` },
});
const { metafile } = await bundle("phone/src/main.ts", "engine.js", "the form engine for the phone apps");
await bundle("phone/demo/main.ts", "demo.js", "the practice form in the phone apps");
// a phone's keyboard stays down while the agents type (hush in src/lib/runner-controls.ts)
writeFileSync(path.join(dist, "hands.js"), (await domHelper(root)) + "window.__am.quiet = true;\n");
const sum = (f) => createHash("sha256").update(readFileSync(path.join(dist, f))).digest("hex");
const manifest = { engine: sum("engine.js"), hands: sum("hands.js"), demo: sum("demo.js") };
writeFileSync(path.join(dist, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
const kb = (f) => Math.round(readFileSync(path.join(dist, f)).length / 1024);
console.log(`phone engine: engine.js ${kb("engine.js")} KB from ${Object.keys(metafile.inputs).length} files, hands.js ${kb("hands.js")} KB, demo.js ${kb("demo.js")} KB`);
