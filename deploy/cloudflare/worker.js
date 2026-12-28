// tryivyward.com -> the Agent37 instance. Cloudflare keeps the domain's DNS (mail forwarding and Resend records
// stay as they are); this worker forwards every request to the instance's public URL with the real host and the
// visitor's country, signed with FRONT_PROXY_SECRET so nobody else can set them.
// deployed as Worker "ivyward" with route *tryivyward.com/*; secret FRONT_PROXY_SECRET (Settings > Variables and
// Secrets) = the same value as on the instance. ORIGIN is the instance's public port URL.
// R2 bucket binding FILE_COPIES (Settings > Bindings) = the bucket ivyward-file-copies, for the second copy of
// applicants' files. It isn't deployed by CI: after a change here, paste the file into the Worker and press Deploy.
const ORIGIN = "https://ivyward-lniotgh85f.agent37.app";

// public pages are kept at Cloudflare for five minutes, so a visitor in Lagos or Dhaka doesn't wait for the server, and
// the page still opens while the server restarts for a deploy. Build files (/_next/static) never change, so they are
// kept for a year, which also keeps them there for a page from just before a deploy.
const PAGE_SECONDS = 300;
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|telegram|preview/i;

// what may be answered from Cloudflare's copy: "asset", "page" or null (always ask the server)
export function cacheKind(request) {
  if (request.method !== "GET") return null;
  const url = new URL(request.url);
  if (url.pathname.startsWith("/_next/static/")) return "asset";
  if (/^\/(api|auth|_next|embed|mcp|s|p)(\/|$)/.test(url.pathname)) return null;
  const h = request.headers;
  // a page's data request, or an assistant asking for the markdown version, gets something else at the same address
  if (h.get("rsc") || h.get("next-router-prefetch") || h.get("next-router-state-tree") || h.get("range")) return null;
  const accept = h.get("accept") || "";
  if (accept.includes("text/markdown")) return null;
  const cookie = h.get("cookie") || "";
  if (/(^|;\s*)sb-/.test(cookie)) return null; // signed in, or signing in
  // links that say who sent the visitor must reach the server, which remembers it
  for (const k of url.searchParams.keys()) if (k === "ref" || k.startsWith("utm_")) return null;
  // a person's first visit reaches the server too: it notes where they came from. after that, and for crawlers, the copy
  const known = /(^|;\s*)iv_vid=/.test(cookie) && /(^|;\s*)iv_src=/.test(cookie);
  if (known) return "page";
  return BOT.test(h.get("user-agent") || "") ? "page" : null;
}

// may this answer be kept? the app marks its ready-made public pages with s-maxage; anything made for one person says
// private or no-store and never gets here
export function storable(kind, res) {
  if (res.status !== 200) return false;
  const cc = res.headers.get("cache-control") || "";
  if (/private|no-store/i.test(cc)) return false;
  if (kind === "asset") return true;
  return /s-maxage=\d/.test(cc) && (res.headers.get("content-type") || "").startsWith("text/html");
}

// the rules the host in front of the app writes over: no other site may show Ivyward's pages in a frame, except the
// embeddable scholarship finder. x-ivw-csp carries the app's script policy when it's switched on (src/lib/csp.ts)
export function guard(res, pathname) {
  const h = res.headers;
  const policy = h.get("x-ivw-csp");
  h.delete("x-ivw-csp");
  if (/^\/embed(\/|$)/.test(pathname)) {
    h.delete("x-frame-options");
    h.delete("content-security-policy");
    return res;
  }
  h.set("x-frame-options", "SAMEORIGIN");
  h.set("content-security-policy", `${policy ? `${policy}; ` : ""}frame-ancestors 'self'`);
  return res;
}

// the second copy of applicants' files (docs/BACKUPS.md): the app sends each file here once an hour's sweep finds it has no
// copy (src/lib/file-copies.ts), and says which copies to drop when a file or an account is deleted. Only the app can
// call it, with the secret the two already share. A copy is never overwritten, and never handed out: whoever got hold of
// the secret still couldn't read a document. RESTORE_UNTIL (a date, set by hand in Settings > Variables for a real
// recovery) opens reading until then.
// A dropped copy waits under deleted/ and the bucket's own rule removes it after 30 days, so a mistake can be undone.
const COPIES = "/_copies";
const FILE_KEY = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}\/[^/]{1,100}\/[^/]{1,300}$/;

function sameSecret(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
const hex = (buf) => (buf ? [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("") : null);

export async function copies(request, env, url) {
  const say = (body, status = 200) => Response.json(body, { status, headers: { "x-ivw-copies": "1", "cache-control": "no-store" } });
  if (!sameSecret(request.headers.get("x-ivw-proxy"), env.FRONT_PROXY_SECRET)) return new Response("Not found", { status: 404 });
  const box = env.FILE_COPIES;
  if (!box) return say({ error: "no bucket is bound to the worker as FILE_COPIES" }, 503);

  if (url.pathname === COPIES) {
    if (request.method === "GET") {
      const page = await box.list({ cursor: url.searchParams.get("cursor") || undefined, limit: 1000 });
      const files = page.objects.filter((o) => FILE_KEY.test(o.key)).map((o) => ({ key: o.key, size: o.size }));
      return say({ files, cursor: page.truncated ? page.cursor : null });
    }
    if (request.method === "DELETE") {
      const { keys } = await request.json().catch(() => ({}));
      if (!Array.isArray(keys) || keys.length > 100 || !keys.every((k) => typeof k === "string" && FILE_KEY.test(k))) return say({ error: "bad keys" }, 400);
      let dropped = 0;
      for (const key of keys) {
        const file = await box.get(key);
        if (!file) continue;
        await box.put(`deleted/${key}`, file.body, { httpMetadata: file.httpMetadata });
        await box.delete(key);
        dropped++;
      }
      return say({ dropped });
    }
    return say({ error: "method" }, 405);
  }

  let key = "";
  try {
    key = decodeURIComponent(url.pathname.slice(COPIES.length + 1));
  } catch {
    // a badly written address: refused below
  }
  if (!FILE_KEY.test(key)) return say({ error: "bad key" }, 400);
  if (request.method === "PUT") {
    const sha256 = request.headers.get("x-sha256") || "";
    if (!/^[0-9a-f]{64}$/.test(sha256)) return say({ error: "x-sha256 is missing" }, 400);
    const have = await box.head(key);
    if (have) return hex(have.checksums?.sha256) === sha256 ? say({ stored: false }) : say({ error: "a different file is already kept under this name" }, 409);
    // the bucket works the checksum out itself and refuses a file that arrived damaged
    await box.put(key, request.body, { sha256, httpMetadata: { contentType: request.headers.get("content-type") || "application/octet-stream" } });
    return say({ stored: true }, 201);
  }
  if (request.method === "GET") {
    if (!(Date.parse(env.RESTORE_UNTIL || "") > Date.now())) return say({ error: "reading is closed: see docs/BACKUPS.md" }, 403);
    const file = await box.get(key);
    return file ? new Response(file.body, { headers: { "x-ivw-copies": "1", "cache-control": "no-store", "content-type": file.httpMetadata?.contentType || "application/octet-stream" } }) : say({ error: "no copy" }, 404);
  }
  return say({ error: "method" }, 405);
}

async function ask(request, env, url) {
  const target = new URL(url.pathname + url.search, ORIGIN);
  const headers = new Headers(request.headers);
  headers.set("x-original-host", url.hostname);
  headers.set("x-ivw-proxy", env.FRONT_PROXY_SECRET || "");
  headers.set("x-vercel-ip-country", request.cf?.country || "");
  const res = await fetch(target, { method: request.method, headers, body: ["GET", "HEAD"].includes(request.method) ? undefined : request.body, redirect: "manual" });
  // a websocket or an empty answer has no headers to change
  if (res.status === 101) return res;
  const out = new Response(res.body, res);
  // keep redirects on our own domain
  const loc = res.headers.get("location");
  if (loc && loc.startsWith(ORIGIN)) out.headers.set("location", loc.replace(ORIGIN, `https://${url.hostname}`));
  return guard(out, url.pathname);
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    // one address for every page: http and www both go to https://tryivyward.com, or search engines find each page twice
    if (url.hostname === "www.tryivyward.com" || (url.protocol === "http:" && url.hostname === "tryivyward.com")) return Response.redirect(`https://tryivyward.com${url.pathname}${url.search}`, 308);
    if (url.pathname === COPIES || url.pathname.startsWith(`${COPIES}/`)) return copies(request, env, url);
    const kind = cacheKind(request);
    if (!kind) return ask(request, env, url);
    const cache = caches.default;
    const key = new Request(url.toString(), { method: "GET" });
    const kept = await cache.match(key).catch(() => undefined);
    if (kept) {
      const hit = new Response(kept.body, kept);
      // the browser itself keeps no copy of a page: the next build's page must be the next one it sees
      if (kind === "page") hit.headers.set("cache-control", "public, max-age=0, must-revalidate");
      hit.headers.set("x-ivw-cache", "hit");
      return hit;
    }
    const res = await ask(request, env, url);
    if (storable(kind, res)) {
      const copy = new Response(res.clone().body, res);
      copy.headers.delete("set-cookie"); // a visitor's own cookies never go into the shared copy
      copy.headers.set("cache-control", kind === "asset" ? "public, max-age=31536000, immutable" : `public, s-maxage=${PAGE_SECONDS}`);
      copy.headers.delete("vary"); // the requests that differ are already kept apart in cacheKind
      ctx.waitUntil(cache.put(key, copy).catch(() => {}));
    }
    return res;
  },
};
