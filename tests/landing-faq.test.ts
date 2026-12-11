import { describe, it, expect } from "vitest";
import { LANDING_FAQ_PATHS, landingFaq } from "@/content/landing-faq";
import { UNIVERSITIES } from "@/content/universities";
import { ORIGINS } from "@/content/countries";
import { PT_COUNTRIES, AR_COUNTRIES } from "@/content/i18n/countries";
import { SCHOLARSHIPS_ES } from "@/content/i18n/scholarships-es";
import { keyFromPath } from "@/lib/programme-pages";

// every extra answer must sit on a page that exists, or nobody reads it
function exists(path: string): boolean {
  const [, a, b, c] = path.split("/");
  if (a === "universities") return UNIVERSITIES.some((u) => u.slug === b);
  if (a === "study-abroad") return ORIGINS.some((o) => o.slug === b);
  if (a === "programmes") return keyFromPath(b, c) !== null;
  if (a === "pt" && b === "estudar-no-exterior") return PT_COUNTRIES.some((x) => x.slug === c);
  if (a === "ar" && b === "study-abroad") return AR_COUNTRIES.some((x) => x.slug === c);
  if (a === "es" && b === "becas") return SCHOLARSHIPS_ES.some((x) => x.slug === c);
  return false;
}

describe("landing answers", () => {
  it("only targets pages that exist", () => {
    for (const p of LANDING_FAQ_PATHS) expect(exists(p), p).toBe(true);
  });
  it("gives each answer a check date and no duplicate question on a page", () => {
    for (const p of LANDING_FAQ_PATHS) {
      const qs = landingFaq(p).map(([q]) => q);
      expect(new Set(qs).size).toBe(qs.length);
      for (const [, a] of landingFaq(p)) expect(a).toMatch(/2026/);
    }
  });
});
