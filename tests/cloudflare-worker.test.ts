import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import worker, { cacheKind, copies, guard, storable } from "../deploy/cloudflare/worker.js";

// the Cloudflare worker is pasted in by hand, so nothing else would notice a page made for one person being kept for all
const SITE = "https://tryivyward.com";
const VISITOR = "iv_vid=abc; iv_src=%7B%7D";
const req = (path: string, headers: Record<string, string> = {}, method = "GET") => new Request(`${SITE}${path}`, { method, headers: { accept: "text/html", "user-agent": "Mozilla/5.0", ...headers } });
const res = (headers: Record<string, string>, status = 200) => new Response("x", { status, headers });

describe("what Cloudflare may answer from its own copy", () => {
  it("keeps public pages for returning visitors and crawlers, and build files for everyone", () => {
    expect(cacheKind(req("/scholarships/chevening", { cookie: VISITOR }))).toBe("page");
    expect(cacheKind(req("/scholarships/chevening", { "user-agent": "Googlebot/2.1" }))).toBe("page");
    expect(cacheKind(req("/_next/static/chunks/a.js"))).toBe("asset");
  });
  it("never for someone signed in, an API call, a post or a private link", () => {
    expect(cacheKind(req("/pricing", { cookie: `${VISITOR}; sb-abc-auth-token.0=x` }))).toBeNull();
    expect(cacheKind(req("/api/health", { cookie: VISITOR }))).toBeNull();
    expect(cacheKind(req("/guides", { cookie: VISITOR }, "POST"))).toBeNull();
    expect(cacheKind(req("/p/some-token", { cookie: VISITOR }))).toBeNull();
    expect(cacheKind(req("/s/some-id", { cookie: VISITOR }))).toBeNull();
    expect(cacheKind(req("/auth/callback?code=1", { cookie: VISITOR }))).toBeNull();
  });
  it("lets the server see a first visit and a link that says who sent it", () => {
    expect(cacheKind(req("/guides"))).toBeNull();
    expect(cacheKind(req("/guides?ref=ada1", { cookie: VISITOR }))).toBeNull();
    expect(cacheKind(req("/guides?utm_source=x", { cookie: VISITOR }))).toBeNull();
  });
  it("keeps apart the other things served at the same address", () => {
    expect(cacheKind(req("/guides", { cookie: VISITOR, rsc: "1" }))).toBeNull();
    expect(cacheKind(req("/guides", { cookie: VISITOR, accept: "text/markdown" }))).toBeNull();
  });
  it("stores only what the app marked as the same for everyone", () => {
    expect(storable("page", res({ "content-type": "text/html; charset=utf-8", "cache-control": "s-maxage=86400, stale-while-revalidate" }))).toBe(true);
    expect(storable("page", res({ "content-type": "text/html", "cache-control": "private, no-cache, no-store" }))).toBe(false);
    expect(storable("page", res({ "content-type": "text/html" }))).toBe(false);
    expect(storable("page", res({ "content-type": "text/html", "cache-control": "s-maxage=60" }, 404))).toBe(false);
    expect(storable("page", res({ "content-type": "application/json", "cache-control": "s-maxage=60" }))).toBe(false);
  });
});

describe("one address for every page", () => {
  const go = (u: string) => worker.fetch(new Request(u), {}, { waitUntil: () => {} });
  // google listed http://tryivyward.com/ as a second copy of the homepage (28 dec 2026)
  it("http and www go to https://tryivyward.com, with the path and everything after it", async () => {
    for (const [from, to] of [
      ["http://tryivyward.com/", "https://tryivyward.com/"],
      ["http://tryivyward.com/guides?utm_source=x", "https://tryivyward.com/guides?utm_source=x"],
      ["http://www.tryivyward.com/pricing", "https://tryivyward.com/pricing"],
      ["https://www.tryivyward.com/pricing", "https://tryivyward.com/pricing"],
    ]) {
      const r = await go(from);
      expect(r.status, from).toBe(308);
      expect(r.headers.get("location"), from).toBe(to);
    }
  });
});

describe("who may show Ivyward in a frame", () => {
  it("only Ivyward, whatever the host in front of the app says", () => {
    const r = guard(res({ "content-security-policy": "frame-ancestors *", "x-frame-options": "ALLOWALL" }), "/login");
    expect(r.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(r.headers.get("content-security-policy")).toBe("frame-ancestors 'self'");
  });
  it("except the scholarship finder made for other sites", () => {
    const r = guard(res({ "x-frame-options": "SAMEORIGIN", "content-security-policy": "frame-ancestors 'self'" }), "/embed/finder");
    expect(r.headers.get("x-frame-options")).toBeNull();
    expect(r.headers.get("content-security-policy")).toBeNull();
    expect(guard(res({}), "/embedded").headers.get("x-frame-options")).toBe("SAMEORIGIN");
  });
  it("puts back the script policy once it's switched on, and doesn't pass its carrier on", () => {
    const r = guard(res({ "x-ivw-csp": "script-src 'self'" }), "/dashboard");
    expect(r.headers.get("content-security-policy")).toBe("script-src 'self'; frame-ancestors 'self'");
    expect(r.headers.get("x-ivw-csp")).toBeNull();
  });
});

describe("the whole worker", () => {
  const store = new Map<string, Response>();
  const waits: Promise<unknown>[] = [];
  const ctx = { waitUntil: (p: Promise<unknown>) => void waits.push(p) };
  const origin = vi.fn();
  beforeEach(() => {
    store.clear();
    waits.length = 0;
    origin.mockReset();
    vi.stubGlobal("caches", { default: { match: async (k: Request) => store.get(k.url)?.clone(), put: async (k: Request, r: Response) => void store.set(k.url, r) } });
    vi.stubGlobal("fetch", origin);
  });
  afterEach(() => vi.unstubAllGlobals());
  const go = (r: Request) => worker.fetch(r, { FRONT_PROXY_SECRET: "s" }, ctx);

  it("asks the server once, then answers from the copy, with no one's cookies in it", async () => {
    origin.mockImplementation(async () => new Response("<h1>Guides</h1>", { headers: { "content-type": "text/html", "cache-control": "s-maxage=86400", "set-cookie": "iv_vid=someone; Path=/" } }));
    const first = await go(req("/guides", { "user-agent": "Googlebot" }));
    expect(await first.text()).toBe("<h1>Guides</h1>");
    await Promise.all(waits);
    const second = await go(req("/guides", { cookie: VISITOR }));
    expect(origin).toHaveBeenCalledTimes(1);
    expect(second.headers.get("x-ivw-cache")).toBe("hit");
    expect(second.headers.get("set-cookie")).toBeNull();
    expect(second.headers.get("cache-control")).toContain("max-age=0");
    expect(second.headers.get("x-frame-options")).toBe("SAMEORIGIN");
    expect(await second.text()).toBe("<h1>Guides</h1>");
  });
  it("sends a signed-in person to the server every time, with the real host and the shared secret", async () => {
    origin.mockImplementation(async () => new Response("mine", { headers: { "content-type": "text/html", "cache-control": "s-maxage=86400" } }));
    const signedIn = { cookie: `${VISITOR}; sb-x-auth-token=1` };
    await go(req("/guides", signedIn));
    await go(req("/guides", signedIn));
    expect(origin).toHaveBeenCalledTimes(2);
    expect(store.size).toBe(0);
    const sent = origin.mock.calls[0][1].headers as Headers;
    expect(sent.get("x-original-host")).toBe("tryivyward.com");
    expect(sent.get("x-ivw-proxy")).toBe("s");
  });
  it("keeps redirects on our own address", async () => {
    const ORIGIN = /const ORIGIN = "([^"]+)"/.exec(readFileSync("deploy/cloudflare/worker.js", "utf8"))![1];
    origin.mockImplementation(async () => new Response(null, { status: 307, headers: { location: `${ORIGIN}/login?next=%2Fdashboard` } }));
    const r = await go(req("/dashboard"));
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toBe(`${SITE}/login?next=%2Fdashboard`);
  });
});

describe("the second copy of applicants' files", () => {
  const U = "11111111-2222-4333-8444-555555555555";
  const KEY = `${U}/doc-1/My transcript (final).pdf`;
  const at = (key: string) => `${SITE}/_copies/${key.split("/").map(encodeURIComponent).join("/")}`;
  const sha = async (s: string) => createHash("sha256").update(s).digest("hex");
  const bucket = () => {
    const m = new Map<string, { bytes: Uint8Array; sha256: ArrayBuffer }>();
    return {
      m,
      head: async (k: string) => (m.has(k) ? { checksums: { sha256: m.get(k)!.sha256 } } : null),
      get: async (k: string) => (m.has(k) ? { body: m.get(k)!.bytes, httpMetadata: { contentType: "application/pdf" } } : null),
      put: async (k: string, body: BodyInit, o: { sha256?: string }) => {
        const bytes = new Uint8Array(await new Response(body).arrayBuffer());
        const sum = createHash("sha256").update(bytes).digest();
        if (o.sha256 && o.sha256 !== sum.toString("hex")) throw new Error("checksum");
        m.set(k, { bytes, sha256: new Uint8Array(sum).buffer });
      },
      delete: async (k: string) => void m.delete(k),
      list: async () => ({ objects: [...m].map(([key, v]) => ({ key, size: v.bytes.length })), truncated: false }),
    };
  };
  const send = async (box: ReturnType<typeof bucket> | undefined, path: string, init: RequestInit & { secret?: string } = {}, more = {}) =>
    copies(new Request(path, { ...init, headers: { ...(init.headers as Record<string, string>), "x-ivw-proxy": init.secret ?? "s" } }), { FRONT_PROXY_SECRET: "s", FILE_COPIES: box, ...more }, new URL(path));

  it("keeps a file once, and never writes over it", async () => {
    const box = bucket();
    const put = async (body: string) => (await send(box, at(KEY), { method: "PUT", body, headers: { "x-sha256": await sha(body) } })).status;
    expect(await put("one")).toBe(201);
    expect(await put("one")).toBe(200);
    expect(await put("two")).toBe(409);
    expect([...box.m.keys()]).toEqual([KEY]);
  });
  it("answers nobody without the shared secret, and gives no sign that it's there", async () => {
    const r = await send(bucket(), `${SITE}/_copies`, { secret: "x" });
    expect([r.status, r.headers.get("x-ivw-copies")]).toEqual([404, null]);
    expect((await copies(new Request(`${SITE}/_copies`), { FILE_COPIES: bucket() }, new URL(`${SITE}/_copies`))).status).toBe(404);
  });
  it("hands no file out, except until the date set for a recovery", async () => {
    const box = bucket();
    await send(box, at(KEY), { method: "PUT", body: "one", headers: { "x-sha256": await sha("one") } });
    expect((await send(box, at(KEY))).status).toBe(403);
    expect((await send(box, at(KEY), {}, { RESTORE_UNTIL: "2020-01-01" })).status).toBe(403);
    expect(await (await send(box, at(KEY), {}, { RESTORE_UNTIL: "2999-01-01" })).text()).toBe("one");
  });
  it("sets a dropped copy aside rather than destroying it, and lists only what's live", async () => {
    const box = bucket();
    await send(box, at(KEY), { method: "PUT", body: "one", headers: { "x-sha256": await sha("one") } });
    expect((await (await send(box, `${SITE}/_copies`)).json()).files).toEqual([{ key: KEY, size: 3 }]);
    expect(await (await send(box, `${SITE}/_copies`, { method: "DELETE", body: JSON.stringify({ keys: [KEY] }) })).json()).toEqual({ dropped: 1 });
    expect([...box.m.keys()]).toEqual([`deleted/${KEY}`]);
    expect((await (await send(box, `${SITE}/_copies`)).json()).files).toEqual([]);
  });
  it("refuses an address that isn't an applicant's file", async () => {
    for (const k of ["deleted/x/y", `${U}/a`, `${U}/a/b/c`, "../../etc/passwd"]) expect((await send(bucket(), `${SITE}/_copies/${encodeURIComponent(k)}`, { method: "PUT", body: "x" })).status, k).toBe(400);
    expect((await send(bucket(), `${SITE}/_copies`, { method: "DELETE", body: JSON.stringify({ keys: [`deleted/${KEY}`] }) })).status).toBe(400);
  });
  it("says so when the bucket isn't connected, and never passes the request on to the app", async () => {
    const r = await worker.fetch(new Request(`${SITE}/_copies`, { headers: { "x-ivw-proxy": "s" } }), { FRONT_PROXY_SECRET: "s" }, { waitUntil: () => {} });
    expect([r.status, r.headers.get("x-ivw-copies")]).toEqual([503, "1"]);
  });
});
