import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { GUIDES, SCHOLARSHIPS } from "@/content";
import { CAMPUS_PHOTOS } from "@/content/campus-photos";
import { UNIVERSITIES } from "@/content/universities";
import { COUNTRY_PAGES } from "@/lib/country-pages";
import { DESTINATIONS, type PublicProgramme } from "@/lib/programme-pages";
import { awardCalendar, closingNext, feeText, homeGuides, trips } from "@/lib/site-content";
import { LIBRARY, WINDOWS, calendarMonths, loadRows, nextStart, receiptFor, tripPlan, windowBars } from "@/lib/site-tools";
import { START_KEY, takeStartEmail } from "@/lib/start-email";
import { pricingFor } from "@/lib/geo-pricing";

describe("what a season of applying takes", () => {
  it("counts forms, essays, references, dates and the middle fee", () => {
    expect(loadRows(8).map(([n]) => n)).toEqual(["8", "8", "16", "8", `$${8 * LIBRARY.middleFee}`]);
    expect(loadRows(12)[4][0]).toBe("$1,416");
  });
});

describe("the library in round numbers", () => {
  // the homepage once said 8,600 programmes while /programmes listed 7,133 (27 dec 2026)
  it("never claims more than the public lists showed when they were last counted", () => {
    expect(LIBRARY.programmes).toBeLessThanOrEqual(7133);
    expect(LIBRARY.universities).toBeLessThanOrEqual(550);
    expect(LIBRARY.countries).toBeLessThanOrEqual(54);
  });
});

describe("the scholarship calendar", () => {
  it("has a usual window for every scholarship profile, and none for a profile that's gone", () => {
    expect(Object.keys(WINDOWS).sort()).toEqual(SCHOLARSHIPS.map((s) => s.slug).sort());
  });
  it("starts at this month and names the year where it changes", () => {
    const { months, now } = calendarMonths("2026-12-27");
    expect(months.slice(0, 3)).toEqual(["Dec 2026", "Jan 2027", "Feb"]);
    expect(months).toHaveLength(12);
    expect(now).toBeCloseTo(26 / 31);
    expect(calendarMonths("2027-01-01").months[0]).toBe("Jan 2027");
  });
  it("shows a window that runs over new year as open now, and drops one that has just closed", () => {
    expect(windowBars("gates-cambridge", "2026-12-27")[0]).toMatchObject({ from: 0, now: true });
    expect(windowBars("gates-cambridge", "2027-01-20").every((b) => !b.now)).toBe(true);
    expect(windowBars("chevening", "2026-12-27")).toHaveLength(1);
    expect(windowBars("chevening", "2027-08-20")[0].now).toBe(true);
  });
  it("keeps every bar inside the twelve months, whatever the day", () => {
    for (let m = 1; m <= 12; m++)
      for (const a of awardCalendar(`2027-${String(m).padStart(2, "0")}-15`).awards) {
        expect(a.bars.length, `${a.slug} in month ${m}`).toBeGreaterThan(0);
        for (const b of a.bars) expect(b.from >= 0 && b.to <= 12 && b.to > b.from, `${a.slug} in month ${m}`).toBe(true);
      }
  });
});

describe("the move planner", () => {
  const canada = trips().find((t) => t.name === "Canada")!;
  it("works back from the first day, in order", () => {
    const p = tripPlan(canada, "2027-09-07", "2026-12-27")!;
    expect(p.land).toBe("2027-09-04");
    expect(p.decision).toBe("2027-08-05");
    expect(p.apply < p.appointment && p.appointment < p.decision && p.decision < p.land).toBe(true);
    expect(p.steps.map((s) => s.date)).toEqual([...p.steps.map((s) => s.date)].sort());
    expect(p.steps.find((s) => s.href)?.href).toBe(canada.visaUrl);
    expect(p).toMatchObject({ left: 254, state: "fine" });
  });
  it("says when the visa date has passed or is close, and asks for a date when there isn't one", () => {
    expect(tripPlan(canada, "2027-02-10", "2026-12-27")!.state).toBe("late");
    expect(tripPlan(canada, "2027-09-07", "2027-05-10")!.state).toBe("soon");
    expect(tripPlan(canada, "", "2026-12-27")).toBeNull();
  });
  it("covers all eight destinations with an official visa page each", () => {
    expect(trips()).toHaveLength(8);
    for (const t of trips()) expect(t.visaUrl, t.name).toMatch(/^https:\/\//);
  });
  it("opens on a start that still leaves time for the visa", () => {
    expect(nextStart("2026-12-27")).toBe("2027-09-07");
    expect(nextStart("2027-03-01")).toBe("2027-09-07");
    expect(nextStart("2027-05-01")).toBe("2028-09-07");
  });
});

describe("the price receipt", () => {
  const total = (r: ReturnType<typeof receiptFor>) => r.lines.at(-1)!.value;
  it("a first application is free", () => {
    expect(total(receiptFor(pricingFor("NG"), { apps: 1, checks: 0, requests: 0 }))).toBe("Free");
  });
  it("Nigeria buys packs, elsewhere pays for months of Pro", () => {
    const ng = receiptFor(pricingFor("NG"), { apps: 4, checks: 20, requests: 3 });
    expect(ng.lines.map((l) => l.value)).toEqual(["40", "20", "3", "0", "−25", "38", "₦10,000", "₦10,000"]);
    const us = receiptFor(pricingFor("US"), { apps: 15, checks: 60, requests: 3 });
    expect(us.lines.at(-2)).toMatchObject({ label: "2 months of Pro, 160 credits a month", value: "$20 each" });
    expect(total(us)).toBe("$40");
  });
  it("keeps the cents of a price that has them", () => {
    expect(total(receiptFor(pricingFor("ET"), { apps: 4, checks: 0, requests: 0 }))).toBe("$7.60");
  });
});

describe("the email typed on the homepage", () => {
  const store = (v: string | null) => {
    const m = new Map(v === null ? [] : [[START_KEY, v]]);
    return { getItem: (k: string) => m.get(k) ?? null, removeItem: (k: string) => void m.delete(k), left: () => m.size };
  };
  it("is picked up once, then forgotten", () => {
    const s = store(" ada@example.com ");
    expect(takeStartEmail(s)).toBe("ada@example.com");
    expect(s.left()).toBe(0);
    expect(takeStartEmail(s)).toBe("");
  });
  it("ignores anything that isn't an address", () => {
    expect(takeStartEmail(store("hello"))).toBe("");
    expect(takeStartEmail(store(null))).toBe("");
  });
});

describe("the public pages", () => {
  const files = readdirSync("src/components/site").map((f) => readFileSync(`src/components/site/${f}`, "utf8"));
  // founder, 27 dec 2026: three or four phones on the whole site at most
  it("show the phone app in at most four places", () => {
    expect(files.join("\n").match(/<IPhone\b/g)?.length ?? 0).toBeLessThanOrEqual(4);
  });
  it("use pictures that exist", () => {
    const all = [...files, readFileSync("src/app/site.css", "utf8")].join("\n");
    const at = [...all.matchAll(/\/site\/((?:img|art|app)\/[\w-]+\.(?:webp|svg))/g)].map((m) => m[1]);
    const pics = [...all.matchAll(/<Pic src="([\w/-]+)"/g)].map((m) => `${m[1]}.webp`);
    expect(at.length + pics.length).toBeGreaterThan(10);
    for (const p of [...at, ...pics]) expect(() => readFileSync(`public/site/${p}`), p).not.toThrow();
  });
  it("send each home country to a guide that exists", () => {
    expect(homeGuides()).toHaveLength(20);
  });
});

describe("the library's lists", () => {
  const p = (over: Partial<PublicProgramme>): PublicProgramme => ({ id: "1", name: "MSc Data Science", school: "Halden", country: "Canada", region: "canada", level: "masters", degree: "MSc", url: "https://example.edu/a", tuition: null, testPolicy: null, moi: null, funding: null, deadlines: ["2027-01-20"], checked: null, ...over });
  it("closing next: soonest first, a week or more away, at most three from one school", () => {
    const rows = closingNext(
      [p({ id: "late", deadlines: ["2027-03-01"], school: "Eastmere" }), p({ id: "too-soon", deadlines: ["2026-12-30"] }), ...["a", "b", "c", "d"].map((id) => p({ id, name: `MSc ${id.toUpperCase()} Studies` })), p({ id: "no-page", url: null })],
      "2026-12-27",
    );
    expect(rows.map((r) => r.id)).toEqual(["a", "b", "c", "late"]);
    expect(rows[0]).toMatchObject({ level: "Master’s", closes: "20 Jan", soon: true });
    expect(rows[3].soon).toBe(false);
  });
  it("shows an application fee only when the page starts with the amount", () => {
    expect(feeText("$105 for most programmes")).toBe("$105 to apply");
    expect(feeText("CA$168.25 for international applicants")).toBe("CA$168.25 to apply");
    expect(feeText("No application fee")).toBe("No application fee");
    expect(feeText("Depends on the school")).toBeNull();
  });
  it("gives the international round of Gates Cambridge, not the one for US citizens", () => {
    expect(awardCalendar("2026-12-27").awards.find((a) => a.slug === "gates-cambridge")?.when).toContain("6 January 2027");
  });
  it("every country page points at a guide, scholarships, a photo and programmes that exist", () => {
    expect(COUNTRY_PAGES).toHaveLength(8);
    for (const c of COUNTRY_PAGES) {
      expect(GUIDES.some((g) => g.slug === c.guide), c.name).toBe(true);
      if (c.visaGuide) expect(GUIDES.some((g) => g.slug === c.visaGuide), c.name).toBe(true);
      for (const a of c.awards) expect(SCHOLARSHIPS.some((s) => s.slug === a), a).toBe(true);
      expect(() => readFileSync(`public/site/img/${c.photo}.webp`), c.photo).not.toThrow();
      expect(DESTINATIONS.some((d) => `/programmes/${d.slug}` === c.programmes), c.name).toBe(true);
    }
  });
  it("every campus photo has its file, its university and a credit", () => {
    for (const [slug, c] of Object.entries(CAMPUS_PHOTOS)) {
      expect(UNIVERSITIES.some((u) => u.slug === slug), slug).toBe(true);
      expect(() => readFileSync(`public/site/img/${c.photo}.webp`), slug).not.toThrow();
      expect(c.author && c.license && c.page.startsWith("https://commons.wikimedia.org/"), slug).toBeTruthy();
    }
  });
});
