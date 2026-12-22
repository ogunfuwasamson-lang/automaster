import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

// the deploy tries a new Supabase key before using it: a wrong one would take the whole site down
const ID = "11111111-2222-4333-8444-555555555555";
let server: Server;
let base = "";
beforeAll(async () => {
  server = createServer((req, res) => {
    const key = req.headers.apikey;
    const same = req.headers.authorization === `Bearer ${key}`;
    if (!same || (key !== "server" && key !== "public")) return void res.writeHead(401).end('{"message":"Invalid API key"}');
    if (req.url?.startsWith("/auth/v1/settings")) return void res.end('{"external":{"google":true}}');
    res.end(key === "server" ? `[{"id":"${ID}"}]` : "[]");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

const works = (name: string, VAL: string, url = base) =>
  new Promise<{ ok: boolean; said: string }>((r) => execFile("bash", ["deploy/agent37/try-key.sh", name, url], { env: { ...process.env, VAL, no_proxy: "*", NO_PROXY: "*" } }, (e, out, err) => r({ ok: !e, said: out + err })));

describe("trying a new Supabase key", () => {
  it("accepts a server key that can read, and nothing else in its place", async () => {
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", "server")).ok).toBe(true);
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", "public")).ok).toBe(false);
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", "mistyped")).ok).toBe(false);
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", "server", "http://127.0.0.1:9")).ok).toBe(false);
  });
  it("accepts the public key by what it can see, and never prints a key", async () => {
    expect((await works("NEXT_PUBLIC_SUPABASE_ANON_KEY", "public")).ok).toBe(true);
    const bad = await works("NEXT_PUBLIC_SUPABASE_ANON_KEY", "mistyped");
    expect(bad).toEqual({ ok: false, said: "" });
  });
});
