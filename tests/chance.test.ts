import { describe, expect, it } from "vitest";
import { balanceLine, chanceOf, countBands, mix, type Band, type ChanceFacts } from "@/lib/chance";
import { emptyProfile, type Profile } from "@/lib/profile";
import { selective } from "@/lib/selective";

// made-up people and schools: how realistic a programme is, and the reason in words
const TODAY = "2027-01-02";
const person = (o: { grade?: string; country?: string; tests?: Profile["tests"]; route?: "test" | "waiver" | null; need?: "full" | "partial" | "self" | null; budget?: number | null; level?: "undergraduate" | "masters" | "phd" } = {}): Profile => {
  const p = emptyProfile();
  return {
    ...p,
    identity: { ...p.identity, citizenship: "Ethiopia" },
    education: o.grade === undefined ? [] : [{ institution: "Made-up University", degree: "B.Sc", field: "Economics", country: o.country ?? "Ethiopia", start: "2020", end: "2024", grade: o.grade, gpa: null, gpa_scale: null }],
    tests: o.tests ?? [],
    english: { route: o.route === undefined ? "test" : o.route, notes: null },
    goals: { ...p.goals, study_level: o.level ?? "masters", target_term: "Fall 2027" },
    funding: { ...p.funding, need: o.need === undefined ? "self" : o.need, annual_budget_usd: o.budget === undefined ? 30_000 : o.budget },
  };
};
const ielts = (score: string): Profile["tests"] => [{ name: "IELTS", status: "taken", score, date: "2026-10" }];
const course = (o: Partial<ChanceFacts> = {}): ChanceFacts => ({
  name: "MSc Economics",
  degree: "MSc",
  test_policy: "not_required",
  ielts_min: 6.5,
  toefl_min: 90,
  tuition_usd: 18_000,
  duration_months: 12,
  deadlines: [{ round: "Application deadline", date: "2027-05-31", notes: "", intake: "Fall 2027" }],
  funding_signals: { grade: { cls: "upper" } },
  school: { name: "Lakemoor University", country: "United Kingdom", region: "uk" },
  ...o,
});
const of = (p: Profile, c = course()) => chanceOf(p, c, TODAY);

describe("how likely it is", () => {
  it("is likely when every rule is met and it can be paid for", () => {
    expect(of(person({ grade: "3.6/4.0", tests: ielts("7.0") }))).toMatchObject({ band: "likely", line: "You meet the grade and English rules." });
  });
  it("keeps saying what's missing", () => {
    expect(of(person({ grade: "3.6/4.0" }))).toMatchObject({ band: "likely", line: "You meet the grade rule. One thing is missing: IELTS 6.5 or TOEFL 90." });
    const both = of(person({ grade: "3.6/4.0" }), course({ test_policy: "required" }));
    expect(both.line).toBe("You meet the grade rule. Two things are missing: IELTS 6.5 or TOEFL 90 and the GRE or GMAT.");
  });
  it("is harder when there's no time left to sit a test", () => {
    const soon = course({ deadlines: [{ round: "Deadline", date: "2027-01-15", notes: "", intake: "Fall 2027" }] });
    expect(of(person({ grade: "3.6/4.0" }), soon)).toMatchObject({ band: "possible", line: "You meet the grade rule. One thing is missing: IELTS 6.5 or TOEFL 90, and it closes in 13 days." });
    expect(of(person({ grade: "3.6/4.0", tests: ielts("7") }), soon).band).toBe("likely");
  });
  it("is ambitious below their rule, and possible close to it", () => {
    expect(of(person({ grade: "2.3/4.0", tests: ielts("7") }))).toMatchObject({ band: "ambitious", line: "They ask for a second class upper (2:1), and yours are below it." });
    expect(of(person({ grade: "3.1/4.0", tests: ielts("7") }))).toMatchObject({ band: "possible", line: "You meet the English rule. Your grades are close to what they ask." });
  });
  it("is ambitious at a school that takes few people, and says so", () => {
    const c = of(person({ grade: "3.9/4.0", tests: ielts("8") }), course({ school: { name: "University of Oxford", country: "United Kingdom", region: "uk" } }));
    expect(c).toMatchObject({ band: "ambitious", few: true, line: "They take few of the people who apply." });
  });
  it("counts the money: full funding that's rare, or a price above what they can pay", () => {
    const need = person({ grade: "3.8/4.0", tests: ielts("7.5"), need: "full", budget: null });
    expect(of(need, course({ funding_signals: { grade: { cls: "upper" }, full_funding_realistic: "rare" } }))).toMatchObject({ band: "ambitious", line: "Full funding is rare here." });
    expect(of(need, course({ funding_signals: { grade: { cls: "upper" }, full_funding_realistic: "possible" } }))).toMatchObject({ band: "possible", line: "You meet the grade and English rules. Full funding is possible." });
    expect(of(need, course())).toMatchObject({ band: "possible", line: "You meet the grade and English rules. We haven't found full funding here yet." });
    expect(of(need, course({ funding_signals: { grade: { cls: "upper" }, summary: "No tuition fees (a semester contribution for services still applies)" } })).band).toBe("likely");
    expect(of(person({ grade: "3.8/4.0", tests: ielts("7.5"), budget: 8_000 }))).toMatchObject({ band: "ambitious", line: "It costs more than you can pay." });
  });
  it("never says likely on nothing", () => {
    const blank = course({ test_policy: "unknown", ielts_min: null, toefl_min: null, funding_signals: {} });
    expect(of(person({ grade: "3.8/4.0" }), blank)).toMatchObject({ band: "possible", line: "We haven't found their grade, English or test rules yet." });
  });
  it("says what it hasn't found in one go, the money first", () => {
    const blank = course({ test_policy: "unknown", ielts_min: null, toefl_min: null, funding_signals: {} });
    expect(of(person({ grade: "3.8/4.0", need: "full", budget: null }), blank).line).toBe("We haven't found full funding here or their grade, English or test rules yet.");
    expect(of(person({ grade: "3.8/4.0", route: "waiver" }), course({ funding_signals: {} })).line).toBe("They ask for IELTS 6.5 or TOEFL 90, unless your letter will do. We haven't found their grade rule yet.");
  });
  it("says what it needs to know first", () => {
    expect(of(person())).toMatchObject({ band: null, line: "Add your grades, and we'll say how likely it is." });
    expect(of(person({ grade: "3.6/4.0", route: null, tests: [] }), course({ ielts_min: null, toefl_min: null })).line).toBe("You meet the grade rule. Tell us how you'll show your English.");
  });
  it("is never more than possible for a PhD", () => {
    expect(of(person({ grade: "3.9/4.0", tests: ielts("8"), level: "phd", need: "self" }), course({ name: "PhD Economics", degree: "PhD" })).band).toBe("possible");
  });
  it("says why it isn't likely when everything is in order", () => {
    const ok = person({ grade: "3.8/4.0", tests: ielts("7.5") });
    expect(of(ok, course({ school: { name: "University of Toronto", country: "Canada", region: "canada" } }))).toMatchObject({ band: "possible", line: "You meet the grade and English rules. Most who get in have very good grades." });
    expect(of(person({ grade: "3.9/4.0", tests: ielts("8"), level: "phd" }), course({ name: "PhD Economics", degree: "PhD" })).line).toBe("You meet the grade and English rules. A PhD has only a few places.");
  });
});

describe("each part", () => {
  const part = (p: Profile, c: ChanceFacts, topic: string) => of(p, c).parts.find((x) => x.topic === topic);
  it("knows a letter from a test", () => {
    const letter = person({ grade: "3.6/4.0", route: "waiver" });
    const moi = (v: string) => course({ funding_signals: { grade: { cls: "upper" }, english_moi_waiver: v } });
    expect(part(letter, moi("accepted"), "english")).toMatchObject({ state: "met", title: "A letter works in place of a test" });
    expect(part(letter, moi("case_by_case"), "english")).toMatchObject({ state: "near" });
    expect(part(letter, moi("not_accepted"), "english")).toMatchObject({ state: "todo", detail: "They don't take a letter in place of a test." });
    expect(part(letter, moi("unknown"), "english")).toMatchObject({ state: "near", title: "IELTS 6.5 or TOEFL 90, or your letter" });
  });
  it("reads a score against theirs", () => {
    expect(part(person({ grade: "3.6/4.0", tests: ielts("6.0") }), course(), "english")).toMatchObject({ state: "near", title: "They ask for IELTS 6.5" });
    expect(part(person({ grade: "3.6/4.0", tests: ielts("5.0") }), course(), "english")).toMatchObject({ state: "short" });
    expect(part(person({ grade: "3.6/4.0", tests: [{ name: "TOEFL", status: "taken", score: "102", date: null }] }), course(), "english")).toMatchObject({ state: "met", title: "Your TOEFL 102 is enough" });
  });
  it("asks nobody in the UK for a SAT", () => {
    expect(part(person({ grade: "90%", level: "undergraduate" }), course({ name: "BSc Economics", degree: "BSc", test_policy: "unknown" }), "test")).toMatchObject({ state: "met", title: "No admission test" });
  });
  it("doesn't call a whole programme's price a year's", () => {
    expect(part(person({ grade: "3.6/4.0" }), course({ tuition_usd: 96_000, duration_months: 48, funding_signals: { tuition_basis: "whole_programme" } }), "money")).toMatchObject({ state: "met", detail: "Tuition is $24,000 a year." });
  });
});

describe("a balanced list", () => {
  const xs = (s: string): (Band | null)[] => [...s].map((c) => ({ l: "likely", p: "possible", a: "ambitious" })[c] as Band | undefined ?? null);
  it("says what it's short of", () => {
    expect(balanceLine(countBands(xs("aaaa")))).toBe("All of these are ambitious. Add a few that are likely.");
    expect(balanceLine(countBands(xs("ppaa")))).toBe("No likely ones yet. Add two or three, so you're not waiting on luck.");
    expect(balanceLine(countBands(xs("lpaaaaaa")))).toBe("Most of these are ambitious. Add a few more that are likely.");
    expect(balanceLine(countBands(xs("llppaa")))).toBeNull();
    expect(balanceLine(countBands(xs("aa")))).toBeNull();
  });
  it("mixes a ranked list, best first in each", () => {
    const list = ["a1", "a2", "a3", "a4", "p1", "l1", "p2", "l2", "?1"];
    const band = (x: string) => xs(x[0])[0];
    expect(mix(list, band, 6)).toEqual(["l1", "p1", "a1", "l2", "p2", "a2"]);
    expect(mix(["a1", "a2", "a3", "p1", "?1"], band, 5)).toEqual(["p1", "a1", "a2", "a3", "?1"]);
    expect(mix(["?1", "?2"], band, 1)).toEqual(["?1"]);
  });
});

describe("schools that take few people", () => {
  it("depends on the level, and never on a name that only sounds like one", () => {
    expect(selective("University of Oxford", "masters")).toBe("few");
    expect(selective("Oxford Brookes University", "masters")).toBeNull();
    expect(selective("Columbia University", "undergraduate")).toBe("few");
    expect(selective("Columbia University", "masters")).toBe("strong");
    expect(selective("University of British Columbia", "masters")).toBe("strong");
    expect(selective("Swarthmore College", "undergraduate")).toBe("few");
    expect(selective("Lakemoor University", "masters")).toBeNull();
    expect(selective("University of Melbourne", "masters")).toBeNull(); // takes most who meet the rules
  });
});
