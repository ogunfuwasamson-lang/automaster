import { describe, it, expect } from "vitest";
import { eligible, fieldsOf, isoOf, scoreMatch, wantsOf, type CatalogRow } from "@/lib/funding-catalog";

const row = (r: Partial<CatalogRow>): CatalogRow => ({
  id: "x", name: "An award", sponsor: null, category: "scholarship", provider_type: "government", institution: null, amount_max: null, amount_usd: null,
  currency: null, full_funding: null, deadline: null, status: "unknown", host_countries: [], levels: [], fields: [], nationalities: [],
  nationalities_excluded: [], intl_eligible: true, domestic_only: false, details: {}, ...r,
});

const ada = wantsOf(
  { identity: { citizenship: "Nigeria" }, goals: { study_level: "masters", fields: ["Computer Science"] }, preferences: { regions: ["uk", "europe"] } },
  ["University of Leeds"],
  "2026-12-05",
);

describe("matching a student to the funding catalog", () => {
  it("takes the subject of their latest degree when they haven't named a field", () => {
    const p = { identity: { citizenship: "Ghana" }, goals: { study_level: "masters", fields: null }, preferences: { regions: ["uk"] } };
    const education = [{ field: "Nursing", end: "2016" }, { field: "Civil Engineering (Structures)", end: "2022" }];
    expect(wantsOf({ ...p, education }).fields).toEqual(["engineering"]);
    expect(wantsOf({ ...p, education, goals: { study_level: "masters", fields: ["Public Health"] } }).fields).toEqual(["health"]);
    expect(wantsOf({ ...p, education: [] }).fields).toEqual([]);
  });
  it("reads the profile in the catalog's terms", () => {
    expect(ada.citizenship).toEqual(["NG"]);
    expect(ada.level).toBe("master");
    expect(ada.hosts).toContain("GB");
    expect(ada.hosts).toContain("DE");
    expect(ada.fields).toContain("ict");
    expect(isoOf("Nigerian")).toBe("NG");
    expect(isoOf("ke")).toBe("KE");
    expect(fieldsOf(["Public Health", "Data Science"])).toEqual(expect.arrayContaining(["health", "ict"]));
  });

  it("offers only what the student may apply for", () => {
    expect(eligible(row({ nationalities: ["NG"], host_countries: ["GB"], levels: ["master"] }), ada)).toBe(true);
    expect(eligible(row({ nationalities: ["KE"] }), ada)).toBe(false); // another country's award
    expect(eligible(row({ nationalities_excluded: ["NG"] }), ada)).toBe(false);
    expect(eligible(row({ levels: ["phd"] }), ada)).toBe(false);
    expect(eligible(row({ host_countries: ["US"] }), ada)).toBe(false); // not where they want to go
    expect(eligible(row({ domestic_only: true, host_countries: ["GB"] }), ada)).toBe(false);
    expect(eligible(row({ domestic_only: true, host_countries: ["NG"] }), ada)).toBe(false); // a home award, but they want to study abroad
    expect(eligible(row({ domestic_only: true, host_countries: ["NG"] }), { ...ada, hosts: [...ada.hosts, "NG"] })).toBe(true); // home is on their list
    expect(eligible(row({ status: "closed" }), ada)).toBe(false);
    expect(eligible(row({ deadline: "2026-11-30", status: "open" }), ada)).toBe(false);
    expect(eligible(row({ details: { closed_to_new_applicants: "renewal or invitation only" } }), ada)).toBe(false);
  });

  it("offers a university's own awards only for universities on the list", () => {
    const leeds = row({ provider_type: "university", institution: "University of Leeds", intl_eligible: null, host_countries: ["GB"] });
    const york = row({ provider_type: "university", institution: "University of York", intl_eligible: null, host_countries: ["GB"] });
    expect(eligible(leeds, ada)).toBe(true);
    expect(eligible(york, ada)).toBe(false);
    expect(eligible({ ...york, intl_eligible: true }, ada)).toBe(true); // stated open to international students
    // and says "on your list" only when it is
    expect(scoreMatch(leeds, ada).why).toContain("on your list");
    expect(scoreMatch({ ...york, intl_eligible: true }, ada).why).not.toContain("on your list");
  });

  it("says a year only when the award is paid by the year", () => {
    expect(scoreMatch(row({ amount_usd: 15_875, amount_period: "one_off" }), ada).why).toContain("worth about $15,900");
    expect(scoreMatch(row({ amount_usd: 12_960, amount_period: "per_year" }), ada).why).toContain("about $13,000 a year");
  });

  it("puts full funding meant for their country and field first", () => {
    const chevening = scoreMatch(row({ full_funding: true, nationalities: ["NG"], fields: ["any"], host_countries: ["GB"], status: "open", deadline: "2027-01-10" }), ada);
    const small = scoreMatch(row({ amount_usd: 1500, fields: ["health"] }), ada);
    expect(chevening.fit).toBe("strong");
    expect(chevening.why).toContain("fully funded");
    expect(chevening.why).toContain("meant for applicants from your country");
    expect(small.fit).toBe("long_shot");
    expect(chevening.score).toBeGreaterThan(small.score);
  });
});
