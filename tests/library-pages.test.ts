import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SCHOLARSHIPS } from "@/content";
import { CAMPUS_PHOTOS } from "@/content/campus-photos";
import { LANGS, LOCAL } from "@/content/i18n";
import { L } from "@/content/i18n/labels";
import { CREDITS } from "@/lib/credit-prices";
import { placeOf } from "@/lib/directory-copy";
import { programmeColumns, type PublicProgramme } from "@/lib/programme-pages";
import { awardPhoto, awardStatus } from "@/lib/site-content";

const read = (f: string) => readFileSync(join(__dirname, "..", f), "utf8");
const pagesIn = (dir: string): string[] =>
  readdirSync(join(__dirname, "..", dir)).flatMap((f) => {
    const p = `${dir}/${f}`;
    return statSync(join(__dirname, "..", p)).isDirectory() ? pagesIn(p) : f === "page.tsx" ? [p] : [];
  });

describe("every page a visitor can open", () => {
  // the signed-in app, the creator studio and the pages that are a card or a form on their own keep their own frame
  const OWN = ["(app)", "admin", "creator", "embed", "login", "onboarding", "p"];
  const dirs = readdirSync(join(__dirname, "../src/app")).filter((d) => !OWN.includes(d) && statSync(join(__dirname, "../src/app", d)).isDirectory());
  // the frame itself, or a component (or a sibling file) that brings it
  const FRAME = /<(LibraryShell|LegalPage|SitePage|ProgrammePage|Local\w+Page|LocalHub|[A-Z]\w+Live)\b|className="site\b|from "(\.\.\/)+render"/;
  it("wears the site's frame", () => {
    for (const p of ["src/app/page.tsx", ...dirs.flatMap((d) => pagesIn(`src/app/${d}`))]) {
      const s = read(p);
      if (/^\s*(export default (async )?function \w+\([^)]*\)[^{]*\{\s*)?(permanentR|r)edirect\(/m.test(s) && !/return \(/.test(s)) continue;
      expect(FRAME.test(s), p).toBe(true);
    }
  });
});

describe("the prices on the translated pages", () => {
  // they said "$1.90 a submission" and "your first three are free" for a month after credits replaced both (28 dec 2026)
  const OLD = /(?<!\d)1[.,]90(?!\d)|tres primer|três primeir|trois premi|أول ثلاثة|2 500 nairas/i;
  it("never quote the prices that credits replaced", () => {
    expect(read("src/components/library/local-pages.tsx")).not.toMatch(OLD);
    for (const lang of LANGS) {
      expect(L[lang].ctaBody).not.toMatch(OLD);
      expect(JSON.stringify(LOCAL[lang])).not.toMatch(OLD);
    }
  });
  it("say what a new account gets and what an application uses", () => {
    const prices = [...read("src/components/library/local-pages.tsx").matchAll(/^ {4}price: "([^"]+)"/gm)].map((m) => m[1]);
    expect(prices).toHaveLength(LANGS.length);
    for (const p of prices) for (const n of [CREDITS.welcome, CREDITS.application, CREDITS.pro]) expect(p).toContain(String(n));
  });
});

describe("a scholarship's page", () => {
  it("says whether it's usually open now, or the month it opens", () => {
    expect(awardStatus("gates-cambridge", "2026-12-27")).toMatchObject({ open: true });
    expect(awardStatus("chevening", "2026-12-27")).toEqual({ open: false, text: "Usually opens in August", tone: "wait" });
    expect(awardStatus("no-such-award", "2026-12-27").text).toBe("See the official page for dates");
  });
  it("has a photo for every award, with a credit when it's a campus", () => {
    for (const s of SCHOLARSHIPS) {
      const { photo, credit } = awardPhoto(s.slug, s.country);
      expect(photo, s.slug).toBeTruthy();
      if (credit) expect(CAMPUS_PHOTOS[credit]?.photo, s.slug).toBe(photo);
    }
  });
});

describe("the programme table", () => {
  const p: PublicProgramme = { id: "1", name: "MSc Data Science", school: "University of Example", country: "Ghana", region: "africa", level: "masters", degree: "MSc", url: "https://example.edu/msc", deadlines: [], tuition: 2300, duration: null, testPolicy: null, moi: null, funding: null, verified: null } as unknown as PublicProgramme;
  it("leaves out a column nobody published anything for, and marks the gaps in the others", () => {
    const cols = programmeColumns([p, { ...p, id: "2", tuition: null }], () => null);
    expect(cols.map((c) => c.name)).toEqual(["Tuition a year (USD)"]);
    expect(cols[0].of(p)).toBe("$2,300");
    expect(cols[0].of({ ...p, tuition: null })).toBeNull();
    expect(programmeColumns([{ ...p, funding: "rare", testPolicy: "optional" }], () => "2027-01-05").map((c) => c.of({ ...p, funding: "rare", testPolicy: "optional" }))).toEqual(["5 Jan 2027", "$2,300", "Optional", "Rare"]);
  });
});

describe("a school's place in a list", () => {
  it("shows a town, never a postal address", () => {
    expect(placeOf("Tyne and Wear")).toBe("Tyne and Wear");
    expect(placeOf("Franklin Building, 124 Goswell Road, Clerkenwell, EC1V 7DP")).toBeNull();
    expect(placeOf(null)).toBeNull();
  });
});

describe("a long list", () => {
  // the US funding page was 286 phone screens long (1,271 awards, 28 dec 2026)
  it("is cut where the stylesheet says, and both long lists use it", () => {
    const first = Number(read("src/components/library/show-all.tsx").match(/FIRST = (\d+)/)![1]);
    const css = read("src/app/site.css");
    expect([...css.matchAll(/\.short [^{]*nth-child\(n\+(\d+)\)/g)].map((m) => Number(m[1]))).toEqual(Array(3).fill(first + 1));
    for (const f of ["funding-list", "programme-page"]) expect(read(`src/components/library/${f}.tsx`)).toContain("<ShowAll total={rows.length}");
  });
});
