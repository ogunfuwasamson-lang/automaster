import { describe, expect, it } from "vitest";
import { isPublicPath } from "@/lib/public-paths";

// review S5: public addresses used to match as text prefixes, so "/login" also opened "/logins" (the saved portal
// logins page; its own sign-in check still held) and "/ai" would have opened anything starting "/ai"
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
