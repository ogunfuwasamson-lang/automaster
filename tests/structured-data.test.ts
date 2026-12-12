import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { libraryMarkdown } from "@/lib/library-md";
import { GUIDES } from "@/content";
import { ABOUT_IVYWARD } from "@/lib/site";

// search engines treat SoftwareApplication markup (and its WebApplication and MobileApplication kinds) without an
// aggregateRating or review as invalid: Semrush's site audit flagged it on the home page, /about, /pricing and the
// scholarship finder (12 dec 2026). Ivyward has no public reviews to quote, so the markup stays out until it does.
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(f) ? [p] : [];
  });
}

describe("structured data", () => {
  it("uses no application types that need ratings or reviews", () => {
    const bad = files("src").filter((f) => /"@type":\s*"(Software|Web|Mobile)Application"/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});

describe("guides name Ivyward", () => {
  it("say what Ivyward is in the markdown version AI assistants read", () => {
    for (const g of GUIDES) expect(libraryMarkdown("guides", g.slug), g.slug).toContain(ABOUT_IVYWARD);
  });
});
