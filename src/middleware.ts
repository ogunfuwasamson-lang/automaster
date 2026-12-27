import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { CSP_CARRIER, cspHeader, newNonce, scriptPolicy, themeHash } from "@/lib/csp";
import { isAppPath, isPublicPath } from "@/lib/public-paths";
import { cookieFree } from "@/lib/visits";
import { bearerOf } from "@/lib/bearer";

// shown when the sign-in check couldn't reach the database (overloaded or restarting): reloads itself after 20s
const BUSY_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="refresh" content="20"><title>Ivyward is busy</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fafafa;color:#09090b;font:16px/1.5 system-ui,sans-serif}main{max-width:26rem;padding:24px}h1{font-size:22px;margin:0 0 8px}p{margin:0 0 16px;color:#52525b}a{color:#9b2c4e}@media (prefers-color-scheme:dark){body{background:#09090b;color:#fafafa}p{color:#a1a1aa}a{color:#e8a0b4}}</style></head><body><main><h1>Ivyward is busy right now</h1><p>We couldn't check your sign-in just now. You're still signed in, and your agents keep their place. This page tries again by itself in 20 seconds.</p><a href="">Try again now</a></main></body></html>`;

// an address that isn't a page, for someone who isn't signed in (signed in, Next's own not-found page answers)
const GONE_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | Ivyward</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;background:#fafafa;color:#09090b;font:16px/1.6 system-ui,sans-serif}main{max-width:26rem;padding:24px}h1{font-size:26px;margin:0 0 8px}p{margin:0 0 16px;color:#52525b}a{color:#9b2c4e}li{margin:6px 0}ul{padding-left:20px;margin:0}@media (prefers-color-scheme:dark){body{background:#09090b;color:#fafafa}p{color:#a1a1aa}a{color:#e8a0b4}}</style></head><body><main><h1>Page not found</h1><p>There's no page at this address. It may have moved, or the link may have a typing mistake.</p><ul><li><a href="/">Ivyward's home page</a></li><li><a href="/scholarships">Scholarships</a></li><li><a href="/guides">Guides</a></li><li><a href="/login">Sign in</a></li></ul></main></body></html>`;

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const isPublic = isPublicPath(path);
  // the signed-in pages carry the script policy, report-only until CSP_ENFORCE=1 (lib/csp): its nonce goes to Next in
  // the request headers, and the policy itself on the response
  const page = req.method === "GET" && !path.startsWith("/api/") && (req.headers.get("accept") ?? "").includes("text/html");
  const policy = !isPublic && page ? scriptPolicy(newNonce(), await themeHash().catch(() => "sha256-unavailable")) : null;
  const pass = () => {
    if (!policy) return NextResponse.next({ request: req });
    const headers = new Headers(req.headers);
    headers.set("content-security-policy-report-only", policy);
    return NextResponse.next({ request: { headers } });
  };
  const done = (r: NextResponse) => {
    if (!policy) return r;
    const name = cspHeader();
    r.headers.set(name, name === "Content-Security-Policy" ? `${policy}; frame-ancestors 'self'` : policy);
    if (name === "Content-Security-Policy") r.headers.set(CSP_CARRIER, policy);
    return r;
  };
  let res = pass();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return done(res); // not configured yet: let the setup page render
  if (process.env.NODE_ENV !== "production" && process.env.AM_PREVIEW === "1") return done(res); // local design preview

  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (toSet) => {
        toSet.forEach(({ name, value }) => req.cookies.set(name, value));
        res = pass();
        toSet.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  // the phone apps call the api with their session in the Authorization header instead of a cookie
  const token = path.startsWith("/api/") ? bearerOf(req.headers) : null;
  const { data, error } = await (token ? sb.auth.getUser(token) : sb.auth.getUser());

  // auth didn't answer (the database overloaded or restarting): that isn't "signed out". sending signed-in people to the
  // sign-in page had them ask for new sign-in emails, which added to the load (2 dec 2026). say it's busy, and retry
  if (error && isAuthRetryableFetchError(error) && !isPublic) {
    const headers = { "retry-after": "20", "cache-control": "no-store" };
    if (path.startsWith("/api/")) return NextResponse.json({ error: "Ivyward is busy. Try again in a minute." }, { status: 503, headers });
    return new NextResponse(BUSY_PAGE, { status: 503, headers: { ...headers, "content-type": "text/html; charset=utf-8" } });
  }
  if (!data.user && !isPublic) {
    // an api call gets a clear 401 rather than a login page it can't use
    if (path.startsWith("/api/")) return NextResponse.json({ error: "sign in first" }, { status: 401 });
    if (!isAppPath(path)) return new NextResponse(GONE_PAGE, { status: 404, headers: { "content-type": "text/html; charset=utf-8" } });
    const to = req.nextUrl.clone();
    to.pathname = "/login";
    to.search = "";
    // come back to the page you asked for after signing in
    if (path !== "/dashboard") to.searchParams.set("next", path + req.nextUrl.search);
    return NextResponse.redirect(to);
  }
  return done(withAttribution(req, res));
}

// remember who invited a visitor (?ref=) and where they first came from (utm tags, referring site, landing page),
// so a signup can be credited to the right person and channel. first touch wins; nothing personal is stored.
function withAttribution(req: NextRequest, res: NextResponse) {
  if (req.method !== "GET" || req.nextUrl.pathname.startsWith("/api/")) return res;
  // the French and Spanish library: tell crawlers the page language in the response itself
  const lang = /^\/(fr|es|pt|ar)(\/|$)/.exec(req.nextUrl.pathname)?.[1];
  if (lang) res.headers.set("content-language", lang);
  const q = req.nextUrl.searchParams;
  const ref = q.get("ref");
  const opts = { path: "/", maxAge: 60 * 86400, sameSite: "lax" as const, secure: true };
  if (ref && /^[a-z0-9]{4,16}$/i.test(ref)) res.cookies.set("iv_ref", ref.toLowerCase(), opts);
  // where the law asks for consent first, no id and no record of the way here is put in the browser (lib/visits)
  if (cookieFree(req.headers.get("cf-ipcountry") ?? req.headers.get("x-vercel-ip-country"))) {
    for (const c of ["iv_vid", "iv_sid", "iv_src"]) if (req.cookies.get(c)) res.cookies.set(c, "", { path: "/", maxAge: 0 });
    return res;
  }
  // an anonymous id for this browser, so visits (lib/visits) and the sign-up they lead to can be counted together
  if (!req.cookies.get("iv_vid")) res.cookies.set("iv_vid", newVisitorId(), { ...opts, maxAge: 365 * 86400 });
  if (!req.cookies.get("iv_src")) {
    const referrer = req.headers.get("referer");
    let host = "";
    try {
      host = referrer ? new URL(referrer).hostname : "";
    } catch {}
    if (host === req.nextUrl.hostname) host = "";
    const src: Record<string, string> = { landing: req.nextUrl.pathname.slice(0, 120), at: new Date().toISOString().slice(0, 10) };
    for (const k of ["utm_source", "utm_medium", "utm_campaign"]) {
      const v = q.get(k);
      if (v) src[k] = v.slice(0, 60);
    }
    if (host) src.referrer = host.slice(0, 80);
    res.cookies.set("iv_src", JSON.stringify(src), opts);
  }
  return res;
}

// 16 random bytes, url-safe (Web Crypto: the middleware runs on the edge)
function newVisitorId(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|ico|webp)$).*)"],
};
