// the page behind an emailed sign-in link sends itself once. it used to show its button while it was already on its way:
// people pressed it, the link went twice, and the second answer told somebody who had just got in that it had expired
// (25 dec 2026: 48 of 104 good links in a day)
import { createRequire } from "node:module";
import { afterAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { Browser } from "playwright-core";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ serverClient: async () => ({}) }));
vi.mock("@/lib/auth-landing", () => ({ land: async () => new Response() }));
const { GET } = await import("@/app/auth/confirm/route");

let chromium: { launch(): Promise<Browser> } | null = null;
try {
  chromium = createRequire(import.meta.url)("playwright").chromium;
} catch {}
let browser: Browser | null = null;
afterAll(async () => void (await browser?.close()));

const LINK = "https://tryivyward.com/auth/confirm?token_hash=abc&type=magiclink";
const SCREEN = { width: 390, height: 800 };
// open the link on a slow phone and press where the button is, twice, while it's on its way. how often it was sent
async function open(o: { script: boolean; slow: number }) {
  browser ??= await chromium!.launch();
  const html = await (await GET(new NextRequest(LINK))).text();
  // where the button is, on a copy that doesn't send itself: a page that's on its way answers no questions
  const still = await (await browser.newContext({ javaScriptEnabled: false, viewport: SCREEN })).newPage();
  await still.setContent(html);
  const at = (await still.locator("button").boundingBox())!;
  await still.context().close();

  const p = await (await browser.newContext({ javaScriptEnabled: o.script, viewport: SCREEN })).newPage();
  let sent = 0;
  await p.route("https://tryivyward.com/**", async (r) => {
    if (r.request().method() === "GET") return r.fulfill({ status: 200, contentType: "text/html; charset=utf-8", body: html });
    sent++;
    await new Promise((ok) => setTimeout(ok, o.slow));
    return r.fulfill({ status: 200, contentType: "text/html", body: "<title>in</title>" }).catch(() => {});
  });
  p.goto(LINK).catch(() => {});
  for (let i = 0; i < 2; i++) {
    await new Promise((ok) => setTimeout(ok, 700));
    p.mouse.click(at.x + at.width / 2, at.y + at.height / 2).catch(() => {}); // not waited for: it would wait for the next page
  }
  await vi.waitFor(async () => expect(await p.title()).toBe("in"), { timeout: 10_000, interval: 200 });
  await p.context().close();
  return sent;
}

describe.skipIf(!chromium)("the page behind a sign-in link", () => {
  it("goes once, however often they press", async () => {
    expect(await open({ script: true, slow: 2500 })).toBe(1);
  }, 30_000);
  it("still has its button where scripts are off", async () => {
    expect(await open({ script: false, slow: 0 })).toBe(1);
  }, 30_000);
});
