import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";

// what keeps the two Agent37 machines up: their start-up script, and the deploy's look at whether they stay up.
// the form-filling machine once ended itself milliseconds after starting, and one lucky health answer hid it (dec 2026)
let dir = "";
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "start-"));
  // stands in for node: notes what was started, then runs for a second
  writeFileSync(join(dir, "node"), `#!/bin/bash\necho "$1" >> "$STARTED"\nexec sleep 1\n`);
  chmodSync(join(dir, "node"), 0o755);
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const run = (args: string[], env: Record<string, string>) =>
  new Promise<{ code: number; ms: number }>((r) => {
    const at = Date.now();
    // when the script itself ends (the machine goes down with it), not when everything it started has
    spawn("bash", args, { stdio: "ignore", env: { ...process.env, no_proxy: "*", NO_PROXY: "*", ...env } }).on("exit", (code) => r({ code: code ?? 1, ms: Date.now() - at }));
  });
const start = async (ROLE: string) => {
  const STARTED = join(dir, `started-${ROLE || "main"}`);
  const { ms } = await run(["deploy/agent37/start.sh"], { PATH: `${dir}:${process.env.PATH}`, STARTED, ROLE });
  await new Promise((r) => setTimeout(r, 100)); // the last one to start may still be writing its name
  return { ms, started: readFileSync(STARTED, "utf8").trim().split("\n").sort() };
};

describe("the start-up script", () => {
  it("keeps the main machine up, with the scheduler", async () => {
    const r = await start("");
    expect(r.started).toEqual(["cron.mjs", "front.mjs", "server.js"]);
    expect(r.ms).toBeGreaterThan(900);
  });
  it("keeps the form-filling machine up, without the scheduler", async () => {
    const r = await start("runner");
    expect(r.started).toEqual(["front.mjs", "server.js"]);
    expect(r.ms).toBeGreaterThan(900);
  });
});

describe("the deploy's health check", () => {
  const check = async (answers: (n: number) => string | null) => {
    let n = 0;
    const s = createServer((_, res) => { const a = answers(n++); if (a === null) res.writeHead(502).end('{"error":"container_unreachable"}'); else res.end(a); });
    await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
    const { code } = await run(["deploy/agent37/healthy.sh", `http://127.0.0.1:${(s.address() as AddressInfo).port}`], { HEALTH_TRIES: "8", HEALTH_PAUSE: "0.02" });
    s.close();
    return code === 0;
  };
  const up = '{"ok":true,"database":true,"worker":true}';
  it("waits for a server that is still starting", async () => expect(await check((n) => (n < 3 ? null : up))).toBe(true));
  it("isn't fooled by one that keeps restarting", async () => expect(await check((n) => (n % 3 === 0 ? up : null))).toBe(false));
  it("doesn't accept one that can't reach the database", async () => expect(await check(() => '{"ok":false,"database":false}')).toBe(false));
});
