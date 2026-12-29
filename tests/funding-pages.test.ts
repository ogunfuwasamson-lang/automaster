import { describe, expect, it } from "vitest";
import {
  amountText,
  twins,
  byMonth,
  countText,
  countryName,
  countrySlug,
  deadlineText,
  isPublic,
  levelText,
  requirementLines,
  summaryLine,
  type PublicFunding,
} from "@/lib/funding-pages";

const base: PublicFunding = {
  slug: "example-award-a1b2c3",
  name: "Example Award",
  category: "scholarship",
  sponsor: "Example Foundation",
  institution: null,
  provider_type: "foundation",
  host_countries: ["DE"],
  levels: ["master", "phd"],
  deadline: "2027-01-15",
  status: "open",
  amount_min: null,
  amount_max: 10000,
  currency: "EUR",
  amount_period: "per_year",
  amount_note: null,
  full_funding: false,
  checked_at: "2026-12-05T10:00:00Z",
};

describe("funding pages: which records get a public page", () => {
  it("shows only awards open to international students, checked and not discontinued", () => {
    const ok = { slug: "x-1", intl_eligible: true, review_state: "auto_verified", status: "open" };
    expect(isPublic(ok)).toBe(true);
    expect(isPublic({ ...ok, review_state: "reviewed" })).toBe(true);
    expect(isPublic({ ...ok, intl_eligible: null })).toBe(false); // the page doesn't say
    expect(isPublic({ ...ok, intl_eligible: false })).toBe(false);
    expect(isPublic({ ...ok, review_state: "needs_review" })).toBe(false);
    expect(isPublic({ ...ok, review_state: "rejected" })).toBe(false);
    expect(isPublic({ ...ok, status: "discontinued" })).toBe(false);
    expect(isPublic({ ...ok, slug: null })).toBe(false);
  });
});

describe("funding pages: amounts", () => {
  it("says up to, ranges, exact figures and periods", () => {
    expect(amountText(base)).toBe("Up to €10,000 a year");
    expect(amountText({ ...base, amount_min: 5000, amount_max: 8000, currency: "USD", amount_period: null })).toBe("$5,000 to $8,000");
    expect(amountText({ ...base, amount_min: 1200, amount_max: 1200, currency: "AUD", amount_period: "per_month" })).toBe("A$1,200 a month");
    expect(amountText({ ...base, amount_min: "750", amount_max: null, currency: "CAD", amount_period: "total" })).toBe("From CA$750 in total");
  });
  it("leads with full funding", () => {
    expect(amountText({ ...base, full_funding: true })).toBe("Full funding (Up to €10,000 a year)");
    expect(amountText({ ...base, full_funding: true, amount_max: null })).toBe("Full funding");
  });
  it("falls back to the page's own words, shortened, and says nothing when there are none", () => {
    expect(amountText({ ...base, amount_max: null, amount_note: "Varies by department" })).toBe("Varies by department");
    expect(amountText({ ...base, amount_max: null, amount_note: "x".repeat(200) })!.length).toBeLessThanOrEqual(90);
    expect(amountText({ ...base, amount_max: null, currency: null, amount_note: null })).toBeNull();
    expect(amountText({ ...base, currency: "dollars" })).toBeNull(); // not a currency code: no guessed symbol
  });
});

describe("funding pages: the whole pot, and one page an award", () => {
  it("never shows a school's total budget as one student's award", () => {
    expect(amountText({ ...base, amount_min: 750000, amount_max: 750000, currency: "CAD", amount_period: null, amount_note: "$750,000.00" })).toBeNull();
    expect(amountText({ ...base, amount_max: 4500000, currency: "JPY", amount_period: null })).toBe("Up to ¥4,500,000");
    expect(amountText({ ...base, amount_max: 60000, currency: "USD", amount_period: null })).toBe("Up to $60,000");
  });
  it("keeps the copy with a date ahead, and leaves different awards alone", () => {
    const a = { ...base, slug: "a", name: "Pathways", institution: "Fed Uni", url: "https://www.fed.edu.au/x/", deadline: null };
    const b = { ...a, slug: "b", url: "http://fed.edu.au/x", deadline: "2027-03-01" };
    const c = { ...a, slug: "c", url: "https://fed.edu.au/opportunities/2" };
    expect([...twins([a, b, c], "2026-12-22")]).toEqual([["a", "b"]]);
    expect(twins([{ ...a, url: null }, { ...b, url: null }], "2026-12-22").size).toBe(0);
  });
});

describe("funding pages: deadlines, levels and countries", () => {
  it("writes dates in full and marks passed ones", () => {
    expect(deadlineText(base, "2026-12-07")).toBe("15 January 2027");
    expect(deadlineText({ ...base, deadline: "2026-11-30" }, "2026-12-07")).toBe("30 November 2026 (passed)");
    expect(deadlineText({ ...base, deadline: null, status: "rolling" }, "2026-12-07")).toBe("Rolling");
    expect(deadlineText({ ...base, deadline: null, status: "closed" }, "2026-12-07")).toBe("Closed for this round");
    expect(deadlineText({ ...base, deadline: null, status: "unknown" }, "2026-12-07")).toBeNull();
  });
  it("orders levels and names countries", () => {
    expect(levelText(["phd", "bachelor", "master", "phd"])).toBe("Bachelor's, Master's, PhD");
    expect(levelText([])).toBeNull();
    expect(countryName("GB")).toBe("United Kingdom");
    expect(countrySlug("US")).toBe("united-states");
    expect(countrySlug("CI")).toMatch(/^[a-z-]+$/); // Côte d'Ivoire: accents and apostrophes dropped
  });
  it("sums up a record in one sentence from its own fields", () => {
    expect(summaryLine(base)).toBe("Example Award is a scholarship from Example Foundation for master's and PhD students studying in Germany. It is open to international students.");
    expect(summaryLine({ ...base, category: "assistantship", sponsor: null, institution: null, levels: [], host_countries: [], nationalities: ["NG", "GH"] })).toBe(
      "Example Award is an assistantship. It is open to applicants from Nigeria and Ghana.",
    );
  });
  it("groups the next year's deadlines by month, soonest first", () => {
    const rows = [
      { deadline: "2027-02-01" },
      { deadline: "2026-12-20" },
      { deadline: "2026-12-01" }, // passed
      { deadline: null },
      { deadline: "2027-02-28" },
      { deadline: "2028-01-01" }, // more than a year out
    ];
    expect(byMonth(rows, "2026-12-07").map((m) => [m.month, m.rows.map((r) => r.deadline)])).toEqual([
      ["2026-12", ["2026-12-20"]],
      ["2027-02", ["2027-02-01", "2027-02-28"]],
    ]);
  });
  it("words requirements and counts", () => {
    expect(requirementLines({ age_max: 30, gpa_min: 3.5, ielts_min: 6.5, need_based: true, tests: ["GRE"] })).toEqual([
      "Aged 30 or under",
      "A grade point average of at least 3.5",
      "IELTS 6.5 or higher",
      "Tests named: GRE",
      "Financial need is considered",
    ]);
    expect(requirementLines({ only_for: "programmes with a thesis" })).toEqual(["Only for programmes with a thesis"]);
    expect(requirementLines(null)).toEqual([]);
    expect(countText("bursary", 2140)).toBe("2,140 bursaries");
    expect(countText("bursary", 1)).toBe("1 bursary");
    expect(countText(null, 3)).toBe("3 other awards");
  });
});
