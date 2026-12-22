import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { unsubscribeHeaders, unsubscribePage } from "@/lib/unsubscribe";

const setOptOut = vi.fn();
const unsubscribe = vi.fn();
vi.mock("@/lib/broadcast", () => ({ setOptOut: (...a: unknown[]) => setOptOut(...a), validUnsubscribe: (_u: string, t: string) => t === "good" }));
vi.mock("@/lib/events", () => ({ logEvent: async () => "" }));
vi.mock("@/lib/deadline-alerts", () => ({ unsubscribe: (...a: unknown[]) => unsubscribe(...a) }));
const news = await import("@/app/api/email/news/route");
const alerts = await import("@/app/api/alerts/unsubscribe/route");

const U = "11111111-2222-4333-8444-555555555555";
const link = (t = "good") => `https://tryivyward.com/api/email/news?u=${U}&t=${t}`;
const alertLink = `https://tryivyward.com/api/alerts/unsubscribe?t=${"a".repeat(32)}`;
const post = (url: string, body: string) => new NextRequest(url, { method: "POST", body, headers: { "content-type": "application/x-www-form-urlencoded" } });

// audit, dec 2026: mail scanners open every link, so opening one must not unsubscribe anybody
describe("the stop link in news emails", () => {
  beforeEach(() => {
    setOptOut.mockReset().mockResolvedValue(undefined);
    unsubscribe.mockReset().mockResolvedValue(true);
  });
  it("asks when it's opened, and changes nothing", async () => {
    const r = await news.GET(new NextRequest(link()));
    expect(r.status).toBe(200);
    expect(await r.text()).toContain("Stop news emails</button>");
    expect(setOptOut).not.toHaveBeenCalled();
  });
  it("stops them when the button is pressed, and says so", async () => {
    const r = await news.POST(post(link(), "confirm=1"));
    expect(setOptOut).toHaveBeenCalledWith(U, true);
    expect(await r.text()).toContain("You won&#39;t get Ivyward news emails anymore");
  });
  it("stops them on a mail app's one-click request", async () => {
    const r = await news.POST(post(link(), "List-Unsubscribe=One-Click"));
    expect(setOptOut).toHaveBeenCalledWith(U, true);
    expect(await r.json()).toEqual({ ok: true });
  });
  it("does nothing for a link that isn't ours", async () => {
    expect((await news.GET(new NextRequest(link("bad")))).status).toBe(400);
    expect((await news.POST(post(link("bad"), "confirm=1"))).status).toBe(400);
    expect(setOptOut).not.toHaveBeenCalled();
  });
});

describe("the stop link in scholarship alerts", () => {
  beforeEach(() => unsubscribe.mockReset().mockResolvedValue(true));
  it("asks when it's opened; the button stops them", async () => {
    expect(await (await alerts.GET(new NextRequest(alertLink))).text()).toContain("Stop alerts</button>");
    expect(unsubscribe).not.toHaveBeenCalled();
    const r = await alerts.POST(post(alertLink, "confirm=1"));
    expect(unsubscribe).toHaveBeenCalledTimes(1);
    expect([r.status, r.headers.get("location")]).toEqual([303, "https://tryivyward.com/alerts?unsubscribed=1"]);
  });
});

describe("the headers mail apps read", () => {
  it("offer one click only where it works without signing in", () => {
    expect(unsubscribeHeaders(link())).toEqual({ "List-Unsubscribe": `<${link()}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" });
    expect(unsubscribeHeaders(alertLink)["List-Unsubscribe-Post"]).toBeDefined();
    expect(unsubscribeHeaders("https://tryivyward.com/settings")).toEqual({ "List-Unsubscribe": "<https://tryivyward.com/settings>" });
    expect(unsubscribeHeaders(undefined)).toEqual({});
  });
  it("and the page never prints markup it was given", () => {
    expect(unsubscribePage({ title: "<b>x</b>", body: "&" })).not.toContain("<b>x</b>");
  });
});
