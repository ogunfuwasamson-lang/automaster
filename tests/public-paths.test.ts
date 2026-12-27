import { describe, expect, it, vi } from "vitest";
import { readdirSync, statSync } from "node:fs";
import { isAppPath, isPublicPath } from "@/lib/public-paths";
import { NextRequest } from "next/server";
import { config, middleware } from "@/middleware";

// review S5: public addresses used to match as text prefixes, so "/login" also opened "/logins" (the saved portal
// logins page; its own sign-in check still held) and "/ai" would have opened anything starting "/ai"
vi.mock("@supabase/ssr", () => ({ createServerClient: () => ({ auth: { getUser: async () => ({ data: { user: null }, error: null }) } }) }));

describe("an address that isn't a page", () => {
  const open = (path: string, country = "NG", cookie = "") => {
    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://x.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "k";
    return middleware(new NextRequest(`https://tryivyward.com${path}`, { headers: { accept: "text/html", "cf-ipcountry": country, cookie } }));
  };
  it("every page is either public or behind the sign-in", () => {
    const pages = (dir: string): string[] =>
      readdirSync(dir).flatMap((f) => {
        if (!statSync(`${dir}/${f}`).isDirectory() || f === "api") return [];
        return /^\(.*\)$/.test(f) ? pages(`${dir}/${f}`) : [`/${f}`];
      });
    const all = pages("src/app");
    expect(all.length).toBeGreaterThan(40);
    expect(all.filter((p) => !isPublicPath(p) && !isPublicPath(`${p}/x`) && !isAppPath(p))).toEqual([]);
  });
  it("pictures load without a sign-in check", () => {
    const runs = new RegExp(`^${config.matcher[0]}$`);
    for (const p of ["/site/img/news.webp", "/site/art/iphone.svg", "/favicon.ico"]) expect(runs.test(p), p).toBe(false);
    for (const p of ["/dashboard", "/families"]) expect(runs.test(p), p).toBe(true);
  });
  it("says so, and still sends people to sign in for a real one", async () => {
    const gone = await open("/pricng");
    expect(gone.status).toBe(404);
    expect(await gone.text()).toContain("Page not found");
    const inside = await open("/applications/abc");
    expect(inside.status).toBe(307);
    expect(inside.headers.get("location")).toContain("/login?next=%2Fapplications%2Fabc");
    expect((await open("/api/nothing")).status).toBe(401);
  });
  it("puts no visitor id in a browser where the law asks first", async () => {
    expect((await open("/pricing", "NG")).cookies.get("iv_vid")?.value).toMatch(/^[\w-]{20,}$/);
    for (const c of ["DE", "GB", "CH"]) {
      const res = await open("/pricing", c, "iv_vid=abcdefgh12345678");
      expect([c, res.cookies.get("iv_vid")?.value ?? ""]).toEqual([c, ""]);
      expect(res.cookies.get("iv_src")?.value ?? "").toBe("");
    }
  });
});

describe("public paths: whole segments only", () => {
  it("opens the public pages and what's under them", () => {
    for (const p of ["/", "/login", "/funding", "/funding/some-award-a1b2c3", "/funding/in/germany", "/scholarships/chevening", "/api/worker", "/api/worker/drain", "/api/mail/push", "/s/abc", "/robots.txt", "/opengraph-image", "/ai", "/match"]) {
      expect(isPublicPath(p), p).toBe(true);
    }
  });
  it("keeps signed-in pages closed even when a public name starts them", () => {
    for (const p of ["/logins", "/aid", "/matches", "/dashboard", "/applications/x", "/fundingx", "/sx", "/api/funding/abc", "/api/workers"]) {
      expect(isPublicPath(p), p).toBe(false);
    }
  });
  it("counts a file next to an entry", () => {
    expect(isPublicPath("/icon.svg")).toBe(true);
    expect(isPublicPath("/apple-icon.png")).toBe(true);
  });
});
