import { afterEach, describe, expect, it, vi } from "vitest";
import { CONFIRM_MAX, mayConfirm } from "@/lib/alert-limits";
import { kick } from "@/lib/kick";

const now = Date.parse("2026-12-07T12:00:00Z");
const hoursAgo = (h: number) => new Date(now - h * 3_600_000).toISOString();

// review S2: every POST after the first day used to send another confirmation email
describe("deadline alerts: confirmation emails to an address that hasn't confirmed", () => {
  it("sends the first one", () => {
    expect(mayConfirm(null, now)).toBe(true);
  });
  it("sends at most one a day", () => {
    expect(mayConfirm({ last_sent_at: hoursAgo(2), confirm_sends: 1 }, now)).toBe(false);
    expect(mayConfirm({ last_sent_at: hoursAgo(25), confirm_sends: 1 }, now)).toBe(true);
  });
  it("sends three in all", () => {
    expect(mayConfirm({ last_sent_at: hoursAgo(72), confirm_sends: CONFIRM_MAX - 1 }, now)).toBe(true);
    expect(mayConfirm({ last_sent_at: hoursAgo(72), confirm_sends: CONFIRM_MAX }, now)).toBe(false);
    expect(mayConfirm({ last_sent_at: hoursAgo(24 * 365), confirm_sends: CONFIRM_MAX }, now)).toBe(false);
  });
  it("counts a row from before the rule by its creation time", () => {
    expect(mayConfirm({ last_sent_at: null, created_at: hoursAgo(3) }, now)).toBe(false);
    expect(mayConfirm({ last_sent_at: null, created_at: hoursAgo(30) }, now)).toBe(true);
  });
  it("keeps the day limit before the count's migration has run", () => {
    expect(mayConfirm({ last_sent_at: hoursAgo(1) }, now)).toBe(false);
    expect(mayConfirm({ last_sent_at: hoursAgo(26) }, now)).toBe(true);
  });
});

// review S1: the worker secret went to whatever host the request named
describe("worker kicks: the secret goes only to the configured app address", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("calls the app's own address with the secret", async () => {
    vi.stubEnv("APP_URL", "https://app.example.org/");
    vi.stubEnv("CRON_SECRET", "s3cret");
    const fetch = vi.fn(() => Promise.resolve(new Response("{}")));
    vi.stubGlobal("fetch", fetch);
    await kick("/api/runner/work");
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://app.example.org/api/runner/work");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer s3cret");
  });
  it("never throws when the call fails", async () => {
    vi.stubEnv("APP_URL", "https://app.example.org");
    vi.stubGlobal("fetch", vi.fn(() => Promise.reject(new Error("down"))));
    await expect(kick("/api/worker/drain")).resolves.toBeUndefined();
  });
});
