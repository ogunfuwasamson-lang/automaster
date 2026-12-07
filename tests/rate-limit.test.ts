import { describe, expect, it } from "vitest";
import { RateLimiter } from "@/lib/rate-limit";

// review S4: the public endpoints that write (page visits, ambassador applications) are limited per network
describe("rate limits", () => {
  it("allows up to the limit in the window, then refuses", () => {
    const l = new RateLimiter(3, 60_000);
    expect([0, 1, 2, 3].map((i) => l.take("1.2.3.4", 1000 + i))).toEqual([true, true, true, false]);
    expect(l.take("5.6.7.8", 1004)).toBe(true); // another network has its own count
  });
  it("allows again once the window has passed", () => {
    const l = new RateLimiter(1, 60_000);
    expect(l.take("k", 0)).toBe(true);
    expect(l.take("k", 59_999)).toBe(false);
    expect(l.take("k", 60_001)).toBe(true);
  });
  it("counts a page once per visit session", () => {
    const pages = new RateLimiter(1, 30 * 60_000);
    expect(pages.take("s1|/funding", 0)).toBe(true);
    expect(pages.take("s1|/funding", 5_000)).toBe(false); // a reload
    expect(pages.take("s1|/pricing", 6_000)).toBe(true);
    expect(pages.take("s2|/funding", 7_000)).toBe(true);
  });
});
