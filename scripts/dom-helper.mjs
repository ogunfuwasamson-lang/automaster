// the page reader (DOM_HELPER in src/lib/runner-dom.ts, joined with src/lib/runner-controls.ts) as plain script text,
// for the copies that ship outside the website: the chrome extension and the phone apps
import { build } from "esbuild";
import path from "node:path";

export async function domHelper(root) {
  const { outputFiles } = await build({
    entryPoints: [path.join(root, "src/lib/runner-dom.ts")],
    bundle: true,
    format: "esm",
    platform: "neutral",
    write: false,
    tsconfig: path.join(root, "tsconfig.json"),
    logLevel: "error",
  });
  const { DOM_HELPER } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
  if (!DOM_HELPER) throw new Error("couldn't find DOM_HELPER");
  return DOM_HELPER.trim() + "\n";
}
