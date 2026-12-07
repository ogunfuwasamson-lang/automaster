import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { newNonce, readReports, scriptPolicy, themeHash } from "@/lib/csp";
import { THEME_SCRIPT } from "@/lib/theme-script";

// review S3: a script policy on the signed-in pages, report-only first
describe("script policy", () => {
  it("allows the page's nonce, the theme script's hash and what nonced scripts load, and nothing else inline", () => {
    const p = scriptPolicy("abc123==", "sha256-xyz");
    expect(p).toContain("script-src 'self' 'nonce-abc123==' 'sha256-xyz' 'strict-dynamic' https:");
    expect(p).toContain("object-src 'none'");
    expect(p).toContain("base-uri 'self'");
    expect(p).toContain("report-uri /api/csp-report");
    expect(p).not.toContain("unsafe-inline");
    expect(p).not.toContain("unsafe-eval");
  });

  it("makes a fresh 128-bit nonce each time", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9+/]{22}==$/);
    expect(newNonce()).not.toBe(a);
  });

  it("hashes the theme script exactly as the browser will", async () => {
    expect(await themeHash()).toBe(`sha256-${createHash("sha256").update(THEME_SCRIPT).digest("base64")}`);
  });
});

describe("script policy reports", () => {
  it("reads the report-uri format, keeping no query strings", () => {
    expect(
      readReports({ "csp-report": { "document-uri": "https://ivyward.com/move?token=secret#x", "blocked-uri": "https://evil.example/x.js?k=1", "violated-directive": "script-src-elem" } }),
    ).toEqual([{ directive: "script-src-elem", blocked: "https://evil.example/x.js", page: "/move" }]);
  });

  it("reads the Reporting API's list, at most five", () => {
    const one = { type: "csp-violation", body: { documentURL: "https://ivyward.com/dashboard", blockedURL: "inline", effectiveDirective: "script-src-elem" } };
    const got = readReports(Array.from({ length: 9 }, () => one));
    expect(got).toHaveLength(5);
    expect(got[0]).toEqual({ directive: "script-src-elem", blocked: "inline", page: "/dashboard" });
  });

  it("ignores what isn't a report", () => {
    expect(readReports(null)).toEqual([]);
    expect(readReports("hello")).toEqual([]);
    expect(readReports({})).toEqual([]);
  });
});
