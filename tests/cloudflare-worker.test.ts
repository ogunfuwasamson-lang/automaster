import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import worker, { cacheKind, guard, storable } from "../deploy/cloudflare/worker.js";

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
