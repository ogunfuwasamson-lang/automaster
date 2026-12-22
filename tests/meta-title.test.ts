import { describe, it, expect } from "vitest";
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { ORIGINS } from "@/content/countries";
import { UNIVERSITIES } from "@/content/universities";
import { countryTitles } from "@/lib/country-title";
import { META_MAX, TITLE_MAX, nameForms, titleText } from "@/lib/meta-text";
import { LOCAL_SCHOLARSHIPS } from "@/content/i18n/scholarships";
import { localScholarshipDescription, localScholarshipTitles } from "@/lib/local-seo";
import { globSync, readFileSync } from "node:fs";
import { SITE } from "@/lib/site";

// page <title>s: Semrush flags any over 60 characters, brand included (site audit, 12 dec 2026)
describe("titleText", () => {
  it("adds the brand at the end when it fits", () => {
    expect(titleText("Chevening Scholarships: how to apply")).toBe("Chevening Scholarships: how to apply | Ivyward");
  });
  it("takes the next option before dropping the brand", () => {
    expect(titleText("A very long title that will not fit with the brand after it, no", "Short option")).toBe("Short option | Ivyward");
  });
  it("keeps a title that fits only without the brand", () => {
    const t = "Exactly fifty-five characters long, give or take a few!";
    expect(titleText(t)).toBe(t);
  });
  it("uses the part before a colon when nothing else fits", () => {
    expect(titleText("Scholarships for Kenyan students: study abroad from Kenya (2027)")).toBe("Scholarships for Kenyan students | Ivyward");
  });
  it("never goes over the limit", () => {
    expect(titleText("x".repeat(30) + " " + "y".repeat(60)).length).toBeLessThanOrEqual(TITLE_MAX);
  });
});

describe("page titles", () => {
  const over = (ts: string[]) => ts.filter((t) => t.length > TITLE_MAX);
  it("fit for every scholarship profile", () => {
    expect(over(SCHOLARSHIPS.map((s) => titleText(...nameForms(s.name).flatMap((n) => [`${n}: eligibility and how to apply`, `${n}: how to apply`]))))).toEqual([]);
  });
  it("fit for every home-country page", () => {
    expect(over(ORIGINS.map((o) => titleText(...countryTitles(o))))).toEqual([]);
  });
  it("fit for every guide and university page", () => {
    expect(over(GUIDES.map((g) => titleText(g.seoTitle ?? g.title, g.title)))).toEqual([]);
    expect(over(UNIVERSITIES.map((u) => titleText(`Apply to ${u.short}: application fee, waivers and deadlines`, `Apply to ${u.short}: fees, waivers and deadlines`)))).toEqual([]);
  });
});

// two pages with one title compete with each other in search, and a long description is cut mid-sentence (audit, dec 2026)
describe("what search results show", () => {
  it("has a title of its own for every library page, in every language", () => {
    const langs = ["fr", "es"] as const;
    const titles = [
      ...ORIGINS.map((o) => titleText(...countryTitles(o))),
      ...GUIDES.map((g) => titleText(g.seoTitle ?? g.title, g.title)),
      ...SCHOLARSHIPS.map((s) => titleText(...nameForms(s.name).flatMap((n) => [`${n}: eligibility and how to apply`, `${n}: how to apply`]))),
      ...langs.flatMap((l) => (LOCAL_SCHOLARSHIPS[l] ?? []).map((s) => titleText(...localScholarshipTitles(l, SCHOLARSHIPS.find((x) => x.slug === s.slug)!.name)))),
    ];
    expect(titles.filter((t, i) => titles.indexOf(t) !== i)).toEqual([]);
  });
  it("has a description that fits", () => {
    expect(SITE.meta.length).toBeLessThanOrEqual(META_MAX);
    for (const l of ["fr", "es"] as const) for (const s of LOCAL_SCHOLARSHIPS[l] ?? []) expect(localScholarshipDescription(l, s.summary).length, `${l} ${s.slug}`).toBeLessThanOrEqual(META_MAX);
    // the pages with a description written in the file itself
    for (const f of globSync("src/app/**/page.tsx")) {
      const at = readFileSync(f, "utf8").match(/export const metadata[^=]*=\s*\{[\s\S]*?\n\};/)?.[0] ?? "";
      const d = at.match(/\n  description:\s*"((?:[^"\\]|\\.)*)"/)?.[1];
      if (d && !/index: false/.test(at)) expect(d.length, f).toBeLessThanOrEqual(META_MAX);
    }
  });
});
