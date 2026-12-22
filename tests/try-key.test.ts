import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { execFile } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";

// the deploy tries a new Supabase key before using it: a wrong one would take the whole site down
const ID = "11111111-2222-4333-8444-555555555555";
const SERVER = "sb_secret_a-made-up-server-key";
const PUBLIC = "sb_publishable_a-made-up-public-key";
const OLD_PUBLIC = "eyJhbGciOi.made-up-anon";
let server: Server;
let base = "";
beforeAll(async () => {
  server = createServer((req, res) => {
    const key = req.headers.apikey;
    if (req.headers.authorization !== `Bearer ${key}` || ![SERVER, PUBLIC, OLD_PUBLIC].includes(String(key))) return void res.writeHead(401).end('{"message":"Invalid API key"}');
    if (req.url?.startsWith("/auth/v1/settings")) return void res.end('{"external":{"google":true}}');
    res.end(key === SERVER ? `[{"id":"${ID}"}]` : "[]");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => void server.close());

const works = (name: string, VAL: string, url = base) =>
  new Promise<{ ok: boolean; said: string }>((r) => execFile("bash", ["deploy/agent37/try-key.sh", name, url], { env: { ...process.env, VAL, no_proxy: "*", NO_PROXY: "*" } }, (e, out, err) => r({ ok: !e, said: out + err })));

const clean = (VAL: string) => new Promise<string>((r) => execFile("bash", ["deploy/agent37/clean-key.sh"], { env: { ...process.env, VAL } }, (_, out) => r(out)));

describe("a key as it was pasted", () => {
  it("drops what came along with it", async () => {
    for (const pasted of [SERVER, `  ${SERVER}\r\n`, `default\n${SERVER}`, `${SERVER}\n${SERVER}`, `SUPABASE_SERVICE_ROLE_KEY=${SERVER}`]) expect(await clean(pasted)).toBe(SERVER);
  });
  it("joins a key that was copied in two pieces", async () => {
    expect(await clean(`${SERVER.slice(0, 15)}\n${SERVER.slice(15)}`)).toBe(SERVER);
  });
  it("never picks between two, and leaves what isn't a key alone", async () => {
    for (const pasted of [`${PUBLIC}\n${SERVER}`, "sb_secret_abcde\u2022\u2022\u2022", "hello"]) expect(await clean(pasted)).toBe(pasted);
  });
});

describe("trying a new Supabase key", () => {
  it("accepts a server key that can read, and nothing else in its place", async () => {
    expect(await works("SUPABASE_SERVICE_ROLE_KEY", SERVER)).toEqual({ ok: true, said: "" });
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", PUBLIC)).said).toContain("public key");
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", OLD_PUBLIC)).said).toContain("answered 200");
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", "sb_secret_mistyped")).said).toContain("answered 401");
    expect((await works("SUPABASE_SERVICE_ROLE_KEY", SERVER, "http://127.0.0.1:9")).ok).toBe(false);
  });
  it("accepts the public key by what it can see", async () => {
    expect(await works("NEXT_PUBLIC_SUPABASE_ANON_KEY", PUBLIC)).toEqual({ ok: true, said: "" });
    expect((await works("NEXT_PUBLIC_SUPABASE_ANON_KEY", "sb_publishable_mistyped")).ok).toBe(false);
  });
  it("says why it refused one, and never repeats the key", async () => {
    for (const [bad, why] of [["sb_secret_abcde\u2022\u2022\u2022\u2022", "Copy API key"], [`${SERVER}\nmore`, "[a secret key's start, 30 characters] [something else, 4 characters]"], ["sb_secret_ab cde", "a space"], ["hello-there", "doesn't start like"], ["sb_secret_mistyped", "answered 401"]]) {
      const r = await works("SUPABASE_SERVICE_ROLE_KEY", bad);
      expect(r.ok).toBe(false);
      expect(r.said).toContain(why);
      expect(r.said).not.toContain(bad.slice(0, 12));
    }
  });
});
