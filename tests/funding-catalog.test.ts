import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, it, expect } from "vitest";
import { REGION_HOSTS, asksFor, belongs, eligible, fieldsOf, headsUp, isoOf, namedPeople, placeBy, scoreMatch, wantsOf, yearsWorked, type CatalogRow } from "@/lib/funding-catalog";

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

  it("puts the country of every award we checked by hand in a part of the world a student can choose", () => {
    // full scholarships in uganda, lebanon and brunei were in the library and reached nobody: their countries were in no region
    const known = new Set(Object.values(REGION_HOSTS).flat());
    const calls = gunzipSync(readFileSync("data/funding/opencalls.jsonl.gz")).toString("utf8").trim().split("\n").map((l) => JSON.parse(l) as { source_ref: string; host_countries: string[] });
    expect(calls.length).toBeGreaterThan(150);
    expect(calls.filter((c) => c.host_countries.length && !c.host_countries.some((h) => known.has(h))).map((c) => c.source_ref)).toEqual([]);
    const africa = wantsOf({ identity: { citizenship: "Ethiopia" }, goals: { study_level: "phd", fields: ["History"] }, preferences: { regions: ["africa"] } }, [], "2026-12-29");
    expect(eligible(row({ host_countries: ["UG"], levels: ["phd"], nationalities: ["ET", "UG"] }), africa)).toBe(true);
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
    expect(scoreMatch(row({ details: { pays: "no tuition", percent_off: 100 } }), ada).why).toContain("you'd pay no tuition");
    const shut = row({ details: { heads_up: { text: "Its aid form is closed.", until: "2027-01-20" } } });
    expect([headsUp(shut, "2027-01-20"), headsUp(shut, "2027-01-21"), headsUp(row({}), "2027-01-01")]).toEqual(["Its aid form is closed.", null, null]);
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

// what may go on someone's list without anyone looking (28 dec 2026: a refugees' fund, "GREAT Scholarship 2027 - Spain"
// and funds for people already living in Japan were about to go on hundreds of lists)
describe("what belongs on a list by itself", () => {
  const student = (o: { from?: string; level?: string; fields?: string[]; regions?: string[]; work?: { start: string; end: string | null }[]; skills?: string[] } = {}) =>
    wantsOf(
      { identity: { citizenship: o.from ?? "Ethiopia" }, goals: { study_level: o.level ?? "masters", fields: o.fields ?? ["Accounting and Finance"] }, preferences: { regions: o.regions ?? ["europe", "uk", "canada"] }, work: o.work, skills: o.skills },
      [],
      "2026-12-28",
    );
  const uni = (name: string, r: Partial<CatalogRow> = {}) => row({ name, provider_type: "university", institution: "A University", host_countries: ["GB"], ...r });

  it("leaves out loans, stays that aren't a degree, and awards for a group the profile doesn't record", () => {
    for (const name of ["UQ Refugee and Humanitarian Scholarship", "Women in Engineering Scholarship", "Sports Scholarship", "Alumni Scholarship", "Chevening Exchange Fellowship", "Summer School Grant", "International Foundation Year Scholarships", "Foundation", "A Charitable Trust", "Evangelisches Studienwerk: Scholarship for Students"])
      expect(belongs(uni(name), student()), name).toBe(false);
    expect(belongs(row({ category: "loan" }), student())).toBe(false);
    expect(belongs(row({ details: { pamphlet_no: "1-12" } }), student())).toBe(false);
    expect(belongs(uni("International Excellence Scholarship"), student())).toBe(true);
  });
  it("reads who it's for in its name when the record doesn't list them", () => {
    expect(namedPeople(uni("GREAT Scholarship 2027 - Spain"))).toEqual(["ES"]);
    expect(namedPeople(uni("Academic Merit Scholarship – South Asia"))).toContain("PK");
    expect(namedPeople(uni("International Excellence Scholarship"))).toBeNull();
    expect(namedPeople(uni("University of Georgia Global Award", { institution: "University of Georgia", host_countries: ["US"] }))).toBeNull();
    expect(belongs(uni("GREAT Scholarship 2027 - Spain"), student())).toBe(false);
    expect(belongs(uni("Scholarships for African Students"), student())).toBe(true);
    expect(belongs(uni("Scholarships for African Students"), student({ from: "Pakistan" }))).toBe(false);
    expect(belongs(uni("Commonwealth Shared Scholarships"), student())).toBe(false);
    expect(belongs(uni("Commonwealth Shared Scholarships"), student({ from: "Nigeria" }))).toBe(true);
  });
  it("keeps one course's scholarship for people in that subject, and an Erasmus Mundus one for people open to Europe", () => {
    const em = (n: string) => row({ name: `${n}: Erasmus Mundus Joint Master scholarship`, fields: ["business_law"], levels: ["master"] });
    expect(belongs(em("Applied Biodiversity Management"), student())).toBe(false);
    expect(belongs(em("Sustainable Finance and Accounting"), student())).toBe(true);
    expect(belongs(em("Sustainable Finance and Accounting"), student({ regions: ["canada"] }))).toBe(false);
    expect(belongs(em("Sustainable Finance and Accounting"), student({ fields: [] }))).toBe(false);
  });
  it("doesn't offer research money to someone who wants a taught master's, or an award in another subject", () => {
    expect(belongs(uni("Research Training Program (RTP) Stipend"), student())).toBe(false);
    expect(belongs(uni("Research Training Program (RTP) Stipend"), student({ level: "phd" }))).toBe(true);
    // a research master's that pays its students is a master's: "MSc" says so as well as "master's" does
    const paid = (who: string) => uni(`Funding for every ${who} student in finance`, { fields: ["business_law"], levels: ["master", "phd"], details: { open_call: true } });
    for (const who of ["MSc and PhD", "M.Sc. and Ph.D.", "MASc and PhD", "master's and PhD"]) expect(belongs(paid(who), student()), who).toBe(true);
    expect(belongs(paid("PhD"), student())).toBe(false);
    expect(belongs(uni("Undergraduate International Excellence Scholarships"), student())).toBe(false);
    expect(belongs(row({ fields: ["health"] }), student())).toBe(false);
    expect(belongs(uni("Forestry Education Scholarship"), student())).toBe(false);
  });
  it("counts the work on their CV against what an award asks for", () => {
    const jobs = [{ start: "2020-01", end: "2021-12" }, { start: "2021-06", end: "2022-12" }];
    expect(yearsWorked(jobs, "2026-12-28")).toBe(3);
    expect(yearsWorked([{ start: "2025-01", end: "" }], "2026-12-28")).toBe(2);
    expect(yearsWorked([{ start: null, end: "2020" }], "2026-12-28")).toBeNull();
    const asks = row({ full_funding: true, requirements: { work_years_min: 3 } });
    expect(belongs(asks, student({ work: [{ start: "2026-01", end: null }] }))).toBe(false);
    expect(belongs(asks, student())).toBe(true); // nothing on file: offered, and it says what it asks for
    expect(scoreMatch(asks, student()).why).toContain("asks for at least 3 years of work experience");
    expect(scoreMatch(asks, student({ work: jobs })).why).not.toContain("work experience");
    expect(scoreMatch(asks, student({ work: jobs })).score).toBe(scoreMatch(asks, student()).score + 2);
    expect(asksFor({ requirements: { work_hours_min: 3000 } }, {})).toBe("at least 3,000 hours of work experience");
    expect(asksFor({ requirements: { age_max: 30 } }, {})).toBe("an age limit you'll need to check");
  });
  it("leaves out awards for students who are already there, and small ones paid once", () => {
    expect(belongs(uni("Bachelor of Commerce Award", { details: { enrolment_status: "Current student" } }), student({ level: "undergraduate" }))).toBe(false);
    expect(belongs(uni("Example Travelling Fellowship"), student())).toBe(false);
    expect(belongs(uni("Memorial Fund", { amount_usd: 660 }), student())).toBe(false);
    expect(belongs(uni("Living Allowance Scholarship", { amount_usd: 1_500, amount_period: "per_year" }), student())).toBe(true);
  });
  it("counts a part of the tuition by its size, and leaves out what a school or a training college gives", () => {
    const off = (n: number) => scoreMatch(row({ details: { percent_off: n } }), ada);
    expect([off(100).score > off(30).score, off(30).score > off(15).score, off(15).score > scoreMatch(row({}), ada).score]).toEqual([true, true, true]);
    expect(off(30).why).toContain("up to 30% off tuition");
    expect(off(100).score).toBeGreaterThan(off(90).score);
    expect(off(100).why).toContain("can pay the whole tuition fee");
    // a waiver of the whole fee with a small allowance beside it isn't "worth about $5,400"
    const both = scoreMatch(row({ amount_max: 5000, amount_usd: 5400, currency: "EUR", amount_period: "per_year", details: { percent_off: 100 } }), ada);
    expect(both.score).toBe(off(100).score);
    expect(both.why).not.toContain("$");
    // a sum of money says more than a percentage of an unknown fee
    expect(scoreMatch(row({ amount_max: 20000, amount_usd: 20000, currency: "USD", details: { percent_off: 40 } }), ada).why).not.toContain("40%");
    expect(belongs(row({ details: { organisation_type: "Registered Training Organisation" } }), ada)).toBe(false);
    expect(belongs(row({ details: { organisation_type: "Australian University" } }), ada)).toBe(true);
  });

  it("says what an award is only for, and puts it just behind one that's for anybody", () => {
    const anyone = row({ full_funding: true });
    const some = row({ full_funding: true, requirements: { only_for: "programmes with a thesis" } });
    expect(scoreMatch(some, student()).score).toBe(scoreMatch(anyone, student()).score - 1);
    expect(scoreMatch(some, student()).why).toContain("only for programmes with a thesis");
  });

  it("leaves out an award that turns on something we don't ask, when its record says so and its name doesn't", () => {
    const bursary = uni("International Emergency Bursary", { host_countries: ["CA"] });
    expect(belongs(bursary, student())).toBe(true);
    expect(belongs({ ...bursary, requirements: { only_for: "students who had to flee a war", personal: true } }, student())).toBe(false);
  });
  it("offers one course's award to people in that subject, not to everyone in the same broad field", () => {
    const law = uni("Children's Rights Scholarship", { fields: ["business_law"], requirements: { only_for: "the master of laws in children's rights", course: "law, legal studies, human rights" } });
    const studies = (...subjects: string[]) => ({ ...student(), subjects, fields: fieldsOf(subjects) });
    expect(belongs(law, studies("International Law"))).toBe(true);
    expect(belongs(law, studies("Business Administration"))).toBe(false);
    expect(belongs(law, studies("Business Administration", "Law"))).toBe(true);
    const ece = uni("Funding for every MASc student", { fields: ["engineering", "ict"], requirements: { course: "electrical engineering, electronics, computer engineering" } });
    expect(belongs(ece, studies("Electrical Engineering"))).toBe(true);
    expect(belongs(ece, studies("Civil Engineering"))).toBe(false);
  });
  it("knows an award by its name in british english too, and doesn't ask the name of one read on its own page", () => {
    const phd = student({ level: "phd" });
    const named = (name: string, r: Partial<CatalogRow> = {}) => uni(name, { levels: ["phd"], fields: ["any"], ...r });
    expect(belongs(named("International PhD Studentships"), phd)).toBe(true);
    expect(belongs(named("PhD Studentship: Soft Robots for Surgery"), phd)).toBe(false); // one project, in another subject
    expect(belongs(named("Graduate Support Scheme"), phd)).toBe(false);
    expect(belongs(named("Graduate Support Scheme", { details: { open_call: true } }), phd)).toBe(true);
    const maths = { fields: ["engineering", "natural_sciences"], details: { open_call: true }, requirements: { course: "mathematics, applied mathematics" }, levels: ["master"] };
    expect(belongs(named("Scholarships for the master's in Mathematical Engineering", maths), { ...student(), subjects: ["Mathematics"], fields: fieldsOf(["Mathematics"]) })).toBe(true);
    expect(belongs(named("Scholarships for the master's in Mathematical Engineering", maths), { ...student(), subjects: ["Civil Engineering"], fields: fieldsOf(["Civil Engineering"]) })).toBe(false);
  });
  it("says when the place itself has to be applied for first, and stops offering it to new people after that day", () => {
    const waiver = uni("Example University Scholarship", { host_countries: ["SE"], institution: "Example University", deadline: "2027-02-24", requirements: { place_by: "2027-01-15" } });
    const on = (today: string, schools: string[] = []) => ({ ...student(), today, schools });
    expect(placeBy(waiver)).toBe("2027-01-15");
    expect(placeBy({ requirements: { place_by: "mid January" } })).toBeNull();
    expect(eligible(waiver, on("2027-01-15"))).toBe(true);
    expect(scoreMatch(waiver, on("2027-01-10")).why).toContain("apply for the place itself by 2027-01-15 first");
    expect(eligible(waiver, on("2027-01-16"))).toBe(false); // open until 24 february, but only for people who already applied
    expect(eligible(waiver, on("2027-01-16", ["example university"]))).toBe(true);
    expect(scoreMatch(waiver, on("2027-01-16", ["example university"])).why).toContain("only if you applied for the place by 2027-01-15");
  });
  it("leaves out a university that teaches in another language unless they speak it", () => {
    const laval = uni("Citizens of the World Scholarships", { host_countries: ["CA"], details: { taught_in: "French" } });
    expect(belongs(laval, student())).toBe(false);
    expect(belongs(laval, student({ skills: ["French (fluent)"] }))).toBe(true);
  });
});
